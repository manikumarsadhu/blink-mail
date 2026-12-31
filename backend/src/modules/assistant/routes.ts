import { Hono } from 'hono';
import { z } from 'zod';
import { env } from '../../config/env.js';

const assistantSchema = z.object({
  message: z.string().trim().min(1, 'Please enter a question').max(500),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        text: z.string().trim().min(1).max(1000),
      })
    )
    .max(8)
    .optional(),
  context: z
    .object({
      route: z.string().max(64).optional(),
      lastError: z.string().max(200).optional(),
      hasInbox: z.boolean().optional(),
      isPrivate: z.boolean().optional(),
    })
    .optional(),
});

interface BuiltinRule {
  keywords: RegExp;
  reply: string;
}

const BUILTIN_RULES: BuiltinRule[] = [
  {
    keywords: /(unauthorized inbox access|domain key|another browser.*domain|custom domain.*token|2-[a-z0-9_-]{10,})/i,
    reply:
      '**Why this happens:** SadhuGmail uses two separate tokens:\n' +
      '1. **Inbox Access Token** (`Unlock with Token` on the main card) — unlocks a single private inbox.\n' +
      '2. **Domain Key** (starts with `2-...`, inside `••• → Custom Domains`) — restores your custom domains in another browser.\n\n' +
      '**How to fix:**\n' +
      '- To use your **custom domain** in another browser: click **`•••` → `Custom Domains`**, paste your Domain Key into **"Paste existing Domain Key to restore..."**, and click **Restore Key**.\n' +
      '- To unlock a **private inbox**: copy the token using **`Copy Token`** (next to `Private Access Token`) on the original browser, then paste it into **`Unlock with Token`** on the new browser.',
  },
  {
    keywords: /(private access token|unlock with token|private mode|open mode|someone else read)/i,
    reply:
      '**Open Mode vs. Private Mode:**\n' +
      '- **Open Mode (default):** Anyone who types the same address name can view the inbox, and it can receive mail before you open it.\n' +
      '- **Private Mode:** Check **`Private Access Token`** before clicking **`Show Emails`**. Your inbox is locked with a hashed secret token so no one else can read it.\n\n' +
      '**Opening a private inbox on another browser:** Click **`Copy Token`** on the original browser, then click **`Unlock with Token`** on the second browser and paste it.',
  },
  {
    keywords: /(custom domain|dns|mx record|txt record|verify dns|verification failed)/i,
    reply:
      '**How to set up a Custom Domain:**\n' +
      '1. Click **`•••` → `Custom Domains`**, enter your domain (e.g. `mail.yourdomain.com`), choose Private or Public, and click **Add Domain**.\n' +
      '2. Add both DNS records shown in the modal at your DNS provider:\n' +
      '   - **TXT** record for domain ownership verification\n' +
      '   - **MX** record pointing to `mx.sadhugmail.com` (priority `10`)\n' +
      '3. Wait a few minutes for DNS propagation, then click **Verify DNS**.\n' +
      '4. If it is a **Private** domain, save your **Domain Key** so you can restore it in other browsers.',
  },
  {
    keywords: /(expire|expiry|24\s*h|24 hours|auto-purge|delete|disappear|gone)/i,
    reply:
      '**Inbox Lifetime & Auto-Purge:**\n' +
      '- Every temporary inbox automatically expires **24 hours** after creation.\n' +
      '- Once expired, the inbox, raw MIME emails, and attachments are permanently wiped from disk.\n' +
      '- You can also delete an inbox immediately anytime via **`•••` → `Delete Inbox`**.',
  },
  {
    keywords: /(tracker|xss|html|safe|security|privacy|attachment|size limit|not receiving|missing email)/i,
    reply:
      '**Privacy, Limits & Delivery:**\n' +
      '- **XSS & Tracker Shield:** Scripts are stripped, HTML renders in a strict sandbox, and tracking pixels are blocked.\n' +
      '- **Limits:** Up to **15 MB** per email, **10 MB** per attachment, and **100 emails** per inbox.\n' +
      '- **Not receiving mail?** Check that the sender used the exact `@domain` shown in your address bar, wait a few seconds for auto-refresh (or click **`•••` → `Refresh Inbox`**), and if using a custom domain, confirm its status is **verified** and MX points to `mx.sadhugmail.com`.',
  },
];

const SYSTEM_PROMPT = `You are the built-in support assistant for SadhuGmail (BlinkMail), a privacy-first disposable temporary email web app.
Be concise, clear, and practical. Use plain language and exact UI labels so users know what to click.

Key SadhuGmail facts:
- Zero registration required; inboxes auto-expire and purge after 24 hours.
- Open Mode (default): receives mail before opening; anyone with the address name can view it.
- Private Mode: check "Private Access Token" before clicking "Show Emails". Generates a secret Inbox Access Token ("Copy Token") that unlocks that single inbox on another browser via "Unlock with Token".
- Custom Domains ("•••" menu -> "Custom Domains"): users can add their own domain, add TXT + MX (mx.sadhugmail.com, priority 10) DNS records, and click "Verify DNS".
- Private Custom Domains issue a "Domain Key" (starts with "2-..."). To restore a custom domain in another browser, use "•••" -> "Custom Domains" -> "Paste existing Domain Key to restore..." -> "Restore Key" (NOT "Unlock with Token").
- Security: HTML is sanitized, scripts stripped, tracking pixels blocked. Limits: 15 MB email, 10 MB attachment, 100 emails/inbox.
- Never invent features that don't exist. If an issue is outside the app (e.g. sender didn't send yet or DNS hasn't propagated), state that clearly.`;

function matchBuiltin(message: string, lastError?: string): string | null {
  const combined = lastError ? `${message}\n${lastError}` : message;
  for (const rule of BUILTIN_RULES) {
    if (rule.keywords.test(combined)) {
      return rule.reply;
    }
  }
  return null;
}

type AssistantContext = z.infer<typeof assistantSchema>['context'];

async function askGemini(
  message: string,
  history: Array<{ role: 'user' | 'assistant'; text: string }> = [],
  context?: AssistantContext
): Promise<string | null> {
  if (!env.GEMINI_API_KEY) return null;

  const contextLines: string[] = [];
  if (context?.route) contextLines.push(`Page: ${context.route}`);
  if (context?.lastError) contextLines.push(`Visible UI error: ${context.lastError}`);
  if (context?.hasInbox !== undefined) contextLines.push(`Has active inbox: ${context.hasInbox}`);
  if (context?.isPrivate !== undefined) contextLines.push(`Inbox is private: ${context.isPrivate}`);

  const contents = [
    ...history.map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.text }],
    })),
    {
      role: 'user',
      parts: [
        {
          text:
            contextLines.length > 0
              ? `[UI Context: ${contextLines.join(', ')}]\n\nUser question: ${message}`
              : message,
        },
      ],
    },
  ];

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    env.GEMINI_MODEL
  )}:generateContent?key=${encodeURIComponent(env.GEMINI_API_KEY)}`;

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
      contents,
      generationConfig: {
        temperature: 0.3,
        maxOutputTokens: 400,
      },
    }),
    signal: AbortSignal.timeout(12_000),
  });

  if (!res.ok) {
    if (env.NODE_ENV !== 'test') {
      console.warn(`Gemini assistant API returned ${res.status}`);
    }
    return null;
  }
  const data = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
  return text || null;
}

export function createAssistantRoutes() {
  const router = new Hono();

  router.post('/', async (c) => {
    const body = await c.req.json().catch(() => null);
    const parsed = assistantSchema.safeParse(body);
    if (!parsed.success) {
      const msg = parsed.error.issues[0]?.message ?? 'Invalid assistant request';
      return c.json({ success: false, error: msg }, 400);
    }

    const { message, history, context } = parsed.data;

    // 1. Instant built-in match for common SadhuGmail questions & errors
    const builtinReply = matchBuiltin(message, context?.lastError);
    if (builtinReply) {
      return c.json({
        success: true,
        data: { reply: builtinReply, source: 'builtin' as const },
      });
    }

    // 2. Gemini API fallback for open-ended questions
    try {
      const aiReply = await askGemini(message, history, context);
      if (aiReply) {
        return c.json({
          success: true,
          data: { reply: aiReply, source: 'ai' as const },
        });
      }
    } catch {
      // Fall through to helpful built-in guidance
    }

    return c.json({
      success: true,
      data: {
        reply:
          'I can help right away with:\n' +
          '- **Private Access Token vs. Domain Key** (`Unauthorized inbox access`)\n' +
          '- **Custom Domains & DNS verification** (TXT / MX setup)\n' +
          '- **24-hour auto-expiry & email limits**\n' +
          '- **Not receiving emails or tracker/XSS protection**\n\n' +
          'Try asking about one of those, or use the **Contact** page if you need direct support.',
        source: 'builtin' as const,
      },
    });
  });

  return router;
}
