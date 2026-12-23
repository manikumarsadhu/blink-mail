import { writable, get } from 'svelte/store';
import type { EmailDetail, EmailSummary, InboxInfo } from '../../../shared/types/index.js';
import { ApiError, blinkApi } from '../services/api.js';

const STORAGE_KEY = 'blinkmail_session_v1';

interface StoredSession {
  accessToken: string;
  inbox: InboxInfo;
}

export interface InboxState {
  inbox: InboxInfo | null;
  accessToken: string | null;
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
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredSession;
    if (!parsed.accessToken || !parsed.inbox?.emailAddress) return null;
    if (new Date(parsed.inbox.expiresAt).getTime() <= Date.now()) {
      sessionStorage.removeItem(STORAGE_KEY);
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
      sessionStorage.removeItem(STORAGE_KEY);
    } else {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(session));
    }
  } catch {
    // Ignore storage errors in restricted browsing modes
  }
}

function createInboxStore() {
  const store = writable<InboxState>(initialState);
  const { subscribe, update } = store;

  function hydrateFromSession(): void {
    const saved = loadSession();
    if (!saved) return;
    update((s) => ({
      ...s,
      inbox: saved.inbox,
      accessToken: saved.accessToken,
      error: null,
    }));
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

  async function generateNewInbox(localPart?: string, isPrivate = false): Promise<boolean> {
    update((s) => ({ ...s, loadingInbox: true, error: null }));
    try {
      const created = await blinkApi.createInbox(localPart, isPrivate);
      const inbox: InboxInfo = {
        emailAddress: created.emailAddress,
        createdAt: created.createdAt,
        expiresAt: created.expiresAt,
        status: created.status,
        ...(created.isPrivate !== undefined ? { isPrivate: created.isPrivate } : {}),
      };
      saveSession({ accessToken: created.accessToken, inbox });
      update((s) => ({
        ...s,
        inbox,
        accessToken: created.accessToken,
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
    update((s) => ({ ...s, loadingEmails: true, error: null }));
    try {
      const data = await blinkApi.listEmails(accessToken);
      update((s) => ({ ...s, emails: data.emails, loadingEmails: false, autoRefreshCountdown: 10 }));
    } catch (err) {
      update((s) => ({
        ...s,
        loadingEmails: false,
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
    update((s) => ({ ...s, autoRefresh: !s.autoRefresh, autoRefreshCountdown: 10 }));
  }

  function tickAutoRefresh(): void {
    const s = get(store);
    if (!s.autoRefresh || !s.accessToken || s.loadingEmails) return;
    if (s.autoRefreshCountdown <= 1) {
      update((curr) => ({ ...curr, autoRefreshCountdown: 10 }));
      void refreshEmails();
    } else {
      update((curr) => ({ ...curr, autoRefreshCountdown: curr.autoRefreshCountdown - 1 }));
    }
  }

  return {
    subscribe,
    hydrateFromSession,
    init,
    generateNewInbox,
    deleteCurrentInbox,
    refreshEmails,
    openEmail,
    closeEmail,
    deleteEmail,
    toggleAutoRefresh,
    tickAutoRefresh,
  };
}

export const inboxStore = createInboxStore();
