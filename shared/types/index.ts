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

export interface EmailDetail extends EmailSummary {
  messageId: string | null;
  textBody: string | null;
  htmlBody: string | null;
  attachments: AttachmentInfo[];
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
