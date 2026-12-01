import { unstable_rethrow } from 'next/navigation';

export type AppErrorCode =
  | 'INVALID_CODE'
  | 'CLASS_ENDED'
  | 'CLASS_EXPIRED'
  | 'DUPLICATE_NICKNAME'
  | 'DUPLICATE_RESPONSE'
  | 'EDIT_DISABLED'
  | 'SESSION_MISSING'
  | 'SESSION_EXPIRED'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'FORBIDDEN_CLASS'
  | 'NOT_FOUND'
  | 'VALIDATION_ERROR'
  | 'SAVE_FAILED'
  | 'NETWORK_ERROR';

export class AppError extends Error {
  public readonly code: AppErrorCode;
  public readonly status: number;

  constructor(code: AppErrorCode, message: string, status = 400) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.status = status;
  }
}

export function toErrorResponse(err: unknown): Response {
  unstable_rethrow(err);
  if (err instanceof AppError) {
    return Response.json(
      { ok: false, code: err.code, message: err.message },
      { status: err.status }
    );
  }
  console.error('[API Internal Error]', err);
  return Response.json(
    {
      ok: false,
      code: 'SAVE_FAILED' as AppErrorCode,
      message: '요청을 처리하는 중 서버 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.',
    },
    { status: 500 }
  );
}
