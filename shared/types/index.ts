export type EmailGeneratorStyle = 'random' | 'readable' | 'prefix';

export interface EmailGeneratorOptions {
  style: EmailGeneratorStyle;
  length?: number;
  prefix?: string;
}

export type InboxStatus = 'active' | 'expired' | 'deleted';

export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  message?: string;
  error?: string;
}

export interface InboxInfo {
  emailAddress: string;
  createdAt: string;
  expiresAt: string;
  status: InboxStatus;
  isPrivate?: boolean;
}

export interface CreatedInbox extends InboxInfo {
  accessToken: string;
}

export interface EmailSummary {
  id: string;
  senderName: string;
  senderEmail: string;
  recipientEmail: string;
  subject: string;
  receivedAt: string;
  isRead: boolean;
  hasAttachments: boolean;
  attachmentCount: number;
}

export interface AttachmentInfo {
  id: string;
  originalFilename: string;
  mimeType: string;
  fileSize: number;
}

export type EmailAuthResult =
  | 'pass'
  | 'fail'
  | 'softfail'
  | 'neutral'
  | 'none'
  | 'temperror'
  | 'permerror'
  | 'unknown';

export interface EmailAuthDiagnostics {
  spf: {
    status: EmailAuthResult;
    detail?: string;
  };
  dkim: {
    status: EmailAuthResult;
    domain?: string;
    detail?: string;
  };
  dmarc: {
    status: EmailAuthResult;
    policy?: string;
    detail?: string;
  };
  authservId?: string;
  rawAuthenticationResults?: string;
}

export interface EmailDetail extends EmailSummary {
  messageId: string | null;
  textBody: string | null;
  htmlBody: string | null;
  attachments: AttachmentInfo[];
  authDiagnostics?: EmailAuthDiagnostics | null;
}

export interface AdminStats {
  totalInboxesCreated: number;
  activeInboxes: number;
  expiredInboxes: number;
  totalEmailsReceived: number;
  emailsReceivedToday: number;
  storageBytes: number;
  attachmentStorageBytes: number;
}
