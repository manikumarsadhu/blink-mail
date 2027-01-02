import { writable, get } from 'svelte/store';
import type {
  EmailDetail,
  EmailGeneratorOptions,
  EmailSummary,
  InboxInfo,
} from '../../../shared/types/index.js';
import { ApiError, blinkApi } from '../services/api.js';

const STORAGE_KEY = 'blinkmail_session_v1';

interface StoredSession {
  accessToken: string;
  inbox: InboxInfo;
}

export interface InboxState {
  inbox: InboxInfo | null;
  accessToken: string | null;
  domains: string[];
  selectedDomain: string;
  emails: EmailSummary[];
  selectedEmail: EmailDetail | null;
  loadingInbox: boolean;
  loadingEmails: boolean;
  loadingDetail: boolean;
  error: string | null;
  autoRefresh: boolean;
  autoRefreshCountdown: number;
}

const initialState: InboxState = {
  inbox: null,
  accessToken: null,
  domains: [],
  selectedDomain: '',
  emails: [],
  selectedEmail: null,
  loadingInbox: false,
  loadingEmails: false,
  loadingDetail: false,
  error: null,
  autoRefresh: true,
  autoRefreshCountdown: 10,
};

function loadSession(): StoredSession | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredSession;
    if (!parsed.accessToken || !parsed.inbox?.emailAddress) return null;
    if (new Date(parsed.inbox.expiresAt).getTime() <= Date.now()) {
      localStorage.removeItem(STORAGE_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function saveSession(session: StoredSession | null): void {
  try {
    if (!session) {
      localStorage.removeItem(STORAGE_KEY);
    } else {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
    }
  } catch {
    // Ignore storage errors in restricted browsing modes
  }
}

function createInboxStore() {
  const AUTO_REFRESH_MS = 10_000;
  const FOCUS_REFRESH_THROTTLE_MS = 2_000;
  let nextRefreshAt = Date.now() + AUTO_REFRESH_MS;
  let lastRefreshAt = 0;
  let streamController: AbortController | null = null;
  let streamReconnectTimer: ReturnType<typeof setTimeout> | null = null;
  let streamToken: string | null = null;

  const store = writable<InboxState>(initialState);
  const { subscribe, update } = store;

  function hydrateFromSession(): void {
    const saved = loadSession();
    if (!saved) return;
    const savedDomain = saved.inbox.emailAddress.split('@')[1]?.toLowerCase() ?? '';
    update((s) => ({
      ...s,
      inbox: saved.inbox,
      accessToken: saved.accessToken,
      selectedDomain: savedDomain || s.selectedDomain,
      error: null,
    }));
  }

  async function loadDomains(): Promise<void> {
    try {
      const { domains, defaultDomain } = await blinkApi.getDomains();
      update((s) => ({
        ...s,
        domains,
        selectedDomain:
          s.selectedDomain && domains.includes(s.selectedDomain)
            ? s.selectedDomain
            : defaultDomain || domains[0] || '',
      }));
    } catch {
      // Fall back to default domain display when domain list is unavailable
    }
  }

  function setSelectedDomain(domain: string): void {
    update((s) => ({ ...s, selectedDomain: domain }));
  }

  async function init(): Promise<void> {
    const saved = loadSession();
    if (saved) {
      update((s) => ({
        ...s,
        inbox: saved.inbox,
        accessToken: saved.accessToken,
        loadingEmails: true,
        error: null,
      }));
      try {
        const freshInbox = await blinkApi.getInbox(saved.accessToken);
        saveSession({ accessToken: saved.accessToken, inbox: freshInbox });
        update((s) => ({ ...s, inbox: freshInbox }));
        await refreshEmails();
        return;
      } catch (err) {
        if (err instanceof ApiError && (err.status === 401 || err.status === 404 || err.status === 410)) {
          saveSession(null);
        } else {
          update((s) => ({
            ...s,
            loadingEmails: false,
            error: err instanceof Error ? err.message : 'Unable to reach SadhuGmail API.',
          }));
          return;
        }
      }
    }
  }

  async function generateNewInbox(
    localPart?: string,
    isPrivate = false,
    domain?: string,
    generator?: EmailGeneratorOptions
  ): Promise<boolean> {
    update((s) => ({ ...s, loadingInbox: true, error: null }));
    try {
      const chosenDomain = domain || get(store).selectedDomain || undefined;
      const created = await blinkApi.createInbox(localPart, isPrivate, chosenDomain, generator);
      const inbox: InboxInfo = {
        emailAddress: created.emailAddress,
        createdAt: created.createdAt,
        expiresAt: created.expiresAt,
        status: created.status,
        ...(created.isPrivate !== undefined ? { isPrivate: created.isPrivate } : {}),
      };
      saveSession({ accessToken: created.accessToken, inbox });
      const activeDomain = created.emailAddress.split('@')[1]?.toLowerCase() ?? '';
      update((s) => ({
        ...s,
        inbox,
        accessToken: created.accessToken,
        selectedDomain: activeDomain || s.selectedDomain,
        emails: [],
        selectedEmail: null,
        loadingInbox: false,
      }));
      return true;
    } catch (err) {
      update((s) => ({
        ...s,
        loadingInbox: false,
        error: err instanceof Error ? err.message : 'Failed to create temporary inbox.',
      }));
      return false;
    }
  }

  async function unlockWithToken(rawToken: string): Promise<boolean> {
    const token = rawToken.trim();
    if (token.length < 16) {
      update((s) => ({ ...s, error: 'Please enter a valid access token.' }));
      return false;
    }

    update((s) => ({ ...s, loadingInbox: true, error: null }));
    try {
      const inbox = await blinkApi.getInbox(token);
      saveSession({ accessToken: token, inbox });
      update((s) => ({
        ...s,
        inbox,
        accessToken: token,
        emails: [],
        selectedEmail: null,
        loadingInbox: false,
      }));
      await refreshEmails();
      return true;
    } catch (err) {
      update((s) => ({
        ...s,
        loadingInbox: false,
        error: err instanceof Error ? err.message : 'Invalid or expired access token.',
      }));
      return false;
    }
  }

  async function deleteCurrentInbox(): Promise<void> {
    const { accessToken } = get(store);
    if (accessToken) {
      try {
        await blinkApi.deleteInbox(accessToken);
      } catch {
        // Proceed to clear local session and generate a new inbox
      }
    }
    saveSession(null);
    await generateNewInbox();
  }

  async function refreshEmails(): Promise<void> {
    const { accessToken } = get(store);
    if (!accessToken) return;
    lastRefreshAt = Date.now();
    update((s) => ({ ...s, loadingEmails: true, error: null }));
    try {
      const data = await blinkApi.listEmails(accessToken);
      nextRefreshAt = Date.now() + AUTO_REFRESH_MS;
      update((s) => ({ ...s, emails: data.emails, loadingEmails: false, autoRefreshCountdown: 10 }));
    } catch (err) {
      nextRefreshAt = Date.now() + AUTO_REFRESH_MS;
      update((s) => ({
        ...s,
        loadingEmails: false,
        autoRefreshCountdown: 10,
        error: err instanceof Error ? err.message : 'Failed to refresh inbox.',
      }));
    }
  }

  async function openEmail(emailId: string): Promise<void> {
    const { accessToken } = get(store);
    if (!accessToken) return;
    update((s) => ({ ...s, loadingDetail: true, error: null }));
    try {
      const detail = await blinkApi.getEmail(accessToken, emailId);
      if (!detail.isRead) {
        await blinkApi.markAsRead(accessToken, emailId).catch(() => null);
        detail.isRead = true;
      }
      update((s) => ({
        ...s,
        selectedEmail: detail,
        loadingDetail: false,
        emails: s.emails.map((e) => (e.id === emailId ? { ...e, isRead: true } : e)),
      }));
    } catch (err) {
      update((s) => ({
        ...s,
        loadingDetail: false,
        error: err instanceof Error ? err.message : 'Failed to load email.',
      }));
    }
  }

  function closeEmail(): void {
    update((s) => ({ ...s, selectedEmail: null }));
  }

  async function deleteEmail(emailId: string): Promise<void> {
    const { accessToken } = get(store);
    if (!accessToken) return;
    try {
      await blinkApi.deleteEmail(accessToken, emailId);
      update((s) => ({
        ...s,
        emails: s.emails.filter((e) => e.id !== emailId),
        selectedEmail: s.selectedEmail?.id === emailId ? null : s.selectedEmail,
      }));
    } catch (err) {
      update((s) => ({
        ...s,
        error: err instanceof Error ? err.message : 'Failed to delete email.',
      }));
    }
  }

  function toggleAutoRefresh(): void {
    nextRefreshAt = Date.now() + AUTO_REFRESH_MS;
    update((s) => ({ ...s, autoRefresh: !s.autoRefresh, autoRefreshCountdown: 10 }));
  }

  function tickAutoRefresh(): void {
    const s = get(store);
    if (!s.autoRefresh || !s.accessToken || s.loadingEmails) return;
    const remaining = Math.ceil((nextRefreshAt - Date.now()) / 1000);
    if (remaining <= 0) {
      nextRefreshAt = Date.now() + AUTO_REFRESH_MS;
      update((curr) => ({ ...curr, autoRefreshCountdown: 10 }));
      void refreshEmails();
    } else if (remaining !== s.autoRefreshCountdown) {
      update((curr) => ({ ...curr, autoRefreshCountdown: Math.min(10, remaining) }));
    }
  }

  function refreshOnFocus(): void {
    const s = get(store);
    if (!s.autoRefresh || !s.accessToken || s.loadingEmails) return;
    if (Date.now() - lastRefreshAt < FOCUS_REFRESH_THROTTLE_MS) return;
    nextRefreshAt = Date.now() + AUTO_REFRESH_MS;
    update((curr) => ({ ...curr, autoRefreshCountdown: 10 }));
    void refreshEmails();
  }

  function stopStream(): void {
    if (streamReconnectTimer) {
      clearTimeout(streamReconnectTimer);
      streamReconnectTimer = null;
    }
    if (streamController) {
      streamController.abort();
      streamController = null;
    }
    streamToken = null;
  }

  function startStream(): void {
    const { accessToken, autoRefresh } = get(store);
    if (!accessToken || !autoRefresh) return;
    if (streamController && streamToken === accessToken) return;

    stopStream();
    const controller = new AbortController();
    streamController = controller;
    streamToken = accessToken;

    void (async () => {
      try {
        const res = await fetch('/api/inboxes/me/emails/stream', {
          headers: { 'X-Inbox-Token': accessToken },
          signal: controller.signal,
        });
        if (!res.ok || !res.body) {
          throw new Error(`SSE stream failed (${res.status})`);
        }
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const frames = buffer.split('\n\n');
          buffer = frames.pop() ?? '';
          for (const frame of frames) {
            if (frame.includes('event: new_email')) {
              void refreshEmails();
            }
          }
        }
      } catch {
        // Ignore abort errors; reconnect below if still active
      } finally {
        if (streamController === controller) {
          streamController = null;
          const curr = get(store);
          if (curr.autoRefresh && curr.accessToken === accessToken) {
            streamReconnectTimer = setTimeout(() => {
              streamReconnectTimer = null;
              startStream();
            }, 3000);
          }
        }
      }
    })();
  }

  return {
    subscribe,
    hydrateFromSession,
    loadDomains,
    setSelectedDomain,
    init,
    generateNewInbox,
    unlockWithToken,
    deleteCurrentInbox,
    refreshEmails,
    openEmail,
    closeEmail,
    deleteEmail,
    toggleAutoRefresh,
    tickAutoRefresh,
    refreshOnFocus,
    startStream,
    stopStream,
  };
}

export const inboxStore = createInboxStore();
