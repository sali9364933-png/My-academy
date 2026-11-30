import type { BatchId, PredefinedBatch, ProgramType, SubjectName } from '../types';

export const PREDEFINED_BATCHES: readonly PredefinedBatch[] = [
  { id: 'SSC_2028', program: 'SSC', year: 2028, label: 'SSC 2028', description: 'Secondary Science Core & Board Mastery' },
  { id: 'SSC_2029', program: 'SSC', year: 2029, label: 'SSC 2029', description: 'Secondary Science Foundation & Lab Readiness' },
  { id: 'SSC_2030', program: 'SSC', year: 2030, label: 'SSC 2030', description: 'Secondary Science Conceptual Acceleration' },
  { id: 'SSC_2031', program: 'SSC', year: 2031, label: 'SSC 2031', description: 'Secondary Science Analytical Track' },
  { id: 'SSC_2032', program: 'SSC', year: 2032, label: 'SSC 2032', description: 'Secondary Science Academic Cohort' },
  { id: 'SSC_2033', program: 'SSC', year: 2033, label: 'SSC 2033', description: 'Secondary Science Academic Cohort' },
  { id: 'SSC_2034', program: 'SSC', year: 2034, label: 'SSC 2034', description: 'Secondary Science Academic Cohort' },
  { id: 'SSC_2035', program: 'SSC', year: 2035, label: 'SSC 2035', description: 'Secondary Science Academic Cohort' },
  { id: 'HSC_2028', program: 'HSC', year: 2028, label: 'HSC 2028', description: 'Higher Secondary Physics, Chemistry & Biology Intensive' },
  { id: 'HSC_2029', program: 'HSC', year: 2029, label: 'HSC 2029', description: 'Higher Secondary Engineering & Medical Track' },
  { id: 'HSC_2030', program: 'HSC', year: 2030, label: 'HSC 2030', description: 'Higher Secondary Science Research Cohort' },
  { id: 'HSC_2031', program: 'HSC', year: 2031, label: 'HSC 2031', description: 'Higher Secondary Quantitative Sciences' },
  { id: 'HSC_2032', program: 'HSC', year: 2032, label: 'HSC 2032', description: 'Higher Secondary Academic Cohort' },
  { id: 'HSC_2033', program: 'HSC', year: 2033, label: 'HSC 2033', description: 'Higher Secondary Academic Cohort' },
  { id: 'HSC_2034', program: 'HSC', year: 2034, label: 'HSC 2034', description: 'Higher Secondary Academic Cohort' },
  { id: 'HSC_2035', program: 'HSC', year: 2035, label: 'HSC 2035', description: 'Higher Secondary Academic Cohort' },
] as const;

export const PREDEFINED_BATCH_IDS = PREDEFINED_BATCHES.map((b) => b.id);

export const SUBJECT_OPTIONS: readonly SubjectName[] = [
  'Physics',
  'Chemistry',
  'Biology',
  'General Science',
] as const;

export function isValidBatchId(value: string): value is BatchId {
  return (PREDEFINED_BATCH_IDS as string[]).includes(value);
}

export function getBatchById(batchId: string): PredefinedBatch | undefined {
  return PREDEFINED_BATCHES.find((b) => b.id === batchId);
}

export function getBatchLabel(batchId: string): string {
  return getBatchById(batchId)?.label ?? batchId.replace('_', ' ');
}

export function getProgramFromBatch(batchId: BatchId): ProgramType {
  return batchId.startsWith('HSC_') ? 'HSC' : 'SSC';
}

export function generateApplicationId(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 6; i++) {
    suffix += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return `MDA-APP-${suffix}`;
}

export function generateStudentId(batchId: BatchId): string {
  const year = batchId.split('_')[1] || '2028';
  const programCode = batchId.startsWith('HSC_') ? 'H' : 'S';
  const randomDigits = Math.floor(1000 + Math.random() * 9000);
  return `MDA-${programCode}${year}-${randomDigits}`;
}

export function normalizeCustomStudentId(rawInput: string): string {
  let clean = rawInput.trim().toUpperCase().replace(/[\s_]+/g, '-');
  if (!clean) {
    throw new Error('Student ID cannot be empty.');
  }
  if (!clean.startsWith('MDA-')) {
    clean = `MDA-${clean.replace(/^MDA-?/, '')}`;
  }
  clean = clean.replace(/-+/g, '-').replace(/-$/, '');
  if (clean.length < 5 || clean.length > 32) {
    throw new Error('Student ID must be between 5 and 32 characters (including MDA- prefix).');
  }
  if (!/^MDA-[A-Z0-9-]+$/.test(clean)) {
    throw new Error('Student ID can only use letters (A-Z), numbers (0-9), and hyphens (-).');
  }
  return clean;
}

export function studentIdToAuthEmail(studentId: string): string {
  const clean = studentId.trim().toLowerCase().replace(/[^a-z0-9\-]/g, '');
  return `${clean}@student.maayerdoya.academy`;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function generateStudentPassword(): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnpqrstuvwxyz';
  const digits = '23456789';
  const all = upper + lower + digits;
  const pick = (pool: string) => pool.charAt(Math.floor(Math.random() * pool.length));
  const chars = [pick(upper), pick(lower), pick(digits), '@', pick(all), pick(all), pick(all), pick(all)];
  return chars.join('');
}

export function formatReadableError(error: unknown, fallback: string): string {
  if (!(error instanceof Error)) return fallback;
  const raw = error.message?.trim();
  if (!raw) return fallback;
  try {
    const parsed = JSON.parse(raw) as { error?: string; path?: string };
    if (parsed.error) {
      return `${parsed.error}${parsed.path ? ` (${parsed.path})` : ''}`;
    }
  } catch {
    // Plain error message
  }
  return raw;
}

export function generateActivationCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += alphabet.charAt(Math.floor(Math.random() * alphabet.length));
  }
  return code;
}

export async function computeInviteDocumentId(
  studentId: string,
  activationCode: string
): Promise<string> {
  const normalized = `${studentId.trim().toUpperCase()}:${activationCode.trim().toUpperCase()}`;
  const data = new TextEncoder().encode(normalized);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const bytes = Array.from(new Uint8Array(hashBuffer));
  return bytes.map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function computeStudentPortalKey(
  studentId: string,
  password: string
): Promise<string> {
  const normalizedId = studentId.trim().toUpperCase();
  const encoder = new TextEncoder();
  const baseKey = await crypto.subtle.importKey(
    'raw',
    encoder.encode(password),
    { name: 'PBKDF2' },
    false,
    ['deriveBits']
  );
  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: encoder.encode(`MDA-PORTAL-V1:${normalizedId}`),
      iterations: 100000,
      hash: 'SHA-256',
    },
    baseKey,
    256
  );
  const bytes = Array.from(new Uint8Array(derivedBits));
  return bytes.map((b) => b.toString(16).padStart(2, '0')).join('');
}

