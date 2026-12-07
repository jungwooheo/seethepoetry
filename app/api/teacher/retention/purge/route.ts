import { getTeacherSessionFromCookies } from '@/app/lib/server/auth';
import { purgeExpiredRecords } from '@/app/lib/server/dal';
import { toErrorResponse } from '@/app/lib/server/errors';

export async function POST() {
  try {
    const teacher = await getTeacherSessionFromCookies();
    const result = await purgeExpiredRecords(teacher.sub);
    return Response.json({ ok: true, ...result });
  } catch (err) {
    return toErrorResponse(err);
  }
}
