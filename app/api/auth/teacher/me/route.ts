import { getTeacherSessionFromCookies } from '@/app/lib/server/auth';
import { toErrorResponse } from '@/app/lib/server/errors';

export async function GET() {
  try {
    const teacher = await getTeacherSessionFromCookies();
    return Response.json({
      ok: true,
      teacher: {
        id: teacher.sub,
        email: teacher.email,
        name: teacher.name,
      },
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}
