import { NextResponse } from 'next/server';
import { TEACHER_COOKIE_NAME } from '@/app/lib/server/auth';

export async function POST() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set(TEACHER_COOKIE_NAME, '', {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });
  return res;
}
