import { getStudentSessionFromCookies } from '@/app/lib/server/auth';
import { submitStudentResponse } from '@/app/lib/server/dal';
import { AppError, toErrorResponse } from '@/app/lib/server/errors';

export async function POST(request: Request) {
  try {
    const { rawToken, payload } = await getStudentSessionFromCookies();
    const body = (await request.json().catch(() => null)) as {
      classId?: string;
      activityId?: string;
      answer?: string;
      meta?: Record<string, unknown>;
      mode?: 'create' | 'update';
    } | null;

    if (!body?.classId || !body?.activityId || typeof body.answer !== 'string') {
      throw new AppError('VALIDATION_ERROR', '수업 정보, 활동, 답변 내용을 모두 입력해 주세요.', 400);
    }

    const saved = await submitStudentResponse(payload, rawToken, {
      classId: body.classId,
      activityId: body.activityId,
      answer: body.answer,
      meta: body.meta,
      mode: body.mode || 'create',
    });

    return Response.json({ ok: true, response: saved }, { status: 201 });
  } catch (err) {
    return toErrorResponse(err);
  }
}
