import 'dotenv/config';
import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const CLAIM_FILE = path.resolve(__dirname, '.admin-claim.json');
const CONFIG_FILE = path.resolve(__dirname, 'firebase-applet-config.json');

interface ClaimRecord {
  username: string;
  salt: string;
  hash: string;
  createdAt: string;
}

interface FirebaseAppletConfig {
  apiKey?: string;
  projectId?: string;
  firestoreDatabaseId?: string;
}

function getFirebaseAppletConfig(): FirebaseAppletConfig {
  try {
    if (fs.existsSync(CONFIG_FILE)) {
      const raw = fs.readFileSync(CONFIG_FILE, 'utf8');
      return JSON.parse(raw) as FirebaseAppletConfig;
    }
  } catch {
    // Ignore parse failures
  }
  return {};
}

function getFirebaseApiKey(): string {
  return getFirebaseAppletConfig().apiKey || '';
}

function getConfiguredUsername(): string | null {
  const envUser = process.env.ADMIN_USERNAME?.trim();
  return envUser && envUser.length > 0 ? envUser : null;
}

function usernameToAdminEmail(username: string): string {
  const trimmed = username.trim().toLowerCase();
  if (trimmed.includes('@')) return trimmed;
  const slug = trimmed.replace(/[^a-z0-9._-]/g, '') || 'admin';
  return `${slug}@admin.maayerdoya.academy`;
}

function readClaimRecord(): ClaimRecord | null {
  try {
    if (!fs.existsSync(CLAIM_FILE)) return null;
    const raw = fs.readFileSync(CLAIM_FILE, 'utf8');
    const parsed = JSON.parse(raw) as ClaimRecord;
    if (parsed.username && parsed.salt && parsed.hash) {
      return parsed;
    }
  } catch {
    return null;
  }
  return null;
}

function timingSafeStringEqual(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function verifyPasswordHash(password: string, record: ClaimRecord): boolean {
  const derived = crypto.scryptSync(password, record.salt, 64);
  const expected = Buffer.from(record.hash, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

async function ensureFirebaseAuthAccount(
  email: string,
  password: string
): Promise<{ emailAuthEnabled: boolean; errorCode?: string }> {
  const apiKey = getFirebaseApiKey();
  if (!apiKey) {
    return { emailAuthEnabled: false, errorCode: 'MISSING_CONFIG' };
  }

  try {
    const signUpRes = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, returnSecureToken: true }),
      }
    );
    const data = (await signUpRes.json()) as { error?: { message?: string } };
    if (signUpRes.ok) {
      return { emailAuthEnabled: true };
    }
    const msg = data.error?.message || '';
    if (msg.includes('EMAIL_EXISTS')) {
      return { emailAuthEnabled: true };
    }
    if (msg.includes('OPERATION_NOT_ALLOWED') || msg.includes('CONFIGURATION_NOT_FOUND')) {
      return { emailAuthEnabled: false, errorCode: 'EMAIL_AUTH_DISABLED' };
    }
    return { emailAuthEnabled: false, errorCode: msg || 'AUTH_ERROR' };
  } catch {
    return { emailAuthEnabled: false, errorCode: 'NETWORK_ERROR' };
  }
}

const STUDENT_SESSION_COOKIE = 'mda_student_session';
const STUDENT_SESSION_TTL_SEC = 60 * 60 * 24 * 7; // 7 days
const SESSION_SECRET_FILE = path.resolve(__dirname, '.session-secret');
function loadOrCreateSessionSecret(): string {
  const fromEnv = process.env.SESSION_SECRET?.trim();
  if (fromEnv) return fromEnv;
  try {
    if (fs.existsSync(SESSION_SECRET_FILE)) {
      const saved = fs.readFileSync(SESSION_SECRET_FILE, 'utf8').trim();
      if (saved.length >= 32) return saved;
    }
    const generated = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(SESSION_SECRET_FILE, generated, { mode: 0o600 });
    return generated;
  } catch {
    return crypto.randomBytes(32).toString('hex');
  }
}
const SESSION_SIGNING_SECRET = loadOrCreateSessionSecret();

interface RateLimitEntry {
  failures: number;
  windowStart: number;
}
const loginAttempts = new Map<string, RateLimitEntry>();
const RATE_WINDOW_MS = 5 * 60 * 1000;
const MAX_FAILED_ATTEMPTS = 8;

function getClientIp(req: express.Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.length > 0) {
    return fwd.split(',')[0].trim();
  }
  return req.ip || 'unknown';
}

function getRateKey(req: express.Request, studentId: string): string {
  return `${getClientIp(req)}::${studentId.trim().toUpperCase()}`;
}

function checkRateLimit(key: string): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const entry = loginAttempts.get(key);
  if (!entry) return { allowed: true, retryAfterSec: 0 };
  if (now - entry.windowStart > RATE_WINDOW_MS) {
    loginAttempts.delete(key);
    return { allowed: true, retryAfterSec: 0 };
  }
  if (entry.failures >= MAX_FAILED_ATTEMPTS) {
    const retryAfterSec = Math.max(1, Math.ceil((RATE_WINDOW_MS - (now - entry.windowStart)) / 1000));
    return { allowed: false, retryAfterSec };
  }
  return { allowed: true, retryAfterSec: 0 };
}

function signStudentSessionToken(portalKey: string): string {
  const exp = Math.floor(Date.now() / 1000) + STUDENT_SESSION_TTL_SEC;
  const payload = Buffer.from(JSON.stringify({ portalKey, exp }), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SIGNING_SECRET)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

function verifyStudentSessionToken(token: string): string | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SIGNING_SECRET)
    .update(payload)
    .digest('base64url');
  if (!timingSafeStringEqual(sig, expectedSig)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      portalKey?: unknown;
      exp?: unknown;
    };
    if (
      typeof parsed.portalKey !== 'string' ||
      !/^[a-f0-9]{64}$/.test(parsed.portalKey) ||
      typeof parsed.exp !== 'number' ||
      parsed.exp < Math.floor(Date.now() / 1000)
    ) {
      return null;
    }
    return parsed.portalKey;
  } catch {
    return null;
  }
}

function signAdminSessionToken(username: string): string {
  const exp = Math.floor(Date.now() / 1000) + STUDENT_SESSION_TTL_SEC;
  const payload = Buffer.from(
    JSON.stringify({ role: 'admin', username, exp }),
    'utf8'
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SIGNING_SECRET)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const eqIdx = part.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = part.slice(0, eqIdx).trim();
    const val = part.slice(eqIdx + 1).trim();
    out[key] = decodeURIComponent(val);
  }
  return out;
}

function isSameOriginOrXhr(req: express.Request): boolean {
  if (req.headers['x-requested-with'] === 'XMLHttpRequest') return true;
  const origin = req.headers.origin;
  const host = (req.headers['x-forwarded-host'] as string | undefined) || req.headers.host;
  if (!origin || !host) return false;
  try {
    const parsed = new URL(origin);
    return parsed.host === host;
  } catch {
    return false;
  }
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.post('/api/auth/student-login-preflight', (req, res) => {
    const body = req.body as { studentId?: unknown };
    const studentId = typeof body.studentId === 'string' ? body.studentId.trim() : '';
    if (!studentId || studentId.length > 32) {
      res.status(400).json({ ok: false, message: 'Valid Student ID is required.' });
      return;
    }
    const check = checkRateLimit(getRateKey(req, studentId));
    if (!check.allowed) {
      res.status(429).json({
        ok: false,
        retryAfterSec: check.retryAfterSec,
        message: `Too many failed login attempts. Try again in ${check.retryAfterSec} seconds.`,
      });
      return;
    }
    res.json({ ok: true });
  });

  app.post('/api/auth/student-login-result', (req, res) => {
    const body = req.body as { studentId?: unknown; success?: unknown };
    const studentId = typeof body.studentId === 'string' ? body.studentId.trim() : '';
    const success = Boolean(body.success);
    if (!studentId || studentId.length > 32) {
      res.status(400).json({ ok: false });
      return;
    }
    const key = getRateKey(req, studentId);
    if (success) {
      loginAttempts.delete(key);
      res.json({ ok: true });
      return;
    }
    const now = Date.now();
    const existing = loginAttempts.get(key);
    if (!existing || now - existing.windowStart > RATE_WINDOW_MS) {
      loginAttempts.set(key, { failures: 1, windowStart: now });
    } else {
      existing.failures += 1;
    }
    res.json({ ok: true });
  });

  app.get('/api/auth/student-session', (req, res) => {
    const cookies = parseCookies(req.headers.cookie);
    const rawToken = cookies[STUDENT_SESSION_COOKIE];
    if (!rawToken) {
      res.json({ authenticated: false });
      return;
    }
    const portalKey = verifyStudentSessionToken(rawToken);
    if (!portalKey) {
      res.json({ authenticated: false });
      return;
    }
    res.json({ authenticated: true, portalKey, token: rawToken });
  });

  app.post('/api/auth/student-session', (req, res) => {
    if (!isSameOriginOrXhr(req)) {
      res.status(403).json({ ok: false, message: 'Forbidden cross-origin request.' });
      return;
    }
    const body = req.body as { portalKey?: unknown };
    const portalKey = typeof body.portalKey === 'string' ? body.portalKey.trim() : '';
    if (!/^[a-f0-9]{64}$/.test(portalKey)) {
      res.status(400).json({ ok: false, message: 'Invalid session key.' });
      return;
    }
    const token = signStudentSessionToken(portalKey);
    res.setHeader(
      'Set-Cookie',
      `${STUDENT_SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; Max-Age=${STUDENT_SESSION_TTL_SEC}; HttpOnly; Secure; SameSite=None; Partitioned`
    );
    res.json({ ok: true, token });
  });

  app.post('/api/auth/student-logout', (req, res) => {
    if (!isSameOriginOrXhr(req)) {
      res.status(403).json({ ok: false });
      return;
    }
    res.setHeader(
      'Set-Cookie',
      `${STUDENT_SESSION_COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=None; Partitioned`
    );
    res.json({ ok: true });
  });

  app.get('/api/auth/admin-status', (_req, res) => {
    const envPassword = process.env.ADMIN_PASSWORD?.trim();
    const envUsername = getConfiguredUsername();
    const claim = readClaimRecord();
    const mode = envPassword ? 'env' : claim ? 'claimed' : 'unclaimed';
    res.json({
      configured: mode !== 'unclaimed',
      mode,
      username: envPassword ? envUsername || 'Rabin' : claim?.username || envUsername || 'Rabin',
    });
  });

  app.post('/api/auth/admin-claim', async (req, res) => {
    const envPassword = process.env.ADMIN_PASSWORD?.trim();
    if (envPassword) {
      res.status(409).json({
        ok: false,
        message: 'Administrator credentials are already configured via environment secrets.',
      });
      return;
    }

    if (readClaimRecord()) {
      res.status(409).json({
        ok: false,
        message: 'Initial administrator account has already been claimed.',
      });
      return;
    }

    const body = req.body as { username?: unknown; password?: unknown };
    const username = typeof body.username === 'string' ? body.username.trim() : '';
    const password = typeof body.password === 'string' ? body.password : '';

    const forcedUser = getConfiguredUsername();
    if (forcedUser && username.toLowerCase() !== forcedUser.toLowerCase()) {
      res.status(400).json({
        ok: false,
        message: `Initial administrator username must be "${forcedUser}".`,
      });
      return;
    }

    if (username.length < 2 || username.length > 64 || !/^[a-zA-Z0-9._@-]+$/.test(username)) {
      res.status(400).json({
        ok: false,
        message: 'Username must be 2–64 characters (letters, numbers, dot, underscore, or hyphen).',
      });
      return;
    }

    if (password.length < 6 || password.length > 128) {
      res.status(400).json({
        ok: false,
        message: 'Password must be between 6 and 128 characters.',
      });
      return;
    }

    const savedUsername = forcedUser || username;
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = crypto.scryptSync(password, salt, 64).toString('hex');
    const record: ClaimRecord = {
      username: savedUsername,
      salt,
      hash,
      createdAt: new Date().toISOString(),
    };

    fs.writeFileSync(CLAIM_FILE, JSON.stringify(record, null, 2), { mode: 0o600 });

    const authEmail = usernameToAdminEmail(savedUsername);
    const authResult = await ensureFirebaseAuthAccount(authEmail, password);
    const adminToken = signAdminSessionToken(savedUsername);
    res.json({
      ok: true,
      username: savedUsername,
      authEmail,
      emailAuthEnabled: authResult.emailAuthEnabled,
      errorCode: authResult.errorCode,
      adminToken,
    });
  });

  app.post('/api/auth/admin-login', async (req, res) => {
    const body = req.body as { username?: unknown; password?: unknown };
    const username = typeof body.username === 'string' ? body.username.trim() : '';
    const password = typeof body.password === 'string' ? body.password : '';

    if (!username || !password) {
      res.status(400).json({ ok: false, message: 'Username and password are required.' });
      return;
    }

    const rateKey = `${getClientIp(req)}::ADMIN::${username.toLowerCase()}`;
    const rateCheck = checkRateLimit(rateKey);
    if (!rateCheck.allowed) {
      res.status(429).json({
        ok: false,
        message: `Too many failed admin login attempts. Try again in ${rateCheck.retryAfterSec} seconds.`,
      });
      return;
    }

    const envPassword = process.env.ADMIN_PASSWORD?.trim();
    const envUsername = getConfiguredUsername() || 'Rabin';
    const claim = readClaimRecord();

    if (!envPassword && !claim) {
      res.status(428).json({
        ok: false,
        code: 'ADMIN_UNCLAIMED',
        message: 'Initial administrator username and password have not been set yet.',
      });
      return;
    }

    const expectedUser = envPassword ? envUsername : claim!.username;
    const userMatch =
      username.toLowerCase() === expectedUser.toLowerCase() ||
      usernameToAdminEmail(username) === usernameToAdminEmail(expectedUser);

    let verified = false;
    if (userMatch) {
      verified = envPassword
        ? timingSafeStringEqual(password, envPassword)
        : verifyPasswordHash(password, claim!);
    }

    if (!verified) {
      const now = Date.now();
      const existing = loginAttempts.get(rateKey);
      if (!existing || now - existing.windowStart > RATE_WINDOW_MS) {
        loginAttempts.set(rateKey, { failures: 1, windowStart: now });
      } else {
        existing.failures += 1;
      }
      res.status(401).json({ ok: false, message: 'Invalid administrator username or password.' });
      return;
    }

    loginAttempts.delete(rateKey);
    const authEmail = usernameToAdminEmail(expectedUser);
    const authResult = await ensureFirebaseAuthAccount(authEmail, password);
    const adminToken = signAdminSessionToken(expectedUser);
    res.json({
      ok: true,
      username: expectedUser,
      authEmail,
      emailAuthEnabled: authResult.emailAuthEnabled,
      errorCode: authResult.errorCode,
      adminToken,
    });
  });

  app.get('/api/homework/file/:fileId', async (req, res) => {
    const fileId = String(req.params.fileId || '').trim();
    if (!/^[a-zA-Z0-9_-]{4,128}$/.test(fileId)) {
      res.status(400).json({ ok: false, message: 'Invalid homework file ID.' });
      return;
    }

    const fb = getFirebaseAppletConfig();
    const projectId = fb.projectId?.trim();
    const databaseId = fb.firestoreDatabaseId?.trim() || '(default)';
    const apiKey = fb.apiKey?.trim();
    if (!projectId || !apiKey) {
      res.status(500).json({ ok: false, message: 'Firebase configuration missing on server.' });
      return;
    }

    const baseDocUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      projectId
    )}/databases/${encodeURIComponent(databaseId)}/documents/homeworkFiles/${encodeURIComponent(
      fileId
    )}`;

    const fetchHeaders: Record<string, string> = {};
    if (typeof req.headers.authorization === 'string' && req.headers.authorization.startsWith('Bearer ')) {
      fetchHeaders.Authorization = req.headers.authorization;
    }

    try {
      const metaRes = await fetch(`${baseDocUrl}?key=${encodeURIComponent(apiKey)}`, {
        headers: fetchHeaders,
      });
      if (!metaRes.ok) {
        const status = metaRes.status === 404 ? 404 : metaRes.status === 403 ? 403 : 502;
        res.status(status).json({
          ok: false,
          message:
            status === 403
              ? 'This homework PDF is not published yet.'
              : 'Homework PDF file not found.',
        });
        return;
      }

      const metaJson = (await metaRes.json()) as {
        fields?: {
          fileName?: { stringValue?: string };
          mimeType?: { stringValue?: string };
          chunkCount?: { integerValue?: string | number };
          published?: { booleanValue?: boolean };
        };
      };

      const fields = metaJson.fields || {};
      const chunkCount = Number(fields.chunkCount?.integerValue ?? 0);
      const rawFileName = fields.fileName?.stringValue || 'homework.pdf';
      const safeFileName = rawFileName.replace(/[^a-zA-Z0-9._\-\s]/g, '_').trim() || 'homework.pdf';

      if (!Number.isInteger(chunkCount) || chunkCount < 1 || chunkCount > 32) {
        res.status(422).json({ ok: false, message: 'Corrupted PDF metadata.' });
        return;
      }

      const chunkIndices = Array.from({ length: chunkCount }, (_, i) => i);
      const chunkBuffers = await Promise.all(
        chunkIndices.map(async (idx) => {
          const chunkRes = await fetch(
            `${baseDocUrl}/chunks/chunk_${idx}?key=${encodeURIComponent(apiKey)}`,
            { headers: fetchHeaders }
          );
          if (!chunkRes.ok) {
            throw new Error(`Failed to fetch PDF chunk ${idx} (${chunkRes.status})`);
          }
          const chunkJson = (await chunkRes.json()) as {
            fields?: { data?: { stringValue?: string } };
          };
          const b64 = chunkJson.fields?.data?.stringValue;
          if (!b64) {
            throw new Error(`Missing data in PDF chunk ${idx}`);
          }
          return Buffer.from(b64, 'base64');
        })
      );

      const fullPdfBuffer = Buffer.concat(chunkBuffers);
      const isDownload = req.query.download === '1' || req.query.download === 'true';
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader(
        'Content-Disposition',
        `${isDownload ? 'attachment' : 'inline'}; filename="${safeFileName}"`
      );
      res.setHeader('Content-Length', String(fullPdfBuffer.byteLength));
      res.setHeader('Cache-Control', 'private, max-age=300');
      res.send(fullPdfBuffer);
    } catch (error) {
      console.error('Failed to stream homework PDF:', error);
      res.status(502).json({ ok: false, message: 'Unable to retrieve homework PDF from Firestore.' });
    }
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Maayer Doya Academy server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
