-- 시선(詩線) 2.0 Supabase PostgreSQL 스키마 및 RLS(Row Level Security) 마이그레이션
-- Supabase Dashboard > SQL Editor에 전체 복사하여 실행하세요.
-- 6개 핵심 테이블: teachers, poems, classes, activities, students, responses

-- 1. teachers (교사 계정)
CREATE TABLE IF NOT EXISTS public.teachers (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. poems (현대시 작품 라이브러리)
CREATE TABLE IF NOT EXISTS public.poems (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  author TEXT NOT NULL,
  year INTEGER NOT NULL,
  era TEXT NOT NULL,
  genre TEXT NOT NULL,
  grade_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  school_level_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  themes_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  core_learning_element TEXT NOT NULL,
  collection TEXT NOT NULL,
  background TEXT NOT NULL,
  keywords_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_public_domain BOOLEAN NOT NULL DEFAULT FALSE,
  content TEXT,
  copyright_notice TEXT,
  external_reference_url TEXT,
  education_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. classes (개설 수업)
CREATE TABLE IF NOT EXISTS public.classes (
  id TEXT PRIMARY KEY,
  teacher_id TEXT NOT NULL REFERENCES public.teachers(id) ON DELETE CASCADE,
  poem_id TEXT NOT NULL REFERENCES public.poems(id) ON DELETE RESTRICT,
  title TEXT NOT NULL,
  code TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL CHECK (status IN ('active', 'ended', 'draft')) DEFAULT 'active',
  allow_response_edit BOOLEAN NOT NULL DEFAULT TRUE,
  retention_days INTEGER NOT NULL DEFAULT 90 CHECK (retention_days BETWEEN 7 AND 365),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '90 days'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ended_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_classes_teacher_id ON public.classes(teacher_id);
CREATE INDEX IF NOT EXISTS idx_classes_code ON public.classes(code);

-- 4. activities (수업별 활동 구성)
CREATE TABLE IF NOT EXISTS public.activities (
  id TEXT PRIMARY KEY,
  class_id TEXT NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  activity_key TEXT NOT NULL,
  type TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  duration INTEGER NOT NULL DEFAULT 10,
  sort_order INTEGER NOT NULL DEFAULT 0,
  prompt TEXT NOT NULL,
  config_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  UNIQUE(class_id, activity_key)
);

CREATE INDEX IF NOT EXISTS idx_activities_class_id ON public.activities(class_id);

-- 5. students (비회원 학생 수업 참여 세션 - 최소 개인정보 원칙: 별명만 수집)
CREATE TABLE IF NOT EXISTS public.students (
  id TEXT PRIMARY KEY,
  class_id TEXT NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  nickname TEXT NOT NULL CHECK (char_length(nickname) BETWEEN 2 AND 12),
  session_token_hash TEXT NOT NULL,
  session_expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '12 hours'),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(class_id, nickname)
);

CREATE INDEX IF NOT EXISTS idx_students_class_id ON public.students(class_id);

-- 6. responses (활동별 학생 응답)
CREATE TABLE IF NOT EXISTS public.responses (
  id TEXT PRIMARY KEY,
  class_id TEXT NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  activity_id TEXT NOT NULL REFERENCES public.activities(id) ON DELETE CASCADE,
  student_id TEXT NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  answer TEXT NOT NULL CHECK (char_length(trim(answer)) > 0),
  meta_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_pinned BOOLEAN NOT NULL DEFAULT FALSE,
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(student_id, activity_id)
);

CREATE INDEX IF NOT EXISTS idx_responses_class_id ON public.responses(class_id);
CREATE INDEX IF NOT EXISTS idx_responses_activity_id ON public.responses(activity_id);

-- ============================================================
-- Row Level Security (RLS) 전체 테이블 활성화
-- ============================================================
ALTER TABLE public.teachers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.poems ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.classes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.students ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.responses ENABLE ROW LEVEL SECURITY;

-- poems는 읽기 전용 공개 허용
DROP POLICY IF EXISTS "poems_public_read" ON public.poems;
CREATE POLICY "poems_public_read" ON public.poems
  FOR SELECT TO anon, authenticated
  USING (true);

-- teachers, classes, activities, students, responses는 직접 anon 접근 차단
-- (Next.js 서버의 HttpOnly 서명 세션 검증 후 service_role 키로만 접근)
DROP POLICY IF EXISTS "teachers_deny_anon" ON public.teachers;
CREATE POLICY "teachers_deny_anon" ON public.teachers FOR ALL TO anon USING (false);

DROP POLICY IF EXISTS "classes_deny_anon" ON public.classes;
CREATE POLICY "classes_deny_anon" ON public.classes FOR ALL TO anon USING (false);

DROP POLICY IF EXISTS "activities_deny_anon" ON public.activities;
CREATE POLICY "activities_deny_anon" ON public.activities FOR ALL TO anon USING (false);

DROP POLICY IF EXISTS "students_deny_anon" ON public.students;
CREATE POLICY "students_deny_anon" ON public.students FOR ALL TO anon USING (false);

DROP POLICY IF EXISTS "responses_deny_anon" ON public.responses;
CREATE POLICY "responses_deny_anon" ON public.responses FOR ALL TO anon USING (false);
