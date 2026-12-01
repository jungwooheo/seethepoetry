'use client';

import { use, Suspense, useState, useEffect, useMemo, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Feather, ArrowLeft, Users, CheckCircle, BarChart3,
  MessageSquare, User, Download, Pin, Eye, EyeOff, Radio,
  Sparkles, Search, Thermometer, Tag, AlertCircle, RefreshCw,
  Trash2, ShieldCheck, Lock, QrCode
} from 'lucide-react';
import type { Poem } from '@/app/lib/poems';
import type { Activity } from '@/app/lib/data';
import { apiFetch } from '@/app/lib/api-client';
import { subscribeToLessonRealtime } from '@/app/lib/supabase';
import { LessonQrModal } from '@/app/components/LessonQrCode';

interface TeacherResponseItem {
  id: string;
  lessonId: string;
  studentId: string;
  studentNickname: string;
  activityId: string;
  activityKey: string;
  activityType: string;
  answer: string;
  meta: Record<string, unknown>;
  isPinned: boolean;
  submittedAt: string;
  updatedAt: string;
  isSubmitted: boolean;
}

interface TeacherStudentItem {
  id: string;
  nickname: string;
  joinedAt: string;
  lastSeenAt: string;
  sessionExpiresAt: string;
}

interface TeacherClassDetailPayload {
  ok: true;
  lesson: {
    id: string;
    title: string;
    code: string;
    status: 'active' | 'ended' | 'draft';
    allowResponseEdit: boolean;
    retentionDays: number;
    expiresAt: string;
    createdAt: string;
    endedAt: string | null;
    poemId: string;
    poem: Poem;
    activities: Activity[];
  };
  students: TeacherStudentItem[];
  responses: TeacherResponseItem[];
}

export default function LessonResultsPage({ params }: PageProps<'/teacher/lesson/[id]/results'>) {
  return (
    <Suspense fallback={
      <div className="min-h-screen bg-[#faf7f2] flex items-center justify-center p-4">
        <div className="text-center space-y-2">
          <div className="w-8 h-8 border-2 border-[#8c6d46] border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm text-[#8c7662]">학급 분석실을 준비하고 있습니다...</p>
        </div>
      </div>
    }>
      <LessonResultsContent params={params as never} />
    </Suspense>
  );
}

function LessonResultsContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ code: string; message: string } | null>(null);
  const [lesson, setLesson] = useState<TeacherClassDetailPayload['lesson'] | null>(null);
  const [students, setStudents] = useState<TeacherStudentItem[]>([]);
  const [allResponses, setAllResponses] = useState<TeacherResponseItem[]>([]);
  const [selectedActivityId, setSelectedActivityId] = useState<string>('');
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [sortBy, setSortBy] = useState<'latest' | 'oldest'>('latest');
  const [selectedStudentForDetail, setSelectedStudentForDetail] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState('');
  const [sseConnected, setSseConnected] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);

  const applyClassDetail = useCallback((data: TeacherClassDetailPayload) => {
    setError(null);
    setLesson(data.lesson);
    setStudents(data.students);
    setAllResponses(data.responses);
    setSelectedActivityId(prev =>
      prev && data.lesson.activities.some(a => a.id === prev)
        ? prev
        : data.lesson.activities[0]?.id || ''
    );
  }, []);

  const fetchClassDetail = useCallback(async () => {
    const res = await apiFetch<TeacherClassDetailPayload>(`/api/teacher/classes/${id}`);
    if (!res.ok) {
      setError({ code: res.code, message: res.message });
      setLoading(false);
      return;
    }
    applyClassDetail(res.data);
    setLoading(false);
  }, [id, applyClassDetail]);

  useEffect(() => {
    let cancelled = false;
    apiFetch<TeacherClassDetailPayload>(`/api/teacher/classes/${id}`).then(res => {
      if (cancelled) return;
      if (!res.ok) {
        setError({ code: res.code, message: res.message });
        setLoading(false);
        return;
      }
      applyClassDetail(res.data);
      setLoading(false);
    });

    const unsubscribeLocal = subscribeToLessonRealtime(id, () => {
      fetchClassDetail();
    });

    // 교차 기기(스마트폰 학생 -> 교사 PC) 실시간 수신용 SSE 스트림
    let es: EventSource | null = null;
    if (typeof EventSource !== 'undefined') {
      es = new EventSource(`/api/teacher/classes/${id}/stream`);
      es.addEventListener('connected', () => {
        if (!cancelled) setSseConnected(true);
      });
      es.addEventListener('update', () => {
        if (!cancelled) fetchClassDetail();
      });
      es.onerror = () => {
        if (!cancelled) setSseConnected(false);
      };
    }

    return () => {
      cancelled = true;
      unsubscribeLocal();
      if (es) es.close();
    };
  }, [id, applyClassDetail, fetchClassDetail]);

  const activeActivity = useMemo(
    () => lesson?.activities.find(a => a.id === selectedActivityId) || lesson?.activities[0],
    [lesson, selectedActivityId]
  );
  const activeType = activeActivity?.type || 'word-detective';

  const currentActivityResponses = useMemo(() => {
    return allResponses.filter(r => r.activityId === selectedActivityId || r.activityType === activeType);
  }, [allResponses, selectedActivityId, activeType]);

  const sortedResponses = useMemo(() => {
    return [...currentActivityResponses].sort((a, b) => {
      const pinA = a.isPinned ? 1 : 0;
      const pinB = b.isPinned ? 1 : 0;
      if (pinA !== pinB) return pinB - pinA;
      if (sortBy === 'latest') return b.updatedAt.localeCompare(a.updatedAt);
      return a.submittedAt.localeCompare(b.submittedAt);
    });
  }, [currentActivityResponses, sortBy]);

  const uniqueSubmitters = useMemo(
    () => new Set(allResponses.map(r => r.studentId)).size,
    [allResponses]
  );
  const totalStudentsCount = Math.max(students.length, uniqueSubmitters);
  const overallCompletionRate =
    totalStudentsCount > 0 ? Math.round((uniqueSubmitters / totalStudentsCount) * 100) : 0;

  const wordDetectiveStats = useMemo(() => {
    const counts: Record<string, number> = {};
    currentActivityResponses.forEach(r => {
      const w = String(r.meta?.selectedWord || '').trim() || '핵심 시어';
      counts[w] = (counts[w] || 0) + 1;
    });
    return Object.entries(counts).sort((a, b) => b[1] - a[1]);
  }, [currentActivityResponses]);

  const emotionStats = useMemo(() => {
    const emotionCounts: Record<string, number> = {};
    const tempCounts: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    currentActivityResponses.forEach(r => {
      const emo = String(r.meta?.emotion || '애틋함/그리움');
      const temp = Number(r.meta?.temperature || 4);
      emotionCounts[emo] = (emotionCounts[emo] || 0) + 1;
      tempCounts[temp] = (tempCounts[temp] || 0) + 1;
    });
    return { emotionCounts, tempCounts };
  }, [currentActivityResponses]);

  const expressionStats = useMemo(() => {
    const counts: Record<string, number> = {};
    currentActivityResponses.forEach(r => {
      const t = String(r.meta?.expressionType || '반어법(Irony)');
      counts[t] = (counts[t] || 0) + 1;
    });
    return Object.entries(counts).sort((a, b) => b[1] - a[1]);
  }, [currentActivityResponses]);

  const wordCloudStats = useMemo(() => {
    const counts: Record<string, number> = {};
    currentActivityResponses.forEach(r => {
      const w = String(r.meta?.coreKeyword || '').trim() || '여운';
      counts[w] = (counts[w] || 0) + 1;
    });
    return Object.entries(counts).sort((a, b) => b[1] - a[1]);
  }, [currentActivityResponses]);

  const battleStats = useMemo(() => {
    let countA = 0;
    let countB = 0;
    currentActivityResponses.forEach(r => {
      if (r.meta?.battleChoice === 'B') countB++;
      else countA++;
    });
    const total = countA + countB || 1;
    const pctA = Math.round((countA / total) * 100);
    const pctB = currentActivityResponses.length === 0 ? 50 : 100 - pctA;
    return { countA, countB, pctA: currentActivityResponses.length === 0 ? 50 : pctA, pctB };
  }, [currentActivityResponses]);

  const togglePin = async (resp: TeacherResponseItem) => {
    const res = await apiFetch(`/api/teacher/responses/${resp.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isPinned: !resp.isPinned }),
    });
    if (!res.ok) {
      alert(res.message);
      return;
    }
    fetchClassDetail();
  };

  const handleDeleteResponse = async (resp: TeacherResponseItem) => {
    if (!confirm(`${resp.studentNickname} 학생의 해당 응답을 영구 삭제하시겠습니까?`)) return;
    const res = await apiFetch(`/api/teacher/responses/${resp.id}`, {
      method: 'DELETE',
    });
    if (!res.ok) {
      alert(res.message);
      return;
    }
    setStatusNotice('선택한 학생 응답을 삭제했습니다.');
    fetchClassDetail();
  };

  const handleUpdateClassSetting = async (patch: {
    status?: 'active' | 'ended';
    allowResponseEdit?: boolean;
    retentionDays?: number;
  }) => {
    if (!lesson) return;
    if (
      patch.status === 'ended' &&
      !confirm('수업을 종료하시겠습니까? 종료 후에도 학생 답변과 통계 결과는 계속 확인하실 수 있습니다.')
    ) {
      return;
    }
    const res = await apiFetch(`/api/teacher/classes/${lesson.id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
    if (!res.ok) {
      alert(res.message);
      return;
    }
    setStatusNotice('수업 설정이 안전하게 업데이트되었습니다.');
    fetchClassDetail();
  };

  const handleDeleteClass = async () => {
    if (!lesson) return;
    if (
      !confirm(
        `"${lesson.title}" 수업을 삭제하시겠습니까?\n수업 삭제 시 학생 세션 및 모든 제출 응답이 함께 삭제됩니다.`
      )
    ) {
      return;
    }
    const res = await apiFetch(`/api/teacher/classes/${lesson.id}`, { method: 'DELETE' });
    if (!res.ok) {
      alert(res.message);
      return;
    }
    router.push('/teacher/dashboard');
  };

  const downloadCSV = () => {
    if (!lesson) return;
    const headers = ['활동명', '학생별명', '핵심키워드/선택', '서술형답변', '제출일시'];
    const rows = allResponses.map(r => {
      const act = lesson.activities.find(a => a.id === r.activityId);
      const actName = act ? act.name : r.activityType;
      const metaVal =
        String(
          r.meta?.selectedWord ||
            r.meta?.emotion ||
            r.meta?.coreKeyword ||
            r.meta?.battleChoice ||
            ''
        );
      return [
        `"${actName}"`,
        `"${isAnonymous ? '익명 학생' : r.studentNickname}"`,
        `"${metaVal}"`,
        `"${r.answer.replace(/"/g, '""')}"`,
        `"${r.submittedAt}"`,
      ].join(',');
    });

    const csvContent = '\uFEFF' + [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `${lesson.title}_학급감상결과.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#faf7f2] flex items-center justify-center p-4">
        <div className="text-center space-y-2">
          <div className="w-8 h-8 border-2 border-[#8c6d46] border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm text-[#8c7662]">교사 권한 및 학급 데이터를 불러오는 중...</p>
        </div>
      </div>
    );
  }

  if (error || !lesson) {
    const isAuth = error?.code === 'UNAUTHORIZED' || error?.code === 'SESSION_EXPIRED';
    return (
      <div className="min-h-screen bg-[#faf7f2] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-[#fdfbf7] rounded-3xl border border-[#e2d5c3] p-8 text-center space-y-4 shadow-sm">
          <div className="w-12 h-12 rounded-2xl bg-[#fbeeed] text-[#a64340] flex items-center justify-center mx-auto">
            <AlertCircle className="w-6 h-6" />
          </div>
          <h1 className="text-xl font-bold text-[#2c251e] font-serif-kr">
            {isAuth ? '교사 로그인이 필요합니다' : error?.code === 'FORBIDDEN' ? '접근 권한 없음' : '조회 실패'}
          </h1>
          <p className="text-sm text-[#73604f] leading-relaxed">{error?.message}</p>
          <div className="flex flex-col sm:flex-row gap-2 justify-center pt-2">
            {isAuth ? (
              <Link href="/teacher/login" className="bg-[#3f3227] text-[#faf7f2] px-5 py-3 rounded-xl text-sm font-bold">
                교사 로그인하기
              </Link>
            ) : (
              <Link href="/teacher/dashboard" className="bg-[#3f3227] text-[#faf7f2] px-5 py-3 rounded-xl text-sm font-bold">
                내 대시보드로 돌아가기
              </Link>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#faf7f2]">
      {/* 헤더 */}
      <header className="bg-[#fdfbf7] border-b border-[#e8ded0] sticky top-0 z-20 shadow-xs">
        <div className="max-w-6xl mx-auto px-5 py-4 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2 text-[#2c251e]">
            <Feather className="w-5 h-5 text-[#8c6d46]" />
            <span className="font-bold tracking-widest font-serif-kr text-sm text-[#3c2f24] hidden sm:inline">시선(詩線)</span>
          </Link>

          <div className="flex items-center gap-2 md:gap-3">
            <button
              onClick={fetchClassDetail}
              className="inline-flex items-center gap-1 text-xs text-[#6d5b4a] hover:text-[#2c251e] px-2.5 py-1.5 rounded-xl border border-[#d8c8b4] bg-[#faf7f2]"
              title="최신 응답 새로고침"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">새로고침</span>
            </button>

            <button
              onClick={() => setIsAnonymous(v => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all ${
                isAnonymous
                  ? 'bg-[#3f3227] text-[#faf7f2] border-[#3f3227]'
                  : 'bg-[#faf7f2] text-[#6d5b4a] border-[#d8c8b4] hover:bg-[#efe5d5]'
              }`}
            >
              {isAnonymous ? <EyeOff className="w-3.5 h-3.5 text-[#d8c4a9]" /> : <Eye className="w-3.5 h-3.5 text-[#8c6d46]" />}
              <span>{isAnonymous ? '익명 모드 ON' : '이름 표시'}</span>
            </button>

            <button
              onClick={downloadCSV}
              className="inline-flex items-center gap-1.5 bg-[#efe5d5] hover:bg-[#e2d5be] text-[#4a392b] text-xs font-bold px-3 py-1.5 rounded-xl border border-[#d8c8b4] transition-colors"
            >
              <Download className="w-3.5 h-3.5 text-[#8c6d46]" />
              <span className="hidden sm:inline">CSV 다운로드</span>
            </button>

            <Link href="/teacher/dashboard" className="flex items-center gap-1 text-xs text-[#73604f] hover:text-[#2c251e] font-semibold pl-2">
              <ArrowLeft className="w-4 h-4" />
              대시보드
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-5 py-8 space-y-6">
        {statusNotice && (
          <div className="bg-[#eef5ee] border border-[#cfdfcf] text-[#3e683e] rounded-2xl px-4 py-3 text-xs font-medium flex items-center justify-between">
            <span>{statusNotice}</span>
            <button onClick={() => setStatusNotice('')} className="underline">닫기</button>
          </div>
        )}

        {/* 상단 수업 정보 및 제어 */}
        <div className="bg-[#fdfbf7] rounded-3xl border border-[#e2d5c3] shadow-xs p-6 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2 mb-1.5">
                <span className="text-xs font-bold text-[#8c6d46] bg-[#faf4ea] px-2.5 py-0.5 rounded-full border border-[#ded1be]">
                  실시간 학급 분석실
                </span>
                <span className={`text-xs px-2.5 py-0.5 rounded-full font-bold border ${
                  lesson.status === 'active'
                    ? 'bg-[#e5eee5] text-[#3e683e] border-[#cfdfcf]'
                    : 'bg-[#eee6d8] text-[#7d6b5b] border-[#ded0bd]'
                }`}>
                  {lesson.status === 'active' ? '● 실시간 수업 진행 중' : '종료된 수업'}
                </span>
                <span className="inline-flex items-center gap-1 text-[11px] text-[#3e683e] bg-[#eef5ee] px-2.5 py-0.5 rounded-full border border-[#cfdfcf]">
                  <ShieldCheck className="w-3 h-3" /> 소유권 검증됨
                </span>
                {sseConnected && (
                  <span className="inline-flex items-center gap-1 text-[11px] text-[#4d704d] bg-[#e5eee5] px-2.5 py-0.5 rounded-full border border-[#cfdfcf]">
                    <Radio className="w-3 h-3 animate-pulse" /> 실시간 스트림 연결됨
                  </span>
                )}
              </div>

              <h1 className="text-2xl md:text-3xl font-bold text-[#2c251e] font-serif-kr">
                {lesson.title}
              </h1>
              <p className="text-xs text-[#786350] mt-1">
                작품: <strong className="text-[#2c251e]">{lesson.poem.title}</strong> ({lesson.poem.author}) · 참여 코드: <span className="font-mono font-bold text-[#3f3227]">{lesson.code}</span>
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 self-start md:self-auto shrink-0">
              {lesson.status === 'active' && (
                <button
                  onClick={() => setQrOpen(true)}
                  className="px-4 py-2 rounded-2xl text-xs font-bold border border-[#d8c8b4] bg-[#faf4ea] text-[#4a392b] hover:bg-[#efe5d5] inline-flex items-center gap-1.5"
                >
                  <QrCode className="w-3.5 h-3.5 text-[#8c6d46]" />
                  QR 입장 안내
                </button>
              )}
              <button
                onClick={() => handleUpdateClassSetting({ status: lesson.status === 'active' ? 'ended' : 'active' })}
                className={`px-4 py-2 rounded-2xl text-xs font-bold transition-all border ${
                  lesson.status === 'active'
                    ? 'bg-[#fbf0ef] text-[#a64340] border-[#ebd2ce] hover:bg-[#f5dddc]'
                    : 'bg-[#e5eee5] text-[#3e683e] border-[#cfdfcf] hover:bg-[#d6e5d6]'
                }`}
              >
                {lesson.status === 'active' ? '수업 종료하기' : '수업 재개하기'}
              </button>
              <button
                onClick={handleDeleteClass}
                className="px-3.5 py-2 rounded-2xl text-xs font-bold border border-[#e5d8c8] text-[#8c7662] hover:bg-[#fbf0ef] hover:text-[#a64340] inline-flex items-center gap-1"
              >
                <Trash2 className="w-3.5 h-3.5" />
                수업 삭제
              </button>
            </div>
          </div>

          {/* 교사 데이터/보안 설정 바 */}
          <div className="pt-4 border-t border-[#eee4d5] flex flex-wrap items-center justify-between gap-3 text-xs text-[#5c4a39]">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={lesson.allowResponseEdit}
                onChange={e => handleUpdateClassSetting({ allowResponseEdit: e.target.checked })}
                className="rounded border-[#d8c9b3]"
              />
              <Lock className="w-3.5 h-3.5 text-[#8c6d46]" />
              <span>제출 후 학생 답변 수정 허용 ({lesson.allowResponseEdit ? '허용 중' : '제한됨'})</span>
            </label>

            <div className="flex items-center gap-2">
              <span className="text-[#8c7b6d]">보관 기간:</span>
              <select
                value={lesson.retentionDays}
                onChange={e => handleUpdateClassSetting({ retentionDays: Number(e.target.value) })}
                className="border border-[#d8c9b3] bg-white rounded-xl px-2.5 py-1 text-xs text-[#2c251e]"
              >
                <option value={30}>30일</option>
                <option value={90}>90일</option>
                <option value={180}>180일</option>
                <option value={365}>365일</option>
              </select>
              <span className="text-[11px] text-[#8c7b6d]">
                (만료: {lesson.expiresAt.slice(0, 10)})
              </span>
            </div>
          </div>
        </div>

        {/* 1. 수업 현황 4대 지표 */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[
            { label: '입장 학생 세션', value: `${students.length}명`, sub: '참여 코드 검증 입장', icon: <Users className="w-5 h-5 text-[#8c6d46]" />, bg: 'bg-[#faf7f2]' },
            { label: '수집된 총 응답', value: `${allResponses.length}건`, sub: '전체 활동 누적', icon: <Radio className="w-5 h-5 text-[#4d704d]" />, bg: 'bg-[#eef5ee]' },
            { label: '응답 제출 학생', value: `${uniqueSubmitters}명`, sub: '1개 이상 제출', icon: <CheckCircle className="w-5 h-5 text-[#3b6fba]" />, bg: 'bg-[#f2f6fb]' },
            { label: '참여 대비 제출률', value: `${overallCompletionRate}%`, sub: '세션 학생 기준', icon: <BarChart3 className="w-5 h-5 text-[#8c6d46]" />, bg: 'bg-[#faf4ea]' },
          ].map((card, i) => (
            <div key={i} className="bg-[#fdfbf7] rounded-3xl border border-[#e2d5c3] shadow-xs p-5 flex flex-col justify-between">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs text-[#8c7b6d] font-semibold">{card.label}</span>
                <div className={`w-9 h-9 rounded-2xl flex items-center justify-center ${card.bg}`}>
                  {card.icon}
                </div>
              </div>
              <div>
                <span className="text-2xl md:text-3xl font-extrabold text-[#2c251e] block">{card.value}</span>
                <span className="text-[11px] text-[#a3907e] font-medium mt-0.5 block">{card.sub}</span>
              </div>
            </div>
          ))}
        </div>

        {/* 2. 활동별 탭 전환 바 */}
        <div className="flex gap-2 overflow-x-auto pb-1">
          {lesson.activities.map(act => (
            <button
              key={act.id}
              onClick={() => setSelectedActivityId(act.id)}
              className={`shrink-0 px-4 py-2.5 rounded-2xl text-xs md:text-sm font-bold transition-all ${
                selectedActivityId === act.id
                  ? 'bg-[#3f3227] text-[#faf7f2] shadow-xs'
                  : 'bg-[#fdfbf7] border border-[#d8c8b4] text-[#6d5b4a] hover:bg-[#efe5d5]'
              }`}
            >
              {act.name} 분석
            </button>
          ))}
        </div>

        {/* 3. 활동별 특화 통계 패널 */}
        {activeActivity && (
          <div className="bg-[#fdfbf7] rounded-3xl border border-[#e2d5c3] shadow-xs p-6 md:p-8 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-[#eee4d5]">
              <div>
                <span className="text-xs font-bold text-[#8c6d46] uppercase tracking-wider block mb-0.5">활동 결과 심층 분석</span>
                <h2 className="text-xl font-bold text-[#2c251e] font-serif-kr">
                  {activeActivity.name} - 학급 감상 경향
                </h2>
              </div>
              <span className="text-xs text-[#8c7b6d] bg-[#f7f0e6] px-3 py-1.5 rounded-xl border border-[#ebe0cf] self-start sm:self-auto font-medium">
                총 {currentActivityResponses.length}개의 학생 감상 수집됨
              </span>
            </div>

            {activeType === 'word-detective' && (
              <div className="space-y-4">
                <h3 className="text-xs font-bold text-[#6e5845] flex items-center gap-1.5">
                  <Search className="w-4 h-4 text-[#8c6d46]" />
                  학생들이 주목한 시어 선택 빈도
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                  {wordDetectiveStats.map(([word, count]) => (
                    <div key={word} className="p-3.5 bg-[#fbf7f0] rounded-2xl border border-[#ede2d2] flex items-center justify-between">
                      <div>
                        <span className="font-bold text-sm text-[#2c251e] font-serif-kr block">&ldquo;{word}&rdquo;</span>
                        <span className="text-[11px] text-[#8c7b6d]">{count}명의 학생 선택</span>
                      </div>
                      <div className="w-8 h-8 rounded-full bg-[#8c6d46] text-white flex items-center justify-center text-xs font-bold">
                        {count}회
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {activeType === 'emotion-thermometer' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="p-4 bg-[#fbf7f0] rounded-2xl border border-[#ede2d2] space-y-3">
                  <h4 className="text-xs font-bold text-[#6e5845] flex items-center gap-1.5">
                    <Thermometer className="w-4 h-4 text-[#8c6d46]" />
                    감정별 선택 경향
                  </h4>
                  <div className="space-y-2">
                    {Object.entries(emotionStats.emotionCounts).map(([emo, count]) => {
                      const pct = Math.round((count / (currentActivityResponses.length || 1)) * 100);
                      return (
                        <div key={emo} className="text-xs">
                          <div className="flex justify-between mb-1 text-[#4a392b] font-medium">
                            <span>{emo}</span>
                            <span>{count}명 ({pct}%)</span>
                          </div>
                          <div className="w-full bg-[#e8ded0] h-2 rounded-full overflow-hidden">
                            <div className="bg-[#8c6d46] h-2 rounded-full" style={{ width: `${pct}%` }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="p-4 bg-[#fbf7f0] rounded-2xl border border-[#ede2d2] space-y-3">
                  <h4 className="text-xs font-bold text-[#6e5845]">감정 강도(온도) 분포 (1도 ~ 5도)</h4>
                  <div className="flex items-end justify-between h-28 pt-4 px-2">
                    {[1, 2, 3, 4, 5].map(deg => {
                      const cnt = emotionStats.tempCounts[deg] || 0;
                      const barH = Math.min(100, Math.max(15, cnt * 25));
                      return (
                        <div key={deg} className="flex flex-col items-center gap-1.5 flex-1">
                          <span className="text-[10px] font-bold text-[#8c6d46]">{cnt}명</span>
                          <div className="w-8 bg-[#8c6d46] rounded-t-lg transition-all" style={{ height: `${barH}%` }} />
                          <span className="text-xs font-bold text-[#3f3227]">{deg}도</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {activeType === 'expression-hunter' && (
              <div className="space-y-4">
                <h3 className="text-xs font-bold text-[#6e5845] flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-[#8c6d46]" />
                  발견된 표현 기법 유형별 비율
                </h3>
                <div className="flex flex-wrap gap-2">
                  {expressionStats.map(([exp, count]) => (
                    <div key={exp} className="px-4 py-2 bg-[#fbf7f0] rounded-2xl border border-[#ede2d2] text-xs">
                      <span className="font-bold text-[#2c251e] block">{exp}</span>
                      <span className="text-[11px] text-[#8c6d46] font-medium">{count}건 발견</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {activeType === 'one-word-review' && (
              <div className="p-6 bg-[#fbf7f0] rounded-3xl border border-[#ede2d2] space-y-4 text-center">
                <h3 className="text-xs font-bold text-[#6e5845] flex items-center justify-center gap-1.5">
                  <Tag className="w-4 h-4 text-[#8c6d46]" />
                  학급 한 단어 워드클라우드
                </h3>
                <div className="flex flex-wrap items-center justify-center gap-4 py-4 max-w-xl mx-auto">
                  {wordCloudStats.map(([word, freq], idx) => {
                    const fontSize = Math.min(32, Math.max(14, freq * 7 + 10));
                    const colors = ['text-[#3f3227]', 'text-[#8c6d46]', 'text-[#a65b40]', 'text-[#6e7f6e]'];
                    return (
                      <span
                        key={word}
                        className={`font-serif-kr font-bold ${colors[idx % colors.length]}`}
                        style={{ fontSize: `${fontSize}px` }}
                      >
                        {word} <sup className="text-[10px] text-[#a69280] font-sans">({freq})</sup>
                      </span>
                    );
                  })}
                </div>
              </div>
            )}

            {activeType === 'interpretation-battle' && (
              <div className="p-5 bg-[#fbf7f0] rounded-3xl border border-[#ede2d2] space-y-4">
                <div className="flex justify-between items-center text-xs font-bold">
                  <span className="text-[#3f3227]">
                    입장 A: {activeActivity.battleOptionA || '체념과 순응'} ({battleStats.pctA}%)
                  </span>
                  <span className="text-[#8c6d46]">
                    입장 B: {activeActivity.battleOptionB || '승화와 초극'} ({battleStats.pctB}%)
                  </span>
                </div>
                <div className="h-4 w-full bg-[#e8ded0] rounded-full overflow-hidden flex">
                  <div className="bg-[#3f3227] h-full transition-all" style={{ width: `${battleStats.pctA}%` }} />
                  <div className="bg-[#8c6d46] h-full transition-all" style={{ width: `${battleStats.pctB}%` }} />
                </div>
                <div className="flex justify-between text-[11px] text-[#705e4e]">
                  <span>{battleStats.countA}명의 학생 선택</span>
                  <span>{battleStats.countB}명의 학생 선택</span>
                </div>
              </div>
            )}

            {activeType === 'appreciation-expand' && (
              <div className="p-4 bg-[#fbf7f0] rounded-2xl border border-[#ede2d2]">
                <span className="text-xs font-bold text-[#8c6d46] block mb-1">
                  동료 간 상호 피드백 및 인식 확장 요약
                </span>
                <p className="text-xs text-[#5c4a3a] leading-relaxed">
                  학생들이 서로 다른 해석을 비교하며 자신의 초기 시각을 넓혀가는 과정이 아래 개별 답변 카드에 기록되어 있습니다.
                </p>
              </div>
            )}
          </div>
        )}

        {/* 4. 개별 학생 답변 피드 및 삭제/핀 제어 */}
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-lg font-bold text-[#2c251e] font-serif-kr">
                학생별 감상 기록 ({sortedResponses.length}건)
              </h3>
              <p className="text-xs text-[#8c7b6d]">
                우수 답변 고정, 부적절한 응답 삭제, 개별 학생 포트폴리오 열람이 가능합니다.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs text-[#8c7b6d] font-semibold">정렬:</span>
              <button
                onClick={() => setSortBy('latest')}
                className={`text-xs px-2.5 py-1 rounded-lg border transition-colors ${
                  sortBy === 'latest'
                    ? 'bg-[#3f3227] text-white border-[#3f3227]'
                    : 'bg-white border-[#d8c8b4] text-[#5c4a39]'
                }`}
              >
                최신순
              </button>
              <button
                onClick={() => setSortBy('oldest')}
                className={`text-xs px-2.5 py-1 rounded-lg border transition-colors ${
                  sortBy === 'oldest'
                    ? 'bg-[#3f3227] text-white border-[#3f3227]'
                    : 'bg-white border-[#d8c8b4] text-[#5c4a39]'
                }`}
              >
                등록순
              </button>
            </div>
          </div>

          <div className="space-y-3.5">
            {sortedResponses.length === 0 ? (
              <div className="p-12 text-center bg-[#fdfbf7] rounded-3xl border border-[#e2d5c3] text-[#8c7b6d]">
                <MessageSquare className="w-8 h-8 mx-auto mb-2 opacity-30 text-[#8c6d46]" />
                <p className="text-sm font-semibold">아직 제출된 학생 답변이 없습니다.</p>
                <p className="text-xs mt-1">학생들이 수업에 입장하여 과제를 제출하면 자동으로 반영됩니다.</p>
              </div>
            ) : (
              sortedResponses.map((resp, i) => {
                const displayName = isAnonymous ? `익명 문학인 ${i + 1}` : resp.studentNickname;
                return (
                  <div
                    key={resp.id}
                    className={`bg-[#fdfbf7] rounded-3xl border p-5 md:p-6 transition-all ${
                      resp.isPinned
                        ? 'border-[#8c6d46] bg-[#fbf5eb] shadow-sm'
                        : 'border-[#dfd2bf] shadow-2xs hover:border-[#cfbeab]'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-3 gap-2">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-full bg-[#efe5d5] text-[#6e5334] flex items-center justify-center font-bold text-xs border border-[#dfd2bf]">
                          <User className="w-4 h-4" />
                        </div>
                        <div>
                          <button
                            onClick={() => setSelectedStudentForDetail(resp.studentNickname)}
                            className="font-bold text-sm text-[#2c251e] hover:underline text-left block"
                          >
                            {displayName}
                          </button>
                          <span className="text-[11px] text-[#8c7b6d]">{resp.updatedAt}</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => togglePin(resp)}
                          className={`inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-xl border transition-colors ${
                            resp.isPinned
                              ? 'bg-[#8c6d46] text-white border-[#8c6d46] font-bold'
                              : 'bg-white text-[#73604f] border-[#d8c8b4] hover:bg-[#efe5d5]'
                          }`}
                        >
                          <Pin className="w-3.5 h-3.5" />
                          {resp.isPinned ? '고정됨' : '고정'}
                        </button>
                        <button
                          onClick={() => handleDeleteResponse(resp)}
                          className="inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-xl border border-[#ebd2ce] text-[#a64340] bg-[#fbf0ef] hover:bg-[#f5dddc]"
                          title="이 응답 삭제"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {resp.meta && (
                      <div className="flex flex-wrap gap-2 mb-3">
                        {Boolean(resp.meta.selectedWord) && (
                          <span className="bg-[#faf4ea] text-[#8c6d46] text-xs px-2.5 py-0.5 rounded-full border border-[#ded1be] font-bold">
                            시어: {String(resp.meta.selectedWord)}
                          </span>
                        )}
                        {Boolean(resp.meta.emotion) && (
                          <span className="bg-[#eef5ee] text-[#3e683e] text-xs px-2.5 py-0.5 rounded-full border border-[#cfdfcf] font-bold">
                            감정: {String(resp.meta.emotion)} ({String(resp.meta.temperature || 3)}도)
                          </span>
                        )}
                        {Boolean(resp.meta.expressionType) && (
                          <span className="bg-[#f0e7d8] text-[#785b3b] text-xs px-2.5 py-0.5 rounded-full border border-[#dfcca4] font-bold">
                            기법: {String(resp.meta.expressionType)}
                          </span>
                        )}
                        {Boolean(resp.meta.coreKeyword) && (
                          <span className="bg-[#faf4ea] text-[#8c6d46] text-xs px-2.5 py-0.5 rounded-full border border-[#ded1be] font-bold">
                            한 단어: {String(resp.meta.coreKeyword)}
                          </span>
                        )}
                        {Boolean(resp.meta.battleChoice) && (
                          <span className="bg-[#3f3227] text-[#faf7f2] text-xs px-2.5 py-0.5 rounded-full font-bold">
                            선택: 입장 {String(resp.meta.battleChoice)}
                          </span>
                        )}
                      </div>
                    )}

                    <p className="text-xs md:text-sm text-[#4a3f35] leading-relaxed whitespace-pre-line bg-white/60 p-3.5 rounded-2xl border border-[#efe4d5]">
                      {resp.answer}
                    </p>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* 5. 특정 학생 포트폴리오 모달 */}
        {selectedStudentForDetail && (
          <div className="fixed inset-0 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4 z-50 fade-in">
            <div className="bg-[#fdfbf7] rounded-3xl border border-[#e2d5c3] shadow-xl max-w-lg w-full p-6 md:p-8 space-y-4 max-h-[85vh] overflow-y-auto">
              <div className="flex items-center justify-between pb-3 border-b border-[#eee4d5]">
                <div className="flex items-center gap-2">
                  <User className="w-5 h-5 text-[#8c6d46]" />
                  <h3 className="font-bold text-lg text-[#2c251e]">
                    {isAnonymous ? '익명 학생' : selectedStudentForDetail}의 전체 활동 포트폴리오
                  </h3>
                </div>
                <button
                  onClick={() => setSelectedStudentForDetail(null)}
                  className="text-xs bg-[#efe5d5] hover:bg-[#e2d5be] px-2.5 py-1 rounded-lg text-[#4a392b] font-bold"
                >
                  닫기
                </button>
              </div>

              <div className="space-y-3">
                {allResponses
                  .filter(r => r.studentNickname === selectedStudentForDetail)
                  .map(r => {
                    const act = lesson.activities.find(a => a.id === r.activityId);
                    return (
                      <div key={r.id} className="p-3.5 bg-[#fbf7f0] rounded-2xl border border-[#ede2d2] space-y-1.5 text-xs">
                        <span className="font-bold text-[#8c6d46] block">{act?.name || r.activityType}</span>
                        <p className="text-[#3c2f24] leading-relaxed">{r.answer}</p>
                        <span className="text-[10px] text-[#a69280] block text-right">{r.submittedAt}</span>
                      </div>
                    );
                  })}
              </div>
            </div>
          </div>
        )}
      </main>

      {qrOpen && (
        <LessonQrModal
          code={lesson.code}
          title={lesson.title}
          onClose={() => setQrOpen(false)}
        />
      )}
    </div>
  );
}
