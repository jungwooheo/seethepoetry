import { getTeacherSessionFromCookies } from '@/app/lib/server/auth';
import { createTeacherClass, listTeacherClasses } from '@/app/lib/server/dal';
import { AppError, toErrorResponse } from '@/app/lib/server/errors';

export async function GET() {
  try {
    const teacher = await getTeacherSessionFromCookies();
    const classes = await listTeacherClasses(teacher.sub);
    return Response.json({ ok: true, teacher: { id: teacher.sub, email: teacher.email, name: teacher.name }, classes });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function POST(request: Request) {
  try {
    const teacher = await getTeacherSessionFromCookies();
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      throw new AppError('VALIDATION_ERROR', '수업 생성 요청 형식이 올바르지 않습니다.', 400);
    }

    const created = await createTeacherClass(teacher.sub, body);
    return Response.json({ ok: true, lesson: created }, { status: 201 });
  } catch (err) {
    return toErrorResponse(err);
  }
}
