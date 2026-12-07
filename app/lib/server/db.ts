import type { DatabaseSync as DatabaseSyncType } from 'node:sqlite';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { POEMS } from '@/app/lib/poems';
import { ACTIVITIES, SAMPLE_LESSONS, SAMPLE_STUDENTS, SAMPLE_RESPONSES } from '@/app/lib/data';
import { hashPassword, hashSessionToken } from './auth';

const globalForDb = globalThis as unknown as {
  __seethepoetryDb?: DatabaseSyncType;
  __seethepoetryDbPath?: string;
};

export function resolveDbPath(): string {
  if (process.env.SEETHEPOETRY_DB_PATH) {
    return process.env.SEETHEPOETRY_DB_PATH;
  }
  const dataDir = path.join(process.cwd(), '.data');
  try {
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }
    return path.join(dataDir, 'seethepoetry.db');
  } catch {
    const tmpDir = path.join(os.tmpdir(), 'seethepoetry-data');
    if (!fs.existsSync(tmpDir)) {
      fs.mkdirSync(tmpDir, { recursive: true });
    }
    return path.join(tmpDir, 'seethepoetry.db');
  }
}

export function getDb(): DatabaseSyncType {
  const targetPath = resolveDbPath();
  if (globalForDb.__seethepoetryDb && globalForDb.__seethepoetryDbPath === targetPath) {
    return globalForDb.__seethepoetryDb;
  }

  if (globalForDb.__seethepoetryDb) {
    try {
      globalForDb.__seethepoetryDb.close();
    } catch {}
  }

  if (targetPath !== ':memory:') {
    const dir = path.dirname(targetPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }

  const getBuiltinModule = (
    process as unknown as {
      getBuiltinModule?: (id: string) => typeof import('node:sqlite') | undefined;
    }
  ).getBuiltinModule;
  const sqliteMod = getBuiltinModule ? getBuiltinModule('node:sqlite') : undefined;
  if (!sqliteMod) {
    throw new Error('node:sqlite built-in module is not available in this runtime.');
  }
  const db = new sqliteMod.DatabaseSync(targetPath);
  db.exec('PRAGMA foreign_keys = ON;');
  if (targetPath !== ':memory:') {
    db.exec('PRAGMA journal_mode = WAL;');
  }

  initSchema(db);
  seedInitialData(db);

  globalForDb.__seethepoetryDb = db;
  globalForDb.__seethepoetryDbPath = targetPath;
  return db;
}

export function resetDbCacheForTests(): void {
  if (globalForDb.__seethepoetryDb) {
    try {
      globalForDb.__seethepoetryDb.close();
    } catch {}
  }
  globalForDb.__seethepoetryDb = undefined;
  globalForDb.__seethepoetryDbPath = undefined;
}

function initSchema(db: DatabaseSyncType): void {
  db.exec(`
    -- 1. teachers (교사 테이블)
    CREATE TABLE IF NOT EXISTS teachers (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    -- 2. poems (작품 라이브러리 테이블)
    CREATE TABLE IF NOT EXISTS poems (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      author TEXT NOT NULL,
      year INTEGER NOT NULL,
      era TEXT NOT NULL,
      genre TEXT NOT NULL,
      grade_json TEXT NOT NULL,
      school_level_json TEXT NOT NULL,
      themes_json TEXT NOT NULL,
      core_learning_element TEXT NOT NULL,
      collection TEXT NOT NULL,
      background TEXT NOT NULL,
      keywords_json TEXT NOT NULL,
      is_public_domain INTEGER NOT NULL DEFAULT 0,
      content TEXT,
      copyright_notice TEXT,
      external_reference_url TEXT,
      education_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    -- 3. classes (개설 수업 테이블)
    CREATE TABLE IF NOT EXISTS classes (
      id TEXT PRIMARY KEY,
      teacher_id TEXT NOT NULL,
      poem_id TEXT NOT NULL,
      title TEXT NOT NULL,
      code TEXT NOT NULL UNIQUE,
      status TEXT NOT NULL CHECK (status IN ('active', 'ended', 'draft')) DEFAULT 'active',
      allow_response_edit INTEGER NOT NULL DEFAULT 1,
      retention_days INTEGER NOT NULL DEFAULT 90 CHECK (retention_days BETWEEN 7 AND 365),
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL,
      ended_at TEXT,
      FOREIGN KEY (teacher_id) REFERENCES teachers(id) ON DELETE CASCADE,
      FOREIGN KEY (poem_id) REFERENCES poems(id) ON DELETE RESTRICT
    );

    CREATE INDEX IF NOT EXISTS idx_classes_teacher_id ON classes(teacher_id);
    CREATE INDEX IF NOT EXISTS idx_classes_code ON classes(code);

    -- 4. activities (수업별 활동 테이블)
    CREATE TABLE IF NOT EXISTS activities (
      id TEXT PRIMARY KEY,
      class_id TEXT NOT NULL,
      activity_key TEXT NOT NULL,
      type TEXT NOT NULL,
      name TEXT NOT NULL,
      description TEXT NOT NULL,
      duration INTEGER NOT NULL DEFAULT 10,
      sort_order INTEGER NOT NULL DEFAULT 0,
      prompt TEXT NOT NULL,
      config_json TEXT NOT NULL,
      UNIQUE (class_id, activity_key),
      FOREIGN KEY (class_id) REFERENCES classes(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_activities_class_id ON activities(class_id);

    -- 5. students (비회원 학생 세션 테이블 - 최소 개인정보 원칙: 별명만 저장)
    CREATE TABLE IF NOT EXISTS students (
      id TEXT PRIMARY KEY,
      class_id TEXT NOT NULL,
      nickname TEXT NOT NULL,
      session_token_hash TEXT NOT NULL,
      session_expires_at TEXT NOT NULL,
      last_seen_at TEXT NOT NULL,
      joined_at TEXT NOT NULL,
      UNIQUE (class_id, nickname),
      FOREIGN KEY (class_id) REFERENCES classes(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_students_class_id ON students(class_id);

    -- 6. responses (활동별 학생 응답 테이블 - 중복 제출 방지 UNIQUE 제약)
    CREATE TABLE IF NOT EXISTS responses (
      id TEXT PRIMARY KEY,
      class_id TEXT NOT NULL,
      activity_id TEXT NOT NULL,
      student_id TEXT NOT NULL,
      answer TEXT NOT NULL,
      meta_json TEXT NOT NULL,
      is_pinned INTEGER NOT NULL DEFAULT 0,
      submitted_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE (student_id, activity_id),
      FOREIGN KEY (class_id) REFERENCES classes(id) ON DELETE CASCADE,
      FOREIGN KEY (activity_id) REFERENCES activities(id) ON DELETE CASCADE,
      FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_responses_class_id ON responses(class_id);
    CREATE INDEX IF NOT EXISTS idx_responses_activity_id ON responses(activity_id);
  `);
}

function seedInitialData(db: DatabaseSyncType): void {
  const teacherCountRow = db.prepare('SELECT COUNT(*) AS cnt FROM teachers').get() as { cnt: number };
  if (teacherCountRow.cnt > 0) {
    return;
  }

  const now = new Date().toISOString();
  const future90d = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString();
  const future12h = new Date(Date.now() + 12 * 60 * 60 * 1000).toISOString();

  db.exec('BEGIN IMMEDIATE;');
  try {
    // 1. 시드 교사 2명 (소유권 격리 테스트 가능)
    const insertTeacher = db.prepare(`
      INSERT INTO teachers (id, email, name, password_hash, created_at)
      VALUES (?, ?, ?, ?, ?)
    `);
    insertTeacher.run('t1', 'teacher@test.com', '허정우 선생님', hashPassword('1234'), now);
    insertTeacher.run('t2', 'teacher2@test.com', '박민수 선생님', hashPassword('1234'), now);

    // 2. 시드 현대시 작품 20편
    const insertPoem = db.prepare(`
      INSERT INTO poems (
        id, title, author, year, era, genre, grade_json, school_level_json,
        themes_json, core_learning_element, collection, background, keywords_json,
        is_public_domain, content, copyright_notice, external_reference_url,
        education_json, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const p of POEMS) {
      insertPoem.run(
        p.id,
        p.title,
        p.author,
        p.year,
        p.era,
        p.genre,
        JSON.stringify(p.grade),
        JSON.stringify(p.schoolLevel),
        JSON.stringify(p.themes),
        p.coreLearningElement,
        p.collection,
        p.background,
        JSON.stringify(p.keywords),
        p.isPublicDomain ? 1 : 0,
        p.content ?? null,
        p.copyrightNotice ?? null,
        p.externalReferenceUrl ?? null,
        JSON.stringify(p.education),
        now
      );
    }

    // 3. 시드 수업 (l1~l4: t1 소유, l5: t2 소유)
    const insertClass = db.prepare(`
      INSERT INTO classes (
        id, teacher_id, poem_id, title, code, status, allow_response_edit,
        retention_days, expires_at, created_at, ended_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const insertActivity = db.prepare(`
      INSERT INTO activities (
        id, class_id, activity_key, type, name, description,
        duration, sort_order, prompt, config_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const l of SAMPLE_LESSONS) {
      insertClass.run(
        l.id,
        't1',
        l.poemId,
        l.title,
        l.code,
        l.status,
        1,
        90,
        future90d,
        l.createdAt,
        l.status === 'ended' ? now : null
      );

      // l1은 6종 활동 전체를 포함시켜 분석실과 학생 활동에서 모두 검증 가능하도록 구성
      const classActivities = l.id === 'l1' ? ACTIVITIES : l.activities;
      classActivities.forEach((act, idx) => {
        const dbActId = `${l.id}__${act.id}`;
        insertActivity.run(
          dbActId,
          l.id,
          act.id,
          act.type || 'word-detective',
          act.name,
          act.description,
          act.duration,
          idx,
          act.customPrompt || act.taskPrompt || act.description,
          JSON.stringify({
            taskPrompt: act.taskPrompt,
            battleTopic: act.battleTopic,
            battleOptionA: act.battleOptionA,
            battleOptionADesc: act.battleOptionADesc,
            battleOptionB: act.battleOptionB,
            battleOptionBDesc: act.battleOptionBDesc,
          })
        );
      });
    }

    // 교사2(t2) 소유 샘플 수업 l5 (권한 격리 테스트 및 실제 타 교사 수업)
    const p2 = POEMS[1] || POEMS[0];
    insertClass.run(
      'l5',
      't2',
      p2.id,
      '박민수 선생님의 현대시 비평 반',
      'WIND88',
      'active',
      1,
      90,
      future90d,
      '2026-11-22',
      null
    );
    [ACTIVITIES[0], ACTIVITIES[3]].forEach((act, idx) => {
      insertActivity.run(
        `l5__${act.id}`,
        'l5',
        act.id,
        act.type || 'word-detective',
        act.name,
        act.description,
        act.duration,
        idx,
        act.customPrompt || act.taskPrompt || act.description,
        JSON.stringify({ taskPrompt: act.taskPrompt })
      );
    });

    // 4. 시드 학생 (l1 수업에 샘플 학생 등록)
    const insertStudent = db.prepare(`
      INSERT INTO students (
        id, class_id, nickname, session_token_hash, session_expires_at, last_seen_at, joined_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    for (const s of SAMPLE_STUDENTS) {
      insertStudent.run(
        `l1_${s.id}`,
        'l1',
        s.nickname,
        hashSessionToken(`seed-token-l1-${s.id}`),
        future12h,
        now,
        s.joinedAt
      );
    }

    // l5 타 수업 비공개 학생
    insertStudent.run(
      'l5_s1',
      'l5',
      '비밀시인',
      hashSessionToken('seed-token-l5-s1'),
      future12h,
      now,
      now
    );

    // 5. 시드 응답 (l1 + l5)
    const insertResponse = db.prepare(`
      INSERT INTO responses (
        id, class_id, activity_id, student_id, answer, meta_json, is_pinned, submitted_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    SAMPLE_RESPONSES.forEach((resp, idx) => {
      insertResponse.run(
        `resp_seed_${idx + 1}`,
        'l1',
        `l1__${resp.activityId}`,
        `l1_${resp.studentId}`,
        resp.answer,
        JSON.stringify(resp.meta || {}),
        0,
        resp.submittedAt,
        resp.submittedAt
      );
    });

    insertResponse.run(
      'resp_seed_l5_1',
      'l5',
      `l5__${ACTIVITIES[0].id}`,
      'l5_s1',
      '박민수 선생님 반에서만 볼 수 있는 비공개 감상입니다.',
      JSON.stringify({ selectedWord: '바람' }),
      0,
      now,
      now
    );

    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
}
