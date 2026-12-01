// 클라이언트 측 로컬스토리지 및 세션 상태 동기화 관리 모듈
// 학생의 비회원 입장 세션, 활동별 답변 저장, 중복 제출 방지 및 교사 수정 허용 여부 관리

import { broadcastStudentResponse } from './supabase';

export interface StudentSession {
  nickname: string;
  lessonId: string;
  lessonCode: string;
  joinedAt: string;
}

export interface StoredStudentResponse {
  lessonId: string;
  studentNickname: string;
  activityId: string;
  activityType: string;
  answer: string;
  submittedAt: string;
  isSubmitted: boolean;
  meta?: Record<string, unknown>;
}

const STORAGE_KEY_SESSION = 'seethepoetry_student_session';
const STORAGE_KEY_RESPONSES = 'seethepoetry_student_responses';
const STORAGE_KEY_ALLOW_EDIT = 'seethepoetry_allow_response_edit';

// 학생 세션 관리
export function getStudentSession(): StudentSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY_SESSION);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function setStudentSession(session: StudentSession): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY_SESSION, JSON.stringify(session));
  } catch (e) {
    console.error('Failed to save student session', e);
  }
}

export function clearStudentSession(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(STORAGE_KEY_SESSION);
  } catch {}
}

// 교사의 수정 허용 여부 설정 (기본값: true - 학생 수정 허용, 교사가 비활성화 가능)
export function getAllowResponseEdit(lessonId: string): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const val = localStorage.getItem(`${STORAGE_KEY_ALLOW_EDIT}_${lessonId}`);
    return val !== null ? JSON.parse(val) : true;
  } catch {
    return true;
  }
}

export function setAllowResponseEdit(lessonId: string, allow: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(`${STORAGE_KEY_ALLOW_EDIT}_${lessonId}`, JSON.stringify(allow));
  } catch {}
}

// 학생 응답 목록 관리
export function getSavedResponses(lessonId: string): StoredStudentResponse[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(`${STORAGE_KEY_RESPONSES}_${lessonId}`);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveStudentResponse(resp: StoredStudentResponse): void {
  if (typeof window === 'undefined') return;
  try {
    const current = getSavedResponses(resp.lessonId);
    // 동일 학생, 동일 활동에 대한 응답 업데이트 (중복 제출 방지 및 갱신)
    const filtered = current.filter(
      r => !(r.studentNickname === resp.studentNickname && r.activityId === resp.activityId)
    );
    filtered.push(resp);
    localStorage.setItem(`${STORAGE_KEY_RESPONSES}_${resp.lessonId}`, JSON.stringify(filtered));
    // 실시간 Supabase 및 브라우저 이벤트 브로드캐스트 전송
    broadcastStudentResponse(resp);
  } catch (e) {
    console.error('Failed to save response', e);
  }
}
