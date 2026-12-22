import { GoogleGenAI } from '@google/genai';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const currentDir = path.dirname(fileURLToPath(import.meta.url));

interface FirebaseAppletConfig {
  apiKey?: string;
  projectId?: string;
  firestoreDatabaseId?: string;
}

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

export interface ChatTurnInput {
  role: 'user' | 'assistant';
  content: string;
}

export interface PreparedAiRequest {
  conversationPrompt: string;
  systemInstruction: string;
  wantsStream: boolean;
  apiKey: string;
}

export interface HttpLikeRequest {
  method?: string;
  body?: unknown;
  headers?: Record<string, string | string[] | undefined>;
  ip?: string;
  on?: (event: string, listener: () => void) => unknown;
}

export interface HttpLikeResponse {
  headersSent?: boolean;
  writableEnded?: boolean;
  status: (code: number) => HttpLikeResponse;
  json: (payload: Record<string, unknown>) => unknown;
  setHeader: (name: string, value: string) => unknown;
  write: (chunk: string) => unknown;
  end: () => unknown;
  flushHeaders?: () => unknown;
  on?: (event: string, listener: () => void) => unknown;
}

const aiHelperAttempts = new Map<string, { count: number; windowStart: number }>();
const AI_HELPER_WINDOW_MS = 2 * 60 * 1000;
const AI_HELPER_MAX_REQUESTS = 30;
let cachedAiClient: GoogleGenAI | null = null;
let cachedAiKey = '';

let academyLiveCache: { text: string; fetchedAt: number } | null = null;
const ACADEMY_CACHE_TTL_MS = 2 * 60 * 1000;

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

function getFirebaseAppletConfig(): FirebaseAppletConfig {
  const candidates = [
    path.resolve(process.cwd(), 'firebase-applet-config.json'),
    path.resolve(currentDir, '../../firebase-applet-config.json'),
  ];
  for (const filePath of candidates) {
    try {
      if (fs.existsSync(filePath)) {
        const raw = fs.readFileSync(filePath, 'utf8');
        return JSON.parse(raw) as FirebaseAppletConfig;
      }
    } catch {
      // Try next candidate
    }
  }
  return {};
}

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

function getIpFromRequest(req: HttpLikeRequest): string {
  const fwd = req.headers?.['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.length > 0) {
    return fwd.split(',')[0].trim();
  }
  if (Array.isArray(fwd) && fwd.length > 0) {
    return String(fwd[0]).split(',')[0].trim();
  }
  return req.ip || 'unknown';
}

function checkRateLimit(ip: string): { allowed: boolean; retryAfterSec: number } {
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
      message: 'এআই ব্যবহারের সাময়িক সীমা শেষ হয়েছে। কিছুক্ষণ পরে আবার চেষ্টা করুন।',
    };
  }

  return {
    code: 'AI_UPSTREAM_ERROR',
    message: 'এই মুহূর্তে উত্তর তৈরি করা যায়নি। একটু পরে আবার চেষ্টা করুন।',
  };
}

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
      const target = fsStr(n, 'targetType') === 'batch' ? fsStr(n, 'targetBatchId') : 'All';
      if (title) {
        lines.push(
          `- [${priority === 'important' ? 'IMPORTANT' : 'Notice'} | ${target}] ${title}: ${content}`
        );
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
        `- ${batchId} | ${subject} | ${classDate} ${startTime}-${endTime} | Teacher: ${teacher}${
          instructions ? ` | Note: ${instructions}` : ''
        }`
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

function parseRequestBody(rawBody: unknown): Record<string, unknown> {
  if (!rawBody) return {};
  if (typeof rawBody === 'string') {
    try {
      const parsed = JSON.parse(rawBody) as unknown;
      return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
    } catch {
      return {};
    }
  }
  return typeof rawBody === 'object' ? (rawBody as Record<string, unknown>) : {};
}

export async function handleAiAssistantHttp(
  req: HttpLikeRequest,
  res: HttpLikeResponse
): Promise<void> {
  if (req.method && req.method.toUpperCase() !== 'POST') {
    res.setHeader('Allow', 'POST');
    res.status(405).json({
      ok: false,
      code: 'METHOD_NOT_ALLOWED',
      message: 'শুধুমাত্র POST রিকোয়েস্ট সমর্থিত।',
    });
    return;
  }

  const ip = getIpFromRequest(req);
  const rate = checkRateLimit(ip);
  if (!rate.allowed) {
    res.status(429).json({
      ok: false,
      code: 'RATE_LIMITED',
      message: `অনেক দ্রুত প্রশ্ন করা হচ্ছে। অনুগ্রহ করে ${rate.retryAfterSec} সেকেন্ড পর আবার চেষ্টা করুন।`,
    });
    return;
  }

  const body = parseRequestBody(req.body);
  const wantsStream = body.stream !== false;
  const rawSubject = typeof body.subject === 'string' ? body.subject.trim().toLowerCase() : 'all';
  const subjectKey = Object.prototype.hasOwnProperty.call(AI_SUBJECT_LABELS, rawSubject)
    ? rawSubject
    : 'all';

  if (!Array.isArray(body.messages) || body.messages.length === 0) {
    res.status(400).json({
      ok: false,
      code: 'INVALID_REQUEST',
      message: 'অনুগ্রহ করে একটি প্রশ্ন লিখুন।',
    });
    return;
  }

  const sanitizedMessages: ChatTurnInput[] = [];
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
      message: 'এআই সহায়ক চালু করতে Settings > Secrets এ GEMINI_API_KEY যোগ করুন।',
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

  const isQuotaError = (err: unknown): boolean => {
    const status =
      typeof err === 'object' && err !== null && 'status' in err
        ? Number((err as { status?: unknown }).status)
        : typeof err === 'object' && err !== null && 'statusCode' in err
        ? Number((err as { statusCode?: unknown }).statusCode)
        : 0;
    const rawMsg =
      err instanceof Error ? err.message : typeof err === 'string' ? err : '';
    const upper = rawMsg.toUpperCase();
    return (
      status === 429 ||
      upper.includes('RESOURCE_EXHAUSTED') ||
      upper.includes('RATE LIMIT') ||
      upper.includes('TOO_MANY_REQUESTS')
    );
  };

  if (!wantsStream) {
    try {
      let interaction;
      try {
        interaction = await ai.interactions.create({
          model: 'gemini-3.5-flash-lite',
          input: conversationPrompt,
          system_instruction: systemInstruction,
          generation_config: { thinking_level: 'minimal' },
          store: false,
        });
      } catch (primaryErr) {
        if (!isQuotaError(primaryErr)) throw primaryErr;
        interaction = await ai.interactions.create({
          model: 'gemini-helium',
          input: conversationPrompt,
          system_instruction: systemInstruction,
          generation_config: { thinking_level: 'minimal' },
          store: false,
        });
      }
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
  res.on?.('close', () => {
    if (!res.writableEnded) {
      clientClosed = true;
    }
  });

  const sendSse = (payload: Record<string, unknown>) => {
    if (clientClosed || res.writableEnded) return;
    res.write(`data: ${JSON.stringify(payload)}\n\n`);
  };

  try {
    let eventStream;
    try {
      eventStream = await ai.interactions.create({
        model: 'gemini-3.5-flash-lite',
        input: conversationPrompt,
        system_instruction: systemInstruction,
        generation_config: { thinking_level: 'minimal' },
        stream: true,
        store: false,
      });
    } catch (primaryErr) {
      if (!isQuotaError(primaryErr)) throw primaryErr;
      eventStream = await ai.interactions.create({
        model: 'gemini-helium',
        input: conversationPrompt,
        system_instruction: systemInstruction,
        generation_config: { thinking_level: 'minimal' },
        stream: true,
        store: false,
      });
    }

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
}
