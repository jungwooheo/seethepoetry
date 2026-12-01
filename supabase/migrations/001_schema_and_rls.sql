-- 시선(詩線) 2.0 Supabase PostgreSQL 스키마 및 RLS(Row Level Security) 보안 마이그레이션
-- 6개 핵심 테이블: teachers, poems, classes, activities, students, responses

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. teachers (교사 계정)
CREATE TABLE IF NOT EXISTS public.teachers (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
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
  grade TEXT[] NOT NULL DEFAULT '{}',
  school_level TEXT[] NOT NULL DEFAULT '{}',
  themes TEXT[] NOT NULL DEFAULT '{}',
  core_learning_element TEXT NOT NULL,
  collection TEXT NOT NULL,
  background TEXT NOT NULL,
  keywords TEXT[] NOT NULL DEFAULT '{}',
  is_public_domain BOOLEAN NOT NULL DEFAULT FALSE,
  content TEXT,
  copyright_notice TEXT,
  external_reference_url TEXT,
  education_metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. classes (개설 수업)
CREATE TABLE IF NOT EXISTS public.classes (
  id TEXT PRIMARY KEY,
  teacher_id UUID NOT NULL REFERENCES public.teachers(id) ON DELETE CASCADE,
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
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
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
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id TEXT NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  activity_id TEXT NOT NULL REFERENCES public.activities(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  answer TEXT NOT NULL CHECK (char_length(trim(answer)) > 0),
  meta_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_pinned BOOLEAN NOT NULL DEFAULT FALSE,
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  -- 동일 학생의 동일 활동 중복 제출을 DB 수준에서 차단
  UNIQUE(student_id, activity_id)
);

CREATE INDEX IF NOT EXISTS idx_responses_class_id ON public.responses(class_id);
CREATE INDEX IF NOT EXISTS idx_responses_activity_id ON public.responses(activity_id);

-- ============================================================
-- 헬퍼 함수: 현재 요청 JWT의 학생 클레임 추출
-- ============================================================
CREATE OR REPLACE FUNCTION public.current_student_id()
RETURNS UUID
LANGUAGE sql
STABLE
AS $$
  SELECT NULLIF(current_setting('request.jwt.claims', true)::jsonb ->> 'student_id', '')::uuid;
$$;

CREATE OR REPLACE FUNCTION public.current_student_class_id()
RETURNS TEXT
LANGUAGE sql
STABLE
AS $$
  SELECT NULLIF(current_setting('request.jwt.claims', true)::jsonb ->> 'class_id', '');
$$;

-- ============================================================
-- Row Level Security (RLS) 전체 테이블 활성화
-- ============================================================
ALTER TABLE public.teachers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.poems ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.classes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.students ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.responses ENABLE ROW LEVEL SECURITY;

-- 1. teachers RLS: 교사 본인 정보만 조회/수정 가능
CREATE POLICY "teachers_select_own" ON public.teachers
  FOR SELECT TO authenticated
  USING (auth.uid() = id);

CREATE POLICY "teachers_update_own" ON public.teachers
  FOR UPDATE TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

-- 2. poems RLS: 모든 사용자 읽기 가능 (수업/라이브러리 조회), 쓰기는 서비스 관리자만
CREATE POLICY "poems_public_read" ON public.poems
  FOR SELECT TO anon, authenticated
  USING (true);

-- 3. classes RLS:
--    교사는 본인이 개설한 수업만 조회/생성/수정/삭제 가능
CREATE POLICY "classes_teacher_manage_own" ON public.classes
  FOR ALL TO authenticated
  USING (teacher_id = auth.uid())
  WITH CHECK (teacher_id = auth.uid());

--    학생은 참여 코드 검증 후 발급된 class_id 클레임에 해당하는 수업만 조회 가능 (타 수업 격리)
CREATE POLICY "classes_student_select_own_class" ON public.classes
  FOR SELECT TO anon
  USING (
    id = public.current_student_class_id()
    AND expires_at > NOW()
  );

-- 4. activities RLS:
--    교사는 본인 소유의 수업 활동만 관리 가능
CREATE POLICY "activities_teacher_manage_own" ON public.activities
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.classes c
      WHERE c.id = activities.class_id AND c.teacher_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.classes c
      WHERE c.id = activities.class_id AND c.teacher_id = auth.uid()
    )
  );

--    학생은 자신이 입장한 수업의 활동만 조회 가능
CREATE POLICY "activities_student_select_own_class" ON public.activities
  FOR SELECT TO anon
  USING (class_id = public.current_student_class_id());

-- 5. students RLS:
--    교사는 본인 수업의 학생 목록만 조회/삭제 가능
CREATE POLICY "students_teacher_select_own" ON public.students
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.classes c
      WHERE c.id = students.class_id AND c.teacher_id = auth.uid()
    )
  );

CREATE POLICY "students_teacher_delete_own" ON public.students
  FOR DELETE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.classes c
      WHERE c.id = students.class_id AND c.teacher_id = auth.uid()
    )
  );

--    학생은 본인 레코드만 조회 가능 (다른 학생 세션 정보/타 수업 학생 목록 조회 불가)
CREATE POLICY "students_self_select_only" ON public.students
  FOR SELECT TO anon
  USING (
    id = public.current_student_id()
    AND class_id = public.current_student_class_id()
    AND session_expires_at > NOW()
  );

-- 6. responses RLS:
--    교사는 본인 수업의 응답만 조회/수정(핀 고정)/삭제 가능
CREATE POLICY "responses_teacher_manage_own" ON public.responses
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.classes c
      WHERE c.id = responses.class_id AND c.teacher_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.classes c
      WHERE c.id = responses.class_id AND c.teacher_id = auth.uid()
    )
  );

--    학생은 본인 수업의 응답만 조회 가능 (활동 F 감상 확장용, 타 수업 절대 접근 불가)
CREATE POLICY "responses_student_select_own_class" ON public.responses
  FOR SELECT TO anon
  USING (
    class_id = public.current_student_class_id()
    AND EXISTS (
      SELECT 1 FROM public.students s
      WHERE s.id = public.current_student_id()
        AND s.class_id = public.current_student_class_id()
        AND s.session_expires_at > NOW()
    )
  );

--    학생은 활성 상태인 본인 수업에 본인 student_id로만 응답 생성 가능
CREATE POLICY "responses_student_insert_own" ON public.responses
  FOR INSERT TO anon
  WITH CHECK (
    student_id = public.current_student_id()
    AND class_id = public.current_student_class_id()
    AND EXISTS (
      SELECT 1 FROM public.classes c
      WHERE c.id = responses.class_id
        AND c.status = 'active'
        AND c.expires_at > NOW()
    )
    AND EXISTS (
      SELECT 1 FROM public.students s
      WHERE s.id = public.current_student_id()
        AND s.class_id = responses.class_id
        AND s.session_expires_at > NOW()
    )
  );

--    학생 응답 수정은 교사가 allow_response_edit = TRUE로 설정한 활성 수업에서만 본인 응답만 가능
CREATE POLICY "responses_student_update_own" ON public.responses
  FOR UPDATE TO anon
  USING (
    student_id = public.current_student_id()
    AND class_id = public.current_student_class_id()
  )
  WITH CHECK (
    student_id = public.current_student_id()
    AND class_id = public.current_student_class_id()
    AND EXISTS (
      SELECT 1 FROM public.classes c
      WHERE c.id = responses.class_id
        AND c.status = 'active'
        AND c.allow_response_edit = TRUE
        AND c.expires_at > NOW()
    )
  );

-- ============================================================
-- 보관 기간 만료 데이터 자동 정리 함수 (pg_cron / 주기 실행용)
-- ============================================================
CREATE OR REPLACE FUNCTION public.purge_expired_learning_records()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  deleted_classes INTEGER;
BEGIN
  DELETE FROM public.students WHERE session_expires_at < NOW() - INTERVAL '7 days';
  DELETE FROM public.classes WHERE expires_at < NOW();
  GET DIAGNOSTICS deleted_classes = ROW_COUNT;
  RETURN deleted_classes;
END;
$$;

-- ============================================================
-- 참여 코드 기반 학생 입장 검증 함수 (anon 직접 SELECT 차단 대체)
-- ============================================================
CREATE OR REPLACE FUNCTION public.verify_class_join_code(p_code TEXT)
RETURNS TABLE (
  class_id TEXT,
  title TEXT,
  poem_id TEXT,
  status TEXT,
  expires_at TIMESTAMPTZ
)
LANGUAGE sql
SECURITY DEFINER
AS $$
  SELECT c.id, c.title, c.poem_id, c.status, c.expires_at
  FROM public.classes c
  WHERE UPPER(c.code) = UPPER(TRIM(p_code))
  LIMIT 1;
$$;
