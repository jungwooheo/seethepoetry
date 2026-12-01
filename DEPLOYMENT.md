# 시선(詩線) 2.0 배포 가이드 (Vercel + Supabase)

## 1. 사전 준비 (Supabase 데이터베이스 & RLS 적용)
1. Supabase 프로젝트 생성 후 **SQL Editor**에서 [`supabase/migrations/001_schema_and_rls.sql`](./supabase/migrations/001_schema_and_rls.sql) 전체를 실행해 6개 테이블(`teachers`, `poems`, `classes`, `activities`, `students`, `responses`)과 Row Level Security(RLS) 정책을 생성합니다.
2. 필요 시 [`supabase/seed.sql`](./supabase/seed.sql)을 참고해 초기 시드 데이터를 등록합니다.

> **중요 안내**: 현재 로컬 개발/검증 환경에서는 서버 내장 SQLite(`node:sqlite`)가 기본 데이터 저장소로 동작합니다. Vercel Serverless 환경은 파일시스템이 영구 보존되지 않으므로, 실제 학교 수업 다중 동시 접속 운영을 위해 Vercel 배포 시 반드시 외부 PostgreSQL/Supabase 연결을 구성해야 합니다.

## 2. Vercel 환경 변수 설정
Vercel Project Settings → **Environment Variables**에 아래 값을 등록합니다([`.env.example`](./.env.example) 참고).

| 변수명 | 공개 범위 | 설명 |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Client + Server | Supabase 프로젝트 URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Client + Server | Supabase 익명 공개 키 (RLS 적용 대상) |
| `SUPABASE_SERVICE_ROLE_KEY` | **Server Only** | 절대 `NEXT_PUBLIC_` 접두사 금지 |
| `SESSION_SECRET` | **Server Only** | 32바이트 이상 무작위 HMAC 서명 키 |
| `FORCE_SECURE_COOKIES` | **Server Only** | HTTPS 운영 환경에서 `true` 설정 권장 |

## 3. Vercel CLI / Git 연동 배포 절차
```bash
# 1) 의존성 확인 및 빌드 검증
npm run lint
npm run build

# 2) Vercel CLI 배포 (사전 `vercel login` 필요)
npx vercel --prod
```
또는 GitHub 저장소를 Vercel에 연결하면 `vercel.json` 설정에 따라 `npm run build`로 자동 빌드·배포됩니다.
