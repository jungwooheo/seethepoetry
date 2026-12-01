'use client';

import { useState, useMemo } from 'react';
import Link from 'next/link';
import { Feather, Search, Filter, ArrowLeft, ChevronRight, BookOpen, X, GraduationCap, Sparkles, ShieldCheck, Bookmark } from 'lucide-react';
import { POEMS, THEME_OPTIONS } from '@/app/lib/poems';

export default function LibraryPage() {
  const [searchQuery, setSearchQuery] = useState('');
  const [schoolLevelFilter, setSchoolLevelFilter] = useState<'all' | 'middle' | 'high'>('all');
  const [selectedTheme, setSelectedTheme] = useState<string>('');
  const [selectedEra, setSelectedEra] = useState<string>('');
  const [showFilters, setShowFilters] = useState(false);

  // 고유 시대 목록 추출
  const eraOptions = useMemo(() => {
    const eras = Array.from(new Set(POEMS.map(p => p.era)));
    return eras;
  }, []);

  const filtered = useMemo(() => {
    return POEMS.filter(poem => {
      // 1. 제목 및 작가 검색
      const q = searchQuery.trim().toLowerCase();
      const matchSearch = !q ||
        poem.title.toLowerCase().includes(q) ||
        poem.author.toLowerCase().includes(q) ||
        poem.themes.some(t => t.toLowerCase().includes(q)) ||
        poem.keywords.some(k => k.toLowerCase().includes(q));

      // 2. 중학교 / 고등학교 필터
      const matchSchoolLevel =
        schoolLevelFilter === 'all' || poem.schoolLevel.includes(schoolLevelFilter);

      // 3. 주제별 필터
      const matchTheme = !selectedTheme || poem.themes.includes(selectedTheme);

      // 4. 시대별 필터
      const matchEra = !selectedEra || poem.era === selectedEra;

      return matchSearch && matchSchoolLevel && matchTheme && matchEra;
    });
  }, [searchQuery, schoolLevelFilter, selectedTheme, selectedEra]);

  const clearFilters = () => {
    setSearchQuery('');
    setSchoolLevelFilter('all');
    setSelectedTheme('');
    setSelectedEra('');
  };

  const hasFilters = searchQuery || schoolLevelFilter !== 'all' || selectedTheme || selectedEra;

  return (
    <div className="min-h-screen bg-[#faf7f2]">
      {/* 헤더 */}
      <header className="bg-[#fdfbf7] border-b border-[#e8ded0] sticky top-0 z-10 shadow-xs">
        <div className="max-w-6xl mx-auto px-5 py-4 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2 text-[#2c251e]">
            <Feather className="w-5 h-5 text-[#8c6d46]" />
            <span className="font-bold tracking-widest font-serif-kr text-[#3c2f24]">시선(詩線)</span>
          </Link>
          <div className="flex items-center gap-3">
            <Link
              href="/teacher/create"
              className="hidden sm:inline-flex items-center gap-1.5 text-xs bg-[#efe5d5] hover:bg-[#e2d5c1] text-[#4a392b] px-3 py-1.5 rounded-xl font-medium transition-colors border border-[#d8c8b4]"
            >
              <Bookmark className="w-3.5 h-3.5 text-[#8c6d46]" />
              수업 구성하기
            </Link>
            <Link href="/teacher/dashboard" className="flex items-center gap-1.5 text-sm text-[#73604f] hover:text-[#2c251e] transition-colors font-medium">
              <ArrowLeft className="w-4 h-4" />
              <span className="hidden sm:inline">대시보드로</span>
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-5 py-8">
        {/* 타이틀 및 소개 */}
        <div className="mb-8">
          <div className="inline-flex items-center gap-1.5 bg-[#eee4d3] text-[#5e4a36] text-xs px-3 py-1 rounded-full font-medium mb-2 border border-[#ded0be]">
            <GraduationCap className="w-3.5 h-3.5 text-[#8c6d46]" />
            <span>중·고등학교 현대시 교육과정 연계 라이브러리</span>
          </div>
          <h1 className="text-3xl font-bold text-[#2c251e] font-serif-kr">현대시 작품 라이브러리</h1>
          <p className="text-[#7c6957] text-sm mt-1.5">
            엄선된 한국 현대시 {POEMS.length}편 · 문학사적 가치와 다각적 교육 메타데이터를 담은 문학 감상 서고
          </p>
        </div>

        {/* 학교급 탭 (전체 / 중학교 / 고등학교) */}
        <div className="flex items-center gap-2 mb-4">
          <span className="text-xs font-semibold text-[#8c7662] mr-1 hidden sm:inline">학교급 선택:</span>
          {[
            { id: 'all', label: `전체 작품 (${POEMS.length})` },
            { id: 'middle', label: `중학교 추천 (${POEMS.filter(p => p.schoolLevel.includes('middle')).length})` },
            { id: 'high', label: `고등학교 추천 (${POEMS.filter(p => p.schoolLevel.includes('high')).length})` },
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => setSchoolLevelFilter(tab.id as 'all' | 'middle' | 'high')}
              className={`px-4 py-2 rounded-2xl text-xs md:text-sm font-semibold transition-all ${
                schoolLevelFilter === tab.id
                  ? 'bg-[#3f3227] text-[#faf7f2] shadow-xs'
                  : 'bg-[#fdfbf7] text-[#6d5b4a] border border-[#dfd2bf] hover:bg-[#f3ece0]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* 검색창 + 필터 토글 박스 */}
        <div className="bg-[#fdfbf7] rounded-3xl border border-[#e2d5c3] shadow-xs p-5 mb-8">
          <div className="flex gap-3">
            <div className="flex-1 relative">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#a69280]" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="작품 제목, 작가 이름, 주요 주제, 키워드로 검색해보세요..."
                className="w-full pl-10 pr-4 py-2.5 border border-[#d8c9b3] bg-white rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#8c6d46]/30 focus:border-[#8c6d46] transition-all text-[#2c251e]"
              />
            </div>
            <button
              onClick={() => setShowFilters(v => !v)}
              className={`flex items-center gap-2 px-4 py-2.5 border rounded-xl text-sm transition-colors font-medium shrink-0 ${
                showFilters || selectedTheme || selectedEra
                  ? 'bg-[#3f3227] text-[#faf7f2] border-[#3f3227]'
                  : 'border-[#d8c9b3] bg-[#faf7f2] text-[#5c4a39] hover:bg-[#ede3d3]'
              }`}
            >
              <Filter className="w-4 h-4" />
              <span>상세 필터</span>
              {(selectedTheme || selectedEra) && (
                <span className="w-2 h-2 rounded-full bg-[#8c6d46] inline-block" />
              )}
            </button>
          </div>

          {showFilters && (
            <div className="mt-5 pt-4 border-t border-[#ede3d3] space-y-4 fade-in">
              {/* 주제 필터 */}
              <div>
                <label className="text-xs font-semibold text-[#8c7662] mb-2 block uppercase tracking-wider">주요 주제별 보기</label>
                <div className="flex flex-wrap gap-1.5">
                  {THEME_OPTIONS.map(t => (
                    <button
                      key={t}
                      onClick={() => setSelectedTheme(selectedTheme === t ? '' : t)}
                      className={`px-3 py-1 rounded-lg text-xs font-medium transition-colors ${
                        selectedTheme === t
                          ? 'bg-[#8c6d46] text-white'
                          : 'bg-[#efe5d5] text-[#5c4a39] hover:bg-[#e2d3be]'
                      }`}
                    >
                      #{t}
                    </button>
                  ))}
                </div>
              </div>

              {/* 시대별 필터 */}
              <div>
                <label className="text-xs font-semibold text-[#8c7662] mb-2 block uppercase tracking-wider">시대 및 사조별 보기</label>
                <div className="flex flex-wrap gap-1.5">
                  {eraOptions.map(era => (
                    <button
                      key={era}
                      onClick={() => setSelectedEra(selectedEra === era ? '' : era)}
                      className={`px-3 py-1 rounded-lg text-xs font-medium transition-colors ${
                        selectedEra === era
                          ? 'bg-[#3f3227] text-[#faf7f2]'
                          : 'bg-[#efe5d5] text-[#5c4a39] hover:bg-[#e2d3be]'
                      }`}
                    >
                      {era}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {hasFilters && (
            <div className="mt-4 flex items-center justify-between text-xs text-[#7c6957] pt-2 border-t border-[#f4ece0]">
              <span className="font-medium">
                검색된 작품: <strong className="text-[#2c251e]">{filtered.length}</strong>편
              </span>
              <button onClick={clearFilters} className="flex items-center gap-1 text-[#8c6d46] hover:text-[#423326] font-semibold">
                <X className="w-3.5 h-3.5" />
                모든 필터 초기화
              </button>
            </div>
          )}
        </div>

        {/* 작품 그리드 */}
        {filtered.length === 0 ? (
          <div className="text-center py-20 bg-[#fdfbf7] rounded-3xl border border-[#e2d5c3] shadow-xs">
            <BookOpen className="w-10 h-10 mx-auto mb-3 opacity-30 text-[#8c6d46]" />
            <p className="text-base font-medium text-[#4a3f35]">검색 조건에 맞는 작품이 없습니다.</p>
            <p className="text-xs text-[#8c7b6d] mt-1">다른 키워드로 검색하거나 필터를 초기화해 보세요.</p>
            <button
              onClick={clearFilters}
              className="mt-4 px-4 py-2 bg-[#efe5d5] hover:bg-[#e2d5be] text-[#4a392b] text-xs font-semibold rounded-xl transition-colors"
            >
              필터 초기화
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
            {filtered.map(poem => (
              <Link
                key={poem.id}
                href={`/library/${poem.id}`}
                className="bg-[#fdfbf7] rounded-3xl border border-[#dfd2bf] shadow-xs hover:shadow-md hover:-translate-y-1 transition-all group overflow-hidden flex flex-col justify-between"
              >
                <div>
                  {/* 카드 헤더: 베이지 톤 & 원문 수록/안내 배지 */}
                  <div className="bg-[#efe5d5] px-5 py-5 border-b border-[#dfd2bf] relative overflow-hidden">
                    <div className="absolute top-1 right-2 text-6xl text-[#8c6d46]/10 font-serif-kr select-none">詩</div>
                    
                    <div className="flex items-center justify-between mb-2 relative z-10">
                      <span className="text-[11px] text-[#78614d] font-medium bg-[#faf4ea] px-2 py-0.5 rounded-md border border-[#e5d8c6]">
                        {poem.genre}
                      </span>
                      {poem.isPublicDomain ? (
                        <span className="inline-flex items-center gap-1 text-[10px] text-[#3e683e] bg-[#e7eee7] border border-[#cfdfcf] px-2 py-0.5 rounded-full font-medium" title="저작권 보호기간 만료 작품 - 원문 제공">
                          <ShieldCheck className="w-3 h-3" />
                          원문 수록
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[10px] text-[#735d48] bg-[#f2e9dc] border border-[#d8c8b4] px-2 py-0.5 rounded-full font-medium" title="교육용 해설 및 메타데이터 안내">
                          교육 메타데이터
                        </span>
                      )}
                    </div>

                    <h3 className="text-[#2c251e] font-bold text-lg font-serif-kr mb-1 relative z-10 group-hover:text-[#8c6d46] transition-colors">
                      {poem.title}
                    </h3>
                    <p className="text-[#78614d] text-xs relative z-10">
                      {poem.author} · {poem.era}
                    </p>
                  </div>

                  {/* 카드 바디 */}
                  <div className="p-5">
                    {/* 주제 태그 */}
                    <div className="flex flex-wrap gap-1.5 mb-3">
                      {poem.themes.slice(0, 3).map(theme => (
                        <span key={theme} className="bg-[#faf4ea] text-[#8c6d46] text-xs px-2.5 py-0.5 rounded-full border border-[#e2d5c3] font-medium">
                          #{theme}
                        </span>
                      ))}
                    </div>

                    {/* 권장 학년 배지 */}
                    <div className="flex flex-wrap gap-1 mb-3">
                      {poem.grade.map(g => (
                        <span key={g} className="bg-[#efe7d8] text-[#695646] text-[11px] px-2 py-0.5 rounded-md">
                          {g}
                        </span>
                      ))}
                    </div>

                    {/* 핵심 학습 요소 요약 */}
                    <div className="bg-[#f7f0e6] p-2.5 rounded-xl border border-[#ebe0cf] mb-3">
                      <p className="text-[11px] text-[#8c6d46] font-bold flex items-center gap-1 mb-0.5">
                        <Sparkles className="w-3 h-3" /> 핵심 학습 요소
                      </p>
                      <p className="text-xs text-[#524335] leading-snug line-clamp-2">
                        {poem.coreLearningElement}
                      </p>
                    </div>

                    <p className="text-[#6d5b4a] text-xs leading-relaxed line-clamp-2">
                      {poem.background}
                    </p>
                  </div>
                </div>

                {/* 카드 푸터: 상세 보기 링크 */}
                <div className="px-5 pb-5">
                  <div className="flex items-center justify-between text-[#8c6d46] text-xs font-semibold group-hover:gap-2 pt-3 border-t border-[#f0e6d8]">
                    <span>작품 해설 및 교육 정보</span>
                    <ChevronRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-1" />
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
