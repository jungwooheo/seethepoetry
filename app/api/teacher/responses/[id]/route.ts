import { getTeacherSessionFromCookies } from '@/app/lib/server/auth';
import { deleteTeacherResponse, toggleResponsePin } from '@/app/lib/server/dal';
import { AppError, toErrorResponse } from '@/app/lib/server/errors';

export async function PATCH(
  request: Request,
  ctx: RouteContext<'/api/teacher/responses/[id]'>
) {
  try {
    const teacher = await getTeacherSessionFromCookies();
    const { id } = await ctx.params;
    const body = (await request.json().catch(() => null)) as { isPinned?: boolean } | null;
    if (!body || typeof body.isPinned !== 'boolean') {
      throw new AppError('VALIDATION_ERROR', '고정 상태 값이 올바르지 않습니다.', 400);
    }
    const updated = await toggleResponsePin(teacher.sub, id, body.isPinned);
    return Response.json({ ok: true, response: updated });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function DELETE(
  _request: Request,
  ctx: RouteContext<'/api/teacher/responses/[id]'>
) {
  try {
    const teacher = await getTeacherSessionFromCookies();
    const { id } = await ctx.params;
    const result = await deleteTeacherResponse(teacher.sub, id);
    return Response.json({ ok: true, ...result });
  } catch (err) {
    return toErrorResponse(err);
  }
}
