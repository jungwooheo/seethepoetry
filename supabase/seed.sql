-- 시선(詩線) 2.0 Supabase 초기 시드 데이터 참고 SQL
-- 주의: 실제 teachers 행은 Supabase Auth(auth.users) 가입/생성 후 해당 UUID로 삽입합니다.

-- 20편 현대시 작품은 앱 내 app/lib/poems.ts 데이터와 동일하게 동기화됩니다.
-- 예시:
-- INSERT INTO public.poems (id, title, author, year, era, genre, is_public_domain, ...) VALUES (...);
-- INSERT INTO public.classes (id, teacher_id, poem_id, title, code, status, retention_days)
-- VALUES ('l1', '<teacher-uuid>', 'p1', '진달래꽃으로 배우는 한국의 이별 정서', 'POEM24', 'active', 90);
