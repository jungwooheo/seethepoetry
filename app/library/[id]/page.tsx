'use client';

import Link from 'next/link';
import { notFound } from 'next/navigation';
import { use, Suspense, useState } from 'react';
import {
  Feather, ArrowLeft, BookOpen, Tag, GraduationCap, Plus, Calendar,
  User, Sparkles, MessageCircle, Lightbulb, Compass, Heart,
  ShieldCheck, AlertCircle, ExternalLink, BookmarkCheck
} from 'lucide-react';
import { POEMS } from '@/app/lib/poems';

function PoemDetailContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const poem = POEMS.find(p => p.id === id);

  const [activeTab, setActiveTab] = useState<'reading' | 'education'>('reading');

  if (!poem) return notFound();

  return (
    <div className="min-h-screen bg-[#faf7f2]">
      {/* 헤더 */}
      <header className="bg-[#fdfbf7] border-b border-[#e8ded0] sticky top-0 z-10 shadow-xs">
        <div className="max-w-5xl mx-auto px-5 py-4 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2 text-[#2c251e]">
            <Feather className="w-5 h-5 text-[#8c6d46]" />
            <span className="font-bold tracking-widest font-serif-kr text-sm text-[#3c2f24]">시선(詩線)</span>
          </Link>
          <div className="flex items-center gap-2 sm:gap-4">
            <Link
              href={`/teacher/create?poem=${poem.id}`}
              className="inline-flex items-center gap-1.5 bg-[#3f3227] hover:bg-[#2b2118] text-[#faf7f2] text-xs px-3 py-1.5 rounded-xl font-semibold transition-colors shadow-xs"
            >
              <Plus className="w-3.5 h-3.5 text-[#d8c4a9]" />
              <span className="hidden xs:inline sm:inline">이 작품으로 </span>수업 만들기
            </Link>
            <Link href="/library" className="flex items-center gap-1 text-xs sm:text-sm text-[#73604f] hover:text-[#2c251e] font-medium">
              <ArrowLeft className="w-4 h-4" />
              라이브러리
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-5 py-8">
        {/* 작품 헤더 배너 */}
        <div className="bg-[#efe5d5] border border-[#dfd2bf] rounded-3xl p-8 md:p-10 text-[#2c251e] mb-6 relative overflow-hidden shadow-xs">
          <div className="absolute top-2 right-6 text-9xl text-[#8c6d46]/10 font-serif-kr select-none">詩</div>
          
          <div className="relative z-10">
            <div className="flex flex-wrap items-center gap-2 mb-3">
              <span className="bg-[#faf4ea] border border-[#d8c9b3] text-[#614d3b] text-xs px-3 py-1 rounded-full font-medium">
                {poem.genre} · {poem.era}
              </span>
              {poem.grade.map(g => (
                <span key={g} className="bg-[#e5dac8] text-[#4a392b] text-xs px-2.5 py-1 rounded-full font-medium">
                  {g} 권장
                </span>
              ))}
              {poem.isPublicDomain ? (
                <span className="inline-flex items-center gap-1 text-xs text-[#3e683e] bg-[#e7eee7] border border-[#cfdfcf] px-2.5 py-0.5 rounded-full font-medium">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  원문 수록 (저작권 만료)
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-xs text-[#735d48] bg-[#f2e9dc] border border-[#d8c8b4] px-2.5 py-0.5 rounded-full font-medium">
                  <AlertCircle className="w-3.5 h-3.5" />
                  교육용 메타데이터 안내
                </span>
              )}
            </div>

            <h1 className="text-3xl md:text-5xl font-bold font-serif-kr mb-2 text-[#2c251e]">
              {poem.title}
            </h1>
            <p className="text-[#6e5845] text-base md:text-lg mb-1 font-medium">
              {poem.author}
            </p>
            <p className="text-[#8c7662] text-xs md:text-sm">
              출처: {poem.collection} ({poem.year})
            </p>

            {/* 핵심 학습 요소 하이라이트 박스 */}
            <div className="mt-5 p-4 rounded-2xl bg-[#faf6f0]/90 border border-[#dfcca4] flex items-start gap-3">
              <Sparkles className="w-5 h-5 text-[#8c6d46] shrink-0 mt-0.5" />
              <div>
                <span className="text-xs font-bold text-[#8c6d46] uppercase tracking-wider block mb-0.5">핵심 학습 요소</span>
                <p className="text-sm text-[#423326] font-medium leading-relaxed">
                  {poem.coreLearningElement}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* 탭 네비게이션: 작품 원문/해설 vs 작품별 교육 정보 */}
        <div className="flex gap-2 mb-6 border-b border-[#e5dac8] pb-3">
          <button
            onClick={() => setActiveTab('reading')}
            className={`flex items-center gap-2 px-5 py-2.5 rounded-2xl text-sm font-bold transition-all ${
              activeTab === 'reading'
                ? 'bg-[#3f3227] text-[#faf7f2] shadow-xs'
                : 'bg-[#fdfbf7] text-[#73604f] border border-[#dfd2bf] hover:bg-[#efe5d5]'
            }`}
          >
            <BookOpen className="w-4 h-4" />
            작품 본문 및 배경
          </button>
          <button
            onClick={() => setActiveTab('education')}
            className={`flex items-center gap-2 px-5 py-2.5 rounded-2xl text-sm font-bold transition-all ${
              activeTab === 'education'
                ? 'bg-[#8c6d46] text-white shadow-xs'
                : 'bg-[#fdfbf7] text-[#73604f] border border-[#dfd2bf] hover:bg-[#efe5d5]'
            }`}
          >
            <GraduationCap className="w-4 h-4" />
            교육용 메타데이터 (감상 요소·표현·정서)
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* 메인 영역 (2열) */}
          <div className="md:col-span-2 space-y-6">
            {activeTab === 'reading' ? (
              <>
                {/* 시 원문 섹션 */}
                <div className="bg-[#fdfbf7] rounded-3xl border border-[#e2d5c3] shadow-xs p-8 md:p-10 fade-in">
                  <div className="flex items-center justify-between pb-4 border-b border-[#eee4d5] mb-6">
                    <h2 className="text-sm font-bold text-[#8c7662] uppercase tracking-widest flex items-center gap-2">
                      <BookOpen className="w-4 h-4 text-[#8c6d46]" />
                      작품 원문 읽기
                    </h2>
                    {poem.isPublicDomain ? (
                      <span className="text-xs text-[#3e683e] font-medium bg-[#e7eee7] px-2.5 py-0.5 rounded-full border border-[#cfdfcf]">
                        공유마당 저작권 만료 원문
                      </span>
                    ) : (
                      <span className="text-xs text-[#735d48] font-medium bg-[#f2e9dc] px-2.5 py-0.5 rounded-full border border-[#d8c8b4]">
                        교육용 인용
                      </span>
                    )}
                  </div>

                  {poem.content ? (
                    <pre className="poem-text text-[#2c251e] text-base md:text-lg leading-loose whitespace-pre-line font-serif-kr">
                      {poem.content}
                    </pre>
                  ) : (
                    <div className="py-8 text-center text-[#7c6957] bg-[#f9f4eb] rounded-2xl p-6 border border-[#e6dac6]">
                      <p className="text-base font-semibold mb-2 text-[#423326]">
                        {poem.title} 전문은 저작권 보호 규정에 따라 도서관 및 공식 출판물을 통해 열람하실 수 있습니다.
                      </p>
                      {poem.copyrightNotice && (
                        <p className="text-xs text-[#8c7662] mt-2 leading-relaxed">
                          {poem.copyrightNotice}
                        </p>
                      )}
                    </div>
                  )}

                  {poem.copyrightNotice && (
                    <div className="mt-8 pt-4 border-t border-[#f0e6d8] flex items-start gap-2 text-xs text-[#8c7b6d] leading-relaxed">
                      <ShieldCheck className="w-4 h-4 text-[#8c6d46] shrink-0 mt-0.5" />
                      <span>{poem.copyrightNotice}</span>
                    </div>
                  )}

                  {poem.externalReferenceUrl && (
                    <div className="mt-3 text-right">
                      <a
                        href={poem.externalReferenceUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-xs text-[#8c6d46] hover:text-[#3f3227] font-semibold underline"
                      >
                        국립중앙도서관 한국문학 원문 정보 검색하기
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  )}
                </div>

                {/* 창작 배경 및 문학사적 맥락 */}
                <div className="bg-[#fdfbf7] rounded-3xl border border-[#e2d5c3] shadow-xs p-6 md:p-8 fade-in">
                  <h2 className="text-sm font-bold text-[#8c7662] uppercase tracking-widest mb-4 flex items-center gap-2 pb-3 border-b border-[#eee4d5]">
                    <Calendar className="w-4 h-4 text-[#8c6d46]" />
                    창작 배경 및 문학사적 맥락
                  </h2>
                  <p className="text-[#5c4a3a] text-sm md:text-base leading-relaxed">
                    {poem.background}
                  </p>
                </div>
              </>
            ) : (
              /* 교육용 메타데이터 탭 */
              <div className="space-y-6 fade-in">
                {/* 1. 주요 감상 요소 (단일 정답 강요 배제) */}
                <div className="bg-[#fdfbf7] rounded-3xl border border-[#e2d5c3] shadow-xs p-6 md:p-8">
                  <h2 className="text-sm font-bold text-[#8c7662] uppercase tracking-widest mb-4 flex items-center gap-2 pb-3 border-b border-[#eee4d5]">
                    <Compass className="w-4 h-4 text-[#8c6d46]" />
                    주요 감상 요소 (다각적 감상 가이드)
                  </h2>
                  <p className="text-xs text-[#8c7b6d] mb-4">
                    ※ 단일한 정답을 주입하지 않고, 학생 스스로 자신만의 문학적 시선으로 작품을 음미하도록 돕는 열린 감상 포인트입니다.
                  </p>
                  <ul className="space-y-3">
                    {poem.education.coreElements.map((el, i) => (
                      <li key={i} className="flex items-start gap-3 bg-[#f7f0e6] p-3.5 rounded-2xl border border-[#ebe0cf]">
                        <span className="w-5 h-5 rounded-full bg-[#8c6d46] text-white text-xs flex items-center justify-center font-bold shrink-0 mt-0.5">
                          {i + 1}
                        </span>
                        <span className="text-sm text-[#3c2f24] font-medium leading-relaxed">
                          {el}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* 2. 핵심 시어 및 상징 */}
                <div className="bg-[#fdfbf7] rounded-3xl border border-[#e2d5c3] shadow-xs p-6 md:p-8">
                  <h2 className="text-sm font-bold text-[#8c7662] uppercase tracking-widest mb-4 flex items-center gap-2 pb-3 border-b border-[#eee4d5]">
                    <Lightbulb className="w-4 h-4 text-[#8c6d46]" />
                    핵심 시어와 상징적 의미
                  </h2>
                  <div className="space-y-3">
                    {poem.education.keyPoeticWords.map((item, i) => (
                      <div key={i} className="p-4 bg-[#fbf7f0] rounded-2xl border border-[#ded0bd]">
                        <span className="font-bold font-serif-kr text-base text-[#2c251e] block mb-1">
                          &ldquo;{item.word}&rdquo;
                        </span>
                        <p className="text-xs md:text-sm text-[#5c4a3a] leading-relaxed">
                          {item.meaning}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* 3. 표현상 특징 & 화자의 정서 */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* 표현상 특징 */}
                  <div className="bg-[#fdfbf7] rounded-3xl border border-[#e2d5c3] shadow-xs p-6">
                    <h3 className="text-xs font-bold text-[#8c7662] uppercase tracking-widest mb-3 flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-[#8c6d46]" />
                      표현상 특징
                    </h3>
                    <ul className="space-y-2">
                      {poem.education.poeticFeatures.map((feat, i) => (
                        <li key={i} className="text-xs text-[#524335] flex items-start gap-2 leading-relaxed">
                          <span className="text-[#8c6d46] font-bold">•</span>
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {/* 화자의 정서 및 태도 */}
                  <div className="bg-[#fdfbf7] rounded-3xl border border-[#e2d5c3] shadow-xs p-6">
                    <h3 className="text-xs font-bold text-[#8c7662] uppercase tracking-widest mb-3 flex items-center gap-1.5">
                      <Heart className="w-3.5 h-3.5 text-[#a65b40]" />
                      화자의 정서 및 태도
                    </h3>
                    <p className="text-xs md:text-sm text-[#524335] leading-relaxed bg-[#fbf6ed] p-3 rounded-xl border border-[#ebdcc8]">
                      {poem.education.speakerEmotion}
                    </p>
                  </div>
                </div>

                {/* 4. 학습 가능한 문학 개념 태그 */}
                <div className="bg-[#fdfbf7] rounded-3xl border border-[#e2d5c3] shadow-xs p-6">
                  <h3 className="text-xs font-bold text-[#8c7662] uppercase tracking-widest mb-3 flex items-center gap-1.5">
                    <BookmarkCheck className="w-3.5 h-3.5 text-[#8c6d46]" />
                    학습 가능한 주요 문학 개념
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    {poem.education.literaryConcepts.map((concept, i) => (
                      <span key={i} className="bg-[#efe5d5] text-[#3f3227] text-xs px-3 py-1 rounded-full font-semibold border border-[#d8c8b4]">
                        {concept}
                      </span>
                    ))}
                  </div>
                </div>

                {/* 5. 추천 학습 활동 아이디어 */}
                <div className="bg-[#f5ede2] rounded-3xl border border-[#dfcca4] p-6 shadow-xs">
                  <h3 className="text-xs font-bold text-[#8c6d46] uppercase tracking-widest mb-3 flex items-center gap-1.5">
                    <MessageCircle className="w-3.5 h-3.5" />
                    추천 수업 및 감상 활동 가이드
                  </h3>
                  <div className="space-y-2">
                    {poem.education.recommendedActivities.map((act, i) => (
                      <div key={i} className="flex items-start gap-2 text-xs md:text-sm text-[#4a392b] font-medium leading-relaxed">
                        <span className="text-[#8c6d46] font-bold">Q{i + 1}.</span>
                        <span>{act}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* 우측 사이드바: 작가 및 수업 개설 액션 (1열) */}
          <div className="space-y-6">
            {/* 이 작품으로 수업 개설 CTA 버튼 */}
            <Link
              href={`/teacher/create?poem=${poem.id}`}
              className="block bg-[#3f3227] hover:bg-[#2b2118] text-[#faf7f2] rounded-3xl p-6 transition-all shadow-md text-center group hover:-translate-y-0.5"
            >
              <div className="w-12 h-12 bg-[#554334] text-[#d8c4a9] rounded-2xl flex items-center justify-center mx-auto mb-3 group-hover:scale-105 transition-transform">
                <Plus className="w-6 h-6" />
              </div>
              <div className="font-bold text-base md:text-lg mb-1">
                이 작품으로 수업 구성하기
              </div>
              <p className="text-[#c7b6a4] text-xs leading-relaxed">
                학생들과 함께할 감상 활동을 선택하고 바로 수업을 시작하세요
              </p>
            </Link>

            {/* 작가 정보 카드 */}
            <div className="bg-[#fdfbf7] rounded-3xl border border-[#e2d5c3] shadow-xs p-6">
              <h2 className="text-xs font-bold text-[#8c7662] uppercase tracking-widest mb-4 flex items-center gap-2">
                <User className="w-3.5 h-3.5 text-[#8c6d46]" />
                작가 정보
              </h2>
              <div className="text-center pt-2">
                <div className="w-14 h-14 bg-[#efe5d5] rounded-full flex items-center justify-center mx-auto mb-3 text-2xl border border-[#dfd2bf]">
                  ✍️
                </div>
                <p className="font-bold text-[#2c251e] font-serif-kr text-xl">{poem.author}</p>
                <p className="text-[#8c7662] text-xs mt-1">{poem.era} 대표 시인</p>
                <div className="mt-3 pt-3 border-t border-[#eee4d5] text-xs text-[#705d4d]">
                  대표 수록: 《{poem.collection}》
                </div>
              </div>
            </div>

            {/* 주제 태그 */}
            <div className="bg-[#fdfbf7] rounded-3xl border border-[#e2d5c3] shadow-xs p-6">
              <h2 className="text-xs font-bold text-[#8c7662] uppercase tracking-widest mb-3 flex items-center gap-2">
                <Tag className="w-3.5 h-3.5 text-[#8c6d46]" />
                주제
              </h2>
              <div className="flex flex-wrap gap-1.5 mb-5">
                {poem.themes.map(t => (
                  <span key={t} className="bg-[#faf4ea] text-[#8c6d46] text-xs px-2.5 py-1 rounded-full border border-[#ded1be] font-medium">
                    #{t}
                  </span>
                ))}
              </div>

              <h2 className="text-xs font-bold text-[#8c7662] uppercase tracking-widest mb-3">검색 키워드</h2>
              <div className="flex flex-wrap gap-1.5">
                {poem.keywords.map(k => (
                  <span key={k} className="bg-[#efe5d5] text-[#5c4a39] text-xs px-2.5 py-1 rounded-full">
                    {k}
                  </span>
                ))}
              </div>
            </div>

            {/* 교과 권장 학년 */}
            <div className="bg-[#fdfbf7] rounded-3xl border border-[#e2d5c3] shadow-xs p-6">
              <h2 className="text-xs font-bold text-[#8c7662] uppercase tracking-widest mb-3 flex items-center gap-2">
                <GraduationCap className="w-3.5 h-3.5 text-[#8c6d46]" />
                교과 추천 학년
              </h2>
              <div className="flex flex-wrap gap-1.5">
                {poem.grade.map(g => (
                  <span key={g} className="bg-[#ede2d1] text-[#4a392b] text-xs px-2.5 py-1 rounded-full font-medium">
                    {g}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

export default function PoemDetailPage({ params }: PageProps<'/library/[id]'>) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#faf7f2] flex items-center justify-center"><div className="text-[#8c7662]">작품 및 교육 정보 불러오는 중...</div></div>}>
      <PoemDetailContent params={params as never} />
    </Suspense>
  );
}
