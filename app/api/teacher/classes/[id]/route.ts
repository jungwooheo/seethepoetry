import { getTeacherSessionFromCookies } from '@/app/lib/server/auth';
import {
  deleteTeacherClass,
  getTeacherClassDetail,
  updateTeacherClass,
} from '@/app/lib/server/dal';
import { AppError, toErrorResponse } from '@/app/lib/server/errors';

export async function GET(
  _request: Request,
  ctx: RouteContext<'/api/teacher/classes/[id]'>
) {
  try {
    const teacher = await getTeacherSessionFromCookies();
    const { id } = await ctx.params;
    const detail = await getTeacherClassDetail(teacher.sub, id);
    return Response.json({ ok: true, ...detail });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function PATCH(
  request: Request,
  ctx: RouteContext<'/api/teacher/classes/[id]'>
) {
  try {
    const teacher = await getTeacherSessionFromCookies();
    const { id } = await ctx.params;
    const body = (await request.json().catch(() => null)) as {
      status?: 'active' | 'ended';
      allowResponseEdit?: boolean;
      retentionDays?: number;
    } | null;

    if (!body) {
      throw new AppError('VALIDATION_ERROR', '수정할 수업 설정을 입력해 주세요.', 400);
    }
    const updated = await updateTeacherClass(teacher.sub, id, body);
    return Response.json({ ok: true, lesson: updated });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function DELETE(
  _request: Request,
  ctx: RouteContext<'/api/teacher/classes/[id]'>
) {
  try {
    const teacher = await getTeacherSessionFromCookies();
    const { id } = await ctx.params;
    const result = await deleteTeacherClass(teacher.sub, id);
    return Response.json({ ok: true, ...result });
  } catch (err) {
    return toErrorResponse(err);
  }
}
