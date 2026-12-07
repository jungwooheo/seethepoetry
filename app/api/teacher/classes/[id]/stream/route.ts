import { getTeacherSessionFromCookies } from '@/app/lib/server/auth';
import { getTeacherClassDetail } from '@/app/lib/server/dal';
import { toErrorResponse } from '@/app/lib/server/errors';
import { subscribeClassUpdates } from '@/app/lib/server/realtime';

export async function GET(
  request: Request,
  ctx: RouteContext<'/api/teacher/classes/[id]/stream'>
) {
  try {
    const teacher = await getTeacherSessionFromCookies();
    const { id } = await ctx.params;
    // 교사 소유권 검증 (타 교사 수업 실시간 스트림 구독 차단)
    await getTeacherClassDetail(teacher.sub, id);

    const encoder = new TextEncoder();
    let cleanup: (() => void) | null = null;

    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        const send = (eventName: string, data: unknown) => {
          try {
            controller.enqueue(
              encoder.encode(`event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`)
            );
          } catch {}
        };

        send('connected', { classId: id, at: new Date().toISOString() });

        const unsubscribe = subscribeClassUpdates(id, evt => {
          send('update', evt);
        });

        const heartbeat = setInterval(() => {
          try {
            controller.enqueue(encoder.encode(': keepalive\n\n'));
          } catch {}
        }, 20000);

        cleanup = () => {
          clearInterval(heartbeat);
          unsubscribe();
        };

        request.signal.addEventListener('abort', () => {
          cleanup?.();
          try {
            controller.close();
          } catch {}
        });
      },
      cancel() {
        cleanup?.();
      },
    });

    return new Response(stream, {
      headers: {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
      },
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}
