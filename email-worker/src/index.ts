export interface Env {
  ALLOWED_DOMAIN: string;
  BACKEND_RECEIVE_URL: string;
  MAX_EMAIL_SIZE_BYTES: string;
  INTERNAL_HMAC_SECRET: string;
}

export default {
  async email(message: ForwardableEmailMessage, _env: Env, _ctx: ExecutionContext): Promise<void> {
    // Phase 5 will implement HMAC signing, size enforcement, and backend delivery.
    message.setReject(`BlinkMail email ingestion not yet enabled for ${message.to}`);
  },
};
