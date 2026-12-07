import { NextResponse } from 'next/server';
import { authenticateTeacher } from '@/app/lib/server/dal';
import {
  buildCookieOptions,
  createTeacherSessionToken,
  TEACHER_COOKIE_NAME,
} from '@/app/lib/server/auth';
import { AppError, toErrorResponse } from '@/app/lib/server/errors';

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => null)) as {
      email?: string;
      password?: string;
    } | null;

    if (!body?.email || !body?.password) {
      throw new AppError('VALIDATION_ERROR', '이메일과 비밀번호를 모두 입력해 주세요.', 400);
    }

    const teacher = await authenticateTeacher(body.email, body.password);
    const token = createTeacherSessionToken(teacher);
    const isHttps =
      request.headers.get('x-forwarded-proto') === 'https' ||
      request.url.startsWith('https://');

    const res = NextResponse.json({
      ok: true,
      teacher,
    });
    res.cookies.set(TEACHER_COOKIE_NAME, token, buildCookieOptions(60 * 60 * 12, isHttps));
    return res;
  } catch (err) {
    return toErrorResponse(err);
  }
}
