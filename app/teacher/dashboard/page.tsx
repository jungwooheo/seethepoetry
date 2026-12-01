'use client';

import { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Feather, Plus, BookOpen, Users, Clock, CheckCircle,
  BarChart3, ChevronRight, LogOut, TrendingUp, Trash2,
  ShieldCheck, AlertCircle, RefreshCw, Database, Power, QrCode
} from 'lucide-react';
import { apiFetch } from '@/app/lib/api-client';
import { LessonQrModal } from '@/app/components/LessonQrCode';

interface DashboardClassItem {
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
  poem: {
    id: string;
    title: string;
    author: string;
  };
  activityCount: number;
  studentCount: number;
  submittedCount: number;
  responseCount: number;
}

interface TeacherInfo {
  id: string;
  email: string;
  name: string;
}

interface HealthStatus {
  database?: { engine: string; foreignKeysEnabled: boolean; tableCount: number };
  supabase?: { mode: string; rlsPolicyFile: string };
}

export default function TeacherDashboardPage() {
  const router = useRouter();
  const [teacher, setTeacher] = useState<TeacherInfo | null>(null);
  const [classes, setClasses] = useState<DashboardClassItem[]>([]);
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ code: string; message: string } | null>(null);
  const [actionNotice, setActionNotice] = useState('');
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [qrLesson, setQrLesson] = useState<{ code: string; title: string } | null>(null);

  const loadDashboard = useCallback(async (withSpinner = false) => {
    if (withSpinner) {
      setLoading(true);
      setError(null);
    }

    const [clsRes, healthRes] = await Promise.all([
      apiFetch<{ ok: true; teacher: TeacherInfo; classes: DashboardClassItem[] }>(
        '/api/teacher/classes'
      ),
      apiFetch<HealthStatus & { ok: true }>('/api/health'),
    ]);

    if (!clsRes.ok) {
      setError({ code: clsRes.code, message: clsRes.message });
      setLoading(false);
      return;
    }

    setError(null);
    setTeacher(clsRes.data.teacher);
    setClasses(clsRes.data.classes);
    if (healthRes.ok) {
      setHealth(healthRes.data);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      apiFetch<{ ok: true; teacher: TeacherInfo; classes: DashboardClassItem[] }>(
        '/api/teacher/classes'
      ),
      apiFetch<HealthStatus & { ok: true }>('/api/health'),
    ]).then(([clsRes, healthRes]) => {
      if (cancelled) return;
      if (!clsRes.ok) {
        setError({ code: clsRes.code, message: clsRes.message });
        setLoading(false);
        return;
      }
      setError(null);
      setTeacher(clsRes.data.teacher);
      setClasses(clsRes.data.classes);
      if (healthRes.ok) {
        setHealth(healthRes.data);
      }
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleLogout = async () => {
    await apiFetch('/api/auth/teacher/logout', { method: 'POST' });
    router.push('/teacher/login');
  };

  const handleToggleClassStatus = async (lesson: DashboardClassItem) => {
    const nextStatus = lesson.status === 'active' ? 'ended' : 'active';
    const msg =
      nextStatus === 'ended'
        ? `"${lesson.title}" 수업을 종료하시겠습니까? 종료 후에는 학생들이 새로운 답변을 제출할 수 없습니다.`
        : `"${lesson.title}" 수업을 다시 진행 중으로 전환하시겠습니까?`;
    if (!confirm(msg)) return;

    const res = await apiFetch('/api/teacher/classes/' + lesson.id, {
      method: 'PATCH',
      body: JSON.stringify({ status: nextStatus }),
    });
    if (!res.ok) {
      alert(res.message);
      return;
    }
    setActionNotice(
      nextStatus === 'ended' ? '수업이 안전하게 종료되었습니다.' : '수업이 다시 활성화되었습니다.'
    );
    loadDashboard();
  };

  const handleDeleteClass = async (lesson: DashboardClassItem) => {
    if (
      !confirm(
        `"${lesson.title}" 수업을 삭제하시겠습니까?\n수업 삭제 시 연결된 활동(${lesson.activityCount}개), 학생 세션(${lesson.studentCount}명), 학생 응답(${lesson.responseCount}건)이 함께 영구 삭제됩니다.`
      )
    ) {
      return;
    }

    const res = await apiFetch('/api/teacher/classes/' + lesson.id, {
      method: 'DELETE',
    });
    if (!res.ok) {
      alert(res.message);
      return;
    }
    setActionNotice(`"${lesson.title}" 수업 및 관련 데이터가 삭제되었습니다.`);
    loadDashboard();
  };

  const handlePurgeExpired = async () => {
    const res = await apiFetch<{ ok: true; purgedClasses: number; purgedIdleStudents: number }>(
      '/api/teacher/retention/purge',
      { method: 'POST' }
    );
    if (!res.ok) {
      alert(res.message);
      return;
    }
    setActionNotice(
      `만료된 학습 기록 정리 완료 (만료 수업 ${res.data.purgedClasses}건, 만료 임시 세션 ${res.data.purgedIdleStudents}건 삭제)`
    );
    loadDashboard();
  };

  const handleShareCode = (code: string) => {
    navigator.clipboard.writeText(code);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 2000);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#faf7f2] flex items-center justify-center p-6">
        <div className="text-center space-y-3">
          <div className="w-8 h-8 border-2 border-[#8c6d46] border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm text-[#7c6957]">교사 권한 및 수업 데이터를 확인하고 있습니다...</p>
        </div>
      </div>
    );
  }

  if (error) {
    const isAuthError = error.code === 'UNAUTHORIZED' || error.code === 'SESSION_EXPIRED' || error.code === 'FORBIDDEN';
    return (
      <div className="min-h-screen bg-[#faf7f2] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-[#fdfbf7] rounded-3xl border border-[#e2d5c3] p-8 text-center space-y-4 shadow-sm">
          <div className="w-12 h-12 rounded-2xl bg-[#fbeeed] text-[#a64340] flex items-center justify-center mx-auto">
            <AlertCircle className="w-6 h-6" />
          </div>
          <h1 className="text-xl font-bold text-[#2c251e] font-serif-kr">
            {isAuthError ? '교사 로그인이 필요합니다' : '데이터를 불러오지 못했습니다'}
          </h1>
          <p className="text-sm text-[#73604f] leading-relaxed">{error.message}</p>
          <div className="flex flex-col sm:flex-row gap-2 justify-center pt-2">
            {isAuthError ? (
              <Link
                href="/teacher/login"
                className="bg-[#3f3227] text-[#faf7f2] px-6 py-3 rounded-xl text-sm font-bold hover:bg-[#2b2118]"
              >
                교사 로그인 화면으로 이동
              </Link>
            ) : (
              <button
                onClick={() => loadDashboard(true)}
                className="inline-flex items-center justify-center gap-1.5 bg-[#3f3227] text-[#faf7f2] px-6 py-3 rounded-xl text-sm font-bold hover:bg-[#2b2118]"
              >
                <RefreshCw className="w-4 h-4" />
                다시 시도하기
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  const activeLessons = classes.filter(l => l.status === 'active');
  const endedLessons = classes.filter(l => l.status === 'ended');
  const totalStudents = classes.reduce((sum, l) => sum + l.studentCount, 0);
  const totalResponses = classes.reduce((sum, l) => sum + l.responseCount, 0);

  return (
    <div className="min-h-screen bg-[#faf7f2]">
      {/* 사이드바 (데스크톱) */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:w-64 lg:flex lg:flex-col bg-[#382d23] text-[#faf7f2]">
        <div className="p-6 border-b border-[#4d3f32]">
          <Link href="/" className="flex items-center gap-2">
            <Feather className="w-5 h-5 text-[#d8c4a9]" />
            <span className="font-bold tracking-widest font-serif-kr text-[#f5ede2]">시선(詩線)</span>
          </Link>
          <p className="text-[#bfae9b] text-xs mt-1">교사용 수업 공간</p>
        </div>

        <nav className="flex-1 p-4 space-y-1.5">
          {[
            { icon: <BarChart3 className="w-4 h-4" />, label: '전체 현황', href: '/teacher/dashboard', active: true },
            { icon: <BookOpen className="w-4 h-4" />, label: '작품 라이브러리', href: '/library' },
            { icon: <Plus className="w-4 h-4" />, label: '새 수업 만들기', href: '/teacher/create' },
          ].map((item, i) => (
            <Link
              key={i}
              href={item.href}
              className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm transition-colors font-medium ${
                item.active
                  ? 'bg-[#504133] text-[#faf7f2] shadow-xs'
                  : 'text-[#d8cdbf] hover:bg-[#47392c] hover:text-[#faf7f2]'
              }`}
            >
              {item.icon}
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="p-4 border-t border-[#4d3f32]">
          <div className="flex items-center gap-3 px-3 py-2 mb-2">
            <div className="w-8 h-8 bg-[#8c6d46] text-white rounded-full flex items-center justify-center text-xs font-bold shadow-xs">
              {teacher?.name.slice(0, 1) || '교'}
            </div>
            <div className="min-w-0">
              <p className="text-sm font-medium text-[#f5ede2] truncate">{teacher?.name}</p>
              <p className="text-xs text-[#b5a38f] truncate">{teacher?.email}</p>
            </div>
          </div>
          <button
            onClick={handleLogout}
            className="flex items-center gap-2 text-[#b5a38f] hover:text-[#f5ede2] text-xs px-3 py-2 w-full transition-colors font-medium"
          >
            <LogOut className="w-3.5 h-3.5" />
            로그아웃
          </button>
        </div>
      </aside>

      {/* 모바일 헤더 */}
      <header className="lg:hidden bg-[#382d23] text-[#faf7f2] px-5 py-4 flex items-center justify-between sticky top-0 z-10 shadow-xs">
        <div className="flex items-center gap-2">
          <Feather className="w-5 h-5 text-[#d8c4a9]" />
          <span className="font-bold tracking-widest font-serif-kr text-sm">시선(詩線)</span>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-xs text-[#d8c4a9]">{teacher?.name}</span>
          <button onClick={handleLogout} className="text-[#d8cdbf]">
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* 메인 콘텐츠 */}
      <main className="lg:ml-64 p-5 md:p-8">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
          <div>
            <h1 className="text-2xl font-bold text-[#2c251e] font-serif-kr">
              안녕하세요, {teacher?.name} 👋
            </h1>
            <p className="text-[#73604f] text-sm mt-1">
              본인 계정으로 개설한 수업만 안전하게 조회 및 관리할 수 있습니다.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {health?.database && (
              <span className="inline-flex items-center gap-1.5 bg-[#eef5ee] text-[#3e683e] border border-[#cfdfcf] text-xs px-3 py-1.5 rounded-xl font-semibold">
                <Database className="w-3.5 h-3.5" />
                DB 6개 테이블 · FK 보호 활성
              </span>
            )}
            <button
              onClick={handlePurgeExpired}
              className="inline-flex items-center gap-1.5 bg-[#fdfbf7] hover:bg-[#efe5d5] text-[#5c4a39] border border-[#d8c8b4] text-xs px-3 py-1.5 rounded-xl font-semibold transition-colors"
              title="보관 기간이 만료된 수업 및 임시 세션을 정리합니다"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-[#8c6d46]" />
              만료 기록 정리
            </button>
          </div>
        </div>

        {actionNotice && (
          <div className="mb-6 bg-[#eef5ee] border border-[#cfdfcf] text-[#3e683e] rounded-2xl px-4 py-3 text-xs md:text-sm font-medium flex items-center justify-between">
            <span>{actionNotice}</span>
            <button onClick={() => setActionNotice('')} className="text-xs underline ml-4">닫기</button>
          </div>
        )}

        {/* 통계 카드 */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
          {[
            { label: '내 전체 수업', value: classes.length, icon: <BookOpen className="w-5 h-5" />, color: 'bg-[#f0e7d8] text-[#785b3b]' },
            { label: '진행 중', value: activeLessons.length, icon: <Clock className="w-5 h-5" />, color: 'bg-[#e5eee5] text-[#4d704d]' },
            { label: '참여 학생 세션', value: totalStudents, icon: <Users className="w-5 h-5" />, color: 'bg-[#eee6f0] text-[#704d70]' },
            { label: '누적 감상 응답', value: totalResponses, icon: <CheckCircle className="w-5 h-5" />, color: 'bg-[#faeedd] text-[#94612e]' },
          ].map((stat, i) => (
            <div key={i} className="bg-[#fdfbf7] rounded-2xl p-5 border border-[#e2d5c3] shadow-xs">
              <div className={`w-9 h-9 rounded-xl flex items-center justify-center mb-3 ${stat.color}`}>
                {stat.icon}
              </div>
              <div className="text-2xl font-bold text-[#2c251e]">{stat.value}</div>
              <div className="text-xs text-[#7c6957] mt-0.5">{stat.label}</div>
            </div>
          ))}
        </div>

        {/* 빠른 액션 */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-8">
          <Link
            href="/teacher/create"
            className="bg-[#3f3227] text-[#faf7f2] rounded-2xl p-6 flex items-center gap-4 hover:bg-[#2b2118] transition-colors shadow-sm group"
          >
            <div className="w-12 h-12 bg-[#554334] rounded-xl flex items-center justify-center text-[#d8c4a9] group-hover:bg-[#634e3d] transition-colors">
              <Plus className="w-6 h-6" />
            </div>
            <div>
              <div className="font-semibold text-base">새로운 수업 만들기</div>
              <div className="text-[#cfbeab] text-sm mt-0.5">작품을 고르고 활동과 보관 기간을 설정하세요</div>
            </div>
            <ChevronRight className="w-5 h-5 ml-auto text-[#d8c4a9]" />
          </Link>

          <Link
            href="/library"
            className="bg-[#fdfbf7] rounded-2xl p-6 flex items-center gap-4 hover:shadow-md transition-shadow border border-[#dfd2bf] group"
          >
            <div className="w-12 h-12 bg-[#efe5d5] rounded-xl flex items-center justify-center text-[#6e5334]">
              <BookOpen className="w-6 h-6" />
            </div>
            <div>
              <div className="font-semibold text-[#2c251e] text-base">작품 라이브러리</div>
              <div className="text-[#7c6957] text-sm mt-0.5">수업에 활용할 현대시 작품 목록을 탐색하세요</div>
            </div>
            <ChevronRight className="w-5 h-5 ml-auto text-[#b09e8b] group-hover:text-[#423326] transition-colors" />
          </Link>
        </div>

        {/* 진행 중인 수업 */}
        <div className="mb-8">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-bold text-[#2c251e] font-serif-kr flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-[#5e825e]" />
              진행 중인 수업
            </h2>
            <span className="text-xs text-[#8c7b6d]">{activeLessons.length}개</span>
          </div>

          {activeLessons.length === 0 ? (
            <div className="bg-[#fdfbf7] rounded-2xl border border-[#e2d5c3] p-8 text-center text-[#96826f]">
              <BookOpen className="w-8 h-8 mx-auto mb-2 opacity-40 text-[#8c6d46]" />
              <p className="text-sm">진행 중인 수업이 없습니다. 새 수업을 개설해 보세요.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {activeLessons.map(lesson => {
                const denom = Math.max(1, lesson.studentCount);
                const pct = Math.round((lesson.submittedCount / denom) * 100);
                return (
                  <div key={lesson.id} className="bg-[#fdfbf7] rounded-2xl border border-[#dfd2bf] p-5 shadow-xs">
                    <div className="flex items-start justify-between mb-3">
                      <div>
                        <h3 className="font-semibold text-[#2c251e] text-sm md:text-base">{lesson.title}</h3>
                        <p className="text-xs text-[#7c6957] mt-0.5">
                          {lesson.poem.author} · {lesson.poem.title} · 보관 {lesson.retentionDays}일
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0 ml-3">
                        <span className="bg-[#e7eee7] text-[#3e683e] text-xs px-2.5 py-1 rounded-full font-medium border border-[#cfdfcf]">
                          진행 중
                        </span>
                        <span className="bg-[#ebdcc9] text-[#4a3a2a] text-xs px-2.5 py-1 rounded-full font-mono font-bold border border-[#dfcca4]">
                          {lesson.code}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 mb-3">
                      <div className="flex-1 bg-[#ebe1d1] rounded-full h-2">
                        <div
                          className="bg-[#8c6d46] h-2 rounded-full transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <span className="text-xs text-[#6e5b4b] shrink-0 font-medium">
                        제출 {lesson.submittedCount} / 참여 {lesson.studentCount}명
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Link
                        href={`/teacher/lesson/${lesson.id}/results`}
                        className="flex-1 min-w-[120px] bg-[#3f3227] text-[#faf7f2] text-xs py-2.5 rounded-xl text-center font-medium hover:bg-[#2b2118] transition-colors"
                      >
                        학급 분석실
                      </Link>
                      <button
                        onClick={() => setQrLesson({ code: lesson.code, title: lesson.title })}
                        className="px-3.5 py-2.5 border border-[#d8c9b3] bg-[#faf4ea] rounded-xl text-xs text-[#4a392b] hover:bg-[#efe5d5] transition-colors font-bold inline-flex items-center gap-1"
                      >
                        <QrCode className="w-3.5 h-3.5 text-[#8c6d46]" />
                        QR 안내
                      </button>
                      <button
                        onClick={() => handleShareCode(lesson.code)}
                        className="px-3.5 py-2.5 border border-[#d8c9b3] rounded-xl text-xs text-[#524133] hover:bg-[#f2ebe0] transition-colors font-medium"
                      >
                        {copiedCode === lesson.code ? '코드 복사됨!' : '코드 복사'}
                      </button>
                      <button
                        onClick={() => handleToggleClassStatus(lesson)}
                        className="px-3.5 py-2.5 border border-[#ebd2ce] bg-[#fbf0ef] rounded-xl text-xs text-[#a64340] hover:bg-[#f5dddc] transition-colors font-medium inline-flex items-center gap-1"
                      >
                        <Power className="w-3.5 h-3.5" />
                        수업 종료
                      </button>
                      <button
                        onClick={() => handleDeleteClass(lesson)}
                        className="px-3 py-2.5 border border-[#e5d8c8] rounded-xl text-xs text-[#8c7662] hover:text-[#a64340] hover:bg-[#fbf0ef] transition-colors"
                        title="수업 및 관련 데이터 삭제"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* 종료된 수업 */}
        <div>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-bold text-[#2c251e] font-serif-kr flex items-center gap-2">
              <CheckCircle className="w-5 h-5 text-[#8c7b6d]" />
              종료된 수업 기록
            </h2>
            <span className="text-xs text-[#8c7b6d]">{endedLessons.length}개</span>
          </div>

          <div className="space-y-3">
            {endedLessons.map(lesson => (
              <div key={lesson.id} className="bg-[#fdfbf7] rounded-2xl border border-[#e2d5c3] p-5 shadow-xs">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="font-medium text-[#4a3d31] text-sm">{lesson.title}</h3>
                    <p className="text-xs text-[#8c7b6d] mt-0.5">
                      {lesson.createdAt.slice(0, 10)} · {lesson.poem.author} · 참여 {lesson.studentCount}명 · 응답 {lesson.responseCount}건 · 만료예정 {lesson.expiresAt.slice(0, 10)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Link
                      href={`/teacher/lesson/${lesson.id}/results`}
                      className="text-xs font-semibold text-[#8c6d46] hover:text-[#423326] px-3 py-1.5 rounded-lg bg-[#efe5d5]"
                    >
                      결과 보기 →
                    </Link>
                    <button
                      onClick={() => handleToggleClassStatus(lesson)}
                      className="text-xs text-[#4d704d] hover:underline px-2 py-1"
                    >
                      재개
                    </button>
                    <button
                      onClick={() => handleDeleteClass(lesson)}
                      className="text-xs text-[#a64340] hover:underline px-2 py-1"
                    >
                      삭제
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </main>

      {qrLesson && (
        <LessonQrModal
          code={qrLesson.code}
          title={qrLesson.title}
          onClose={() => setQrLesson(null)}
        />
      )}
    </div>
  );
}
