import 'dotenv/config';
import { GoogleGenAI } from '@google/genai';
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
const SESSION_SIGNING_SECRET =
  process.env.SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');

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

  // Floating Student AI Study Helper (server-side Gemini Interactions API — fast streaming + multilingual)
  const aiHelperAttempts = new Map<string, { count: number; windowStart: number }>();
  const AI_HELPER_WINDOW_MS = 2 * 60 * 1000;
  const AI_HELPER_MAX_REQUESTS = 30;
  let cachedAiClient: GoogleGenAI | null = null;
  let cachedAiKey = '';

  function getAiClient(apiKey: string): GoogleGenAI {
    if (!cachedAiClient || cachedAiKey !== apiKey) {
      cachedAiClient = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });
      cachedAiKey = apiKey;
    }
    return cachedAiClient;
  }

  const AI_SUBJECT_LABELS: Record<string, string> = {
    all: 'Any topic — all academic subjects, science, math, literature, history, coding, general knowledge, translation, writing, everyday questions, and everything about Maayer Doya Academy',
    physics: 'Physics (পদার্থবিজ্ঞান)',
    chemistry: 'Chemistry (রসায়ন)',
    biology: 'Biology (জীববিজ্ঞান)',
  };

  const ACADEMY_STATIC_KNOWLEDGE = [
    'OFFICIAL MAAYER DOYA ACADEMY FACTS:',
    '- Name: Maayer Doya Academy (মায়ের দোয়া একাডেমি), an SSC & HSC Science coaching institution.',
    '- Lead Teacher / Instructor: Sir Rabin (রবিন স্যার) — Physics, Chemistry & Science Mentor (SSC & HSC).',
    '- Website Powered By: Safiul Islam and Sir Rabin.',
    '- Official Contact / WhatsApp: +880 1792-587719 (https://wa.me/8801792587719).',
    '- Core Science Divisions: Physics (mechanics, wave optics, electromagnetism, quantum concepts), Chemistry (molecular geometry, bonding, periodic trends, organic mechanisms, stoichiometry), Biology (DNA, cytology, respiration, botany, human physiology), and General Science.',
    '- 16 Official Batches (2028–2035):',
    '  * SSC (8 batches): SSC 2028 (Core & Board Mastery), SSC 2029 (Foundation & Lab Readiness), SSC 2030 (Conceptual Acceleration), SSC 2031 (Analytical Track), SSC 2032, SSC 2033, SSC 2034, SSC 2035.',
    '  * HSC (8 batches): HSC 2028 (Physics, Chemistry & Biology Intensive), HSC 2029 (Engineering & Medical Track), HSC 2030 (Science Research Cohort), HSC 2031 (Quantitative Sciences), HSC 2032, HSC 2033, HSC 2034, HSC 2035.',
    '- Online Admission Process (Home page /#admission):',
    '  1. Submit the 3-field form: Student Name, Phone Number, and Address.',
    '  2. Save the generated Application ID (format: MDA-APP-...). Status starts as Pending.',
    '  3. Admin reviews the request, assigns the official SSC or HSC batch, and provides Student ID credentials for the Student Portal.',
    '- Website Features & Links: Home (/), Notice Board (/notices), Student Login (/student/login — for batch routines, PDF homework downloads, notices & profile), Admin Login (/admin/login — for authorized teachers/admins only).',
    '- Privacy rule: Never reveal private student information, phone lists, passwords, admin credentials, or internal database records.',
  ].join('\n');

  const ACADEMY_QUERY_REGEX =
    /academy|maayer|mayer|doya|rabin|safiul|sir|batch|ssc|hsc|routine|class|time|schedule|notice|announcement|homework|assignment|pdf|admission|apply|form|contact|whatsapp|phone|number|login|portal|student|admin|একাডেমি|মায়ের|দোয়া|রবিন|স্যার|ব্যাচ|রুটিন|ক্লাস|সময়|নোটিশ|হোমওয়ার্ক|বাড়ির|কাজ|ভর্তি|আবেদন|যোগাযোগ|হোয়াটসঅ্যাপ|নম্বর|লগইন|পোর্টাল|ছাত্র|অ্যাডমিন/i;

  type FirestoreFieldValue = {
    stringValue?: string;
    integerValue?: string | number;
    booleanValue?: boolean;
  };

  interface FirestoreQueryRow {
    document?: {
      name?: string;
      fields?: Record<string, FirestoreFieldValue>;
    };
  }

  let academyLiveCache: { text: string; fetchedAt: number } | null = null;
  const ACADEMY_CACHE_TTL_MS = 2 * 60 * 1000;

  async function runPublicFirestoreQuery(
    collectionId: string,
    filterField: string | null,
    filterValue: boolean | null,
    limit: number
  ): Promise<Array<Record<string, FirestoreFieldValue>>> {
    const fb = getFirebaseAppletConfig();
    const projectId = fb.projectId?.trim();
    const databaseId = fb.firestoreDatabaseId?.trim() || '(default)';
    const apiKey = fb.apiKey?.trim();
    if (!projectId || !apiKey) return [];

    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      projectId
    )}/databases/${encodeURIComponent(databaseId)}/documents:runQuery?key=${encodeURIComponent(
      apiKey
    )}`;

    const structuredQuery: Record<string, unknown> = {
      from: [{ collectionId }],
      limit,
    };

    if (filterField && filterValue !== null) {
      structuredQuery.where = {
        fieldFilter: {
          field: { fieldPath: filterField },
          op: 'EQUAL',
          value: { booleanValue: filterValue },
        },
      };
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 2200);
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ structuredQuery }),
        signal: controller.signal,
      });
      if (!response.ok) return [];
      const rows = (await response.json()) as FirestoreQueryRow[];
      return rows
        .map((r) => r.document?.fields)
        .filter((f): f is Record<string, FirestoreFieldValue> => Boolean(f));
    } catch {
      return [];
    } finally {
      clearTimeout(timeoutId);
    }
  }

  function fsStr(fields: Record<string, FirestoreFieldValue>, key: string): string {
    const raw = fields[key]?.stringValue;
    return typeof raw === 'string' ? raw.trim() : '';
  }

  async function getLiveAcademyContext(): Promise<string> {
    const now = Date.now();
    if (academyLiveCache && now - academyLiveCache.fetchedAt < ACADEMY_CACHE_TTL_MS) {
      return academyLiveCache.text;
    }

    const [notices, routines, homework] = await Promise.all([
      runPublicFirestoreQuery('announcements', 'published', true, 10),
      runPublicFirestoreQuery('routines', 'published', true, 24),
      runPublicFirestoreQuery('homework', 'published', true, 12),
    ]);

    const lines: string[] = [];

    if (notices.length > 0) {
      lines.push('LIVE PUBLISHED NOTICES:');
      for (const n of notices) {
        const title = fsStr(n, 'title');
        const content = fsStr(n, 'content').slice(0, 220);
        const priority = fsStr(n, 'priority');
        const target =
          fsStr(n, 'targetType') === 'batch' ? fsStr(n, 'targetBatchId') : 'All';
        if (title) {
          lines.push(`- [${priority === 'important' ? 'IMPORTANT' : 'Notice'} | ${target}] ${title}: ${content}`);
        }
      }
    } else {
      lines.push('LIVE PUBLISHED NOTICES: None published currently.');
    }

    if (routines.length > 0) {
      lines.push('LIVE PUBLISHED CLASS ROUTINES:');
      for (const r of routines) {
        const batchId = fsStr(r, 'batchId');
        const subject = fsStr(r, 'subject');
        const classDate = fsStr(r, 'classDate');
        const startTime = fsStr(r, 'startTime');
        const endTime = fsStr(r, 'endTime');
        const teacher = fsStr(r, 'teacherName');
        const instructions = fsStr(r, 'instructions').slice(0, 140);
        lines.push(
          `- ${batchId} | ${subject} | ${classDate} ${startTime}-${endTime} | Teacher: ${teacher}${instructions ? ` | Note: ${instructions}` : ''}`
        );
      }
    } else {
      lines.push('LIVE PUBLISHED CLASS ROUTINES: None published currently.');
    }

    if (homework.length > 0) {
      lines.push('LIVE PUBLISHED HOMEWORK:');
      for (const h of homework) {
        const batchId = fsStr(h, 'batchId');
        const subject = fsStr(h, 'subject');
        const title = fsStr(h, 'title');
        const deadline = fsStr(h, 'deadline');
        lines.push(`- ${batchId} | ${subject} | ${title} | Deadline: ${deadline}`);
      }
    } else {
      lines.push('LIVE PUBLISHED HOMEWORK: None published currently.');
    }

    const text = lines.join('\n');
    academyLiveCache = { text, fetchedAt: now };
    return text;
  }

  function checkAiHelperRateLimit(ip: string): { allowed: boolean; retryAfterSec: number } {
    const now = Date.now();
    if (aiHelperAttempts.size > 500) {
      for (const [k, v] of aiHelperAttempts.entries()) {
        if (now - v.windowStart > AI_HELPER_WINDOW_MS) {
          aiHelperAttempts.delete(k);
        }
      }
    }
    const existing = aiHelperAttempts.get(ip);
    if (!existing || now - existing.windowStart > AI_HELPER_WINDOW_MS) {
      aiHelperAttempts.set(ip, { count: 1, windowStart: now });
      return { allowed: true, retryAfterSec: 0 };
    }
    if (existing.count >= AI_HELPER_MAX_REQUESTS) {
      const retryAfterSec = Math.max(
        1,
        Math.ceil((AI_HELPER_WINDOW_MS - (now - existing.windowStart)) / 1000)
      );
      return { allowed: false, retryAfterSec };
    }
    existing.count += 1;
    return { allowed: true, retryAfterSec: 0 };
  }

  function classifyGeminiError(err: unknown): { code: string; message: string } {
    const status =
      typeof err === 'object' && err !== null && 'status' in err
        ? Number((err as { status?: unknown }).status)
        : 0;
    const rawMsg =
      err instanceof Error
        ? err.message
        : typeof err === 'string'
        ? err
        : JSON.stringify(err || '');
    const upper = rawMsg.toUpperCase();

    if (
      status === 401 ||
      status === 403 ||
      upper.includes('API_KEY_INVALID') ||
      upper.includes('PERMISSION_DENIED') ||
      upper.includes('API KEY NOT VALID')
    ) {
      return {
        code: 'AI_KEY_INVALID',
        message:
          'GEMINI_API_KEY সঠিক নয় বা অনুমতি পাওয়া যায়নি। Settings > Secrets থেকে কী-টি যাচাই করুন।',
      };
    }

    if (status === 429 || upper.includes('RESOURCE_EXHAUSTED') || upper.includes('QUOTA')) {
      return {
        code: 'AI_QUOTA_EXCEEDED',
        message:
          'এআই ব্যবহারের সাময়িক সীমা শেষ হয়েছে। কিছুক্ষণ পরে আবার চেষ্টা করুন।',
      };
    }

    return {
      code: 'AI_UPSTREAM_ERROR',
      message: 'এই মুহূর্তে উত্তর তৈরি করা যায়নি। একটু পরে আবার চেষ্টা করুন।',
    };
  }

  app.post('/api/ai-assistant', async (req, res) => {
    const ip = getClientIp(req);
    const rate = checkAiHelperRateLimit(ip);
    if (!rate.allowed) {
      res.status(429).json({
        ok: false,
        code: 'RATE_LIMITED',
        message: `অনেক দ্রুত প্রশ্ন করা হচ্ছে। অনুগ্রহ করে ${rate.retryAfterSec} সেকেন্ড পর আবার চেষ্টা করুন।`,
      });
      return;
    }

    const body = req.body as {
      messages?: unknown;
      subject?: unknown;
      stream?: unknown;
    };

    const wantsStream = body?.stream !== false;
    const rawSubject = typeof body?.subject === 'string' ? body.subject.trim().toLowerCase() : 'all';
    const subjectKey = Object.prototype.hasOwnProperty.call(AI_SUBJECT_LABELS, rawSubject)
      ? rawSubject
      : 'all';

    if (!Array.isArray(body?.messages) || body.messages.length === 0) {
      res.status(400).json({
        ok: false,
        code: 'INVALID_REQUEST',
        message: 'অনুগ্রহ করে একটি প্রশ্ন লিখুন।',
      });
      return;
    }

    const sanitizedMessages: Array<{ role: 'user' | 'assistant'; content: string }> = [];
    for (const item of body.messages.slice(-8)) {
      if (!item || typeof item !== 'object') continue;
      const roleRaw = (item as { role?: unknown }).role;
      const contentRaw = (item as { content?: unknown }).content;
      if (roleRaw !== 'user' && roleRaw !== 'assistant') continue;
      if (typeof contentRaw !== 'string') continue;
      const trimmed = contentRaw.trim().slice(0, 1500);
      if (!trimmed) continue;
      sanitizedMessages.push({ role: roleRaw, content: trimmed });
    }

    if (
      sanitizedMessages.length === 0 ||
      sanitizedMessages[sanitizedMessages.length - 1].role !== 'user'
    ) {
      res.status(400).json({
        ok: false,
        code: 'INVALID_REQUEST',
        message: 'অনুগ্রহ করে একটি বৈধ প্রশ্ন লিখুন।',
      });
      return;
    }

    const apiKey = process.env.GEMINI_API_KEY?.trim() || '';
    if (!apiKey || apiKey.startsWith('MY_')) {
      res.status(422).json({
        ok: false,
        code: 'AI_KEY_MISSING',
        message:
          'এআই সহায়ক চালু করতে Settings > Secrets এ GEMINI_API_KEY যোগ করুন।',
      });
      return;
    }

    const conversationPrompt =
      sanitizedMessages.length === 1
        ? sanitizedMessages[0].content
        : sanitizedMessages
            .map((m) => `${m.role === 'user' ? 'Student' : 'Tutor'}: ${m.content}`)
            .join('\n\n') + '\n\nTutor:';

    const latestQuestion = sanitizedMessages[sanitizedMessages.length - 1].content;
    const isAcademyQuery = ACADEMY_QUERY_REGEX.test(latestQuestion);
    const liveAcademyContext = isAcademyQuery ? await getLiveAcademyContext() : '';

    const systemInstruction = [
      'You are the fast, helpful, all-topic AI assistant on the MAAYER DOYA ACADEMY (মায়ের দোয়া একাডেমি) website.',
      subjectKey === 'all'
        ? 'Topic rule: Answer ANY safe question the user asks on ANY subject or topic—science, math, Bangla, English, ICT, coding, history, geography, general knowledge, translation, writing, advice, or everyday curiosity—as well as questions about Maayer Doya Academy. Never refuse a normal non-science question.'
        : `Focus subject: ${AI_SUBJECT_LABELS[subjectKey]}. Still answer clearly if the user asks about any other topic or about Maayer Doya Academy.`,
      'Language rule: You fluently understand and reply in Bengali (বাংলা) and ANY other language in the world (English, Hindi, Arabic, Urdu, Japanese, Spanish, French, Chinese, Banglish/Romanized Bengali, etc.). Always reply naturally in the exact language the user writes in, or immediately switch/translate to any language requested.',
      'Speed & clarity rule: Start directly with the answer—no filler greeting or unnecessary preamble. Keep explanations crisp, accurate, and easy to read in a compact chat window.',
      'Use simple bullet lines with "-" when listing steps or formulas. Avoid heavy markdown tables and NEVER use LaTeX syntax like $...$, \\frac, or \\text—write clean plain formulas instead (e.g. v = s/t, V = IR, m/s, ms⁻¹, H₂O, CO₂).',
      'Academy accuracy rule: When asked about Maayer Doya Academy, rely strictly on the official academy facts below (and live notices/routines/homework when provided). Do not invent fees, addresses, emails, or schedules that are not listed—instead direct the student to WhatsApp +880 1792-587719 or the relevant website page.',
      ACADEMY_STATIC_KNOWLEDGE,
      liveAcademyContext,
    ]
      .filter(Boolean)
      .join('\n\n');

    const ai = getAiClient(apiKey);

    if (!wantsStream) {
      try {
        const interaction = await ai.interactions.create({
          model: 'gemini-helium',
          input: conversationPrompt,
          system_instruction: systemInstruction,
          generation_config: { thinking_level: 'minimal' },
          store: false,
        });
        const reply = interaction.output_text?.trim() || '';
        if (!reply) {
          res.status(422).json({
            ok: false,
            code: 'AI_EMPTY_RESPONSE',
            message: 'কোনো উত্তর পাওয়া যায়নি। প্রশ্নটি একটু ভিন্নভাবে লিখে আবার চেষ্টা করুন।',
          });
          return;
        }
        res.json({ ok: true, reply });
      } catch (error) {
        console.error('AI assistant interaction error:', error);
        const classified = classifyGeminiError(error);
        res.status(422).json({
          ok: false,
          code: classified.code,
          message: classified.message,
        });
      }
      return;
    }

    let clientClosed = false;
    res.on('close', () => {
      if (!res.writableEnded) {
        clientClosed = true;
      }
    });

    const sendSse = (payload: Record<string, unknown>) => {
      if (clientClosed || res.writableEnded) return;
      res.write(`data: ${JSON.stringify(payload)}\n\n`);
    };

    try {
      const eventStream = await ai.interactions.create({
        model: 'gemini-helium',
        input: conversationPrompt,
        system_instruction: systemInstruction,
        generation_config: { thinking_level: 'minimal' },
        stream: true,
        store: false,
      });

      res.status(200);
      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.setHeader('X-Accel-Buffering', 'no');
      res.flushHeaders?.();

      let totalChars = 0;
      for await (const event of eventStream) {
        if (clientClosed) break;
        if (
          event.event_type === 'step.delta' &&
          event.delta &&
          event.delta.type === 'text' &&
          event.delta.text
        ) {
          totalChars += event.delta.text.length;
          sendSse({ type: 'delta', text: event.delta.text });
        }
      }

      if (!clientClosed) {
        if (totalChars === 0) {
          sendSse({
            type: 'error',
            code: 'AI_EMPTY_RESPONSE',
            message: 'কোনো উত্তর পাওয়া যায়নি। প্রশ্নটি একটু ভিন্নভাবে লিখে আবার চেষ্টা করুন।',
          });
        } else {
          sendSse({ type: 'done' });
        }
        res.end();
      }
    } catch (error) {
      console.error('AI assistant stream error:', error);
      const classified = classifyGeminiError(error);
      if (!res.headersSent) {
        res.status(422).json({
          ok: false,
          code: classified.code,
          message: classified.message,
        });
      } else {
        sendSse({
          type: 'error',
          code: classified.code,
          message: classified.message,
        });
        if (!res.writableEnded) {
          res.end();
        }
      }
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
