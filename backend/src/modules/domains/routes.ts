import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import { Hono } from 'hono';
import { eq } from 'drizzle-orm';
import { env } from '../../config/env.js';
import { db } from '../../database/index.js';
import { customDomains } from '../../database/schema.js';
import { constantTimeEqual, generateAccessToken, hashAccessToken } from '../../utils/crypto.js';

export interface DnsResolver {
  resolveTxt(hostname: string): Promise<string[][]>;
  resolveMx(hostname: string): Promise<Array<{ exchange: string; priority: number }>>;
}

const DOMAIN_REGEX =
  /^(?=.{4,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;

function normalizeDomain(raw: string): string {
  return raw.trim().toLowerCase().replace(/^@/, '').replace(/\.$/, '');
}

function isSystemDomain(domain: string): boolean {
  if (domain === env.EMAIL_DOMAIN.toLowerCase()) return true;
  return env.ALLOWED_DOMAINS.includes(domain);
}

function getDomainToken(c: { req: { header: (name: string) => string | undefined } }): string {
  return (c.req.header('x-domain-token') ?? '').trim();
}

function dnsInstructions(domain: string, verificationToken: string) {
  return {
    domain,
    txt: { type: 'TXT', host: '@', value: `blinkmail-verify=${verificationToken}` },
    mx: { type: 'MX', host: '@', priority: 10, value: env.MX_HOSTNAME.toLowerCase() },
  };
}

export function createDomainRoutes(options?: { dnsResolver?: DnsResolver | undefined }) {
  const resolver: DnsResolver = options?.dnsResolver ?? dns;
  const router = new Hono();

  router.get('/', async (c) => {
    const token = getDomainToken(c);
    if (token.length < 16) {
      return c.json({ success: true, data: { domains: [] } });
    }
    const tokenHash = hashAccessToken(token);
    const rows = await db
      .select({
        domain: customDomains.domain,
        status: customDomains.status,
        isPrivate: customDomains.isPrivate,
        verificationToken: customDomains.verificationToken,
        verifiedAt: customDomains.verifiedAt,
        createdAt: customDomains.createdAt,
      })
      .from(customDomains)
      .where(eq(customDomains.ownerTokenHash, tokenHash));

    return c.json({
      success: true,
      data: {
        domains: rows.map((r) => ({
          domain: r.domain,
          status: r.status,
          isPrivate: r.isPrivate,
          verifiedAt: r.verifiedAt ? r.verifiedAt.toISOString() : null,
          createdAt: r.createdAt.toISOString(),
          dnsRecords: dnsInstructions(r.domain, r.verificationToken),
        })),
      },
    });
  });

  router.post('/', async (c) => {
    const body = (await c.req.json().catch(() => null)) as {
      domain?: unknown;
      isPrivate?: unknown;
    } | null;

    const domain = typeof body?.domain === 'string' ? normalizeDomain(body.domain) : '';
    if (!domain || !DOMAIN_REGEX.test(domain)) {
      return c.json({ success: false, error: 'Invalid domain name.' }, 400);
    }
    if (isSystemDomain(domain)) {
      return c.json({ success: false, error: 'This domain is already built in.' }, 409);
    }

    const isPrivate = body?.isPrivate === false ? false : true;
    const callerToken = getDomainToken(c);
    const hasValidCallerToken = callerToken.length >= 16;

    const existing = await db
      .select()
      .from(customDomains)
      .where(eq(customDomains.domain, domain))
      .limit(1);

    if (existing[0]) {
      const row = existing[0];
      if (
        row.status === 'pending' &&
        hasValidCallerToken &&
        constantTimeEqual(row.ownerTokenHash, hashAccessToken(callerToken))
      ) {
        return c.json({
          success: true,
          data: {
            domain: row.domain,
            status: row.status,
            isPrivate: row.isPrivate,
            dnsRecords: dnsInstructions(row.domain, row.verificationToken),
          },
        });
      }
      return c.json({ success: false, error: 'Domain is already registered.' }, 409);
    }

    const issuedToken = hasValidCallerToken ? null : generateAccessToken();
    const rawToken = issuedToken ?? callerToken;
    const ownerTokenHash = hashAccessToken(rawToken);
    const verificationToken = crypto.randomBytes(16).toString('hex');

    await db.insert(customDomains).values({
      id: crypto.randomUUID(),
      domain,
      ownerTokenHash,
      verificationToken,
      status: 'pending',
      isPrivate,
      verifiedAt: null,
      createdAt: new Date(),
    });

    return c.json(
      {
        success: true,
        data: {
          domain,
          status: 'pending' as const,
          isPrivate,
          ...(issuedToken ? { domainToken: issuedToken } : {}),
          dnsRecords: dnsInstructions(domain, verificationToken),
        },
        message: 'Domain added. Configure DNS records and verify.',
      },
      201
    );
  });

  router.post('/:domain/verify', async (c) => {
    const domain = normalizeDomain(c.req.param('domain'));
    const token = getDomainToken(c);
    if (token.length < 16) {
      return c.json({ success: false, error: 'Missing or invalid domain token.' }, 401);
    }

    const rows = await db
      .select()
      .from(customDomains)
      .where(eq(customDomains.domain, domain))
      .limit(1);
    const row = rows[0];
    if (!row || !constantTimeEqual(row.ownerTokenHash, hashAccessToken(token))) {
      return c.json({ success: false, error: 'Domain not found or unauthorized.' }, 404);
    }

    const expectedTxt = `blinkmail-verify=${row.verificationToken}`;
    let txtMatches = false;
    try {
      const txtRecords = await resolver.resolveTxt(domain);
      txtMatches = txtRecords.some((chunks) => chunks.join('').includes(expectedTxt));
    } catch {
      txtMatches = false;
    }

    if (!txtMatches) {
      return c.json(
        {
          success: false,
          error: `DNS TXT verification failed. Expected "${expectedTxt}" on ${domain}.`,
        },
        400
      );
    }

    const expectedMx = env.MX_HOSTNAME.toLowerCase().replace(/\.$/, '');
    let mxMatches = false;
    try {
      const mxRecords = await resolver.resolveMx(domain);
      mxMatches = mxRecords.some(
        (rec) => rec.exchange.trim().toLowerCase().replace(/\.$/, '') === expectedMx
      );
    } catch {
      mxMatches = false;
    }

    if (!mxMatches) {
      return c.json(
        {
          success: false,
          error: `DNS MX record pointing to "${expectedMx}" not found on ${domain}.`,
        },
        400
      );
    }

    const verifiedAt = new Date();
    await db
      .update(customDomains)
      .set({ status: 'verified', verifiedAt })
      .where(eq(customDomains.id, row.id));

    return c.json({
      success: true,
      data: {
        domain: row.domain,
        status: 'verified' as const,
        isPrivate: row.isPrivate,
        verifiedAt: verifiedAt.toISOString(),
      },
      message: 'Domain verified successfully.',
    });
  });

  router.delete('/:domain', async (c) => {
    const domain = normalizeDomain(c.req.param('domain'));
    const token = getDomainToken(c);
    if (token.length < 16) {
      return c.json({ success: false, error: 'Missing or invalid domain token.' }, 401);
    }

    const rows = await db
      .select()
      .from(customDomains)
      .where(eq(customDomains.domain, domain))
      .limit(1);
    const row = rows[0];
    if (!row || !constantTimeEqual(row.ownerTokenHash, hashAccessToken(token))) {
      return c.json({ success: false, error: 'Domain not found or unauthorized.' }, 404);
    }

    await db.delete(customDomains).where(eq(customDomains.id, row.id));
    return c.json({ success: true, data: { deleted: true } });
  });

  return router;
}
