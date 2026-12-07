import { POEMS } from '@/app/lib/poems';
import { ACTIVITIES, SAMPLE_LESSONS, SAMPLE_STUDENTS, SAMPLE_RESPONSES } from '@/app/lib/data';
import { hashPassword, hashSessionToken } from './auth';
import { AppError } from './errors';

const globalForSb = globalThis as unknown as {
  __seethepoetrySbSeeded?: boolean;
  __seethepoetrySbSeedingPromise?: Promise<void> | null;
};

export function isSupabaseServerEnabled(): boolean {
  if (process.env.SEETHEPOETRY_DB_PATH) return false;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
  const srv = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  return Boolean(url && !url.includes('dummy') && srv && !srv.includes('dummy'));
}

function getSupabaseConfig() {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\/+$/, '');
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  return { url, key };
}

export async function sbRequest<T>(
  restPath: string,
  options: RequestInit & { prefer?: string } = {}
): Promise<T> {
  const { url, key } = getSupabaseConfig();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    apikey: key,
    ...(options.prefer ? { Prefer: options.prefer } : {}),
    ...((options.headers as Record<string, string>) || {}),
  };
  if (key.startsWith('eyJ')) {
    headers.Authorization = `Bearer ${key}`;
  }

  const res = await fetch(`${url}/rest/v1/${restPath}`, {
    ...options,
    headers,
    cache: 'no-store',
  });

  const text = await res.text();
  let parsed: unknown = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = text;
  }

  if (!res.ok) {
    const errObj = parsed as { code?: string; message?: string } | null;
    if (errObj?.code === 'PGRST205') {
      throw new AppError(
        'SAVE_FAILED',
        'Supabase 데이터베이스 테이블이 아직 생성되지 않았습니다. Supabase SQL Editor에서 001_schema_and_rls.sql을 실행해 주세요.',
        503
      );
    }
    if (errObj?.code === '23505') {
      throw new AppError('DUPLICATE_RESPONSE', '이미 등록된 데이터가 있습니다.', 409);
    }
    throw new AppError(
      'SAVE_FAILED',
      errObj?.message || `Supabase 요청 오류 (HTTP ${res.status})`,
      res.status >= 400 && res.status < 500 ? res.status : 500
    );
  }

  return parsed as T;
}

export async function ensureSupabaseSeeded(): Promise<void> {
  if (globalForSb.__seethepoetrySbSeeded) return;
  if (globalForSb.__seethepoetrySbSeedingPromise) {
    return globalForSb.__seethepoetrySbSeedingPromise;
  }

  globalForSb.__seethepoetrySbSeedingPromise = (async () => {
    const existingTeachers = await sbRequest<Array<{ id: string }>>(
      'teachers?select=id&limit=1'
    );
    if (existingTeachers.length > 0) {
      globalForSb.__seethepoetrySbSeeded = true;
      return;
    }

    const now = new Date().toISOString();
    const future90d = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString();
    const future12h = new Date(Date.now() + 12 * 60 * 60 * 1000).toISOString();

    // 1. 교사 시드
    await sbRequest('teachers', {
      method: 'POST',
      prefer: 'resolution=ignore-duplicates',
      body: JSON.stringify([
        {
          id: 't1',
          email: 'teacher@test.com',
          name: '허정우 선생님',
          password_hash: hashPassword('1234'),
          created_at: now,
        },
        {
          id: 't2',
          email: 'teacher2@test.com',
          name: '박민수 선생님',
          password_hash: hashPassword('1234'),
          created_at: now,
        },
      ]),
    });

    // 2. 작품 20편 시드
    await sbRequest('poems', {
      method: 'POST',
      prefer: 'resolution=ignore-duplicates',
      body: JSON.stringify(
        POEMS.map(p => ({
          id: p.id,
          title: p.title,
          author: p.author,
          year: p.year,
          era: p.era,
          genre: p.genre,
          grade_json: p.grade,
          school_level_json: p.schoolLevel,
          themes_json: p.themes,
          core_learning_element: p.coreLearningElement,
          collection: p.collection,
          background: p.background,
          keywords_json: p.keywords,
          is_public_domain: p.isPublicDomain,
          content: p.content ?? null,
          copyright_notice: p.copyrightNotice ?? null,
          external_reference_url: p.externalReferenceUrl ?? null,
          education_json: p.education,
          created_at: now,
        }))
      ),
    });

    // 3. 수업 + 활동 시드
    const classRows = SAMPLE_LESSONS.map(l => ({
      id: l.id,
      teacher_id: 't1',
      poem_id: l.poemId,
      title: l.title,
      code: l.code,
      status: l.status,
      allow_response_edit: true,
      retention_days: 90,
      expires_at: future90d,
      created_at: l.createdAt,
      ended_at: l.status === 'ended' ? now : null,
    }));

    const p2 = POEMS[1] || POEMS[0];
    classRows.push({
      id: 'l5',
      teacher_id: 't2',
      poem_id: p2.id,
      title: '박민수 선생님의 현대시 비평 반',
      code: 'WIND88',
      status: 'active',
      allow_response_edit: true,
      retention_days: 90,
      expires_at: future90d,
      created_at: '2026-11-22',
      ended_at: null,
    });

    await sbRequest('classes', {
      method: 'POST',
      prefer: 'resolution=ignore-duplicates',
      body: JSON.stringify(classRows),
    });

    const activityRows: Array<Record<string, unknown>> = [];
    for (const l of SAMPLE_LESSONS) {
      const classActivities = l.id === 'l1' ? ACTIVITIES : l.activities;
      classActivities.forEach((act, idx) => {
        activityRows.push({
          id: `${l.id}__${act.id}`,
          class_id: l.id,
          activity_key: act.id,
          type: act.type || 'word-detective',
          name: act.name,
          description: act.description,
          duration: act.duration,
          sort_order: idx,
          prompt: act.customPrompt || act.taskPrompt || act.description,
          config_json: {
            taskPrompt: act.taskPrompt,
            battleTopic: act.battleTopic,
            battleOptionA: act.battleOptionA,
            battleOptionADesc: act.battleOptionADesc,
            battleOptionB: act.battleOptionB,
            battleOptionBDesc: act.battleOptionBDesc,
          },
        });
      });
    }

    [ACTIVITIES[0], ACTIVITIES[3]].forEach((act, idx) => {
      activityRows.push({
        id: `l5__${act.id}`,
        class_id: 'l5',
        activity_key: act.id,
        type: act.type || 'word-detective',
        name: act.name,
        description: act.description,
        duration: act.duration,
        sort_order: idx,
        prompt: act.customPrompt || act.taskPrompt || act.description,
        config_json: { taskPrompt: act.taskPrompt },
      });
    });

    await sbRequest('activities', {
      method: 'POST',
      prefer: 'resolution=ignore-duplicates',
      body: JSON.stringify(activityRows),
    });

    // 4. 학생 시드
    const studentRows = SAMPLE_STUDENTS.map(s => ({
      id: `l1_${s.id}`,
      class_id: 'l1',
      nickname: s.nickname,
      session_token_hash: hashSessionToken(`seed-token-l1-${s.id}`),
      session_expires_at: future12h,
      last_seen_at: now,
      joined_at: s.joinedAt,
    }));
    studentRows.push({
      id: 'l5_s1',
      class_id: 'l5',
      nickname: '비밀시인',
      session_token_hash: hashSessionToken('seed-token-l5-s1'),
      session_expires_at: future12h,
      last_seen_at: now,
      joined_at: now,
    });

    await sbRequest('students', {
      method: 'POST',
      prefer: 'resolution=ignore-duplicates',
      body: JSON.stringify(studentRows),
    });

    // 5. 응답 시드
    const responseRows = SAMPLE_RESPONSES.map((resp, idx) => ({
      id: `resp_seed_${idx + 1}`,
      class_id: 'l1',
      activity_id: `l1__${resp.activityId}`,
      student_id: `l1_${resp.studentId}`,
      answer: resp.answer,
      meta_json: resp.meta || {},
      is_pinned: false,
      submitted_at: resp.submittedAt,
      updated_at: resp.submittedAt,
    }));
    responseRows.push({
      id: 'resp_seed_l5_1',
      class_id: 'l5',
      activity_id: `l5__${ACTIVITIES[0].id}`,
      student_id: 'l5_s1',
      answer: '박민수 선생님 반에서만 볼 수 있는 비공개 감상입니다.',
      meta_json: { selectedWord: '바람' },
      is_pinned: false,
      submitted_at: now,
      updated_at: now,
    });

    await sbRequest('responses', {
      method: 'POST',
      prefer: 'resolution=ignore-duplicates',
      body: JSON.stringify(responseRows),
    });

    globalForSb.__seethepoetrySbSeeded = true;
  })().finally(() => {
    globalForSb.__seethepoetrySbSeedingPromise = null;
  });

  return globalForSb.__seethepoetrySbSeedingPromise;
}
