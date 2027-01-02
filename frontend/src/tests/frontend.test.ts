// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { get } from 'svelte/store';
import { buildSandboxedSrcDoc, sanitizeEmailHtml } from '../utils/sanitize.js';
import { formatBytes, formatCountdown } from '../utils/format.js';
import { extractOtp, extractVerificationLinks } from '../utils/otp.js';
import { inboxStore } from '../stores/inbox.js';

describe('sanitizeEmailHtml', () => {
  it('strips scripts, iframes, event handlers, and javascript: links', () => {
    const dirty = `
      <div>
        <script>alert("xss")</script>
        <iframe src="https://evil.test"></iframe>
        <p onclick="alert(1)">Hello</p>
        <a href="javascript:alert(2)">Bad</a>
        <a href="https://example.com">Good</a>
      </div>
    `;
    const { html } = sanitizeEmailHtml(dirty);
    expect(html).not.toContain('<script');
    expect(html).not.toContain('<iframe');
    expect(html).not.toContain('onclick');
    expect(html).not.toContain('javascript:');
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer nofollow"');
  });

  it('blocks remote images by default and allows them when enabled', () => {
    const htmlWithImg = '<p>Hi <img src="https://tracker.test/pixel.png" alt="pixel" /></p>';
    const blocked = sanitizeEmailHtml(htmlWithImg, false);
    expect(blocked.blockedRemoteImages).toBe(1);
    expect(blocked.html).not.toContain('https://tracker.test/pixel.png');

    const allowed = sanitizeEmailHtml(htmlWithImg, true);
    expect(allowed.blockedRemoteImages).toBe(0);
    expect(allowed.html).toContain('https://tracker.test/pixel.png');

    const inlineImg = '<p>Photo <img src="data:image/png;base64,AAAA" alt="photo" /></p>';
    expect(sanitizeEmailHtml(inlineImg, false).blockedRemoteImages).toBe(0);
    expect(sanitizeEmailHtml(inlineImg, false).html).toContain('data:image/png;base64,AAAA');

    const cssTracker = '<div style="background: url(https://tracker.test/bg.png)">Hi</div>';
    const cssBlocked = sanitizeEmailHtml(cssTracker, false);
    expect(cssBlocked.blockedRemoteImages).toBe(1);
    expect(cssBlocked.html).not.toContain('https://tracker.test/bg.png');
    expect(buildSandboxedSrcDoc('<p>ok</p>', false)).toContain('img-src data:');
  });
});

describe('format utilities', () => {
  it('formats countdown accurately', () => {
    const now = 1_700_000_000_000;
    const expires = new Date(now + (2 * 3600 + 5 * 60 + 9) * 1000).toISOString();
    expect(formatCountdown(expires, now)).toBe('02:05:09');
    expect(formatCountdown(new Date(now - 5000).toISOString(), now)).toBe('00:00:00');
  });

  it('formats byte sizes', () => {
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(2048)).toBe('2.0 KB');
  });
});

describe('inboxStore', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    vi.restoreAllMocks();
  });

  it('generates inbox, refreshes messages, opens and deletes email', async () => {
    const fetchMock = vi
      .fn()
      // POST /api/inboxes
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: true,
            data: {
              emailAddress: 'abc123@blinkmail.com',
              accessToken: 'tok_secret_123',
              createdAt: new Date().toISOString(),
              expiresAt: new Date(Date.now() + 86400_000).toISOString(),
              status: 'active',
            },
          }),
          { status: 201 }
        )
      )
      // GET /api/inboxes/me/emails
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: true,
            data: {
              emails: [
                {
                  id: 'em_1',
                  senderName: 'Alice',
                  senderEmail: 'alice@example.com',
                  recipientEmail: 'abc123@blinkmail.com',
                  subject: 'Welcome',
                  receivedAt: new Date().toISOString(),
                  isRead: false,
                  hasAttachments: false,
                  attachmentCount: 0,
                },
              ],
              total: 1,
            },
          }),
          { status: 200 }
        )
      )
      // GET /api/inboxes/me/emails/em_1
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: true,
            data: {
              id: 'em_1',
              senderName: 'Alice',
              senderEmail: 'alice@example.com',
              recipientEmail: 'abc123@blinkmail.com',
              subject: 'Welcome',
              receivedAt: new Date().toISOString(),
              isRead: false,
              hasAttachments: false,
              attachmentCount: 0,
              messageId: '<1@example.com>',
              textBody: 'Hello!',
              htmlBody: '<p>Hello!</p>',
              attachments: [],
            },
          }),
          { status: 200 }
        )
      )
      // PATCH /api/inboxes/me/emails/em_1/read
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ success: true, data: { isRead: true } }), { status: 200 })
      )
      // DELETE /api/inboxes/me/emails/em_1
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ success: true, data: { deleted: true } }), { status: 200 })
      );

    globalThis.fetch = fetchMock;

    await inboxStore.generateNewInbox();
    expect(get(inboxStore).inbox?.emailAddress).toBe('abc123@blinkmail.com');

    await inboxStore.refreshEmails();
    expect(get(inboxStore).emails).toHaveLength(1);

    await inboxStore.openEmail('em_1');
    expect(get(inboxStore).selectedEmail?.subject).toBe('Welcome');
    expect(get(inboxStore).emails[0]?.isRead).toBe(true);

    await inboxStore.deleteEmail('em_1');
    expect(get(inboxStore).emails).toHaveLength(0);
    expect(get(inboxStore).selectedEmail).toBeNull();
  });

  it('sets error state when inbox creation fails', async () => {
    globalThis.fetch = vi.fn().mockResolvedValueOnce(
      new Response(JSON.stringify({ success: false, error: 'Rate limit exceeded' }), { status: 429 })
    );

    await inboxStore.generateNewInbox();
    expect(get(inboxStore).error).toContain('Rate limit exceeded');
  });

  it('persists session in localStorage and unlocks private inbox with token', async () => {
    const expiresAt = new Date(Date.now() + 86400_000).toISOString();
    globalThis.fetch = vi
      .fn()
      // GET /api/inboxes/me
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: true,
            data: {
              emailAddress: 'priv123@sadhugmail.com',
              createdAt: new Date().toISOString(),
              expiresAt,
              status: 'active',
              isPrivate: true,
            },
          }),
          { status: 200 }
        )
      )
      // GET /api/inboxes/me/emails
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ success: true, data: { emails: [], total: 0 } }), { status: 200 })
      );

    const ok = await inboxStore.unlockWithToken('priv_token_1234567890');
    expect(ok).toBe(true);
    expect(get(inboxStore).inbox?.emailAddress).toBe('priv123@sadhugmail.com');
    expect(get(inboxStore).inbox?.isPrivate).toBe(true);
    expect(localStorage.getItem('blinkmail_session_v1')).toContain('priv_token_1234567890');
  });

  it('loads available domains and uses selected domain when creating inbox', async () => {
    globalThis.fetch = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: true,
            data: { domains: ['sadhugmail.com', 'blinkmail.org'], defaultDomain: 'sadhugmail.com' },
          }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: true,
            data: {
              emailAddress: 'custom@blinkmail.org',
              accessToken: 'tok_multi_1234567890',
              createdAt: new Date().toISOString(),
              expiresAt: new Date(Date.now() + 86400_000).toISOString(),
              status: 'active',
            },
          }),
          { status: 201 }
        )
      );

    await inboxStore.loadDomains();
    expect(get(inboxStore).domains).toEqual(['sadhugmail.com', 'blinkmail.org']);

    inboxStore.setSelectedDomain('blinkmail.org');
    await inboxStore.generateNewInbox('custom', false);
    expect(get(inboxStore).inbox?.emailAddress).toBe('custom@blinkmail.org');
  });
});

describe('extractOtp', () => {
  it('detects OTP codes from subject, text, or HTML with verification context', () => {
    expect(extractOtp({ subject: 'Your verification code is 482910' })).toBe('482910');
    expect(extractOtp({ textBody: 'Use OTP: 123-456 to sign in.' })).toBe('123456');
    expect(extractOtp({ htmlBody: '<p>739104 is your <strong>security code</strong>.</p>' })).toBe('739104');
  });

  it('ignores numbers without verification context or inside URLs', () => {
    expect(extractOtp({ textBody: 'Order total is $1299 in 2026. Visit https://example.com/otp/998877' })).toBeNull();
  });

  it('extracts and highlights verification links while stripping tracking params and ignoring unsubscribe links', () => {
    const htmlBody = `
      <p><a href="https://app.example.com/verify?token=abc&utm_source=mail&fbclid=xyz&mc_eid=123">Verify Email</a></p>
      <p><a href="https://app.example.com/unsubscribe">Unsubscribe</a></p>
    `;
    const links = extractVerificationLinks({ htmlBody });
    expect(links).toHaveLength(1);
    expect(links[0]).toEqual({
      url: 'https://app.example.com/verify?token=abc',
      label: 'Verify Email',
      host: 'app.example.com',
    });

    const sanitized = sanitizeEmailHtml(htmlBody);
    expect(sanitized.html).toContain('class="blink-verify-link"');

    const blockedDoc = buildSandboxedSrcDoc(sanitized.html, false);
    expect(blockedDoc).toContain("img-src data:");
    expect(blockedDoc).toContain("font-src 'none'");

    const allowedDoc = buildSandboxedSrcDoc(sanitized.html, true);
    expect(allowedDoc).toContain('img-src https: http: data:');
  });
});
