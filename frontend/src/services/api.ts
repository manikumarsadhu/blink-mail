import type {
  ApiResponse,
  CreatedInbox,
  EmailDetail,
  EmailGeneratorOptions,
  EmailSummary,
  InboxInfo,
} from '../../../shared/types/index.js';

const API_BASE = '/api';
const DOMAIN_TOKEN_KEY = 'blinkmail_domain_token_v1';

export function getStoredDomainToken(): string | null {
  try {
    return localStorage.getItem(DOMAIN_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setStoredDomainToken(token: string | null): void {
  try {
    if (!token) {
      localStorage.removeItem(DOMAIN_TOKEN_KEY);
    } else {
      localStorage.setItem(DOMAIN_TOKEN_KEY, token);
    }
  } catch {
    // Ignore storage errors
  }
}

export interface CustomDomainDnsRecords {
  domain: string;
  txt: { type: string; host: string; value: string };
  mx: { type: string; host: string; priority: number; value: string };
}

export interface CustomDomainItem {
  domain: string;
  status: 'pending' | 'verified';
  isPrivate: boolean;
  verifiedAt: string | null;
  createdAt: string;
  dnsRecords: CustomDomainDnsRecords;
}

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

async function request<T>(
  path: string,
  options: RequestInit = {},
  token?: string | null
): Promise<T> {
  const headers = new Headers(options.headers);
  if (token) {
    headers.set('X-Inbox-Token', token);
  }
  const domainToken = getStoredDomainToken();
  if (domainToken && !headers.has('X-Domain-Token')) {
    headers.set('X-Domain-Token', domainToken);
  }
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  const payload = (await res.json().catch(() => null)) as ApiResponse<T> | null;

  if (!res.ok || !payload?.success) {
    const msg = payload?.error || payload?.message || `Request failed (${res.status})`;
    throw new ApiError(msg, res.status);
  }

  return payload.data as T;
}

export const blinkApi = {
  getDomains(): Promise<{ domains: string[]; defaultDomain: string }> {
    return request<{ domains: string[]; defaultDomain: string }>('/inboxes/domains');
  },

  listCustomDomains(): Promise<{ domains: CustomDomainItem[] }> {
    return request<{ domains: CustomDomainItem[] }>('/domains');
  },

  addCustomDomain(
    domain: string,
    isPrivate = true
  ): Promise<{
    domain: string;
    status: 'pending' | 'verified';
    isPrivate: boolean;
    domainToken?: string;
    dnsRecords: CustomDomainDnsRecords;
  }> {
    return request('/domains', {
      method: 'POST',
      body: JSON.stringify({ domain, isPrivate }),
    });
  },

  verifyCustomDomain(
    domain: string
  ): Promise<{ domain: string; status: 'verified'; isPrivate: boolean; verifiedAt: string }> {
    return request(`/domains/${encodeURIComponent(domain)}/verify`, {
      method: 'POST',
    });
  },

  deleteCustomDomain(domain: string): Promise<{ deleted: boolean }> {
    return request(`/domains/${encodeURIComponent(domain)}`, {
      method: 'DELETE',
    });
  },

  createInbox(
    localPart?: string,
    isPrivate = false,
    domain?: string,
    generator?: EmailGeneratorOptions
  ): Promise<CreatedInbox> {
    const clean = localPart?.trim();
    const cleanDomain = domain?.trim().toLowerCase().replace(/^@/, '');
    return request<CreatedInbox>('/inboxes', {
      method: 'POST',
      body: JSON.stringify({
        ...(clean ? { localPart: clean } : {}),
        isPrivate,
        ...(cleanDomain ? { domain: cleanDomain } : {}),
        ...(generator && !clean ? { generator } : {}),
      }),
    });
  },

  getInbox(token: string): Promise<InboxInfo> {
    return request<InboxInfo>('/inboxes/me', {}, token);
  },

  deleteInbox(token: string): Promise<{ deleted: boolean }> {
    return request<{ deleted: boolean }>('/inboxes/me', { method: 'DELETE' }, token);
  },

  listEmails(token: string, page = 1, limit = 50): Promise<{ emails: EmailSummary[]; total: number }> {
    return request<{ emails: EmailSummary[]; total: number }>(
      `/inboxes/me/emails?page=${page}&limit=${limit}`,
      {},
      token
    );
  },

  getEmail(token: string, emailId: string): Promise<EmailDetail> {
    return request<EmailDetail>(`/inboxes/me/emails/${encodeURIComponent(emailId)}`, {}, token);
  },

  markAsRead(token: string, emailId: string): Promise<{ isRead: boolean }> {
    return request<{ isRead: boolean }>(
      `/inboxes/me/emails/${encodeURIComponent(emailId)}/read`,
      { method: 'PATCH' },
      token
    );
  },

  deleteEmail(token: string, emailId: string): Promise<{ deleted: boolean }> {
    return request<{ deleted: boolean }>(
      `/inboxes/me/emails/${encodeURIComponent(emailId)}`,
      { method: 'DELETE' },
      token
    );
  },

  async downloadAttachment(token: string, attachmentId: string, filename: string): Promise<void> {
    const res = await fetch(
      `${API_BASE}/inboxes/me/attachments/${encodeURIComponent(attachmentId)}`,
      {
        headers: {
          'X-Inbox-Token': token,
        },
      }
    );
    if (!res.ok) {
      throw new ApiError(`Failed to download attachment (${res.status})`, res.status);
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },

  askAssistant(payload: {
    message: string;
    history?: Array<{ role: 'user' | 'assistant'; text: string }>;
    context?: {
      route?: string;
      lastError?: string;
      hasInbox?: boolean;
      isPrivate?: boolean;
    };
  }): Promise<{ reply: string; source: 'builtin' | 'ai' }> {
    return request<{ reply: string; source: 'builtin' | 'ai' }>('/assistant', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
};
