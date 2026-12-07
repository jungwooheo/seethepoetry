import { getStudentSessionFromCookies } from '@/app/lib/server/auth';
import { getStudentClassView } from '@/app/lib/server/dal';
import { toErrorResponse } from '@/app/lib/server/errors';

export async function GET(
  _request: Request,
  ctx: RouteContext<'/api/student/classes/[id]'>
) {
  try {
    const { rawToken, payload } = await getStudentSessionFromCookies();
    const { id } = await ctx.params;
    const data = await getStudentClassView(payload, rawToken, id);
    return Response.json({ ok: true, ...data });
  } catch (err) {
    return toErrorResponse(err);
  }
}
