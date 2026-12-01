'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Feather, ArrowLeft, Hash, User, ArrowRight, AlertCircle, ShieldCheck } from 'lucide-react';
import { apiFetch } from '@/app/lib/api-client';
import { setStudentSession } from '@/app/lib/storage';

interface LessonPreview {
  id: string;
  title: string;
  code: string;
  poemTitle: string;
  poemAuthor: string;
  activityCount: number;
}

function JoinPageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialQueryCode = (searchParams.get('code') || '').trim().toUpperCase();

  const [step, setStep] = useState<'code' | 'nickname'>('code');
  const [code, setCode] = useState(initialQueryCode);
  const [nickname, setNickname] = useState('');
  const [error, setError] = useState('');
  const [selectedLesson, setSelectedLesson] = useState<LessonPreview | null>(null);
  const [checkingCode, setCheckingCode] = useState(Boolean(initialQueryCode));
  const [joining, setJoining] = useState(false);

  // QR 코드(/join?code=XXXXXX) 스캔 접속 시 자동으로 참여 코드 검증 후 별명 입력 단계로 이동
  useEffect(() => {
    if (!initialQueryCode) return;
    let cancelled = false;
    apiFetch<{ ok: true; lesson: LessonPreview }>(
      `/api/student/join?code=${encodeURIComponent(initialQueryCode)}`
    ).then(res => {
      if (cancelled) return;
      setCheckingCode(false);
      if (!res.ok) {
        setError(res.message);
        return;
      }
      setSelectedLesson(res.data.lesson);
      setStep('nickname');
    });
    return () => {
      cancelled = true;
    };
  }, [initialQueryCode]);

  // 1. 서버 검증 기반 참여 코드 유효성 검사
  const handleCodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const trimmed = code.trim().toUpperCase();
    if (!trimmed) {
      setError('선생님께 전달받은 참여 코드를 입력해 주세요.');
      return;
    }

    setCheckingCode(true);
    const res = await apiFetch<{ ok: true; lesson: LessonPreview }>(
      `/api/student/join?code=${encodeURIComponent(trimmed)}`
    );
    setCheckingCode(false);

    if (!res.ok) {
      setError(res.message);
      return;
    }

    setSelectedLesson(res.data.lesson);
    setStep('nickname');
  };

  // 2. 별명 입력 및 HttpOnly 학생 세션 발급 후 입장
  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const trimmedNickname = nickname.trim();
    if (!trimmedNickname) {
      setError('수업에서 동료들과 소통할 별명을 입력해주세요.');
      return;
    }
    if (trimmedNickname.length < 2 || trimmedNickname.length > 12) {
      setError('별명은 2글자 이상 12글자 이하로 입력해주세요.');
      return;
    }
    if (!selectedLesson) return;

    setJoining(true);
    const res = await apiFetch<{
      ok: true;
      session: {
        studentId: string;
        classId: string;
        classCode: string;
        nickname: string;
        expiresAt: string;
      };
    }>('/api/student/join', {
      method: 'POST',
      body: JSON.stringify({
        code: selectedLesson.code,
        nickname: trimmedNickname,
      }),
    });

    if (!res.ok) {
      setError(res.message);
      setJoining(false);
      return;
    }

    setStudentSession({
      nickname: res.data.session.nickname,
      lessonId: res.data.session.classId,
      lessonCode: res.data.session.classCode,
      joinedAt: new Date().toISOString(),
    });

    router.push(`/student/lesson/${res.data.session.classId}`);
  };

  const SUGGESTIONS = ['봄날시인', '노을감성', '푸른파도', '아침이슬', '겨울별', '산바람', '구름산책', '들꽃향기'];

  return (
    <div className="min-h-screen bg-[#faf7f2] flex flex-col justify-between">
      {/* 헤더 */}
      <header className="bg-[#fdfbf7] border-b border-[#e8ded0] px-5 py-4 sticky top-0 z-10 shadow-xs">
        <div className="max-w-md mx-auto flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2 text-[#2c251e]">
            <Feather className="w-5 h-5 text-[#8c6d46]" />
            <span className="font-bold tracking-widest font-serif-kr text-base text-[#3c2f24]">시선(詩線)</span>
          </Link>
          <Link href="/" className="flex items-center gap-1 text-xs text-[#73604f] hover:text-[#2c251e] font-semibold">
            <ArrowLeft className="w-4 h-4" />
            홈으로
          </Link>
        </div>
      </header>

      {/* 모바일 우선 메인 입장 카드 */}
      <main className="flex-1 flex items-center justify-center px-4 py-8">
        <div className="w-full max-w-md">
          {step === 'code' && (
            <div className="fade-in space-y-6">
              <div className="text-center">
                <div className="w-14 h-14 bg-[#8c6d46] text-[#faf7f2] rounded-2xl flex items-center justify-center mx-auto mb-3.5 shadow-sm">
                  <Hash className="w-7 h-7" />
                </div>
                <h1 className="text-2xl font-bold text-[#2c251e] font-serif-kr">시선 수업 참여하기</h1>
                <p className="text-[#7c6957] text-xs md:text-sm mt-1">
                  QR 코드를 스캔하거나 6자리 참여 코드를 입력하세요. 회원가입 없이 안전한 세션으로 입장합니다.
                </p>
              </div>

              <div className="bg-[#fdfbf7] rounded-3xl shadow-sm border border-[#e2d5c3] p-6 md:p-8 space-y-5">
                <form onSubmit={handleCodeSubmit} className="space-y-4">
                  <div>
                    <label className="block text-xs font-bold text-[#4a3f35] mb-2 uppercase tracking-wider">
                      수업 참여 코드 (대소문자 무관)
                    </label>
                    <input
                      type="text"
                      value={code}
                      onChange={e => {
                        setCode(e.target.value.toUpperCase());
                        if (error) setError('');
                      }}
                      placeholder="예: POEM24"
                      maxLength={8}
                      autoFocus
                      className="w-full border-2 border-[#d8c9b3] bg-white rounded-2xl px-4 py-3.5 text-center text-2xl md:text-3xl font-mono font-extrabold tracking-widest focus:outline-none focus:ring-2 focus:ring-[#8c6d46]/30 focus:border-[#8c6d46] transition-all uppercase text-[#2c251e]"
                    />
                  </div>

                  {error && (
                    <div className="bg-[#fbeeed] border border-[#f2cbca] rounded-2xl p-3.5 text-xs text-[#a64340] leading-relaxed flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span className="whitespace-pre-line">{error}</span>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={checkingCode}
                    className="w-full min-h-[48px] bg-[#3f3227] hover:bg-[#2b2118] text-[#faf7f2] py-3.5 rounded-2xl font-bold text-base transition-colors shadow-xs disabled:opacity-60 flex items-center justify-center gap-2"
                  >
                    {checkingCode ? '수업 코드 확인 중...' : '수업 찾기 및 확인'}
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </form>

                <div className="pt-4 border-t border-[#eee4d5] text-center">
                  <span className="text-xs text-[#8c7b6d] block mb-2 font-medium">체험용 활성 데모 코드</span>
                  <div className="flex justify-center gap-2">
                    {['POEM24', 'STAR77'].map(c => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => {
                          setCode(c);
                          setError('');
                        }}
                        className="text-xs font-mono font-bold bg-[#efe5d5] hover:bg-[#e2d3be] px-3.5 py-2 rounded-xl text-[#4a392b] transition-colors border border-[#ded0be]"
                      >
                        {c}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {step === 'nickname' && selectedLesson && (
            <div className="fade-in space-y-5">
              <div className="text-center">
                <div className="w-14 h-14 bg-[#423326] text-[#faf7f2] rounded-2xl flex items-center justify-center mx-auto mb-3 shadow-sm">
                  <User className="w-7 h-7 text-[#d8c4a9]" />
                </div>
                <h1 className="text-2xl font-bold text-[#2c251e] font-serif-kr">수업 별명 정하기</h1>
                <p className="text-[#7c6957] text-xs md:text-sm mt-1">
                  이름이나 학번 등 개인정보 대신 수업에서 쓸 별명만 입력합니다.
                </p>
              </div>

              <div className="bg-[#efe5d5] border border-[#dfd2bf] text-[#2c251e] rounded-3xl p-5 text-center shadow-xs space-y-1">
                <span className="text-[11px] font-bold text-[#8c6d46] uppercase tracking-wider block">입장할 수업 정보</span>
                <h3 className="font-bold font-serif-kr text-lg md:text-xl text-[#2c251e]">
                  {selectedLesson.poemTitle}
                </h3>
                <p className="text-xs text-[#6e5845]">
                  {selectedLesson.poemAuthor} · 활동 {selectedLesson.activityCount}개 구성
                </p>
                <div className="pt-2 text-[11px] text-[#8c7662]">
                  참여 코드: <span className="font-mono font-bold text-[#3f3227]">{selectedLesson.code}</span>
                </div>
              </div>

              <div className="bg-[#fdfbf7] rounded-3xl shadow-sm border border-[#e2d5c3] p-6 md:p-8 space-y-5">
                <form onSubmit={handleJoin} className="space-y-4">
                  <div>
                    <label className="block text-xs font-bold text-[#4a3f35] mb-2 uppercase tracking-wider">
                      나의 별명 (2~12자)
                    </label>
                    <input
                      type="text"
                      value={nickname}
                      onChange={e => {
                        setNickname(e.target.value);
                        if (error) setError('');
                      }}
                      placeholder="감성적인 문학 별명을 지어보세요"
                      maxLength={12}
                      autoFocus
                      className="w-full border-2 border-[#d8c9b3] bg-white rounded-2xl px-4 py-3 text-sm md:text-base focus:outline-none focus:ring-2 focus:ring-[#8c6d46]/30 focus:border-[#8c6d46] transition-all text-[#2c251e]"
                    />
                  </div>

                  <div>
                    <span className="text-xs text-[#8c7b6d] mb-2 block font-medium">추천 별명 (터치하여 선택):</span>
                    <div className="flex flex-wrap gap-1.5">
                      {SUGGESTIONS.map(s => (
                        <button
                          key={s}
                          type="button"
                          onClick={() => {
                            setNickname(s);
                            if (error) setError('');
                          }}
                          className="text-xs bg-[#efe5d5] hover:bg-[#e2d3be] text-[#5c4a39] px-2.5 py-1.5 rounded-xl transition-colors font-medium border border-[#e2d5c3]"
                        >
                          {s}
                        </button>
                      ))}
                    </div>
                  </div>

                  {error && (
                    <div className="bg-[#fbeeed] border border-[#f2cbca] rounded-2xl p-3 text-xs text-[#a64340] flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{error}</span>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={joining}
                    className="w-full min-h-[48px] bg-[#3f3227] hover:bg-[#2b2118] text-[#faf7f2] py-3.5 rounded-2xl font-bold text-base transition-colors shadow-xs disabled:opacity-50 flex items-center justify-center gap-2"
                  >
                    {joining ? '수업 입장 중...' : '수업 시작하기'}
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </form>

                <button
                  type="button"
                  onClick={() => {
                    setStep('code');
                    setError('');
                  }}
                  className="w-full text-center text-xs text-[#8c7662] hover:text-[#2c251e] font-medium"
                >
                  다른 참여 코드 입력하기
                </button>
              </div>
            </div>
          )}
        </div>
      </main>

      <footer className="py-4 text-center text-[11px] text-[#8c7b6d] flex items-center justify-center gap-1.5">
        <ShieldCheck className="w-3.5 h-3.5 text-[#5e825e]" />
        <span>최소 개인정보 수집(별명만 사용) · 수업별 접근 격리 보호</span>
      </footer>
    </div>
  );
}

export default function JoinPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#faf7f2] flex items-center justify-center p-4 text-sm text-[#8c7662]">
          수업 참여 화면을 불러오는 중...
        </div>
      }
    >
      <JoinPageInner />
    </Suspense>
  );
}
