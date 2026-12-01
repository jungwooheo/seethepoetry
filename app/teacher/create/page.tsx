'use client';

import { useState, Suspense, useMemo, useEffect } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  Feather, ArrowLeft, ArrowRight,
  Clock, Check, ChevronDown, ChevronUp, Sparkles,
  Search, Thermometer, Tag,
  Swords, Share2, Trash2, Edit3, Copy, CheckCircle2,
  ArrowUpRight, AlertCircle, ShieldCheck
} from 'lucide-react';
import { POEMS, Poem } from '@/app/lib/poems';
import { ACTIVITY_TEMPLATES, ActivityTemplate } from '@/app/lib/activities';
import { apiFetch } from '@/app/lib/api-client';
import { LessonQrCard } from '@/app/components/LessonQrCode';

// 6종 활동 아이콘 매핑
const ACTIVITY_ICON_MAP: Record<string, React.ReactNode> = {
  Search: <Search className="w-5 h-5" />,
  Thermometer: <Thermometer className="w-5 h-5" />,
  Sparkles: <Sparkles className="w-5 h-5" />,
  Tag: <Tag className="w-5 h-5" />,
  Swords: <Swords className="w-5 h-5" />,
  Share2: <Share2 className="w-5 h-5" />,
};

interface CustomActivitySetting extends ActivityTemplate {
  configuredPrompt: string;
}

function CreateLessonInner() {
  const searchParams = useSearchParams();
  const initialPoemId = searchParams.get('poem') || '';

  // 6단계 진행 상태: 'title' -> 'poem' -> 'activity' -> 'order' -> 'customize' -> 'complete'
  const [step, setStep] = useState<number>(initialPoemId ? 2 : 1);
  
  // 1. 수업 제목
  const [lessonTitle, setLessonTitle] = useState('');
  
  // 2. 선택 작품
  const [selectedPoem, setSelectedPoem] = useState<Poem | null>(
    POEMS.find(p => p.id === initialPoemId) || null
  );
  const [poemSearchQuery, setPoemSearchQuery] = useState('');

  // 3. 선택된 활동 목록 (순서 및 질문 커스텀 상태 보존)
  const [selectedActivities, setSelectedActivities] = useState<CustomActivitySetting[]>([]);

  // 5. 질문 수정 중인 활성 활동 ID (모달/아코디언용)
  const [editingActivityId, setEditingActivityId] = useState<string | null>(null);

  // 6. 개설 완료 상태 데이터
  const [completedLesson, setCompletedLesson] = useState<{
    id: string;
    code: string;
    title: string;
    poemTitle: string;
    activityCount: number;
  } | null>(null);

  const [copied, setCopied] = useState(false);
  const [retentionDays, setRetentionDays] = useState<number>(90);
  const [allowResponseEdit, setAllowResponseEdit] = useState<boolean>(true);
  const [creating, setCreating] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [authChecked, setAuthChecked] = useState(false);
  const [isAuthorizedTeacher, setIsAuthorizedTeacher] = useState(true);

  useEffect(() => {
    let active = true;
    apiFetch<{ ok: true; teacher: { id: string; email: string; name: string } }>(
      '/api/auth/teacher/me'
    ).then(res => {
      if (!active) return;
      setIsAuthorizedTeacher(res.ok);
      setAuthChecked(true);
    });
    return () => {
      active = false;
    };
  }, []);

  // 작품 목록 필터링
  const filteredPoems = useMemo(() => {
    if (!poemSearchQuery.trim()) return POEMS;
    const q = poemSearchQuery.toLowerCase();
    return POEMS.filter(p =>
      p.title.toLowerCase().includes(q) ||
      p.author.toLowerCase().includes(q) ||
      p.themes.some(t => t.toLowerCase().includes(q))
    );
  }, [poemSearchQuery]);

  // 활동 선택 토글
  const toggleActivity = (tmpl: ActivityTemplate) => {
    setSelectedActivities(prev => {
      const exists = prev.some(a => a.id === tmpl.id);
      if (exists) {
        return prev.filter(a => a.id !== tmpl.id);
      } else {
        const newSetting: CustomActivitySetting = {
          ...tmpl,
          configuredPrompt: tmpl.defaultTeacherPrompt,
        };
        return [...prev, newSetting];
      }
    });
  };

  // 활동 순서 변경 (위 / 아래)
  const moveActivity = (index: number, direction: 'up' | 'down') => {
    const list = [...selectedActivities];
    if (direction === 'up' && index > 0) {
      [list[index - 1], list[index]] = [list[index], list[index - 1]];
    } else if (direction === 'down' && index < list.length - 1) {
      [list[index], list[index + 1]] = [list[index + 1], list[index]];
    }
    setSelectedActivities(list);
  };

  // 선택된 활동 삭제
  const removeActivity = (id: string) => {
    setSelectedActivities(prev => prev.filter(a => a.id !== id));
  };

  // 질문 내용 업데이트
  const updateActivityPrompt = (id: string, newPrompt: string) => {
    setSelectedActivities(prev =>
      prev.map(a => a.id === id ? { ...a, configuredPrompt: newPrompt } : a)
    );
  };

  // 해석 대결(E) 옵션 업데이트
  const updateBattleField = (
    id: string,
    field: 'battleTopic' | 'battleOptionA' | 'battleOptionADesc' | 'battleOptionB' | 'battleOptionBDesc',
    val: string
  ) => {
    setSelectedActivities(prev =>
      prev.map(a => a.id === id ? { ...a, [field]: val } : a)
    );
  };

  // 총 예상 수업 시간 계산
  const totalDuration = selectedActivities.reduce((acc, curr) => acc + curr.duration, 0);

  // 6. 수업 개설 실행 (실제 DB 저장)
  const handleOpenLesson = async () => {
    if (!selectedPoem || selectedActivities.length === 0 || creating) return;
    setSubmitError('');
    setCreating(true);

    const finalTitle = lessonTitle.trim() || `${selectedPoem.title} - ${selectedPoem.author}`;

    const res = await apiFetch<{
      ok: true;
      lesson: {
        id: string;
        code: string;
        title: string;
        poemTitle: string;
        activityCount: number;
      };
    }>('/api/teacher/classes', {
      method: 'POST',
      body: JSON.stringify({
        title: finalTitle,
        poemId: selectedPoem.id,
        retentionDays,
        allowResponseEdit,
        activities: selectedActivities.map(a => ({
          activityKey: a.id,
          type: a.type,
          name: a.name,
          description: a.description,
          duration: a.duration,
          prompt: a.configuredPrompt,
          taskPrompt: a.taskPrompt,
          battleTopic: a.battleTopic,
          battleOptionA: a.battleOptionA,
          battleOptionADesc: a.battleOptionADesc,
          battleOptionB: a.battleOptionB,
          battleOptionBDesc: a.battleOptionBDesc,
        })),
      }),
    });

    setCreating(false);

    if (!res.ok) {
      setSubmitError(res.message);
      return;
    }

    setCompletedLesson(res.data.lesson);
    setStep(6);
  };

  const copyCode = () => {
    if (!completedLesson) return;
    navigator.clipboard.writeText(completedLesson.code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const STEPS_NAV = [
    { num: 1, name: '수업 제목' },
    { num: 2, name: '작품 선택' },
    { num: 3, name: '활동 선택' },
    { num: 4, name: '순서 설정' },
    { num: 5, name: '질문 설정' },
  ];

  return (
    <div className="min-h-screen bg-[#faf7f2]">
      {/* 상단 네비게이션 헤더 */}
      <header className="bg-[#fdfbf7] border-b border-[#e8ded0] sticky top-0 z-10 shadow-xs">
        <div className="max-w-4xl mx-auto px-5 py-4 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2 text-[#2c251e]">
            <Feather className="w-5 h-5 text-[#8c6d46]" />
            <span className="font-bold tracking-widest font-serif-kr text-sm text-[#3c2f24]">시선(詩線)</span>
          </Link>
          <div className="flex items-center gap-3">
            <Link href="/library" className="text-xs text-[#73604f] hover:text-[#2c251e] font-medium hidden sm:inline">
              작품 라이브러리
            </Link>
            <Link href="/teacher/dashboard" className="flex items-center gap-1.5 text-sm text-[#73604f] hover:text-[#2c251e] font-medium">
              <ArrowLeft className="w-4 h-4" />
              대시보드
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-5 py-8">
        {/* 개설 완료 단계가 아닐 때만 단계 인디케이터 표시 */}
        {step < 6 && (
          <div className="mb-8">
            <h1 className="text-2xl md:text-3xl font-bold text-[#2c251e] font-serif-kr mb-2">
              교사용 수업 구성하기
            </h1>
            <p className="text-[#7c6957] text-sm mb-6">
              작품을 선택하고 6가지 시 감상 활동을 자유롭게 조합하여 학생 중심의 문학 수업을 개설합니다.
            </p>

            {/* 5단계 진행 바 */}
            <div className="flex items-center justify-between bg-[#fdfbf7] border border-[#e2d5c3] rounded-2xl p-3 shadow-xs overflow-x-auto">
              {STEPS_NAV.map((s, idx) => {
                const isActive = step === s.num;
                const isPassed = step > s.num;
                return (
                  <div key={s.num} className="flex items-center shrink-0">
                    <button
                      onClick={() => {
                        // 뒤로는 언제든 이동 가능, 앞으로는 선행 조건 만족 시
                        if (s.num < step || (s.num === 2 && lessonTitle.trim()) || (s.num > 2 && selectedPoem)) {
                          setStep(s.num);
                        }
                      }}
                      className={`flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all ${
                        isActive
                          ? 'bg-[#3f3227] text-[#faf7f2] shadow-xs'
                          : isPassed
                          ? 'text-[#8c6d46] hover:bg-[#efe5d5]'
                          : 'text-[#9e8d7f]'
                      }`}
                    >
                      <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-bold ${
                        isActive
                          ? 'bg-[#8c6d46] text-white'
                          : isPassed
                          ? 'bg-[#e2d3bf] text-[#3f3227]'
                          : 'bg-[#ede5d8] text-[#8c7b6d]'
                      }`}>
                        {isPassed ? <Check className="w-3 h-3" /> : s.num}
                      </span>
                      <span>{s.name}</span>
                    </button>
                    {idx < STEPS_NAV.length - 1 && (
                      <span className="text-[#d8c9b3] mx-1">›</span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ======================================================== */}
        {/* 1단계: 수업 제목 입력 */}
        {/* ======================================================== */}
        {step === 1 && (
          <div className="bg-[#fdfbf7] rounded-3xl border border-[#e2d5c3] shadow-xs p-6 md:p-8 fade-in space-y-6">
            <div>
              <span className="text-xs font-bold text-[#8c6d46] uppercase tracking-wider block mb-1">Step 1</span>
              <h2 className="text-xl font-bold text-[#2c251e] font-serif-kr">수업 제목을 정해주세요</h2>
              <p className="text-xs md:text-sm text-[#7c6957] mt-1">
                학생들이 참여할 때 확인할 수 있는 매력적이고 친근한 수업 이름을 입력하세요.
              </p>
            </div>

            <div>
              <label className="block text-sm font-semibold text-[#4a3f35] mb-2">수업 명칭</label>
              <input
                type="text"
                value={lessonTitle}
                onChange={e => setLessonTitle(e.target.value)}
                placeholder="예: [문학] 진달래꽃으로 배우는 한국의 이별 정서와 역설"
                className="w-full border border-[#d8c9b3] bg-white rounded-2xl px-4 py-3.5 text-sm md:text-base focus:outline-none focus:ring-2 focus:ring-[#8c6d46]/30 focus:border-[#8c6d46] transition-all text-[#2c251e]"
                autoFocus
              />
            </div>

            {/* 추천 수업 제목 칩 */}
            <div>
              <span className="text-xs text-[#8c7b6d] font-medium block mb-2">추천 예시 제목 (클릭하여 적용):</span>
              <div className="flex flex-wrap gap-2">
                {[
                  '시어 탐정과 함께하는 현대시 비밀 코드 풀기',
                  '감정 온도계로 재어보는 시 속 화자의 마음',
                  '한 단어로 압축하는 오늘의 문학 감상'
                ].map(titleEx => (
                  <button
                    key={titleEx}
                    type="button"
                    onClick={() => setLessonTitle(titleEx)}
                    className="text-xs bg-[#f4ece0] hover:bg-[#eadecc] text-[#524133] px-3 py-1.5 rounded-xl border border-[#e2d4be] transition-colors"
                  >
                    {titleEx}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex justify-end pt-4 border-t border-[#eee4d5]">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="inline-flex items-center gap-2 bg-[#3f3227] hover:bg-[#2b2118] text-[#faf7f2] px-6 py-3 rounded-2xl font-semibold text-sm transition-all shadow-xs"
              >
                다음: 문학 작품 선택하기
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* ======================================================== */}
        {/* 2단계: 문학 작품 선택 */}
        {/* ======================================================== */}
        {step === 2 && (
          <div className="space-y-6 fade-in">
            <div className="bg-[#fdfbf7] rounded-3xl border border-[#e2d5c3] shadow-xs p-6 md:p-8 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <span className="text-xs font-bold text-[#8c6d46] uppercase tracking-wider block mb-1">Step 2</span>
                  <h2 className="text-xl font-bold text-[#2c251e] font-serif-kr">감상할 현대시 작품 선택</h2>
                  <p className="text-xs md:text-sm text-[#7c6957] mt-0.5">
                    교육과정에 등재된 한국 대표 현대시 20편 중에서 선택할 수 있습니다.
                  </p>
                </div>
                {selectedPoem && (
                  <div className="bg-[#efe5d5] border border-[#dfcca4] rounded-2xl px-4 py-2 shrink-0">
                    <span className="text-[11px] text-[#8c6d46] font-bold block">현재 선택된 작품</span>
                    <span className="font-bold text-sm text-[#2c251e] font-serif-kr">{selectedPoem.title} ({selectedPoem.author})</span>
                  </div>
                )}
              </div>

              {/* 작품 검색창 */}
              <div className="relative">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#a69280]" />
                <input
                  type="text"
                  value={poemSearchQuery}
                  onChange={e => setPoemSearchQuery(e.target.value)}
                  placeholder="작품 제목, 시인 이름, 주제로 빠르게 검색..."
                  className="w-full pl-10 pr-4 py-2.5 border border-[#d8c9b3] bg-white rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#8c6d46]/30 focus:border-[#8c6d46] text-[#2c251e]"
                />
              </div>

              {/* 작품 리스트 그리드 */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[380px] overflow-y-auto pr-1">
                {filteredPoems.map(poem => {
                  const isSelected = selectedPoem?.id === poem.id;
                  return (
                    <button
                      key={poem.id}
                      type="button"
                      onClick={() => {
                        setSelectedPoem(poem);
                        if (!lessonTitle.trim()) {
                          setLessonTitle(`${poem.title} 감상 수업 - ${poem.author}`);
                        }
                      }}
                      className={`text-left p-4 rounded-2xl border transition-all flex flex-col justify-between ${
                        isSelected
                          ? 'bg-[#f7efe1] border-[#8c6d46] ring-2 ring-[#8c6d46]/30 shadow-xs'
                          : 'bg-white border-[#e5dac9] hover:border-[#cfbeab]'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-xs font-semibold text-[#8c6d46]">{poem.genre}</span>
                          <span className="text-[11px] text-[#8c7b6d]">{poem.era}</span>
                        </div>
                        <h4 className="font-bold font-serif-kr text-[#2c251e] text-base">{poem.title}</h4>
                        <p className="text-xs text-[#6e5845] mt-0.5">{poem.author}</p>
                      </div>

                      <div className="flex items-center justify-between mt-3 pt-2 border-t border-[#f2e7d7]">
                        <div className="flex gap-1">
                          {poem.grade.slice(0, 2).map(g => (
                            <span key={g} className="bg-[#ede4d4] text-[#695646] text-[10px] px-1.5 py-0.5 rounded">
                              {g}
                            </span>
                          ))}
                        </div>
                        {isSelected && (
                          <span className="flex items-center gap-1 text-xs text-[#8c6d46] font-bold">
                            <Check className="w-3.5 h-3.5" /> 선택됨
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="flex justify-between pt-4 border-t border-[#eee4d5]">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="px-5 py-2.5 border border-[#d8c9b3] rounded-xl text-sm font-semibold text-[#5c4a39] hover:bg-[#ede3d3]"
                >
                  이전
                </button>
                <button
                  type="button"
                  onClick={() => setStep(3)}
                  disabled={!selectedPoem}
                  className="inline-flex items-center gap-2 bg-[#3f3227] hover:bg-[#2b2118] text-[#faf7f2] px-6 py-2.5 rounded-xl font-semibold text-sm transition-all disabled:opacity-40 disabled:cursor-not-allowed shadow-xs"
                >
                  다음: 학습 활동 6종 선택하기
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ======================================================== */}
        {/* 3단계: 학습 활동 선택 (6종 카드 형태) */}
        {/* ======================================================== */}
        {step === 3 && selectedPoem && (
          <div className="space-y-6 fade-in">
            {/* 상단 선택 작품 요약 배너 */}
            <div className="bg-[#efe5d5] border border-[#dfd2bf] text-[#2c251e] rounded-3xl p-5 flex items-center justify-between shadow-xs">
              <div>
                <span className="text-xs text-[#8c6d46] font-bold uppercase tracking-wider block">선택된 작품</span>
                <h3 className="font-bold font-serif-kr text-xl text-[#2c251e]">{selectedPoem.title}</h3>
                <p className="text-xs text-[#6e5845] mt-0.5">{selectedPoem.author} · {selectedPoem.era}</p>
              </div>
              <button
                type="button"
                onClick={() => setStep(2)}
                className="text-xs font-semibold text-[#5c4a39] bg-[#faf6ef] border border-[#cfbeab] px-3 py-1.5 rounded-xl hover:bg-white transition-colors"
              >
                작품 변경
              </button>
            </div>

            <div className="bg-[#fdfbf7] rounded-3xl border border-[#e2d5c3] shadow-xs p-6 md:p-8 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-[#eee4d5]">
                <div>
                  <span className="text-xs font-bold text-[#8c6d46] uppercase tracking-wider block mb-1">Step 3</span>
                  <h2 className="text-xl font-bold text-[#2c251e] font-serif-kr">학습 활동 선택 (6종 템플릿)</h2>
                  <p className="text-xs md:text-sm text-[#7c6957] mt-0.5">
                    수업 목표에 맞게 원하는 활동들을 자유롭게 복수 선택하세요. (현재 {selectedActivities.length}개 선택됨)
                  </p>
                </div>
                {selectedActivities.length > 0 && (
                  <div className="text-xs text-[#8c6d46] font-bold bg-[#faf4ea] border border-[#ded1be] px-3 py-1.5 rounded-xl self-start sm:self-auto">
                    예상 총 소요시간: 약 {totalDuration}분
                  </div>
                )}
              </div>

              {/* 6종 활동 카드 목록 */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {ACTIVITY_TEMPLATES.map(tmpl => {
                  const isChecked = selectedActivities.some(a => a.id === tmpl.id);
                  const IconNode = ACTIVITY_ICON_MAP[tmpl.icon] || <Sparkles className="w-5 h-5" />;

                  return (
                    <div
                      key={tmpl.id}
                      onClick={() => toggleActivity(tmpl)}
                      className={`p-5 rounded-3xl border cursor-pointer transition-all flex flex-col justify-between ${
                        isChecked
                          ? 'bg-[#f8f1e5] border-[#8c6d46] ring-2 ring-[#8c6d46]/30 shadow-sm'
                          : 'bg-white border-[#e5dac9] hover:border-[#b89d7c]'
                      }`}
                    >
                      <div>
                        {/* 카드 상단 배지 & 시간 */}
                        <div className="flex items-center justify-between mb-3">
                          <span className="bg-[#ede4d4] text-[#4a392b] text-xs font-bold px-2.5 py-0.5 rounded-full border border-[#d8c8b4]">
                            {tmpl.badge}
                          </span>
                          <span className="text-xs text-[#8c7b6d] flex items-center gap-1 font-medium">
                            <Clock className="w-3.5 h-3.5 text-[#a89582]" />
                            약 {tmpl.duration}분
                          </span>
                        </div>

                        {/* 아이콘 및 활동명 */}
                        <div className="flex items-start gap-3 mb-2">
                          <div className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
                            isChecked ? 'bg-[#8c6d46] text-white' : 'bg-[#efe5d5] text-[#735d48]'
                          }`}>
                            {IconNode}
                          </div>
                          <div>
                            <h3 className="font-bold text-[#2c251e] text-base">{tmpl.name}</h3>
                            <p className="text-xs text-[#6e5d4e] leading-snug mt-0.5">{tmpl.description}</p>
                          </div>
                        </div>

                        {/* 학생 수행 과제 안내 박스 */}
                        <div className="bg-[#fbf7f0] p-3 rounded-2xl border border-[#ede2d2] my-3">
                          <span className="text-[11px] font-bold text-[#8c6d46] block mb-0.5">학생 수행 과제:</span>
                          <p className="text-xs text-[#524335] leading-relaxed">
                            {tmpl.taskPrompt}
                          </p>
                        </div>
                      </div>

                      {/* 하단 선택 버튼 */}
                      <div className="pt-2 flex items-center justify-between border-t border-[#f0e4d4]">
                        <span className="text-xs text-[#8c7b6d]">
                          {isChecked ? '수업에 포함됨' : '클릭하여 추가'}
                        </span>
                        <div className={`w-6 h-6 rounded-full flex items-center justify-center transition-colors ${
                          isChecked ? 'bg-[#8c6d46] text-white' : 'border border-[#cfbeab] bg-[#faf7f2]'
                        }`}>
                          {isChecked && <Check className="w-3.5 h-3.5" />}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="flex justify-between pt-4 border-t border-[#eee4d5]">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="px-5 py-2.5 border border-[#d8c9b3] rounded-xl text-sm font-semibold text-[#5c4a39] hover:bg-[#ede3d3]"
                >
                  이전
                </button>
                <button
                  type="button"
                  onClick={() => setStep(4)}
                  disabled={selectedActivities.length === 0}
                  className="inline-flex items-center gap-2 bg-[#3f3227] hover:bg-[#2b2118] text-[#faf7f2] px-6 py-2.5 rounded-xl font-semibold text-sm transition-all disabled:opacity-40 disabled:cursor-not-allowed shadow-xs"
                >
                  다음: 활동 순서 설정하기 ({selectedActivities.length}개)
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ======================================================== */}
        {/* 4단계: 활동 순서 설정 및 삭제 */}
        {/* ======================================================== */}
        {step === 4 && (
          <div className="bg-[#fdfbf7] rounded-3xl border border-[#e2d5c3] shadow-xs p-6 md:p-8 fade-in space-y-6">
            <div className="pb-4 border-b border-[#eee4d5]">
              <span className="text-xs font-bold text-[#8c6d46] uppercase tracking-wider block mb-1">Step 4</span>
              <h2 className="text-xl font-bold text-[#2c251e] font-serif-kr">학습 활동 순서 설정</h2>
              <p className="text-xs md:text-sm text-[#7c6957] mt-0.5">
                수업의 도입, 전개, 심화 흐름에 맞추어 위/아래 버튼을 눌러 순서를 조정하거나 불필요한 활동을 삭제하세요.
              </p>
            </div>

            <div className="space-y-3">
              {selectedActivities.map((act, index) => {
                const IconNode = ACTIVITY_ICON_MAP[act.icon] || <Sparkles className="w-4 h-4" />;
                return (
                  <div
                    key={act.id}
                    className="flex items-center gap-3 bg-[#f8f2e7] border border-[#e2d4be] rounded-2xl p-4 shadow-2xs"
                  >
                    {/* 순서 번호 */}
                    <div className="w-7 h-7 rounded-full bg-[#3f3227] text-white flex items-center justify-center text-xs font-bold shrink-0">
                      {index + 1}
                    </div>

                    <div className="w-8 h-8 rounded-xl bg-[#efe5d5] text-[#6e5334] flex items-center justify-center shrink-0">
                      {IconNode}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-[#8c6d46]">{act.badge}</span>
                        <h4 className="font-bold text-[#2c251e] text-sm truncate">{act.name}</h4>
                        <span className="text-xs text-[#8c7b6d] flex items-center gap-0.5">
                          <Clock className="w-3 h-3 text-[#a89582]" />{act.duration}분
                        </span>
                      </div>
                      <p className="text-xs text-[#6e5d4e] truncate mt-0.5">{act.taskPrompt}</p>
                    </div>

                    {/* 순서 변경 버튼 (위 / 아래) 및 삭제 버튼 */}
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => moveActivity(index, 'up')}
                        disabled={index === 0}
                        title="위로 이동"
                        className="p-1.5 rounded-lg border border-[#d8c8b4] bg-white text-[#5c4a39] hover:bg-[#ede3d3] disabled:opacity-25"
                      >
                        <ChevronUp className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveActivity(index, 'down')}
                        disabled={index === selectedActivities.length - 1}
                        title="아래로 이동"
                        className="p-1.5 rounded-lg border border-[#d8c8b4] bg-white text-[#5c4a39] hover:bg-[#ede3d3] disabled:opacity-25"
                      >
                        <ChevronDown className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeActivity(act.id)}
                        title="활동 제거"
                        className="p-1.5 rounded-lg border border-[#ebd2ce] bg-[#fbf0ef] text-[#a64340] hover:bg-[#f5dddc] ml-1"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {selectedActivities.length === 0 && (
              <div className="p-8 text-center text-[#8c7b6d] bg-[#fdfbf7] border border-dashed border-[#e2d5c3] rounded-2xl">
                선택된 활동이 없습니다. 이전 단계에서 활동을 선택해 주세요.
              </div>
            )}

            <div className="flex justify-between pt-4 border-t border-[#eee4d5]">
              <button
                type="button"
                onClick={() => setStep(3)}
                className="px-5 py-2.5 border border-[#d8c9b3] rounded-xl text-sm font-semibold text-[#5c4a39] hover:bg-[#ede3d3]"
              >
                이전: 활동 다시 고르기
              </button>
              <button
                type="button"
                onClick={() => setStep(5)}
                disabled={selectedActivities.length === 0}
                className="inline-flex items-center gap-2 bg-[#3f3227] hover:bg-[#2b2118] text-[#faf7f2] px-6 py-2.5 rounded-xl font-semibold text-sm transition-all disabled:opacity-40 shadow-xs"
              >
                다음: 활동별 질문 확인 및 수정
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* ======================================================== */}
        {/* 5단계: 활동별 질문 확인 및 수정 (커스터마이징) */}
        {/* ======================================================== */}
        {step === 5 && selectedPoem && (
          <div className="bg-[#fdfbf7] rounded-3xl border border-[#e2d5c3] shadow-xs p-6 md:p-8 fade-in space-y-6">
            <div className="pb-4 border-b border-[#eee4d5]">
              <span className="text-xs font-bold text-[#8c6d46] uppercase tracking-wider block mb-1">Step 5</span>
              <h2 className="text-xl font-bold text-[#2c251e] font-serif-kr">활동별 질문 확인 및 수정</h2>
              <p className="text-xs md:text-sm text-[#7c6957] mt-0.5">
                미리 제공되는 공통 템플릿 질문을 확인하고, 우리 반 수업의 눈높이에 맞게 질문이나 논제를 직접 수정할 수 있습니다.
              </p>
            </div>

            <div className="space-y-4">
              {selectedActivities.map((act, index) => {
                const isEditing = editingActivityId === act.id;

                return (
                  <div
                    key={act.id}
                    className="bg-[#fbf7f0] border border-[#e5dac9] rounded-2xl p-5 shadow-2xs space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <span className="w-6 h-6 rounded-full bg-[#8c6d46] text-white text-xs font-bold flex items-center justify-center">
                          {index + 1}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-bold text-[#8c6d46]">{act.badge}</span>
                          <h4 className="font-bold text-[#2c251e] text-base">{act.name}</h4>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setEditingActivityId(isEditing ? null : act.id)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#8c6d46] hover:text-[#423326] bg-white px-2.5 py-1 rounded-lg border border-[#d8c8b4]"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        {isEditing ? '접기' : '질문 편집하기'}
                      </button>
                    </div>

                    {/* 교사 안내 질문 입력창 */}
                    <div>
                      <label className="text-xs font-semibold text-[#6e5845] block mb-1">
                        학생 화면에 제시될 교사 질문 / 안내 문구:
                      </label>
                      {isEditing ? (
                        <textarea
                          rows={3}
                          value={act.configuredPrompt}
                          onChange={e => updateActivityPrompt(act.id, e.target.value)}
                          className="w-full border border-[#d8c9b3] bg-white rounded-xl p-3 text-xs md:text-sm focus:outline-none focus:ring-2 focus:ring-[#8c6d46]/30 text-[#2c251e]"
                        />
                      ) : (
                        <p className="text-xs md:text-sm text-[#4a3f35] bg-white p-3 rounded-xl border border-[#ede3d3] leading-relaxed">
                          {act.configuredPrompt}
                        </p>
                      )}
                    </div>

                    {/* 활동 E (해석 대결) 전용 논제 및 선택지 수정 필드 */}
                    {act.type === 'interpretation-battle' && (
                      <div className="mt-3 p-4 bg-[#f3ebe0] rounded-xl border border-[#ded0bd] space-y-3">
                        <span className="text-xs font-bold text-[#8c6d46] flex items-center gap-1">
                          <Swords className="w-3.5 h-3.5" /> 해석 대결 논제 및 선택지 설정
                        </span>
                        <div>
                          <label className="text-[11px] text-[#695646] font-semibold block mb-0.5">토론 논제:</label>
                          <input
                            type="text"
                            value={act.battleTopic || ''}
                            onChange={e => updateBattleField(act.id, 'battleTopic', e.target.value)}
                            disabled={!isEditing}
                            className="w-full border border-[#d8c8b4] bg-white rounded-lg px-3 py-1.5 text-xs text-[#2c251e] disabled:bg-[#fbf7f0]"
                          />
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div className="p-2.5 bg-white rounded-lg border border-[#e2d5c3]">
                            <label className="text-[11px] font-bold text-[#8c6d46] block mb-1">입장 A 명칭 & 설명</label>
                            <input
                              type="text"
                              value={act.battleOptionA || ''}
                              onChange={e => updateBattleField(act.id, 'battleOptionA', e.target.value)}
                              disabled={!isEditing}
                              placeholder="입장 A"
                              className="w-full border border-[#d8c8b4] rounded px-2 py-1 text-xs mb-1.5"
                            />
                            <textarea
                              rows={2}
                              value={act.battleOptionADesc || ''}
                              onChange={e => updateBattleField(act.id, 'battleOptionADesc', e.target.value)}
                              disabled={!isEditing}
                              placeholder="입장 A 근거 설명"
                              className="w-full border border-[#d8c8b4] rounded p-1.5 text-[11px] text-[#5c4a39]"
                            />
                          </div>
                          <div className="p-2.5 bg-white rounded-lg border border-[#e2d5c3]">
                            <label className="text-[11px] font-bold text-[#8c6d46] block mb-1">입장 B 명칭 & 설명</label>
                            <input
                              type="text"
                              value={act.battleOptionB || ''}
                              onChange={e => updateBattleField(act.id, 'battleOptionB', e.target.value)}
                              disabled={!isEditing}
                              placeholder="입장 B"
                              className="w-full border border-[#d8c8b4] rounded px-2 py-1 text-xs mb-1.5"
                            />
                            <textarea
                              rows={2}
                              value={act.battleOptionBDesc || ''}
                              onChange={e => updateBattleField(act.id, 'battleOptionBDesc', e.target.value)}
                              disabled={!isEditing}
                              placeholder="입장 B 근거 설명"
                              className="w-full border border-[#d8c8b4] rounded p-1.5 text-[11px] text-[#5c4a39]"
                            />
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* 데이터 보안 및 보관 기간 설정 */}
            <div className="p-4 bg-[#fdfbf7] rounded-2xl border border-[#dfd2bf] grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-bold text-[#423326] flex items-center gap-1.5 mb-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#5e825e]" />
                  학습 기록 보관 기간 설정
                </label>
                <select
                  value={retentionDays}
                  onChange={e => setRetentionDays(Number(e.target.value))}
                  className="w-full border border-[#d8c9b3] bg-white rounded-xl px-3 py-2 text-xs text-[#2c251e]"
                >
                  <option value={30}>30일 후 만료 정리</option>
                  <option value={90}>90일 후 만료 정리 (권장)</option>
                  <option value={180}>180일 (1학기) 보관</option>
                  <option value={365}>365일 (1학년) 보관</option>
                </select>
              </div>
              <div className="flex flex-col justify-center">
                <label className="text-xs font-bold text-[#423326] mb-1.5 block">
                  학생 제출 후 답변 수정 허용
                </label>
                <label className="inline-flex items-center gap-2 text-xs text-[#5c4a39] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={allowResponseEdit}
                    onChange={e => setAllowResponseEdit(e.target.checked)}
                    className="rounded border-[#d8c9b3]"
                  />
                  <span>제출 완료 후 학생이 답변을 수정할 수 있도록 허용</span>
                </label>
              </div>
            </div>

            {submitError && (
              <div className="bg-[#fbeeed] border border-[#f2cbca] rounded-2xl p-3.5 text-xs text-[#a64340] flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{submitError}</span>
              </div>
            )}

            {/* 개설 전 최종 요약 정보 */}
            <div className="p-4 bg-[#f4ece0] rounded-2xl border border-[#ded1be] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <span className="text-xs font-bold text-[#423326] block">수업 개설 준비 완료</span>
                <span className="text-xs text-[#705e4e]">
                  작품: {selectedPoem.title} ({selectedPoem.author}) · 총 활동 {selectedActivities.length}개 (약 {totalDuration}분)
                </span>
              </div>
              <button
                type="button"
                onClick={handleOpenLesson}
                disabled={creating || !isAuthorizedTeacher}
                className="inline-flex items-center justify-center gap-1.5 bg-[#3f3227] hover:bg-[#2b2118] text-[#faf7f2] px-6 py-3 rounded-2xl font-bold text-sm shadow-md transition-all hover:-translate-y-0.5 disabled:opacity-50"
              >
                <Sparkles className="w-4 h-4 text-[#d8c4a9]" />
                {creating ? '수업 저장 중...' : '수업 개설하기'}
              </button>
            </div>

            {authChecked && !isAuthorizedTeacher && (
              <div className="bg-[#fbeeed] border border-[#f2cbca] rounded-2xl p-4 text-xs text-[#a64340] flex items-center justify-between gap-3">
                <span>교사 로그인 세션이 만료되었거나 인증되지 않았습니다. 로그인 후 개설할 수 있습니다.</span>
                <Link href="/teacher/login" className="bg-[#3f3227] text-[#faf7f2] px-3 py-1.5 rounded-lg font-bold shrink-0">
                  로그인하기
                </Link>
              </div>
            )}

            <div className="flex justify-start pt-2">
              <button
                type="button"
                onClick={() => setStep(4)}
                className="px-5 py-2.5 border border-[#d8c9b3] rounded-xl text-sm font-semibold text-[#5c4a39] hover:bg-[#ede3d3]"
              >
                이전: 순서 재설정
              </button>
            </div>
          </div>
        )}

        {/* ======================================================== */}
        {/* 6단계: 수업 개설 완료 화면 (수업 고유 ID, 참여 코드 생성) */}
        {/* ======================================================== */}
        {step === 6 && completedLesson && (
          <div className="bg-[#fdfbf7] rounded-3xl border border-[#e2d5c3] shadow-md p-8 md:p-12 text-center fade-in max-w-2xl mx-auto space-y-6">
            <div className="w-20 h-20 rounded-full bg-[#e5eee5] border border-[#cfdfcf] text-[#4d704d] flex items-center justify-center mx-auto shadow-xs">
              <CheckCircle2 className="w-10 h-10" />
            </div>

            <div>
              <span className="text-xs font-bold text-[#8c6d46] uppercase tracking-widest block mb-1">
                LESSON CREATED SUCCESSFULLY
              </span>
              <h2 className="text-2xl md:text-3xl font-bold font-serif-kr text-[#2c251e]">
                새로운 시 문학 수업이 개설되었습니다!
              </h2>
              <p className="text-sm text-[#73604f] mt-1.5">
                학생들이 아래 QR 코드를 스마트폰으로 스캔하거나 6자리 참여 코드를 입력해 바로 입장할 수 있습니다.
              </p>
            </div>

            {/* 참여 코드 하이라이트 카드 */}
            <div className="bg-[#efe5d5] border-2 border-[#dfcca4] rounded-3xl p-6 shadow-inner max-w-md mx-auto">
              <span className="text-xs font-semibold text-[#8c6d46] block mb-1">학생 입장용 수업 참여 코드</span>
              <div className="text-4xl md:text-5xl font-mono font-extrabold tracking-widest text-[#2c251e] my-2 select-all">
                {completedLesson.code}
              </div>
              <p className="text-xs text-[#705e4e] mb-4">
                직접 입력 경로: <code className="bg-white px-2 py-0.5 rounded font-mono">시선(詩線) &gt; 수업 참여하기</code>
              </p>
              <button
                type="button"
                onClick={copyCode}
                className="inline-flex items-center gap-1.5 bg-[#3f3227] hover:bg-[#2b2118] text-[#faf7f2] text-xs px-4 py-2 rounded-xl font-bold transition-all shadow-xs"
              >
                {copied ? <Check className="w-4 h-4 text-green-300" /> : <Copy className="w-4 h-4" />}
                {copied ? '참여 코드가 복사되었습니다!' : '참여 코드 복사하기'}
              </button>
            </div>

            {/* 스마트폰 접속용 QR 코드 카드 */}
            <LessonQrCard code={completedLesson.code} title={completedLesson.title} />

            {/* 개설된 수업 상세 요약 */}
            <div className="bg-[#f7f0e6] rounded-2xl border border-[#ebe0cf] p-5 text-left text-xs md:text-sm text-[#524335] space-y-2 max-w-md mx-auto">
              <div className="flex justify-between">
                <span className="text-[#8c7b6d]">수업 고유 ID:</span>
                <span className="font-mono font-bold text-[#2c251e]">{completedLesson.id}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#8c7b6d]">수업 명칭:</span>
                <span className="font-bold text-[#2c251e]">{completedLesson.title}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#8c7b6d]">선택 작품:</span>
                <span className="font-serif-kr font-bold text-[#2c251e]">{completedLesson.poemTitle}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#8c7b6d]">구성된 활동:</span>
                <span className="font-bold text-[#8c6d46]">{completedLesson.activityCount}개 활동 세트</span>
              </div>
            </div>

            {/* 하단 이동 버튼들 */}
            <div className="flex flex-col sm:flex-row gap-3 justify-center pt-4">
              <Link
                href={`/teacher/lesson/${completedLesson.id}/results`}
                className="inline-flex items-center justify-center gap-2 bg-[#3f3227] text-[#faf7f2] px-6 py-3.5 rounded-2xl font-bold text-sm hover:bg-[#2b2118] transition-all shadow-xs"
              >
                학급 분석실 열기
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                href="/teacher/dashboard"
                className="inline-flex items-center justify-center gap-2 bg-[#fdfbf7] border border-[#d8c9b3] text-[#4a392b] px-6 py-3.5 rounded-2xl font-bold text-sm hover:bg-[#efe5d5] transition-all"
              >
                교사 대시보드
              </Link>
              <Link
                href={`/join?code=${encodeURIComponent(completedLesson.code)}`}
                className="inline-flex items-center justify-center gap-2 bg-[#efe5d5] border border-[#d8c9b3] text-[#4a392b] px-6 py-3.5 rounded-2xl font-bold text-sm hover:bg-[#e2d3be] transition-all"
              >
                QR/링크 입장 테스트
                <ArrowUpRight className="w-4 h-4" />
              </Link>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

export default function CreateLessonPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#faf7f2] flex items-center justify-center text-[#8c7662]">수업 구성기 로딩 중...</div>}>
      <CreateLessonInner />
    </Suspense>
  );
}
