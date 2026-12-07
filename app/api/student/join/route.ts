import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import {
  buildCookieOptions,
  STUDENT_COOKIE_NAME,
} from '@/app/lib/server/auth';
import { joinClassByCode, previewClassByCode } from '@/app/lib/server/dal';
import { AppError, toErrorResponse } from '@/app/lib/server/errors';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const code = searchParams.get('code') || '';
    const lesson = await previewClassByCode(code);
    return Response.json({ ok: true, lesson });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => null)) as {
      code?: string;
      nickname?: string;
    } | null;

    if (!body?.code || !body?.nickname) {
      throw new AppError('VALIDATION_ERROR', '참여 코드와 별명을 모두 입력해 주세요.', 400);
    }

    const cookieStore = await cookies();
    const existingToken = cookieStore.get(STUDENT_COOKIE_NAME)?.value;

    const joined = await joinClassByCode({
      code: body.code,
      nickname: body.nickname,
      existingToken,
    });

    const isHttps =
      request.headers.get('x-forwarded-proto') === 'https' ||
      request.url.startsWith('https://');

    const res = NextResponse.json({
      ok: true,
      session: {
        studentId: joined.studentId,
        classId: joined.classId,
        classCode: joined.classCode,
        classTitle: joined.classTitle,
        poemTitle: joined.poemTitle,
        poemAuthor: joined.poemAuthor,
        activityCount: joined.activityCount,
        nickname: joined.nickname,
        expiresAt: joined.expiresAtIso,
      },
    });

    res.cookies.set(
      STUDENT_COOKIE_NAME,
      joined.token,
      buildCookieOptions(60 * 60 * 6, isHttps)
    );
    return res;
  } catch (err) {
    return toErrorResponse(err);
  }
}
