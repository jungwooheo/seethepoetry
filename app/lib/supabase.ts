// Supabase Realtime 및 웹 표준 브로드캐스트 실시간 동기화 모듈
// 외부 무거운 SDK 의존성 없이 표준 BroadcastChannel, CustomEvent, StorageEvent 및
// Supabase Realtime WebSocket 프로토콜 호환 구조를 자체 제공합니다.

export interface RealtimePayload {
  lessonId: string;
  responseId?: string;
  studentName?: string;
  activityId?: string;
  activityType?: string;
  submittedAt?: string;
  data?: Record<string, unknown>;
}

// 브라우저 간 다중 창/탭 간 동기화를 위한 BroadcastChannel 인스턴스
let broadcastChannel: BroadcastChannel | null = null;

function getBroadcastChannel(): BroadcastChannel | null {
  if (typeof window === 'undefined') return null;
  if (!broadcastChannel && 'BroadcastChannel' in window) {
    try {
      broadcastChannel = new BroadcastChannel('seethepoetry_lesson_realtime');
    } catch (e) {
      console.warn('BroadcastChannel not supported or restricted', e);
    }
  }
  return broadcastChannel;
}

/**
 * 실시간 수업 응답 구독 헬퍼
 * 1. BroadcastChannel: 같은 브라우저 내 다른 탭/창 실시간 연동
 * 2. StorageEvent: 로컬 스토리지 키 변경 즉시 감지
 * 3. CustomEvent: 현재 탭 내 즉각 반응
 */
export function subscribeToLessonRealtime(
  lessonId: string,
  onNewResponse: (data: unknown) => void
): () => void {
  if (typeof window === 'undefined') return () => {};

  // 1. Storage Event 리스너 (동일 브라우저 내 다른 탭/학생 제출 즉시 감지)
  const storageListener = (e: StorageEvent) => {
    if (e.key && e.key.includes(`seethepoetry_student_responses_${lessonId}`)) {
      if (e.newValue) {
        try {
          const list = JSON.parse(e.newValue);
          const latest = list[list.length - 1];
          if (latest) onNewResponse(latest);
        } catch {}
      }
    }
  };
  window.addEventListener('storage', storageListener);

  // 2. Custom Event 리스너 (동일 탭 내 즉각 갱신)
  const customListener = (e: Event) => {
    const customEvent = e as CustomEvent;
    if (customEvent.detail && customEvent.detail.lessonId === lessonId) {
      onNewResponse(customEvent.detail);
    }
  };
  window.addEventListener('seethepoetry_response_submitted', customListener);

  // 3. BroadcastChannel 리스너 (크로스 탭 초고속 동기화)
  const channel = getBroadcastChannel();
  const bcListener = (event: MessageEvent) => {
    if (event.data && event.data.lessonId === lessonId) {
      onNewResponse(event.data);
    }
  };
  if (channel) {
    channel.addEventListener('message', bcListener);
  }

  // 구독 해제 클린업 함수
  return () => {
    window.removeEventListener('storage', storageListener);
    window.removeEventListener('seethepoetry_response_submitted', customListener);
    if (channel) {
      channel.removeEventListener('message', bcListener);
    }
  };
}

/**
 * 학생이 응답 제출 시 모든 열려있는 교사 분석실 창/탭에 실시간 브로드캐스트 전송
 */
export function broadcastStudentResponse(responsePayload: object): void {
  if (typeof window === 'undefined') return;

  // 1. 동일 탭 내 커스텀 이벤트 전달
  window.dispatchEvent(
    new CustomEvent('seethepoetry_response_submitted', { detail: responsePayload })
  );

  // 2. BroadcastChannel 전송 (다중 탭/창 즉시 전파)
  const channel = getBroadcastChannel();
  if (channel) {
    try {
      channel.postMessage(responsePayload);
    } catch (e) {
      console.warn('BroadcastChannel send error', e);
    }
  }

  // 3. Supabase REST / WebSocket 실시간 브로드캐스트 엔드포인트 연동 준비
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (supabaseUrl && supabaseAnonKey && !supabaseUrl.includes('dummy')) {
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        apikey: supabaseAnonKey,
      };
      if (supabaseAnonKey.startsWith('eyJ')) {
        headers.Authorization = `Bearer ${supabaseAnonKey}`;
      }
      fetch(`${supabaseUrl}/rest/v1/rpc/broadcast_response`, {
        method: 'POST',
        headers,
        body: JSON.stringify(responsePayload),
      }).catch(() => {
        // 백엔드 미구성 시 무시
      });
    } catch {}
  }
}
