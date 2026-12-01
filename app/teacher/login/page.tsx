'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Feather, GraduationCap, Eye, EyeOff, ArrowLeft, ShieldCheck } from 'lucide-react';
import { apiFetch } from '@/app/lib/api-client';

export default function TeacherLoginPage() {
  const router = useRouter();
  const [showPassword, setShowPassword] = useState(false);
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!form.email.trim() || !form.password) {
      setError('이메일과 비밀번호를 입력해주세요.');
      return;
    }

    setLoading(true);
    const res = await apiFetch<{ ok: true; teacher: { id: string; email: string; name: string } }>(
      '/api/auth/teacher/login',
      {
        method: 'POST',
        body: JSON.stringify({ email: form.email.trim(), password: form.password }),
      }
    );

    if (!res.ok) {
      setError(res.message);
      setLoading(false);
      return;
    }

    router.push('/teacher/dashboard');
  };

  return (
    <div className="min-h-screen bg-[#faf7f2] flex flex-col">
      {/* 상단 네비 */}
      <header className="bg-[#fdfbf7] border-b border-[#e8ded0] px-6 py-4">
        <div className="max-w-6xl mx-auto flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2 text-[#2c251e]">
            <Feather className="w-5 h-5 text-[#8c6d46]" />
            <span className="font-bold tracking-widest font-serif-kr text-[#3c2f24]">시선(詩線)</span>
          </Link>
          <Link href="/" className="flex items-center gap-1.5 text-sm text-[#73604f] hover:text-[#2c251e] transition-colors">
            <ArrowLeft className="w-4 h-4" />
            홈으로
          </Link>
        </div>
      </header>

      {/* 로그인 폼 */}
      <main className="flex-1 flex items-center justify-center px-6 py-16">
        <div className="w-full max-w-sm">
          <div className="text-center mb-8">
            <div className="w-14 h-14 bg-[#423326] rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-md text-[#faf7f2]">
              <GraduationCap className="w-7 h-7 text-[#d8c4a9]" />
            </div>
            <h1 className="text-2xl font-bold text-[#2c251e] font-serif-kr">교사 로그인</h1>
            <p className="text-[#7c6957] text-sm mt-1">시선(詩線) 교사 계정으로 안전하게 로그인하세요</p>
          </div>

          <div className="bg-[#fdfbf7] rounded-3xl shadow-sm border border-[#e2d5c3] p-8">
            <form onSubmit={handleSubmit} className="space-y-5">
              <div>
                <label className="block text-sm font-medium text-[#4a3f35] mb-1.5">이메일</label>
                <input
                  type="email"
                  autoComplete="email"
                  value={form.email}
                  onChange={e => setForm(f => ({ ...f, email: e.target.value }))}
                  placeholder="teacher@school.edu"
                  className="w-full border border-[#d8c9b3] bg-white rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#8c6d46]/30 focus:border-[#8c6d46] transition-all text-[#2c251e]"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-[#4a3f35] mb-1.5">비밀번호</label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={form.password}
                    onChange={e => setForm(f => ({ ...f, password: e.target.value }))}
                    placeholder="비밀번호를 입력하세요"
                    className="w-full border border-[#d8c9b3] bg-white rounded-xl px-4 py-3 pr-11 text-sm focus:outline-none focus:ring-2 focus:ring-[#8c6d46]/30 focus:border-[#8c6d46] transition-all text-[#2c251e]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(v => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#96826f] hover:text-[#524133]"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {error && (
                <div className="bg-[#fbeeed] border border-[#f2cbca] rounded-xl p-3 text-sm text-[#a64340] whitespace-pre-line">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full bg-[#3f3227] text-[#faf7f2] py-3.5 rounded-xl font-semibold text-sm hover:bg-[#2b2118] transition-colors disabled:opacity-60 disabled:cursor-not-allowed shadow-sm"
              >
                {loading ? '인증 확인 중...' : '로그인'}
              </button>
            </form>
          </div>

          <div className="mt-5 flex items-center justify-center gap-1.5 text-[11px] text-[#8c7b6d]">
            <ShieldCheck className="w-3.5 h-3.5 text-[#5e825e]" />
            <span>HttpOnly 서명 세션 및 교사별 수업 소유권 검증 적용</span>
          </div>

          <p className="text-center text-xs text-[#8c7b6d] mt-4">
            학생이신가요?{' '}
            <Link href="/join" className="text-[#8c6d46] font-semibold hover:underline">수업 참여하기</Link>
          </p>
        </div>
      </main>
    </div>
  );
}
