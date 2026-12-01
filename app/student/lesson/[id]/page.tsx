'use client';

import { use, useState, useEffect, useCallback, Suspense } from 'react';
import Link from 'next/link';
import {
  Feather, ChevronRight, ChevronLeft, Check, BookOpen,
  Send, CheckCircle2, Search, Thermometer, Sparkles,
  Tag, Swords, Share2, ThumbsUp, AlertCircle, RefreshCw,
  Edit2, Lock
} from 'lucide-react';
import type { Poem } from '@/app/lib/poems';
import type { Activity } from '@/app/lib/data';
import type { ActivityType } from '@/app/lib/activities';
import { apiFetch } from '@/app/lib/api-client';
import { broadcastStudentResponse } from '@/app/lib/supabase';

interface StudentClassViewData {
  ok: true;
  student: {
    id: string;
    nickname: string;
    classId: string;
    sessionExpiresAt: string;
  };
  lesson: {
    id: string;
    title: string;
    code: string;
    status: 'active' | 'ended' | 'draft';
    allowResponseEdit: boolean;
    poem: Poem;
    activities: Activity[];
  };
  myResponses: Array<{
    id: string;
    activityId: string;
    answer: string;
    meta: Record<string, unknown>;
    submittedAt: string;
    updatedAt: string;
    isSubmitted: boolean;
  }>;
  peerResponses: Array<{
    id: string;
    studentNickname: string;
    activityId: string;
    answer: string;
    submittedAt: string;
  }>;
}

export default function StudentLessonPage({ params }: PageProps<'/student/lesson/[id]'>) {
  return (
    <Suspense fallback={
      <div className="min-h-screen bg-[#faf7f2] flex items-center justify-center p-4">
        <div className="text-center space-y-2">
          <div className="w-8 h-8 border-2 border-[#8c6d46] border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm text-[#8c7662]">수업 활동을 불러오는 중...</p>
        </div>
      </div>
    }>
      <StudentLessonContent params={params as never} />
    </Suspense>
  );
}

function StudentLessonContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);

  const [loading, setLoading] = useState(true);
  const [accessError, setAccessError] = useState<{ code: string; message: string } | null>(null);
  const [lessonData, setLessonData] = useState<StudentClassViewData['lesson'] | null>(null);
  const [studentNickname, setStudentNickname] = useState<string>('');
  const [peerResponses, setPeerResponses] = useState<StudentClassViewData['peerResponses']>([]);

  const [currentActivityIdx, setCurrentActivityIdx] = useState(0);
  const [showPoem, setShowPoem] = useState(false);
  const [allDone, setAllDone] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');

  // 활동별 서술형 답변 및 제출/수정 상태
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [submittedMap, setSubmittedMap] = useState<Record<string, boolean>>({});
  const [editingMap, setEditingMap] = useState<Record<string, boolean>>({});

  // 6종 활동별 입력 메타데이터
  const [wordDetectiveWord, setWordDetectiveWord] = useState<Record<string, string>>({});
  const [emotionSelected, setEmotionSelected] = useState<Record<string, string>>({});
  const [emotionTemp, setEmotionTemp] = useState<Record<string, number>>({});
  const [expressionTypeSelected, setExpressionTypeSelected] = useState<Record<string, string>>({});
  const [expressionPhrase, setExpressionPhrase] = useState<Record<string, string>>({});
  const [oneWordKeyword, setOneWordKeyword] = useState<Record<string, string>>({});
  const [battleChoice, setBattleChoice] = useState<Record<string, 'A' | 'B' | null>>({});
  const [peerLiked, setPeerLiked] = useState<Record<string, boolean>>({});

  const applyLoadedPayload = useCallback((data: StudentClassViewData) => {
    setLessonData(data.lesson);
    setStudentNickname(data.student.nickname);
    setPeerResponses(data.peerResponses);

    const initAnswers: Record<string, string> = {};
    const initSubmitted: Record<string, boolean> = {};
    const initWords: Record<string, string> = {};
    const initEmotions: Record<string, string> = {};
    const initTemps: Record<string, number> = {};
    const initExpTypes: Record<string, string> = {};
    const initExpPhrases: Record<string, string> = {};
    const initKeywords: Record<string, string> = {};
    const initBattles: Record<string, 'A' | 'B' | null> = {};

    data.myResponses.forEach(r => {
      initAnswers[r.activityId] = r.answer;
      initSubmitted[r.activityId] = true;
      const m = r.meta || {};
      if (typeof m.selectedWord === 'string') initWords[r.activityId] = m.selectedWord;
      if (typeof m.emotion === 'string') initEmotions[r.activityId] = m.emotion;
      if (typeof m.temperature === 'number') initTemps[r.activityId] = m.temperature;
      if (typeof m.expressionType === 'string') initExpTypes[r.activityId] = m.expressionType;
      if (typeof m.selectedPhrase === 'string') initExpPhrases[r.activityId] = m.selectedPhrase;
      if (typeof m.coreKeyword === 'string') initKeywords[r.activityId] = m.coreKeyword;
      if (m.battleChoice === 'A' || m.battleChoice === 'B') initBattles[r.activityId] = m.battleChoice;
    });

    setAnswers(initAnswers);
    setSubmittedMap(initSubmitted);
    setWordDetectiveWord(initWords);
    setEmotionSelected(initEmotions);
    setEmotionTemp(initTemps);
    setExpressionTypeSelected(initExpTypes);
    setExpressionPhrase(initExpPhrases);
    setOneWordKeyword(initKeywords);
    setBattleChoice(initBattles);
  }, []);

  const loadClassData = useCallback(async () => {
    setLoading(true);
    setAccessError(null);
    const res = await apiFetch<StudentClassViewData>(`/api/student/classes/${id}`);
    if (!res.ok) {
      setAccessError({ code: res.code, message: res.message });
      setLoading(false);
      return;
    }
    applyLoadedPayload(res.data);
    setLoading(false);
  }, [id, applyLoadedPayload]);

  const refreshPeersOnly = async () => {
    const res = await apiFetch<StudentClassViewData>(`/api/student/classes/${id}`);
    if (res.ok) {
      setPeerResponses(res.data.peerResponses);
      setLessonData(res.data.lesson);
    }
  };

  useEffect(() => {
    let cancelled = false;
    apiFetch<StudentClassViewData>(`/api/student/classes/${id}`).then(res => {
      if (cancelled) return;
      if (!res.ok) {
        setAccessError({ code: res.code, message: res.message });
        setLoading(false);
        return;
      }
      setAccessError(null);
      applyLoadedPayload(res.data);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [id, applyLoadedPayload]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#faf7f2] flex items-center justify-center p-4">
        <div className="text-center space-y-2">
          <div className="w-8 h-8 border-2 border-[#8c6d46] border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm text-[#8c7662]">수업 세션 및 권한을 확인하고 있습니다...</p>
        </div>
      </div>
    );
  }

  if (accessError || !lessonData) {
    const isNetwork = accessError?.code === 'NETWORK_ERROR';
    return (
      <div className="min-h-screen bg-[#faf7f2] flex items-center justify-center p-5">
        <div className="max-w-md w-full bg-[#fdfbf7] rounded-3xl border border-[#e2d5c3] p-7 text-center space-y-4 shadow-sm">
          <div className="w-12 h-12 rounded-2xl bg-[#fbeeed] text-[#a64340] flex items-center justify-center mx-auto">
            <AlertCircle className="w-6 h-6" />
          </div>
          <h1 className="text-lg md:text-xl font-bold text-[#2c251e] font-serif-kr">
            {accessError?.code === 'FORBIDDEN_CLASS'
              ? '접근 권한이 없는 수업입니다'
              : accessError?.code === 'SESSION_EXPIRED'
              ? '수업 세션이 만료되었습니다'
              : isNetwork
              ? '네트워크 연결 오류'
              : '수업 입장이 필요합니다'}
          </h1>
          <p className="text-xs md:text-sm text-[#73604f] leading-relaxed">
            {accessError?.message || '참여 코드를 통해 먼저 수업에 입장해 주세요.'}
          </p>
          <div className="flex flex-col sm:flex-row gap-2 justify-center pt-2">
            {isNetwork ? (
              <button
                onClick={loadClassData}
                className="inline-flex items-center justify-center gap-1.5 bg-[#3f3227] text-[#faf7f2] px-5 py-3 rounded-xl text-xs md:text-sm font-bold"
              >
                <RefreshCw className="w-4 h-4" />
                다시 연결하기
              </button>
            ) : null}
            <Link
              href="/join"
              className="inline-flex items-center justify-center bg-[#3f3227] text-[#faf7f2] px-5 py-3 rounded-xl text-xs md:text-sm font-bold hover:bg-[#2b2118]"
            >
              참여 코드 입력 화면으로 이동
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const lesson = lessonData;
  const activity = lesson.activities[currentActivityIdx];
  const totalActivities = lesson.activities.length;
  const currentAnswer = answers[activity.id] || '';
  const isSubmitted = submittedMap[activity.id] || false;
  const isEditing = editingMap[activity.id] || false;
  const currentType: ActivityType = activity.type || 'word-detective';
  const isLessonEnded = lesson.status === 'ended';

  const handleSubmit = async () => {
    if (!currentAnswer.trim() || submitting) return;
    setSubmitError('');
    setSubmitting(true);

    const meta: Record<string, unknown> = {};
    if (currentType === 'word-detective') meta.selectedWord = wordDetectiveWord[activity.id];
    if (currentType === 'emotion-thermometer') {
      meta.emotion = emotionSelected[activity.id] || '공감';
      meta.temperature = emotionTemp[activity.id] || 3;
    }
    if (currentType === 'expression-hunter') {
      meta.expressionType = expressionTypeSelected[activity.id];
      meta.selectedPhrase = expressionPhrase[activity.id];
    }
    if (currentType === 'one-word-review') meta.coreKeyword = oneWordKeyword[activity.id];
    if (currentType === 'interpretation-battle') meta.battleChoice = battleChoice[activity.id];

    const res = await apiFetch<{ ok: true; response: Record<string, unknown> }>(
      '/api/student/responses',
      {
        method: 'POST',
        body: JSON.stringify({
          classId: lesson.id,
          activityId: activity.id,
          answer: currentAnswer.trim(),
          meta,
          mode: isEditing ? 'update' : 'create',
        }),
      }
    );

    setSubmitting(false);

    if (!res.ok) {
      setSubmitError(res.message);
      if (res.code === 'DUPLICATE_RESPONSE') {
        setSubmittedMap(prev => ({ ...prev, [activity.id]: true }));
        setEditingMap(prev => ({ ...prev, [activity.id]: false }));
      }
      return;
    }

    broadcastStudentResponse(res.data.response);
    setSubmittedMap(prev => ({ ...prev, [activity.id]: true }));
    setEditingMap(prev => ({ ...prev, [activity.id]: false }));

    if (currentActivityIdx === totalActivities - 1) {
      setTimeout(() => setAllDone(true), 400);
    }
  };

  const handleEditClick = () => {
    setSubmitError('');
    if (!lesson.allowResponseEdit) {
      setSubmitError('선생님께서 과제 제출 후 수정을 제한하도록 설정하셨습니다.');
      return;
    }
    if (isLessonEnded) {
      setSubmitError('종료된 수업에서는 답변을 수정할 수 없습니다.');
      return;
    }
    setSubmittedMap(prev => ({ ...prev, [activity.id]: false }));
    setEditingMap(prev => ({ ...prev, [activity.id]: true }));
  };

  const goNext = () => {
    setSubmitError('');
    if (currentActivityIdx < totalActivities - 1) {
      setCurrentActivityIdx(prev => prev + 1);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const goPrev = () => {
    setSubmitError('');
    if (currentActivityIdx > 0) {
      setCurrentActivityIdx(prev => prev - 1);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const renderActivityIcon = (type?: ActivityType) => {
    switch (type) {
      case 'word-detective': return <Search className="w-5 h-5" />;
      case 'emotion-thermometer': return <Thermometer className="w-5 h-5" />;
      case 'expression-hunter': return <Sparkles className="w-5 h-5" />;
      case 'one-word-review': return <Tag className="w-5 h-5" />;
      case 'interpretation-battle': return <Swords className="w-5 h-5" />;
      case 'appreciation-expand': return <Share2 className="w-5 h-5" />;
      default: return <Sparkles className="w-5 h-5" />;
    }
  };

  if (allDone) {
    return (
      <div className="min-h-screen bg-[#faf7f2] flex flex-col justify-between p-4 md:p-8">
        <div className="max-w-md mx-auto w-full my-auto text-center fade-in space-y-4">
          <div className="w-20 h-20 bg-[#e7eee7] rounded-3xl flex items-center justify-center mx-auto mb-2 border border-[#cfdfcf] text-[#4d704d] shadow-xs">
            <CheckCircle2 className="w-10 h-10" />
          </div>

          <h1 className="text-2xl font-bold text-[#2c251e] font-serif-kr">
            모든 활동 과제를 마쳤습니다!
          </h1>
          <p className="text-xs md:text-sm text-[#6d5b4a] leading-relaxed">
            <span className="font-bold text-[#2c251e]">{studentNickname}</span> 학생, 《{lesson.poem.title}》의 감상 활동이 서버 데이터베이스에 안전하게 저장되었습니다.
          </p>

          <div className="bg-[#fdfbf7] rounded-3xl border border-[#e2d5c3] p-5 text-left shadow-xs space-y-2">
            <div className="flex items-center justify-between pb-2 border-b border-[#eee4d5]">
              <span className="text-xs font-bold text-[#8c7662]">제출 현황</span>
              <span className="text-xs font-bold text-[#4d704d]">
                {Object.values(submittedMap).filter(Boolean).length}/{lesson.activities.length}개 제출됨
              </span>
            </div>
            {lesson.activities.map((a, i) => (
              <div key={a.id} className="flex items-center justify-between py-1.5 text-xs text-[#4a3d31]">
                <div className="flex items-center gap-2">
                  <Check className={`w-3.5 h-3.5 shrink-0 ${submittedMap[a.id] ? 'text-[#4d704d]' : 'text-[#c2b2a0]'}`} />
                  <span className="font-medium">{i + 1}. {a.name}</span>
                </div>
                <span className="text-[#8c7662] text-[11px] font-mono">
                  {submittedMap[a.id] ? '저장됨' : '미제출'}
                </span>
              </div>
            ))}
          </div>

          <div className="pt-2 flex flex-col sm:flex-row gap-2 justify-center">
            <button
              onClick={() => {
                setAllDone(false);
                setCurrentActivityIdx(0);
              }}
              className="w-full min-h-[48px] bg-[#efe5d5] hover:bg-[#e2d5be] text-[#4a392b] rounded-2xl font-bold text-xs md:text-sm transition-colors border border-[#d8c8b4]"
            >
              내 답변 다시 확인하기
            </button>
            <Link
              href="/"
              className="w-full min-h-[48px] inline-flex items-center justify-center bg-[#3f3227] hover:bg-[#2b2118] text-[#faf7f2] rounded-2xl font-bold text-xs md:text-sm transition-colors shadow-xs"
            >
              시선 메인으로 가기
            </Link>
          </div>
        </div>

        <footer className="py-4 text-center text-[11px] text-[#8c7b6d]">
          응답은 서버 DB에 안전하게 저장되었으며 선생님 화면에 반영됩니다.
        </footer>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#faf7f2] flex flex-col justify-between">
      {/* 1. 모바일 최적화 상단 바 */}
      <header className="bg-[#382d23] text-[#faf7f2] px-4 py-3 sticky top-0 z-20 shadow-xs">
        <div className="max-w-2xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Feather className="w-4 h-4 text-[#d8c4a9]" />
            <span className="font-bold tracking-widest font-serif-kr text-sm">시선(詩線)</span>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <span className="bg-[#4d3f32] text-[#d8cdbf] px-2.5 py-1 rounded-full font-mono text-[11px]">
              {lesson.code}
            </span>
            <span className="text-[#d8c4a9] font-semibold text-xs truncate max-w-[90px]">
              {studentNickname}
            </span>
          </div>
        </div>
      </header>

      {/* 2. 수업 작품 및 진행 프로그레스 바 */}
      <div className="bg-[#fdfbf7] border-b border-[#e8ded0] sticky top-[48px] z-10 shadow-2xs">
        <div className="max-w-2xl mx-auto px-4 py-2.5">
          <div className="flex items-center justify-between mb-1.5">
            <div className="truncate mr-2">
              <span className="text-[10px] text-[#8c7b6d] block">학습 작품</span>
              <h2 className="text-xs md:text-sm font-bold text-[#2c251e] font-serif-kr truncate">
                {lesson.poem.title} · {lesson.poem.author}
              </h2>
            </div>
            <div className="text-right shrink-0">
              <span className="text-xs text-[#8c6d46] font-extrabold">
                {currentActivityIdx + 1} <span className="text-[#a69280] font-normal">/ {totalActivities}</span>
              </span>
            </div>
          </div>

          <div className="flex gap-1.5">
            {lesson.activities.map((a, i) => (
              <button
                key={a.id}
                type="button"
                onClick={() => {
                  setSubmitError('');
                  setCurrentActivityIdx(i);
                }}
                className={`flex-1 h-2 rounded-full transition-all ${
                  submittedMap[a.id]
                    ? 'bg-[#4d704d]'
                    : i === currentActivityIdx
                    ? 'bg-[#8c6d46]'
                    : 'bg-[#e5dac9]'
                }`}
                title={`${i + 1}번 활동: ${a.name}`}
              />
            ))}
          </div>
        </div>
      </div>

      {/* 3. 본문 */}
      <main className="flex-1 max-w-2xl mx-auto w-full px-4 py-5 space-y-4">
        {isLessonEnded && (
          <div className="bg-[#fbf0ef] border border-[#ebd2ce] text-[#a64340] rounded-2xl p-3.5 text-xs flex items-center gap-2">
            <Lock className="w-4 h-4 shrink-0" />
            <span>선생님께서 이 수업을 종료하셨습니다. 작성한 내용 확인만 가능하며 새 제출/수정은 제한됩니다.</span>
          </div>
        )}

        {/* 작품 원문 열람 토글 */}
        <div className="bg-[#fdfbf7] rounded-2xl border border-[#e2d5c3] overflow-hidden shadow-xs">
          <button
            type="button"
            onClick={() => setShowPoem(v => !v)}
            className="w-full flex items-center justify-between p-3.5 text-left text-xs md:text-sm font-bold text-[#8c6d46] hover:bg-[#faf4ea] transition-colors"
          >
            <div className="flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-[#8c6d46]" />
              <span>《{lesson.poem.title}》 시 원문 {showPoem ? '접기' : '펼쳐보기'}</span>
            </div>
            <span className="text-[11px] text-[#8c7b6d] font-normal">
              {showPoem ? '▲ 닫기' : '▼ 펼치기'}
            </span>
          </button>

          {showPoem && (
            <div className="p-5 border-t border-[#eee4d5] bg-[#faf6f0] fade-in max-h-72 overflow-y-auto">
              <div className="text-[11px] text-[#8c7662] mb-3 pb-2 border-b border-[#e8ded0] flex justify-between">
                <span>{lesson.poem.genre}</span>
                <span>출처: {lesson.poem.collection} ({lesson.poem.year})</span>
              </div>
              <pre className="poem-text text-[#2c251e] text-sm leading-loose whitespace-pre-line font-serif-kr">
                {lesson.poem.content || lesson.poem.copyrightNotice || '원문은 교과서 및 공식 도서관 자료를 참조해 주세요.'}
              </pre>
            </div>
          )}
        </div>

        {/* 현재 활동 카드 */}
        <div className="bg-[#fdfbf7] rounded-3xl border border-[#e2d5c3] shadow-xs overflow-hidden">
          <div className="bg-[#efe5d5] border-b border-[#dfd2bf] px-5 py-3.5 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 bg-[#8c6d46] text-white rounded-xl flex items-center justify-center shrink-0 shadow-2xs">
                {renderActivityIcon(currentType)}
              </div>
              <div>
                <span className="text-[10px] text-[#8c6d46] font-bold uppercase tracking-wider block">
                  활동 {currentActivityIdx + 1}
                </span>
                <h3 className="text-[#2c251e] font-bold text-base">{activity.name}</h3>
              </div>
            </div>

            {isSubmitted ? (
              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#3e683e] bg-[#e5eee5] px-2.5 py-1 rounded-full border border-[#cfdfcf]">
                <Check className="w-3 h-3" /> 제출 완료
              </span>
            ) : (
              <span className="text-[11px] text-[#8c7b6d] bg-[#faf4ea] px-2.5 py-1 rounded-full border border-[#ded1be]">
                작성 중
              </span>
            )}
          </div>

          <div className="p-5 space-y-4">
            <div className="bg-[#f6eee3] border border-[#e8ded0] rounded-2xl p-3.5">
              <span className="text-[10px] font-bold text-[#8c6d46] block mb-1">선생님의 질문 안내:</span>
              <p className="text-xs md:text-sm text-[#4a3f35] leading-relaxed font-medium">
                {activity.customPrompt || activity.description}
              </p>
            </div>

            {currentType === 'word-detective' && (
              <div className="space-y-2 p-3.5 bg-[#fbf7f0] rounded-2xl border border-[#ede2d2]">
                <label className="text-xs font-bold text-[#6e5845] flex items-center gap-1.5">
                  <Search className="w-3.5 h-3.5 text-[#8c6d46]" />
                  내가 선택하거나 발견한 시어:
                </label>
                <input
                  type="text"
                  disabled={isSubmitted || isLessonEnded}
                  value={wordDetectiveWord[activity.id] || ''}
                  onChange={e => setWordDetectiveWord(prev => ({ ...prev, [activity.id]: e.target.value }))}
                  placeholder="작품 속 시어를 입력하세요"
                  className="w-full min-h-[44px] border border-[#d8c9b3] bg-white rounded-xl px-3 py-2 text-xs md:text-sm text-[#2c251e] disabled:bg-[#f5ede2]"
                />
              </div>
            )}

            {currentType === 'emotion-thermometer' && (
              <div className="space-y-3.5 p-3.5 bg-[#fbf7f0] rounded-2xl border border-[#ede2d2]">
                <div>
                  <label className="text-xs font-bold text-[#6e5845] block mb-2">
                    1. 화자 또는 나의 감정을 선택하세요:
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {['애틋함/그리움', '쓸쓸함/외로움', '희망/벅참', '불안/고뇌', '비장함/결연함', '평화/따스함', '분노/저항'].map(emo => (
                      <button
                        key={emo}
                        type="button"
                        disabled={isSubmitted || isLessonEnded}
                        onClick={() => setEmotionSelected(prev => ({ ...prev, [activity.id]: emo }))}
                        className={`min-h-[36px] text-xs px-3 py-1.5 rounded-xl border transition-all ${
                          emotionSelected[activity.id] === emo
                            ? 'bg-[#8c6d46] text-white border-[#8c6d46] font-bold shadow-2xs'
                            : 'bg-white border-[#d8c9b3] text-[#5c4a39] hover:bg-[#ede3d3]'
                        }`}
                      >
                        {emo}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-xs font-bold text-[#6e5845]">2. 감정 온도 강도 설정:</span>
                    <span className="text-xs font-bold text-[#8c6d46]">
                      {emotionTemp[activity.id] || 3}단계
                    </span>
                  </div>
                  <div className="flex gap-1.5">
                    {[1, 2, 3, 4, 5].map(level => (
                      <button
                        key={level}
                        type="button"
                        disabled={isSubmitted || isLessonEnded}
                        onClick={() => setEmotionTemp(prev => ({ ...prev, [activity.id]: level }))}
                        className={`flex-1 min-h-[40px] rounded-xl text-xs font-bold transition-all ${
                          (emotionTemp[activity.id] || 3) >= level
                            ? 'bg-[#8c6d46] text-white shadow-2xs'
                            : 'bg-[#ede5d5] text-[#8c7b6d]'
                        }`}
                      >
                        {level}도
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {currentType === 'expression-hunter' && (
              <div className="space-y-3 p-3.5 bg-[#fbf7f0] rounded-2xl border border-[#ede2d2]">
                <div>
                  <label className="text-xs font-bold text-[#6e5845] block mb-2">
                    1. 발견한 표현 기법을 고르세요:
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {['역설법(Paradox)', '반어법(Irony)', '공감각적 심상', '직유/은유(비유)', '의인법', '수미상관', '대조/대립'].map(exp => (
                      <button
                        key={exp}
                        type="button"
                        disabled={isSubmitted || isLessonEnded}
                        onClick={() => setExpressionTypeSelected(prev => ({ ...prev, [activity.id]: exp }))}
                        className={`min-h-[36px] text-xs px-2.5 py-1.5 rounded-xl border transition-all ${
                          expressionTypeSelected[activity.id] === exp
                            ? 'bg-[#8c6d46] text-white border-[#8c6d46] font-bold shadow-2xs'
                            : 'bg-white border-[#d8c9b3] text-[#5c4a39]'
                        }`}
                      >
                        {exp}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="text-xs font-bold text-[#6e5845] block mb-1">
                    2. 작품 속 해당 구절 입력:
                  </label>
                  <input
                    type="text"
                    disabled={isSubmitted || isLessonEnded}
                    value={expressionPhrase[activity.id] || ''}
                    onChange={e => setExpressionPhrase(prev => ({ ...prev, [activity.id]: e.target.value }))}
                    placeholder="해당 구절을 입력하세요"
                    className="w-full min-h-[44px] border border-[#d8c9b3] bg-white rounded-xl px-3 py-2 text-xs md:text-sm text-[#2c251e] disabled:bg-[#f5ede2]"
                  />
                </div>
              </div>
            )}

            {currentType === 'one-word-review' && (
              <div className="space-y-2 p-3.5 bg-[#fbf7f0] rounded-2xl border border-[#ede2d2]">
                <label className="text-xs font-bold text-[#6e5845] flex items-center gap-1.5">
                  <Tag className="w-3.5 h-3.5 text-[#8c6d46]" />
                  나만의 한 단어 키워드:
                </label>
                <input
                  type="text"
                  disabled={isSubmitted || isLessonEnded}
                  value={oneWordKeyword[activity.id] || ''}
                  onChange={e => setOneWordKeyword(prev => ({ ...prev, [activity.id]: e.target.value }))}
                  placeholder="시를 압축하는 단어 하나를 적어보세요"
                  className="w-full min-h-[44px] border border-[#d8c9b3] bg-white rounded-xl px-3 py-2 text-sm text-[#2c251e] font-bold disabled:bg-[#f5ede2]"
                />
              </div>
            )}

            {currentType === 'interpretation-battle' && (
              <div className="space-y-2.5 p-3.5 bg-[#fbf7f0] rounded-2xl border border-[#ede2d2]">
                <div className="text-xs text-[#8c6d46] font-bold mb-1">
                  논제: {activity.battleTopic || '작품 속 화자의 태도는 ‘체념’인가, ‘초극’인가?'}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={isSubmitted || isLessonEnded}
                    onClick={() => setBattleChoice(prev => ({ ...prev, [activity.id]: 'A' }))}
                    className={`min-h-[52px] p-3 rounded-2xl border text-left transition-all ${
                      battleChoice[activity.id] === 'A'
                        ? 'bg-[#3f3227] text-[#faf7f2] border-[#3f3227] shadow-xs'
                        : 'bg-white border-[#d8c9b3] text-[#4a3f35]'
                    }`}
                  >
                    <span className="text-xs font-bold block">
                      {activity.battleOptionA || '입장 A (체념과 순응)'}
                    </span>
                    <p className={`text-[11px] mt-0.5 ${
                      battleChoice[activity.id] === 'A' ? 'text-[#d8cdbf]' : 'text-[#705e4e]'
                    }`}>
                      {activity.battleOptionADesc || '본문의 슬픔과 수용적 어조에 주목'}
                    </p>
                  </button>

                  <button
                    type="button"
                    disabled={isSubmitted || isLessonEnded}
                    onClick={() => setBattleChoice(prev => ({ ...prev, [activity.id]: 'B' }))}
                    className={`min-h-[52px] p-3 rounded-2xl border text-left transition-all ${
                      battleChoice[activity.id] === 'B'
                        ? 'bg-[#8c6d46] text-white border-[#8c6d46] shadow-xs'
                        : 'bg-white border-[#d8c9b3] text-[#4a3f35]'
                    }`}
                  >
                    <span className="text-xs font-bold block">
                      {activity.battleOptionB || '입장 B (승화와 초극)'}
                    </span>
                    <p className={`text-[11px] mt-0.5 ${
                      battleChoice[activity.id] === 'B' ? 'text-[#f5ede2]' : 'text-[#705e4e]'
                    }`}>
                      {activity.battleOptionBDesc || '역설과 미래를 향한 다짐에 주목'}
                    </p>
                  </button>
                </div>
              </div>
            )}

            {currentType === 'appreciation-expand' && (
              <div className="space-y-2.5 p-3.5 bg-[#fbf7f0] rounded-2xl border border-[#ede2d2]">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#6e5845] block">
                    우리 반 친구들의 감상에 공감 표시를 해보세요:
                  </span>
                  <button
                    type="button"
                    onClick={refreshPeersOnly}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#8c6d46] hover:text-[#2c251e] bg-white px-2.5 py-1 rounded-lg border border-[#dfd2bf] shrink-0"
                  >
                    <RefreshCw className="w-3 h-3" />
                    새로고침
                  </button>
                </div>
                {peerResponses.length === 0 ? (
                  <p className="text-xs text-[#8c7b6d] bg-white p-3 rounded-xl border border-[#e5dac9]">
                    아직 공유된 다른 친구의 감상이 없습니다. 먼저 나의 감상을 작성해 보세요!
                  </p>
                ) : (
                  <div className="space-y-2">
                    {peerResponses.slice(0, 4).map((peer, i) => (
                      <div key={peer.id} className="p-3 bg-white rounded-xl border border-[#e5dac9] text-xs space-y-1">
                        <div className="flex items-center justify-between text-[#8c7662]">
                          <span className="font-semibold">{peer.studentNickname}</span>
                          <button
                            type="button"
                            onClick={() => setPeerLiked(prev => ({ ...prev, [`${activity.id}_${i}`]: !prev[`${activity.id}_${i}`] }))}
                            className={`min-h-[30px] inline-flex items-center gap-1 text-[11px] px-2.5 py-0.5 rounded-lg border transition-colors ${
                              peerLiked[`${activity.id}_${i}`]
                                ? 'bg-[#e5eee5] text-[#3e683e] border-[#cfdfcf] font-bold'
                                : 'bg-[#faf7f2] text-[#8c7b6d] border-[#dfd2bf]'
                            }`}
                          >
                            <ThumbsUp className="w-3 h-3" />
                            {peerLiked[`${activity.id}_${i}`] ? '공감 완료' : '공감하기'}
                          </button>
                        </div>
                        <p className="text-[#4a3d31] leading-relaxed">{peer.answer}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* 오류 안내 배너 */}
            {submitError && (
              <div className="bg-[#fbeeed] border border-[#f2cbca] rounded-2xl p-3.5 text-xs text-[#a64340] flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <div className="flex-1">
                  <p>{submitError}</p>
                </div>
              </div>
            )}

            {/* 서술형 이유 / 해석 작성 영역 */}
            <div>
              <label className="block text-xs font-bold text-[#4a3f35] mb-1.5">
                나의 생각과 근거 작성하기:
              </label>

              {isSubmitted ? (
                <div className="bg-[#eef5ee] border border-[#d2e4d2] rounded-2xl p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 text-[#3b663b] text-xs font-bold">
                      <Check className="w-4 h-4" />
                      제출 완료 (DB에 안전하게 저장되었습니다)
                    </div>
                    {lesson.allowResponseEdit && !isLessonEnded ? (
                      <button
                        type="button"
                        onClick={handleEditClick}
                        className="inline-flex items-center gap-1 text-xs text-[#8c6d46] hover:text-[#2c251e] font-semibold underline"
                      >
                        <Edit2 className="w-3 h-3" />
                        답변 수정하기
                      </button>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[11px] text-[#8c7b6d]">
                        <Lock className="w-3 h-3" /> 수정 불가 ({isLessonEnded ? '종료된 수업' : '교사 설정'})
                      </span>
                    )}
                  </div>

                  <p className="text-[#3c342d] text-xs md:text-sm whitespace-pre-line leading-relaxed bg-white/70 p-3 rounded-xl border border-[#d9e8d9]">
                    {currentAnswer}
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  <textarea
                    value={currentAnswer}
                    disabled={isLessonEnded}
                    onChange={e => {
                      setAnswers(prev => ({ ...prev, [activity.id]: e.target.value }));
                      if (submitError) setSubmitError('');
                    }}
                    placeholder="작품의 구절과 내 생각을 바탕으로 솔직하게 작성해 보세요..."
                    rows={4}
                    className="w-full border-2 border-[#d8c9b3] bg-white rounded-2xl p-3 text-xs md:text-sm focus:outline-none focus:ring-2 focus:ring-[#8c6d46]/30 text-[#2c251e] resize-none leading-relaxed disabled:bg-[#f5ede2]"
                  />
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] text-[#8c7b6d]">{currentAnswer.length}자 입력</span>
                    <button
                      type="button"
                      onClick={handleSubmit}
                      disabled={!currentAnswer.trim() || submitting || isLessonEnded}
                      className="min-h-[44px] inline-flex items-center gap-1.5 bg-[#3f3227] hover:bg-[#2b2118] text-[#faf7f2] px-5 py-2.5 rounded-xl text-xs font-bold transition-all disabled:opacity-40 shadow-xs"
                    >
                      <Send className="w-3.5 h-3.5" />
                      {submitting ? '저장 중...' : isEditing ? '수정 내용 저장하기' : '답변 제출하기'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* 이전 / 다음 활동 하단 네비게이션 */}
        <div className="flex items-center justify-between gap-3 pt-2">
          <button
            type="button"
            onClick={goPrev}
            disabled={currentActivityIdx === 0}
            className="min-h-[48px] flex-1 inline-flex items-center justify-center gap-1 border border-[#d8c9b3] bg-[#fdfbf7] rounded-2xl text-xs font-bold text-[#5c4a39] hover:bg-[#ede3d3] disabled:opacity-30"
          >
            <ChevronLeft className="w-4 h-4" />
            이전 활동
          </button>

          {currentActivityIdx < totalActivities - 1 ? (
            <button
              type="button"
              onClick={goNext}
              className="min-h-[48px] flex-1 inline-flex items-center justify-center gap-1 bg-[#3f3227] hover:bg-[#2b2118] text-[#faf7f2] rounded-2xl text-xs font-bold shadow-xs"
            >
              다음 활동
              <ChevronRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={async () => {
                if (!isSubmitted && currentAnswer.trim() && !isLessonEnded) {
                  await handleSubmit();
                } else {
                  setAllDone(true);
                }
              }}
              className="min-h-[48px] flex-1 inline-flex items-center justify-center gap-1 bg-[#4d704d] hover:bg-[#3d593d] text-white rounded-2xl text-xs font-bold shadow-xs"
            >
              전체 활동 완료
              <Check className="w-4 h-4" />
            </button>
          )}
        </div>
      </main>

      <footer className="py-3 text-center text-[10px] text-[#8c7b6d]">
        시선(詩線) 모바일 러닝 모드 · 별명: {studentNickname} · 수업 격리 세션 보호 중
      </footer>
    </div>
  );
}
