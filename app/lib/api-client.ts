export type ClientErrorCode =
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

export type ApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; code: ClientErrorCode; message: string; status: number };

export async function apiFetch<T>(
  url: string,
  options?: RequestInit
): Promise<ApiResult<T>> {
  try {
    const res = await fetch(url, {
      ...options,
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        ...(options?.headers || {}),
      },
    });

    const json = (await res.json().catch(() => null)) as
      | (T & { ok?: boolean; code?: ClientErrorCode; message?: string })
      | null;

    if (!res.ok || !json || json.ok === false) {
      return {
        ok: false,
        code: (json?.code as ClientErrorCode) || (res.status === 401 ? 'SESSION_EXPIRED' : 'SAVE_FAILED'),
        message:
          json?.message ||
          (res.status >= 500
            ? '서버에 일시적인 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.'
            : '요청을 처리할 수 없습니다.'),
        status: res.status,
      };
    }

    return { ok: true, data: json as T };
  } catch {
    return {
      ok: false,
      code: 'NETWORK_ERROR',
      message: '네트워크 연결 상태를 확인해 주세요. 인터넷이 불안정하거나 서버에 연결할 수 없습니다.',
      status: 0,
    };
  }
}
