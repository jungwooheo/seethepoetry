import crypto from 'node:crypto';
import { getDb } from './db';
import { AppError } from './errors';
import { emitClassUpdate } from './realtime';
import {
  createStudentSessionToken,
  hashSessionToken,
  StudentTokenPayload,
  verifyPassword,
} from './auth';
import type { Poem } from '@/app/lib/poems';
import type { Activity } from '@/app/lib/data';

function mapPoemRow(row: Record<string, unknown>): Poem {
  return {
    id: String(row.id),
    title: String(row.title),
    author: String(row.author),
    year: Number(row.year),
    era: String(row.era),
    genre: String(row.genre),
    grade: JSON.parse(String(row.grade_json)),
    schoolLevel: JSON.parse(String(row.school_level_json)),
    themes: JSON.parse(String(row.themes_json)),
    coreLearningElement: String(row.core_learning_element),
    collection: String(row.collection),
    background: String(row.background),
    keywords: JSON.parse(String(row.keywords_json)),
    isPublicDomain: Boolean(row.is_public_domain),
    content: row.content ? String(row.content) : undefined,
    copyrightNotice: row.copyright_notice ? String(row.copyright_notice) : undefined,
    externalReferenceUrl: row.external_reference_url
      ? String(row.external_reference_url)
      : undefined,
    education: JSON.parse(String(row.education_json)),
  };
}

function mapActivityRow(row: Record<string, unknown>): Activity & { activityKey: string; sortOrder: number } {
  const config = JSON.parse(String(row.config_json || '{}')) as Record<string, unknown>;
  return {
    id: String(row.id),
    activityKey: String(row.activity_key),
    sortOrder: Number(row.sort_order),
    name: String(row.name),
    description: String(row.description),
    icon: 'Sparkles',
    duration: Number(row.duration),
    type: String(row.type) as Activity['type'],
    taskPrompt: config.taskPrompt ? String(config.taskPrompt) : undefined,
    customPrompt: String(row.prompt),
    battleTopic: config.battleTopic ? String(config.battleTopic) : undefined,
    battleOptionA: config.battleOptionA ? String(config.battleOptionA) : undefined,
    battleOptionADesc: config.battleOptionADesc ? String(config.battleOptionADesc) : undefined,
    battleOptionB: config.battleOptionB ? String(config.battleOptionB) : undefined,
    battleOptionBDesc: config.battleOptionBDesc ? String(config.battleOptionBDesc) : undefined,
  };
}

// ============================================================
// 1. 교사 인증
// ============================================================
export function authenticateTeacher(email: string, password: string): {
  id: string;
  email: string;
  name: string;
} {
  const db = getDb();
  const normalizedEmail = email.trim().toLowerCase();
  const row = db
    .prepare('SELECT id, email, name, password_hash FROM teachers WHERE LOWER(email) = ?')
    .get(normalizedEmail);

  if (!row || !verifyPassword(password, String(row.password_hash))) {
    throw new AppError(
      'UNAUTHORIZED',
      '이메일 또는 비밀번호가 올바르지 않습니다.',
      401
    );
  }

  return {
    id: String(row.id),
    email: String(row.email),
    name: String(row.name),
  };
}

// ============================================================
// 2. 교사 수업 관리 (소유권 RLS 검증 필수)
// ============================================================
export function listTeacherClasses(teacherId: string) {
  const db = getDb();
  const rows = db
    .prepare(
      `
      SELECT
        c.*,
        p.title AS poem_title,
        p.author AS poem_author,
        (SELECT COUNT(*) FROM activities a WHERE a.class_id = c.id) AS activity_count,
        (SELECT COUNT(*) FROM students s WHERE s.class_id = c.id) AS student_count,
        (SELECT COUNT(DISTINCT r.student_id) FROM responses r WHERE r.class_id = c.id) AS submitted_student_count,
        (SELECT COUNT(*) FROM responses r WHERE r.class_id = c.id) AS response_count
      FROM classes c
      JOIN poems p ON p.id = c.poem_id
      WHERE c.teacher_id = ?
      ORDER BY c.created_at DESC, c.id DESC
    `
    )
    .all(teacherId);

  return rows.map(r => ({
    id: String(r.id),
    title: String(r.title),
    code: String(r.code),
    status: String(r.status) as 'active' | 'ended' | 'draft',
    allowResponseEdit: Boolean(r.allow_response_edit),
    retentionDays: Number(r.retention_days),
    expiresAt: String(r.expires_at),
    createdAt: String(r.created_at),
    endedAt: r.ended_at ? String(r.ended_at) : null,
    poemId: String(r.poem_id),
    poem: {
      id: String(r.poem_id),
      title: String(r.poem_title),
      author: String(r.poem_author),
    },
    activityCount: Number(r.activity_count),
    studentCount: Number(r.student_count),
    submittedCount: Number(r.submitted_student_count),
    responseCount: Number(r.response_count),
  }));
}

export interface CreateClassInput {
  title: string;
  poemId: string;
  retentionDays?: number;
  allowResponseEdit?: boolean;
  activities: Array<{
    activityKey: string;
    type: string;
    name: string;
    description: string;
    duration: number;
    prompt: string;
    taskPrompt?: string;
    battleTopic?: string;
    battleOptionA?: string;
    battleOptionADesc?: string;
    battleOptionB?: string;
    battleOptionBDesc?: string;
  }>;
}

function generateUniqueClassCode(): string {
  const db = getDb();
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let attempt = 0; attempt < 20; attempt++) {
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += alphabet[crypto.randomInt(0, alphabet.length)];
    }
    const existing = db.prepare('SELECT id FROM classes WHERE code = ?').get(code);
    if (!existing) return code;
  }
  throw new AppError('SAVE_FAILED', '참여 코드 생성에 실패했습니다. 다시 시도해 주세요.', 500);
}

export function createTeacherClass(teacherId: string, input: CreateClassInput) {
  const db = getDb();
  const title = input.title.trim();
  if (title.length < 2 || title.length > 100) {
    throw new AppError('VALIDATION_ERROR', '수업 제목은 2~100자 이내로 입력해 주세요.', 400);
  }
  if (!input.activities || input.activities.length === 0) {
    throw new AppError('VALIDATION_ERROR', '최소 1개 이상의 학습 활동을 선택해 주세요.', 400);
  }

  const poemRow = db.prepare('SELECT id, title, author FROM poems WHERE id = ?').get(input.poemId);
  if (!poemRow) {
    throw new AppError('NOT_FOUND', '선택한 문학 작품을 찾을 수 없습니다.', 404);
  }

  const retentionDays = Math.min(365, Math.max(7, Number(input.retentionDays || 90)));
  const allowResponseEdit = input.allowResponseEdit !== false ? 1 : 0;
  const classId = `cls_${crypto.randomUUID().slice(0, 8)}`;
  const code = generateUniqueClassCode();
  const now = new Date().toISOString();
  const expiresAt = new Date(Date.now() + retentionDays * 24 * 60 * 60 * 1000).toISOString();

  db.exec('BEGIN IMMEDIATE;');
  try {
    db.prepare(
      `
      INSERT INTO classes (
        id, teacher_id, poem_id, title, code, status, allow_response_edit,
        retention_days, expires_at, created_at, ended_at
      ) VALUES (?, ?, ?, ?, ?, 'active', ?, ?, ?, ?, NULL)
    `
    ).run(classId, teacherId, input.poemId, title, code, allowResponseEdit, retentionDays, expiresAt, now);

    const insertAct = db.prepare(
      `
      INSERT INTO activities (
        id, class_id, activity_key, type, name, description, duration, sort_order, prompt, config_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `
    );

    input.activities.forEach((act, idx) => {
      insertAct.run(
        `${classId}__${act.activityKey}`,
        classId,
        act.activityKey,
        act.type,
        act.name,
        act.description,
        Number(act.duration || 10),
        idx,
        act.prompt.trim() || act.description,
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

    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }

  return {
    id: classId,
    title,
    code,
    poemId: input.poemId,
    poemTitle: String(poemRow.title),
    poemAuthor: String(poemRow.author),
    activityCount: input.activities.length,
    retentionDays,
    expiresAt,
  };
}

function assertTeacherOwnsClass(teacherId: string, classId: string) {
  const db = getDb();
  const classRow = db.prepare('SELECT * FROM classes WHERE id = ?').get(classId);
  if (!classRow) {
    throw new AppError('NOT_FOUND', '해당 수업을 찾을 수 없습니다.', 404);
  }
  if (String(classRow.teacher_id) !== teacherId) {
    throw new AppError('FORBIDDEN', '다른 교사의 수업에 접근할 권한이 없습니다.', 403);
  }
  return classRow;
}

export function getTeacherClassDetail(teacherId: string, classId: string) {
  const db = getDb();
  const classRow = assertTeacherOwnsClass(teacherId, classId);

  const poemRow = db.prepare('SELECT * FROM poems WHERE id = ?').get(String(classRow.poem_id));
  if (!poemRow) {
    throw new AppError('NOT_FOUND', '작품 정보를 찾을 수 없습니다.', 404);
  }

  const activityRows = db
    .prepare('SELECT * FROM activities WHERE class_id = ? ORDER BY sort_order ASC')
    .all(classId);

  // 민감한 session_token_hash 는 절대 반환하지 않음
  const studentRows = db
    .prepare(
      `
      SELECT id, class_id, nickname, session_expires_at, last_seen_at, joined_at
      FROM students
      WHERE class_id = ?
      ORDER BY joined_at ASC
    `
    )
    .all(classId);

  const responseRows = db
    .prepare(
      `
      SELECT
        r.id, r.class_id, r.activity_id, r.student_id, r.answer,
        r.meta_json, r.is_pinned, r.submitted_at, r.updated_at,
        s.nickname AS student_nickname,
        a.type AS activity_type,
        a.activity_key AS activity_key
      FROM responses r
      JOIN students s ON s.id = r.student_id
      JOIN activities a ON a.id = r.activity_id
      WHERE r.class_id = ?
      ORDER BY r.is_pinned DESC, r.updated_at DESC
    `
    )
    .all(classId);

  return {
    lesson: {
      id: String(classRow.id),
      title: String(classRow.title),
      code: String(classRow.code),
      status: String(classRow.status) as 'active' | 'ended' | 'draft',
      allowResponseEdit: Boolean(classRow.allow_response_edit),
      retentionDays: Number(classRow.retention_days),
      expiresAt: String(classRow.expires_at),
      createdAt: String(classRow.created_at),
      endedAt: classRow.ended_at ? String(classRow.ended_at) : null,
      poemId: String(classRow.poem_id),
      poem: mapPoemRow(poemRow),
      activities: activityRows.map(mapActivityRow),
    },
    students: studentRows.map(s => ({
      id: String(s.id),
      nickname: String(s.nickname),
      joinedAt: String(s.joined_at),
      lastSeenAt: String(s.last_seen_at),
      sessionExpiresAt: String(s.session_expires_at),
    })),
    responses: responseRows.map(r => ({
      id: String(r.id),
      lessonId: String(r.class_id),
      studentId: String(r.student_id),
      studentNickname: String(r.student_nickname),
      activityId: String(r.activity_id),
      activityKey: String(r.activity_key),
      activityType: String(r.activity_type),
      answer: String(r.answer),
      meta: JSON.parse(String(r.meta_json || '{}')) as Record<string, unknown>,
      isPinned: Boolean(r.is_pinned),
      submittedAt: String(r.submitted_at),
      updatedAt: String(r.updated_at),
      isSubmitted: true,
    })),
  };
}

export function updateTeacherClass(
  teacherId: string,
  classId: string,
  patch: {
    status?: 'active' | 'ended';
    allowResponseEdit?: boolean;
    retentionDays?: number;
  }
) {
  const db = getDb();
  const current = assertTeacherOwnsClass(teacherId, classId);

  const nextStatus = patch.status ?? (String(current.status) as 'active' | 'ended');
  if (nextStatus !== 'active' && nextStatus !== 'ended') {
    throw new AppError('VALIDATION_ERROR', '유효하지 않은 수업 상태입니다.', 400);
  }
  const nextAllowEdit =
    patch.allowResponseEdit !== undefined
      ? patch.allowResponseEdit
        ? 1
        : 0
      : Number(current.allow_response_edit);

  const nextRetentionDays =
    patch.retentionDays !== undefined
      ? Math.min(365, Math.max(7, Number(patch.retentionDays)))
      : Number(current.retention_days);

  const nextExpiresAt =
    patch.retentionDays !== undefined
      ? new Date(Date.now() + nextRetentionDays * 24 * 60 * 60 * 1000).toISOString()
      : String(current.expires_at);

  const endedAt =
    nextStatus === 'ended' ? (current.ended_at ? String(current.ended_at) : new Date().toISOString()) : null;

  db.prepare(
    `
    UPDATE classes
    SET status = ?, allow_response_edit = ?, retention_days = ?, expires_at = ?, ended_at = ?
    WHERE id = ? AND teacher_id = ?
  `
  ).run(nextStatus, nextAllowEdit, nextRetentionDays, nextExpiresAt, endedAt, classId, teacherId);

  return {
    id: classId,
    status: nextStatus,
    allowResponseEdit: Boolean(nextAllowEdit),
    retentionDays: nextRetentionDays,
    expiresAt: nextExpiresAt,
    endedAt,
  };
}

export function deleteTeacherClass(teacherId: string, classId: string) {
  const db = getDb();
  assertTeacherOwnsClass(teacherId, classId);

  db.exec('BEGIN IMMEDIATE;');
  try {
    // ON DELETE CASCADE 로 activities, students, responses 함께 삭제됨
    const res = db
      .prepare('DELETE FROM classes WHERE id = ? AND teacher_id = ?')
      .run(classId, teacherId);
    db.exec('COMMIT;');
    return { deletedClasses: Number(res.changes) };
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
}

export function toggleResponsePin(teacherId: string, responseId: string, isPinned: boolean) {
  const db = getDb();
  const row = db
    .prepare(
      `
      SELECT r.id, c.teacher_id
      FROM responses r
      JOIN classes c ON c.id = r.class_id
      WHERE r.id = ?
    `
    )
    .get(responseId);

  if (!row) {
    throw new AppError('NOT_FOUND', '해당 학생 응답을 찾을 수 없습니다.', 404);
  }
  if (String(row.teacher_id) !== teacherId) {
    throw new AppError('FORBIDDEN', '다른 교사 수업의 응답은 수정할 수 없습니다.', 403);
  }

  db.prepare('UPDATE responses SET is_pinned = ? WHERE id = ?').run(isPinned ? 1 : 0, responseId);
  return { id: responseId, isPinned };
}

export function deleteTeacherResponse(teacherId: string, responseId: string) {
  const db = getDb();
  const row = db
    .prepare(
      `
      SELECT r.id, c.teacher_id
      FROM responses r
      JOIN classes c ON c.id = r.class_id
      WHERE r.id = ?
    `
    )
    .get(responseId);

  if (!row) {
    throw new AppError('NOT_FOUND', '삭제할 학생 응답을 찾을 수 없습니다.', 404);
  }
  if (String(row.teacher_id) !== teacherId) {
    throw new AppError('FORBIDDEN', '다른 교사 수업의 응답은 삭제할 수 없습니다.', 403);
  }

  db.prepare('DELETE FROM responses WHERE id = ?').run(responseId);
  return { deletedId: responseId };
}

export function purgeExpiredRecords(teacherId: string) {
  const db = getDb();
  const nowIso = new Date().toISOString();

  db.exec('BEGIN IMMEDIATE;');
  try {
    // 1. 본인 수업 중 보관 기간이 만료된 수업 삭제 (CASCADE로 학생/응답/활동 자동 정리)
    const expiredClasses = db
      .prepare('DELETE FROM classes WHERE teacher_id = ? AND expires_at < ?')
      .run(teacherId, nowIso);

    // 2. 만료된 임시 학생 세션 중 작성된 응답이 없는 유휴 세션 정리
    const expiredIdleStudents = db
      .prepare(
        `
        DELETE FROM students
        WHERE class_id IN (SELECT id FROM classes WHERE teacher_id = ?)
          AND session_expires_at < ?
          AND NOT EXISTS (SELECT 1 FROM responses r WHERE r.student_id = students.id)
      `
      )
      .run(teacherId, nowIso);

    db.exec('COMMIT;');
    return {
      purgedClasses: Number(expiredClasses.changes),
      purgedIdleStudents: Number(expiredIdleStudents.changes),
    };
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
}

// ============================================================
// 3. 학생 참여 코드 검증 및 수업 격리 접근
// ============================================================
export function joinClassByCode(input: {
  code: string;
  nickname: string;
  existingToken?: string;
}) {
  const db = getDb();
  const normalizedCode = input.code.trim().toUpperCase();
  const trimmedNickname = input.nickname.trim();

  if (!normalizedCode) {
    throw new AppError('INVALID_CODE', '선생님께 안내받은 참여 코드를 입력해 주세요.', 400);
  }
  if (trimmedNickname.length < 2 || trimmedNickname.length > 12) {
    throw new AppError('VALIDATION_ERROR', '별명은 2자 이상 12자 이하로 입력해 주세요.', 400);
  }

  const classRow = db
    .prepare(
      `
      SELECT c.*, p.title AS poem_title, p.author AS poem_author,
             (SELECT COUNT(*) FROM activities a WHERE a.class_id = c.id) AS activity_count
      FROM classes c
      JOIN poems p ON p.id = c.poem_id
      WHERE UPPER(c.code) = ?
    `
    )
    .get(normalizedCode);

  if (!classRow) {
    throw new AppError(
      'INVALID_CODE',
      '입력하신 코드와 일치하는 수업을 찾을 수 없습니다. 대소문자와 숫자를 다시 확인해 주세요.',
      404
    );
  }

  if (String(classRow.status) === 'ended') {
    throw new AppError(
      'CLASS_ENDED',
      '이미 종료된 수업입니다. 선생님께 수업 상태를 확인해 주세요.',
      403
    );
  }

  if (new Date(String(classRow.expires_at)).getTime() <= Date.now()) {
    throw new AppError(
      'CLASS_EXPIRED',
      '보관 기간이 만료된 수업입니다. 선생님께 문의해 주세요.',
      410
    );
  }

  const classId = String(classRow.id);
  const now = new Date().toISOString();

  // 동일 수업 내 별명 중복 확인
  const existingStudent = db
    .prepare('SELECT id, session_token_hash FROM students WHERE class_id = ? AND nickname = ?')
    .get(classId, trimmedNickname);

  if (existingStudent) {
    // 기존 세션 토큰을 가진 동일 학생의 재접속인지 확인
    const matchesExistingToken =
      Boolean(input.existingToken) &&
      hashSessionToken(input.existingToken!) === String(existingStudent.session_token_hash);

    if (!matchesExistingToken) {
      throw new AppError(
        'DUPLICATE_NICKNAME',
        '이미 이 수업에서 사용 중인 별명입니다. 구분을 위해 다른 별명을 입력해 주세요.',
        409
      );
    }

    const studentId = String(existingStudent.id);
    const { token, tokenHash, expiresAtIso } = createStudentSessionToken({
      studentId,
      classId,
      nickname: trimmedNickname,
    });

    db.prepare(
      'UPDATE students SET session_token_hash = ?, session_expires_at = ?, last_seen_at = ? WHERE id = ?'
    ).run(tokenHash, expiresAtIso, now, studentId);

    return {
      studentId,
      classId,
      classCode: String(classRow.code),
      classTitle: String(classRow.title),
      poemTitle: String(classRow.poem_title),
      poemAuthor: String(classRow.poem_author),
      activityCount: Number(classRow.activity_count),
      nickname: trimmedNickname,
      token,
      expiresAtIso,
    };
  }

  const studentId = `stu_${crypto.randomUUID().slice(0, 12)}`;
  const { token, tokenHash, expiresAtIso } = createStudentSessionToken({
    studentId,
    classId,
    nickname: trimmedNickname,
  });

  db.prepare(
    `
    INSERT INTO students (
      id, class_id, nickname, session_token_hash, session_expires_at, last_seen_at, joined_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?)
  `
  ).run(studentId, classId, trimmedNickname, tokenHash, expiresAtIso, now, now);

  return {
    studentId,
    classId,
    classCode: String(classRow.code),
    classTitle: String(classRow.title),
    poemTitle: String(classRow.poem_title),
    poemAuthor: String(classRow.poem_author),
    activityCount: Number(classRow.activity_count),
    nickname: trimmedNickname,
    token,
    expiresAtIso,
  };
}

export function previewClassByCode(code: string) {
  const db = getDb();
  const normalizedCode = code.trim().toUpperCase();
  if (!normalizedCode) {
    throw new AppError('INVALID_CODE', '참여 코드를 입력해 주세요.', 400);
  }
  const row = db
    .prepare(
      `
      SELECT c.id, c.title, c.code, c.status, c.expires_at,
             p.title AS poem_title, p.author AS poem_author,
             (SELECT COUNT(*) FROM activities a WHERE a.class_id = c.id) AS activity_count
      FROM classes c
      JOIN poems p ON p.id = c.poem_id
      WHERE UPPER(c.code) = ?
    `
    )
    .get(normalizedCode);

  if (!row) {
    throw new AppError('INVALID_CODE', '입력하신 코드와 일치하는 수업을 찾을 수 없습니다.', 404);
  }
  if (String(row.status) === 'ended') {
    throw new AppError('CLASS_ENDED', '이미 종료된 수업입니다.', 403);
  }
  if (new Date(String(row.expires_at)).getTime() <= Date.now()) {
    throw new AppError('CLASS_EXPIRED', '보관 기간이 만료된 수업입니다.', 410);
  }

  return {
    id: String(row.id),
    title: String(row.title),
    code: String(row.code),
    poemTitle: String(row.poem_title),
    poemAuthor: String(row.poem_author),
    activityCount: Number(row.activity_count),
  };
}

export function verifyStudentAccess(
  payload: StudentTokenPayload,
  rawToken: string,
  requestedClassId: string
) {
  const db = getDb();

  if (payload.classId !== requestedClassId) {
    throw new AppError(
      'FORBIDDEN_CLASS',
      '현재 입장한 수업 외 다른 수업의 정보나 친구들의 응답은 조회할 수 없습니다.',
      403
    );
  }

  const studentRow = db
    .prepare('SELECT * FROM students WHERE id = ? AND class_id = ?')
    .get(payload.sub, requestedClassId);

  if (!studentRow) {
    throw new AppError(
      'SESSION_EXPIRED',
      '수업 세션 정보를 찾을 수 없습니다. 참여 코드로 다시 입장해 주세요.',
      401
    );
  }

  if (hashSessionToken(rawToken) !== String(studentRow.session_token_hash)) {
    throw new AppError(
      'SESSION_EXPIRED',
      '다른 기기에서 재입장했거나 만료된 세션 토큰입니다. 다시 입장해 주세요.',
      401
    );
  }

  if (new Date(String(studentRow.session_expires_at)).getTime() <= Date.now()) {
    throw new AppError(
      'SESSION_EXPIRED',
      '수업 참여 세션이 만료되었습니다. 참여 코드로 다시 입장해 주세요.',
      401
    );
  }

  const classRow = db.prepare('SELECT * FROM classes WHERE id = ?').get(requestedClassId);
  if (!classRow) {
    throw new AppError('NOT_FOUND', '수업을 찾을 수 없습니다.', 404);
  }

  if (new Date(String(classRow.expires_at)).getTime() <= Date.now()) {
    throw new AppError('CLASS_EXPIRED', '보관 기간이 만료된 수업입니다.', 410);
  }

  db.prepare('UPDATE students SET last_seen_at = ? WHERE id = ?').run(
    new Date().toISOString(),
    String(studentRow.id)
  );

  return { studentRow, classRow };
}

export function getStudentClassView(
  payload: StudentTokenPayload,
  rawToken: string,
  requestedClassId: string
) {
  const db = getDb();
  const { studentRow, classRow } = verifyStudentAccess(payload, rawToken, requestedClassId);

  const poemRow = db.prepare('SELECT * FROM poems WHERE id = ?').get(String(classRow.poem_id));
  if (!poemRow) {
    throw new AppError('NOT_FOUND', '작품 정보를 찾을 수 없습니다.', 404);
  }

  const activityRows = db
    .prepare('SELECT * FROM activities WHERE class_id = ? ORDER BY sort_order ASC')
    .all(requestedClassId);

  // 본인 응답 목록
  const myResponseRows = db
    .prepare(
      `
      SELECT id, class_id, activity_id, answer, meta_json, submitted_at, updated_at
      FROM responses
      WHERE class_id = ? AND student_id = ?
    `
    )
    .all(requestedClassId, String(studentRow.id));

  // 감상 확장(활동 F)이 수업에 포함된 경우에만 같은 수업 동료 응답의 최소 정보(별명 + 답변) 제공
  const hasExpandActivity = activityRows.some(a => String(a.type) === 'appreciation-expand');
  const peerResponses = hasExpandActivity
    ? db
        .prepare(
          `
          SELECT r.id, s.nickname AS student_nickname, r.activity_id, r.answer, r.submitted_at
          FROM responses r
          JOIN students s ON s.id = r.student_id
          WHERE r.class_id = ? AND r.student_id != ?
          ORDER BY r.submitted_at DESC
          LIMIT 20
        `
        )
        .all(requestedClassId, String(studentRow.id))
        .map(pr => ({
          id: String(pr.id),
          studentNickname: String(pr.student_nickname),
          activityId: String(pr.activity_id),
          answer: String(pr.answer),
          submittedAt: String(pr.submitted_at),
        }))
    : [];

  return {
    student: {
      id: String(studentRow.id),
      nickname: String(studentRow.nickname),
      classId: requestedClassId,
      sessionExpiresAt: String(studentRow.session_expires_at),
    },
    lesson: {
      id: String(classRow.id),
      title: String(classRow.title),
      code: String(classRow.code),
      status: String(classRow.status) as 'active' | 'ended' | 'draft',
      allowResponseEdit: Boolean(classRow.allow_response_edit),
      poem: mapPoemRow(poemRow),
      activities: activityRows.map(mapActivityRow),
    },
    myResponses: myResponseRows.map(r => ({
      id: String(r.id),
      activityId: String(r.activity_id),
      answer: String(r.answer),
      meta: JSON.parse(String(r.meta_json || '{}')) as Record<string, unknown>,
      submittedAt: String(r.submitted_at),
      updatedAt: String(r.updated_at),
      isSubmitted: true,
    })),
    peerResponses,
  };
}

export function submitStudentResponse(
  payload: StudentTokenPayload,
  rawToken: string,
  input: {
    classId: string;
    activityId: string;
    answer: string;
    meta?: Record<string, unknown>;
    mode?: 'create' | 'update';
  }
) {
  const db = getDb();
  const { studentRow, classRow } = verifyStudentAccess(payload, rawToken, input.classId);

  if (String(classRow.status) !== 'active') {
    throw new AppError(
      'CLASS_ENDED',
      '종료된 수업에는 새로운 응답을 제출하거나 수정할 수 없습니다.',
      403
    );
  }

  const trimmedAnswer = (input.answer || '').trim();
  if (!trimmedAnswer) {
    throw new AppError('VALIDATION_ERROR', '감상 답변 내용을 입력해 주세요.', 400);
  }
  if (trimmedAnswer.length > 5000) {
    throw new AppError('VALIDATION_ERROR', '답변은 5000자를 초과할 수 없습니다.', 400);
  }

  const actRow = db
    .prepare('SELECT * FROM activities WHERE class_id = ? AND (id = ? OR activity_key = ?)')
    .get(input.classId, input.activityId, input.activityId);

  if (!actRow) {
    throw new AppError('NOT_FOUND', '해당 수업에 속한 활동을 찾을 수 없습니다.', 404);
  }

  const dbActivityId = String(actRow.id);
  const studentId = String(studentRow.id);
  const now = new Date().toISOString();
  const metaJson = JSON.stringify(input.meta || {});

  const existing = db
    .prepare('SELECT id, submitted_at FROM responses WHERE student_id = ? AND activity_id = ?')
    .get(studentId, dbActivityId);

  if (existing) {
    if (input.mode !== 'update') {
      throw new AppError(
        'DUPLICATE_RESPONSE',
        '이미 이 활동에 대한 답변을 제출했습니다. 답변을 수정하려면 "수정하기"를 이용해 주세요.',
        409
      );
    }

    if (!Boolean(classRow.allow_response_edit)) {
      throw new AppError(
        'EDIT_DISABLED',
        '선생님께서 과제 제출 후 수정을 제한하도록 설정하셨습니다.',
        403
      );
    }

    db.prepare(
      'UPDATE responses SET answer = ?, meta_json = ?, updated_at = ? WHERE id = ?'
    ).run(trimmedAnswer, metaJson, now, String(existing.id));

    emitClassUpdate(input.classId, 'response_updated');

    return {
      id: String(existing.id),
      lessonId: input.classId,
      studentId,
      studentNickname: String(studentRow.nickname),
      activityId: dbActivityId,
      activityKey: String(actRow.activity_key),
      activityType: String(actRow.type),
      answer: trimmedAnswer,
      meta: input.meta || {},
      submittedAt: String(existing.submitted_at),
      updatedAt: now,
      isSubmitted: true,
    };
  }

  const responseId = `resp_${crypto.randomUUID().slice(0, 12)}`;
  db.prepare(
    `
    INSERT INTO responses (
      id, class_id, activity_id, student_id, answer, meta_json, is_pinned, submitted_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)
  `
  ).run(responseId, input.classId, dbActivityId, studentId, trimmedAnswer, metaJson, now, now);

  emitClassUpdate(input.classId, 'response_submitted');

  return {
    id: responseId,
    lessonId: input.classId,
    studentId,
    studentNickname: String(studentRow.nickname),
    activityId: dbActivityId,
    activityKey: String(actRow.activity_key),
    activityType: String(actRow.type),
    answer: trimmedAnswer,
    meta: input.meta || {},
    submittedAt: now,
    updatedAt: now,
    isSubmitted: true,
  };
}
