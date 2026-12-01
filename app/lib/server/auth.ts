import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { cookies } from 'next/headers';
import { AppError } from './errors';

export const TEACHER_COOKIE_NAME = 'seethepoetry_teacher_session';
export const STUDENT_COOKIE_NAME = 'seethepoetry_student_session';

const TEACHER_TTL_MS = 1000 * 60 * 60 * 12; // 12시간
const STUDENT_TTL_MS = 1000 * 60 * 60 * 6;  // 6시간

export interface TeacherTokenPayload {
  sub: string;
  email: string;
  name: string;
  role: 'teacher';
  iat: number;
  exp: number;
}

export interface StudentTokenPayload {
  sub: string;
  classId: string;
  nickname: string;
  role: 'student';
  jti: string;
  iat: number;
  exp: number;
}

let cachedSecret: string | null = null;

/**
 * 서버 전용 세션 서명 키 조회.
 * 절대로 NEXT_PUBLIC_* 환경 변수를 사용하지 않으며 클라이언트 번들로 전달되지 않습니다.
 */
function getSessionSecret(): string {
  if (cachedSecret) return cachedSecret;
  if (process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16) {
    cachedSecret = process.env.SESSION_SECRET;
    return cachedSecret;
  }

  const dataDir = path.join(process.cwd(), '.data');
  const secretPath = path.join(dataDir, '.session_secret');
  try {
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }
    if (fs.existsSync(secretPath)) {
      cachedSecret = fs.readFileSync(secretPath, 'utf8').trim();
      if (cachedSecret.length >= 32) return cachedSecret;
    }
    const generated = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(secretPath, generated, { mode: 0o600 });
    cachedSecret = generated;
    return cachedSecret;
  } catch {
    cachedSecret = crypto.randomBytes(32).toString('hex');
    return cachedSecret;
  }
}

export function hashPassword(password: string, existingSalt?: string): string {
  const salt = existingSalt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(derived, expectedBuf);
}

export function hashSessionToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

function signPayload(payload: object): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySignedToken<T extends { exp: number }>(
  token: string | undefined | null
): { status: 'valid'; payload: T } | { status: 'missing' | 'expired' | 'invalid' } {
  if (!token) return { status: 'missing' };
  const parts = token.split('.');
  if (parts.length !== 2) return { status: 'invalid' };
  const [encoded, providedSig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url');

  const a = Buffer.from(providedSig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { status: 'invalid' };
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as T;
    if (typeof parsed.exp !== 'number' || Date.now() > parsed.exp) {
      return { status: 'expired' };
    }
    return { status: 'valid', payload: parsed };
  } catch {
    return { status: 'invalid' };
  }
}

export function createTeacherSessionToken(teacher: {
  id: string;
  email: string;
  name: string;
}): string {
  const now = Date.now();
  const payload: TeacherTokenPayload = {
    sub: teacher.id,
    email: teacher.email,
    name: teacher.name,
    role: 'teacher',
    iat: now,
    exp: now + TEACHER_TTL_MS,
  };
  return signPayload(payload);
}

export function createStudentSessionToken(input: {
  studentId: string;
  classId: string;
  nickname: string;
  ttlMs?: number;
}): { token: string; tokenHash: string; expiresAtIso: string } {
  const now = Date.now();
  const exp = now + (input.ttlMs ?? STUDENT_TTL_MS);
  const payload: StudentTokenPayload = {
    sub: input.studentId,
    classId: input.classId,
    nickname: input.nickname,
    role: 'student',
    jti: crypto.randomUUID(),
    iat: now,
    exp,
  };
  const token = signPayload(payload);
  return {
    token,
    tokenHash: hashSessionToken(token),
    expiresAtIso: new Date(exp).toISOString(),
  };
}

export async function getTeacherSessionFromCookies(): Promise<TeacherTokenPayload> {
  const store = await cookies();
  const raw = store.get(TEACHER_COOKIE_NAME)?.value;
  const res = verifySignedToken<TeacherTokenPayload>(raw);
  if (res.status !== 'valid') {
    if (res.status === 'missing') {
      throw new AppError('UNAUTHORIZED', '교사 로그인이 필요합니다.', 401);
    }
    if (res.status === 'expired') {
      throw new AppError('SESSION_EXPIRED', '교사 로그인 세션이 만료되었습니다. 다시 로그인해 주세요.', 401);
    }
    throw new AppError('FORBIDDEN', '교사 권한이 없습니다.', 403);
  }
  if (res.payload.role !== 'teacher') {
    throw new AppError('FORBIDDEN', '교사 권한이 없습니다.', 403);
  }
  return res.payload;
}

export async function getStudentSessionFromCookies(): Promise<{
  rawToken: string;
  payload: StudentTokenPayload;
}> {
  const store = await cookies();
  const raw = store.get(STUDENT_COOKIE_NAME)?.value;
  const res = verifySignedToken<StudentTokenPayload>(raw);
  if (res.status !== 'valid') {
    if (res.status === 'missing') {
      throw new AppError('SESSION_MISSING', '수업 입장 세션이 없습니다. 참여 코드를 입력해 입장해 주세요.', 401);
    }
    if (res.status === 'expired') {
      throw new AppError('SESSION_EXPIRED', '수업 참여 세션이 만료되었습니다. 참여 코드로 다시 입장해 주세요.', 401);
    }
    throw new AppError('FORBIDDEN', '유효하지 않은 학생 세션입니다.', 403);
  }
  if (res.payload.role !== 'student') {
    throw new AppError('FORBIDDEN', '유효하지 않은 학생 세션입니다.', 403);
  }
  return { rawToken: raw!, payload: res.payload };
}

export function buildCookieOptions(maxAgeSeconds: number, isHttps = false) {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: isHttps || process.env.FORCE_SECURE_COOKIES === 'true',
    path: '/',
    maxAge: maxAgeSeconds,
  };
}
