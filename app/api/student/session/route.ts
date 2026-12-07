import { NextResponse } from 'next/server';
import {
  getStudentSessionFromCookies,
  STUDENT_COOKIE_NAME,
} from '@/app/lib/server/auth';
import { verifyStudentAccess } from '@/app/lib/server/dal';
import { toErrorResponse } from '@/app/lib/server/errors';

export async function GET() {
  try {
    const { rawToken, payload } = await getStudentSessionFromCookies();
    await verifyStudentAccess(payload, rawToken, payload.classId);
    return Response.json({
      ok: true,
      session: {
        studentId: payload.sub,
        classId: payload.classId,
        nickname: payload.nickname,
        expiresAt: new Date(payload.exp).toISOString(),
      },
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set(STUDENT_COOKIE_NAME, '', {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });
  return res;
}
