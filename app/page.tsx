'use client';

import Link from 'next/link';
import { BookOpen, Users, ArrowRight, Feather, GraduationCap, Sparkles } from 'lucide-react';

export default function HomePage() {
  return (
    <div className="min-h-screen bg-[#faf7f2] text-[#2c251e] flex flex-col">
      {/* 헤더 */}
      <header className="px-6 py-5 flex items-center justify-between max-w-6xl mx-auto w-full border-b border-[#e8dfd1]/80">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-[#e8ded0] flex items-center justify-center text-[#6e5334]">
            <Feather className="w-4 h-4" />
          </div>
          <span className="text-xl font-bold tracking-widest font-serif-kr text-[#3c2f24]">시선(詩線)</span>
        </div>
        <nav className="flex items-center gap-6 text-sm text-[#73604f]">
          <Link href="/library" className="hover:text-[#2c251e] transition-colors font-medium">작품 라이브러리</Link>
          <Link href="/teacher/login" className="hover:text-[#2c251e] transition-colors font-medium">교사 로그인</Link>
        </nav>
      </header>

      {/* 히어로 섹션 */}
      <main className="flex-1 flex flex-col">
        <section className="flex-1 flex flex-col items-center justify-center px-6 py-20 text-center relative overflow-hidden bg-gradient-to-b from-[#faf7f2] via-[#f5ede0] to-[#faf7f2]">
          {/* 배경 한자 장식 (은은한 웜톤) */}
          <div className="absolute inset-0 overflow-hidden pointer-events-none select-none">
            <div className="absolute top-16 left-12 text-7xl text-[#8c6d46]/10 font-serif-kr">詩</div>
            <div className="absolute top-36 right-20 text-6xl text-[#8c6d46]/10 font-serif-kr">線</div>
            <div className="absolute bottom-32 left-24 text-6xl text-[#8c6d46]/5 font-serif-kr">感</div>
            <div className="absolute bottom-16 right-16 text-8xl text-[#8c6d46]/8 font-serif-kr">想</div>
          </div>

          <div className="relative z-10 max-w-3xl mx-auto fade-in">
            {/* 뱃지 */}
            <div className="inline-flex items-center gap-2 bg-[#ebe1cf] border border-[#d8c9b3] rounded-full px-4 py-1.5 text-xs text-[#5c4a39] mb-8 font-medium shadow-xs">
              <Sparkles className="w-3.5 h-3.5 text-[#8c6d46]" />
              <span>중·고등학교 현대시 문학 감상 플랫폼</span>
            </div>

            {/* 메인 타이틀 */}
            <h1 className="text-5xl md:text-7xl font-bold mb-4 font-serif-kr leading-tight text-[#2c251e]">
              시선
              <span className="text-[#8c6d46] font-normal text-4xl md:text-6xl ml-2">(詩線)</span>
            </h1>
            <p className="text-xl md:text-2xl text-[#614e3e] mb-4 font-serif-kr font-normal tracking-wide">
              하나의 작품, 수많은 해석
            </p>
            <p className="text-sm md:text-base text-[#7c6957] mb-12 max-w-xl mx-auto leading-relaxed">
              교사와 학생이 따뜻한 시선으로 시를 읽고, 깊이 공감하며 생각을 나누는<br className="hidden sm:inline" />
              우리를 위한 문학 감상 공간
            </p>

            {/* CTA 버튼 */}
            <div className="flex flex-col sm:flex-row gap-4 justify-center">
              <Link
                href="/teacher/login"
                className="inline-flex items-center justify-center gap-2 bg-[#3f3227] text-[#faf7f2] px-8 py-4 rounded-xl font-semibold text-sm md:text-base hover:bg-[#2b2118] transition-all shadow-md shadow-[#3f3227]/15 hover:shadow-lg hover:-translate-y-0.5"
              >
                <GraduationCap className="w-5 h-5 text-[#d8c4a9]" />
                교사로 시작하기
                <ArrowRight className="w-4 h-4 ml-1" />
              </Link>
              <Link
                href="/join"
                className="inline-flex items-center justify-center gap-2 bg-[#fdfbf7] border border-[#d8cbba] text-[#423326] px-8 py-4 rounded-xl font-semibold text-sm md:text-base hover:bg-[#f3ece0] transition-all shadow-sm hover:shadow-md hover:-translate-y-0.5"
              >
                <Users className="w-5 h-5 text-[#8c6d46]" />
                수업 참여하기
                <ArrowRight className="w-4 h-4 ml-1" />
              </Link>
            </div>
          </div>
        </section>

        {/* 특징 섹션 */}
        <section className="bg-[#f2ebe0] py-16 px-6 border-y border-[#e2d5c3]">
          <div className="max-w-5xl mx-auto">
            <h2 className="text-center text-2xl font-bold text-[#2c251e] mb-10 font-serif-kr">
              시선으로 더 깊이 감상하세요
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {[
                {
                  icon: <BookOpen className="w-5 h-5" />,
                  title: '풍부한 작품 라이브러리',
                  desc: '김소월, 윤동주, 한용운 등 교과서 필수 현대시를 한 곳에서. 학년별·주제별 필터로 쉽게 탐색합니다.',
                },
                {
                  icon: <Feather className="w-5 h-5" />,
                  title: '다양한 감상 활동',
                  desc: '시어 탐정부터 감정 온도계, 해석 대결, 감상 확장까지 6가지 다채로운 활동으로 깊이 있는 수업을 구성합니다.',
                },
                {
                  icon: <Users className="w-5 h-5" />,
                  title: '실시간 수업 나눔',
                  desc: '수업 코드 하나로 쉽게 참여하고, 동료들의 다채로운 시각과 답변을 실시간으로 확인하고 소통합니다.',
                },
              ].map((f, i) => (
                <div key={i} className="bg-[#fdfbf7] border border-[#dfd2bf] rounded-2xl p-6 shadow-xs hover:border-[#b89d7c] transition-all">
                  <div className="w-10 h-10 bg-[#ebe1d1] rounded-xl flex items-center justify-center text-[#6e5334] mb-4">
                    {f.icon}
                  </div>
                  <h3 className="text-[#2c251e] font-semibold mb-2">{f.title}</h3>
                  <p className="text-[#6d5b4a] text-sm leading-relaxed">{f.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 작품 미리보기 */}
        <section className="py-16 px-6 bg-[#faf7f2]">
          <div className="max-w-5xl mx-auto text-center">
            <h2 className="text-2xl font-bold text-[#2c251e] mb-2 font-serif-kr">오늘의 작품</h2>
            <p className="text-[#846f5b] text-sm mb-10">매일 새로운 시와 함께 따뜻한 문학의 세계를 탐험하세요</p>
            <div className="bg-[#fdfbf7] border border-[#e2d5c3] rounded-3xl p-8 md:p-12 max-w-2xl mx-auto text-left shadow-sm">
              <div className="flex items-start justify-between mb-8 pb-4 border-b border-[#eee4d5]">
                <div>
                  <h3 className="text-2xl md:text-3xl font-bold text-[#2c251e] font-serif-kr mb-1">서시</h3>
                  <p className="text-[#8c6d46] text-sm font-medium">윤동주 · 1941</p>
                </div>
                <span className="bg-[#eee4d3] text-[#5e4b39] text-xs px-3 py-1 rounded-full border border-[#ded1be] font-medium">
                  고1~고2 추천
                </span>
              </div>
              <p className="poem-text text-[#382d23] text-base md:text-lg leading-loose mb-8">
                {`죽는 날까지 하늘을 우러러
한 점 부끄럼이 없기를,
잎새에 이는 바람에도
나는 괴로워했다.

별을 노래하는 마음으로
모든 죽어 가는 것을 사랑해야지
그리고 나한테 주어진 길을
걸어가야겠다.

오늘 밤에도 별이 바람에 스치운다.`}
              </p>
              <div className="pt-4 border-t border-[#eee4d5] flex justify-end">
                <Link
                  href="/library"
                  className="inline-flex items-center gap-2 text-[#705437] text-sm font-semibold hover:text-[#2c251e] transition-colors"
                >
                  <BookOpen className="w-4 h-4" />
                  더 많은 작품 감상하기 →
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* 푸터 */}
        <footer className="bg-[#ede3d3] py-8 px-6 border-t border-[#dfd2bf]">
          <div className="max-w-5xl mx-auto flex flex-col md:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-2 text-[#5c4a39]">
              <Feather className="w-4 h-4 text-[#8c6d46]" />
              <span className="font-bold tracking-widest font-serif-kr text-sm">시선(詩線)</span>
            </div>
            <p className="text-[#846f5c] text-xs text-center">
              © 2026 시선(詩線). 중·고등학교 현대시 문학 감상 플랫폼.
            </p>
            <div className="flex gap-4 text-xs text-[#705c4a] font-medium">
              <Link href="/library" className="hover:text-[#2c251e] transition-colors">작품 라이브러리</Link>
              <Link href="/teacher/login" className="hover:text-[#2c251e] transition-colors">교사 로그인</Link>
              <Link href="/join" className="hover:text-[#2c251e] transition-colors">학생 참여</Link>
            </div>
          </div>
        </footer>
      </main>
    </div>
  );
}
