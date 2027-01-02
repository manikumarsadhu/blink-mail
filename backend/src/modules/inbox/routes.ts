import crypto from 'node:crypto';
import { Hono } from 'hono';
import { and, eq, or } from 'drizzle-orm';
import { db } from '../../database/index.js';
import { adminSettings, attachments, customDomains, emails, inboxes } from '../../database/schema.js';
import { env } from '../../config/env.js';
import { requireInboxAuth, type AuthenticatedInbox } from '../../middleware/auth.js';
import {
  constantTimeEqual,
  generateAccessToken,
  generateFlexibleLocalPart,
  generatePublicAccessToken,
  hashAccessToken,
  isValidLocalPart,
} from '../../utils/crypto.js';
import type { StorageProvider } from '../storage/index.js';

async function getReservedLocalParts(): Promise<Set<string>> {
  const reserved = new Set(env.RESERVED_LOCAL_PARTS);
  const row = await db
    .select()
    .from(adminSettings)
    .where(eq(adminSettings.settingKey, 'reserved_local_parts'))
    .limit(1);
  if (row[0]?.settingValue) {
    for (const part of row[0].settingValue.split(',')) {
      const clean = part.trim().toLowerCase();
      if (clean) reserved.add(clean);
    }
  }
  return reserved;
}

async function getInboxLifetimeHours(): Promise<number> {
  const row = await db
    .select()
    .from(adminSettings)
    .where(eq(adminSettings.settingKey, 'inbox_lifetime_hours'))
    .limit(1);
  const parsed = Number(row[0]?.settingValue);
  if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 168) {
    return parsed;
  }
  return env.INBOX_LIFETIME_HOURS;
}

function getSystemDomains(): string[] {
  return Array.from(
    new Set([env.EMAIL_DOMAIN.toLowerCase(), ...env.ALLOWED_DOMAINS].filter(Boolean))
  );
}

async function getAvailableDomains(domainToken?: string): Promise<{
  domains: string[];
  privateDomains: Set<string>;
}> {
  const systemDomains = getSystemDomains();
  const cleanToken = (domainToken ?? '').trim();
  const tokenHash = cleanToken.length >= 16 ? hashAccessToken(cleanToken) : null;

  const customRows = await db
    .select({
      domain: customDomains.domain,
      isPrivate: customDomains.isPrivate,
      ownerTokenHash: customDomains.ownerTokenHash,
    })
    .from(customDomains)
    .where(
      tokenHash
        ? and(
            eq(customDomains.status, 'verified'),
            or(eq(customDomains.isPrivate, false), eq(customDomains.ownerTokenHash, tokenHash))
          )
        : and(eq(customDomains.status, 'verified'), eq(customDomains.isPrivate, false))
    );

  const privateDomains = new Set<string>();
  const customList: string[] = [];
  for (const row of customRows) {
    customList.push(row.domain);
    if (row.isPrivate && tokenHash && constantTimeEqual(row.ownerTokenHash, tokenHash)) {
      privateDomains.add(row.domain);
    }
  }

  return {
    domains: Array.from(new Set([...systemDomains, ...customList])),
    privateDomains,
  };
}

export function createInboxRoutes(storage: StorageProvider) {
  const router = new Hono<{ Variables: { inbox: AuthenticatedInbox } }>();

  router.get('/domains', async (c) => {
    const domainToken = c.req.header('x-domain-token');
    const { domains } = await getAvailableDomains(domainToken);
    return c.json({
      success: true,
      data: {
        domains,
        defaultDomain: domains[0] ?? env.EMAIL_DOMAIN.toLowerCase(),
      },
    });
  });

  router.post('/', async (c) => {
    const reserved = await getReservedLocalParts();
    const lifetimeHours = await getInboxLifetimeHours();
    const domainToken = c.req.header('x-domain-token');
    const { domains: availableDomains, privateDomains } = await getAvailableDomains(domainToken);
    const defaultDomain = availableDomains[0] ?? env.EMAIL_DOMAIN.toLowerCase();

    const body = (await c.req.json().catch(() => null)) as {
      localPart?: unknown;
      isPrivate?: unknown;
      domain?: unknown;
      generator?: {
        style?: unknown;
        length?: unknown;
        prefix?: unknown;
      } | null;
    } | null;
    const requestedLocalPart =
      typeof body?.localPart === 'string' ? body.localPart.trim().toLowerCase() : '';
    const rawStyle = body?.generator?.style;
    const generatorStyle =
      rawStyle === 'readable' || rawStyle === 'prefix' || rawStyle === 'random'
        ? rawStyle
        : 'random';
    const generatorLength =
      typeof body?.generator?.length === 'number' ? body.generator.length : undefined;
    const generatorPrefix =
      typeof body?.generator?.prefix === 'string' ? body.generator.prefix : undefined;
    const requestedDomain =
      typeof body?.domain === 'string'
        ? body.domain.trim().toLowerCase().replace(/^@/, '')
        : '';

    if (requestedDomain && !availableDomains.includes(requestedDomain)) {
      return c.json({ success: false, error: 'Unsupported or unauthorized email domain.' }, 400);
    }
    const domain = requestedDomain || defaultDomain;
    const isPrivateDomain = privateDomains.has(domain);
    const isPrivate = isPrivateDomain ? true : body?.isPrivate === true;

    let emailAddress = '';

    if (requestedLocalPart) {
      if (!isValidLocalPart(requestedLocalPart)) {
        return c.json(
          {
            success: false,
            error:
              'Invalid address name. Use 3–64 lowercase letters, numbers, dots, underscores, or hyphens.',
          },
          400
        );
      }
      if (reserved.has(requestedLocalPart)) {
        return c.json({ success: false, error: 'This address name is reserved.' }, 400);
      }

      const candidate = `${requestedLocalPart}@${domain}`;
      const existing = await db
        .select()
        .from(inboxes)
        .where(eq(inboxes.emailAddress, candidate))
        .limit(1);

      const existingRow = existing[0];
      if (existingRow) {
        if (existingRow.status === 'active' && existingRow.expiresAt.getTime() > Date.now()) {
          if (existingRow.isPrivate || isPrivateDomain) {
            return c.json(
              {
                success: false,
                error: 'This address is protected by a Private Access Token.',
              },
              409
            );
          }
          // Public inbox already exists (e.g. auto-created by incoming mail): return its public session token
          return c.json(
            {
              success: true,
              data: {
                emailAddress: existingRow.emailAddress,
                accessToken: generatePublicAccessToken(existingRow.emailAddress),
                createdAt: existingRow.createdAt.toISOString(),
                expiresAt: existingRow.expiresAt.toISOString(),
                status: existingRow.status,
                isPrivate: false,
              },
              message: 'Public inbox opened',
            },
            200
          );
        }
        // Purge expired/deleted row and its files so the custom name can be reused
        const oldEmails = await db
          .select({ id: emails.id, rawStoragePath: emails.rawStoragePath })
          .from(emails)
          .where(eq(emails.inboxId, existingRow.id));
        for (const em of oldEmails) {
          const atts = await db
            .select({ storagePath: attachments.storagePath })
            .from(attachments)
            .where(eq(attachments.emailId, em.id));
          for (const att of atts) {
            await storage.delete(att.storagePath).catch(() => null);
          }
          await storage.delete(em.rawStoragePath).catch(() => null);
        }
        await db.delete(inboxes).where(eq(inboxes.id, existingRow.id));
      }

      emailAddress = candidate;
    } else {
      for (let attempt = 0; attempt < 10; attempt++) {
        const localPart = generateFlexibleLocalPart({
          style: generatorStyle,
          ...(generatorLength !== undefined ? { length: generatorLength } : {}),
          ...(generatorPrefix !== undefined ? { prefix: generatorPrefix } : {}),
        });
        if (reserved.has(localPart) || !isValidLocalPart(localPart)) continue;

        const candidate = `${localPart}@${domain}`;
        const existing = await db
          .select({ id: inboxes.id })
          .from(inboxes)
          .where(eq(inboxes.emailAddress, candidate))
          .limit(1);

        if (existing.length === 0) {
          emailAddress = candidate;
          break;
        }
      }
    }

    if (!emailAddress) {
      return c.json(
        { success: false, error: 'Unable to allocate unique email address. Please retry.' },
        503
      );
    }

    const now = new Date();
    const expiresAt = new Date(now.getTime() + lifetimeHours * 3600 * 1000);
    const accessToken = isPrivate ? generateAccessToken() : generatePublicAccessToken(emailAddress);
    const accessTokenHash = hashAccessToken(accessToken);

    await db.insert(inboxes).values({
      id: crypto.randomUUID(),
      emailAddress,
      accessTokenHash,
      isPrivate,
      createdAt: now,
      expiresAt,
      status: 'active',
    });

    return c.json(
      {
        success: true,
        data: {
          emailAddress,
          accessToken,
          createdAt: now.toISOString(),
          expiresAt: expiresAt.toISOString(),
          status: 'active',
          isPrivate,
        },
        message: 'Inbox created successfully',
      },
      201
    );
  });

  router.get('/me', requireInboxAuth, (c) => {
    const inbox = c.get('inbox');
    return c.json({
      success: true,
      data: {
        emailAddress: inbox.emailAddress,
        createdAt: inbox.createdAt.toISOString(),
        expiresAt: inbox.expiresAt.toISOString(),
        status: inbox.status,
      },
    });
  });

  router.delete('/me', requireInboxAuth, async (c) => {
    const inbox = c.get('inbox');

    const inboxEmails = await db
      .select({ id: emails.id, rawStoragePath: emails.rawStoragePath })
      .from(emails)
      .where(eq(emails.inboxId, inbox.id));

    for (const em of inboxEmails) {
      const atts = await db
        .select({ storagePath: attachments.storagePath })
        .from(attachments)
        .where(eq(attachments.emailId, em.id));
      for (const att of atts) {
        await storage.delete(att.storagePath).catch(() => null);
      }
      await storage.delete(em.rawStoragePath).catch(() => null);
    }

    await db.delete(inboxes).where(eq(inboxes.id, inbox.id));

    return c.json({
      success: true,
      data: { deleted: true },
      message: 'Inbox deleted successfully',
    });
  });

  return router;
}
