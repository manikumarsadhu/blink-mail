import { EventEmitter } from 'node:events';

const emitter = new EventEmitter();
emitter.setMaxListeners(0);

/** Notify active SSE listeners that a new email was stored for an inbox. */
export function emitNewEmail(inboxId: string, emailId: string): void {
  emitter.emit(`inbox:${inboxId}`, { emailId });
}

/** Subscribe to new-email notifications for a specific inbox. */
export function onNewEmail(
  inboxId: string,
  listener: (payload: { emailId: string }) => void
): () => void {
  const channel = `inbox:${inboxId}`;
  emitter.on(channel, listener);
  return () => {
    emitter.off(channel, listener);
  };
}
