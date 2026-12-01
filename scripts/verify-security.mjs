import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';

const PORT = 3099;
const BASE_URL = `http://127.0.0.1:${PORT}`;
const TEST_DB_PATH = path.join(process.cwd(), '.data', 'test-security-verify.db');
const TEST_SECRET = 'verification-secret-key-32-chars-minimum!';

function cleanTestDbFiles() {
  for (const suffix of ['', '-wal', '-shm']) {
    const p = `${TEST_DB_PATH}${suffix}`;
    if (fs.existsSync(p)) {
      fs.unlinkSync(p);
    }
  }
}

class CookieClient {
  constructor() {
    this.cookies = new Map();
    this.lastSetCookies = [];
  }

  async request(urlPath, options = {}) {
    const headers = {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    };
    if (this.cookies.size > 0) {
      headers.Cookie = Array.from(this.cookies.entries())
        .map(([k, v]) => `${k}=${v}`)
        .join('; ');
    }

    const res = await fetch(`${BASE_URL}${urlPath}`, {
      ...options,
      headers,
    });

    const setCookies = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
    this.lastSetCookies = setCookies;
    for (const sc of setCookies) {
      const [pair] = sc.split(';');
      const eqIdx = pair.indexOf('=');
      if (eqIdx > 0) {
        const name = pair.slice(0, eqIdx).trim();
        const val = pair.slice(eqIdx + 1).trim();
        if (val === '') this.cookies.delete(name);
        else this.cookies.set(name, val);
      }
    }

    const text = await res.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {}
    return { status: res.status, json, text, setCookies };
  }
}

async function waitForServer(timeoutMs = 25000) {
  const start = Date.now();
  let lastStatus = '';
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${BASE_URL}/api/health`);
      if (res.ok) return;
      lastStatus = `HTTP ${res.status}: ${await res.text()}`;
    } catch (e) {
      lastStatus = e.message;
    }
    await new Promise(r => setTimeout(r, 300));
  }
  throw new Error(`Next.js server did not become ready in time (last: ${lastStatus})`);
}

function scanClientBundlesForSecrets() {
  const staticDir = path.join(process.cwd(), '.next', 'static');
  if (!fs.existsSync(staticDir)) return;
  const forbiddenPatterns = [TEST_SECRET, 'SUPABASE_SERVICE_ROLE_KEY', 'password_hash', 'session_token_hash'];

  const walk = dir => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith('.js')) {
        const content = fs.readFileSync(full, 'utf8');
        for (const pat of forbiddenPatterns) {
          assert.equal(
            content.includes(pat),
            false,
            `Forbidden secret/field "${pat}" found in client bundle ${full}`
          );
        }
      }
    }
  };
  walk(staticDir);
}

async function main() {
  cleanTestDbFiles();

  const serverProc = spawn(
    process.execPath,
    [path.join(process.cwd(), 'node_modules', 'next', 'dist', 'bin', 'next'), 'start', '-H', '127.0.0.1', '-p', String(PORT)],
    {
      env: {
        ...process.env,
        SEETHEPOETRY_DB_PATH: TEST_DB_PATH,
        SESSION_SECRET: TEST_SECRET,
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    }
  );

  let serverLogs = '';
  serverProc.stdout.on('data', d => { serverLogs += d.toString(); });
  serverProc.stderr.on('data', d => { serverLogs += d.toString(); });

  const results = [];
  const pass = (name, detail = '') => {
    results.push({ name, detail });
    console.log(`PASS | ${name}${detail ? ` — ${detail}` : ''}`);
  };

  try {
    await waitForServer();

    // 1. Health & Schema Check
    const anon = new CookieClient();
    const healthRes = await anon.request('/api/health');
    assert.equal(healthRes.status, 200);
    assert.equal(healthRes.json.database.foreignKeysEnabled, true);
    assert.equal(healthRes.json.database.tableCount, 6);
    assert.deepEqual(healthRes.json.supabase.tablesConfigured, [
      'teachers', 'poems', 'classes', 'activities', 'students', 'responses',
    ]);
    assert.equal(JSON.stringify(healthRes.json).includes(TEST_SECRET), false);
    pass('1. DB 6개 테이블 & FK 제약 활성화 확인', 'teachers, poems, classes, activities, students, responses');

    // Direct SQLite FK check
    const inspectDb = new DatabaseSync(TEST_DB_PATH, { readOnly: true });
    for (const table of ['classes', 'activities', 'students', 'responses']) {
      const fks = inspectDb.prepare(`PRAGMA foreign_key_list(${table})`).all();
      assert.ok(fks.length >= 1, `${table} must have foreign keys`);
    }
    inspectDb.close();
    pass('2. 외래키(FK) 스키마 무결성 검증 완료');

    // 2. Client bundle secret non-exposure
    scanClientBundlesForSecrets();
    pass('3. 클라이언트 번들 내 비밀키/해시 비노출 검증');

    // 3. Unauthenticated blocks
    assert.equal((await anon.request('/api/teacher/classes')).status, 401);
    assert.equal((await anon.request('/api/teacher/classes', { method: 'POST', body: '{}' })).status, 401);
    assert.equal((await anon.request('/api/student/classes/l1')).status, 401);
    assert.equal(
      (await anon.request('/api/student/responses', {
        method: 'POST',
        body: JSON.stringify({ classId: 'l1', activityId: 'l1__act-a', answer: 'hack' }),
      })).status,
      401
    );
    pass('4. 비인증 요청 차단 확인 (교사/학생 API 모두 401 반환)');

    // 4. Teacher 1 & Teacher 2 login + ownership isolation
    const t1 = new CookieClient();
    const t1Login = await t1.request('/api/auth/teacher/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'teacher@test.com', password: '1234' }),
    });
    assert.equal(t1Login.status, 200);
    assert.ok(t1Login.setCookies.some(c => c.includes('HttpOnly')), 'Teacher cookie must be HttpOnly');

    const t2 = new CookieClient();
    const t2Login = await t2.request('/api/auth/teacher/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'teacher2@test.com', password: '1234' }),
    });
    assert.equal(t2Login.status, 200);

    const t1List = await t1.request('/api/teacher/classes');
    const t2List = await t2.request('/api/teacher/classes');
    assert.ok(t1List.json.classes.some(c => c.id === 'l1'));
    assert.equal(t1List.json.classes.some(c => c.id === 'l5'), false);
    assert.ok(t2List.json.classes.some(c => c.id === 'l5'));
    assert.equal(t2List.json.classes.some(c => c.id === 'l1'), false);

    // Cross-teacher access blocked
    assert.equal((await t2.request('/api/teacher/classes/l1')).status, 403);
    assert.equal(
      (await t2.request('/api/teacher/classes/l1', {
        method: 'PATCH',
        body: JSON.stringify({ status: 'ended' }),
      })).status,
      403
    );
    assert.equal((await t2.request('/api/teacher/classes/l1', { method: 'DELETE' })).status, 403);
    assert.equal(
      (await t2.request('/api/teacher/responses/resp_seed_1', {
        method: 'PATCH',
        body: JSON.stringify({ isPinned: true }),
      })).status,
      403
    );
    assert.equal((await t2.request('/api/teacher/responses/resp_seed_1', { method: 'DELETE' })).status, 403);
    pass('5. 교사 소유권 격리 검증 (타 교사 수업/응답 조회·수정·삭제 403 차단)');

    // 5. Student Join validation & error cases
    const badCode = await anon.request('/api/student/join?code=WRONG9');
    assert.equal(badCode.status, 404);
    assert.equal(badCode.json.code, 'INVALID_CODE');

    const endedJoin = await anon.request('/api/student/join', {
      method: 'POST',
      body: JSON.stringify({ code: 'MOON11', nickname: '신규학생' }),
    });
    assert.equal(endedJoin.status, 403);
    assert.equal(endedJoin.json.code, 'CLASS_ENDED');

    const dupNick = await anon.request('/api/student/join', {
      method: 'POST',
      body: JSON.stringify({ code: 'POEM24', nickname: '별빛소나기' }),
    });
    assert.equal(dupNick.status, 409);
    assert.equal(dupNick.json.code, 'DUPLICATE_NICKNAME');

    const stu1 = new CookieClient();
    const stu1Join = await stu1.request('/api/student/join', {
      method: 'POST',
      body: JSON.stringify({ code: 'POEM24', nickname: '보안검증학생' }),
    });
    assert.equal(stu1Join.status, 200);
    assert.equal(stu1Join.json.session.classId, 'l1');
    assert.ok(stu1Join.setCookies.some(c => c.includes('HttpOnly')), 'Student cookie must be HttpOnly');
    pass('6. 참여 코드 오류·종료 수업·별명 중복 거부 및 HttpOnly 학생 토큰 발급');

    // 6. Student privilege escalation & cross-class isolation
    assert.equal((await stu1.request('/api/teacher/classes')).status, 401);
    assert.equal((await stu1.request('/api/teacher/classes/l1')).status, 401);
    assert.equal((await stu1.request('/api/teacher/responses/resp_seed_1', { method: 'DELETE' })).status, 401);

    const crossClass1 = await stu1.request('/api/student/classes/l5');
    assert.equal(crossClass1.status, 403);
    assert.equal(crossClass1.json.code, 'FORBIDDEN_CLASS');

    const crossClass2 = await stu1.request('/api/student/classes/l2');
    assert.equal(crossClass2.status, 403);
    assert.equal(crossClass2.json.code, 'FORBIDDEN_CLASS');

    const crossSubmit = await stu1.request('/api/student/responses', {
      method: 'POST',
      body: JSON.stringify({ classId: 'l5', activityId: 'l5__act-a', answer: '월권 시도' }),
    });
    assert.equal(crossSubmit.status, 403);
    assert.equal(crossSubmit.json.code, 'FORBIDDEN_CLASS');

    const ownView = await stu1.request('/api/student/classes/l1');
    assert.equal(ownView.status, 200);
    const ownText = JSON.stringify(ownView.json);
    assert.equal(ownText.includes('비밀시인'), false);
    assert.equal(ownText.includes('session_token_hash'), false);
    assert.equal(ownText.includes('password_hash'), false);
    pass('7. 학생 교사권한 차단 및 타 수업 조회·제출 격리 (403 FORBIDDEN_CLASS)');

    // 7. Tampered & expired session checks
    const tampered = new CookieClient();
    const rawCookie = stu1.cookies.get('seethepoetry_student_session');
    tampered.cookies.set('seethepoetry_student_session', `${rawCookie.slice(0, -1)}X`);
    assert.equal((await tampered.request('/api/student/classes/l1')).status, 403);

    // Forge an expired cookie signed with same secret
    const expiredClient = new CookieClient();
    const expPayload = Buffer.from(
      JSON.stringify({
        sub: stu1Join.json.session.studentId,
        classId: 'l1',
        nickname: '보안검증학생',
        role: 'student',
        jti: crypto.randomUUID(),
        iat: Date.now() - 100000,
        exp: Date.now() - 1000,
      }),
      'utf8'
    ).toString('base64url');
    const expSig = crypto.createHmac('sha256', TEST_SECRET).update(expPayload).digest('base64url');
    expiredClient.cookies.set('seethepoetry_student_session', `${expPayload}.${expSig}`);
    const expRes = await expiredClient.request('/api/student/classes/l1');
    assert.equal(expRes.status, 401);
    assert.equal(expRes.json.code, 'SESSION_EXPIRED');
    pass('8. 위변조 쿠키 차단(403) 및 만료 세션 차단(401 SESSION_EXPIRED)');

    // 8. Duplicate response prevention + edit lock
    const firstSubmit = await stu1.request('/api/student/responses', {
      method: 'POST',
      body: JSON.stringify({
        classId: 'l1',
        activityId: 'l1__act-a',
        answer: '첫 번째 진달래 시어 해석입니다.',
        meta: { selectedWord: '진달래꽃' },
        mode: 'create',
      }),
    });
    assert.equal(firstSubmit.status, 201);

    const dupSubmit = await stu1.request('/api/student/responses', {
      method: 'POST',
      body: JSON.stringify({
        classId: 'l1',
        activityId: 'l1__act-a',
        answer: '중복 제출 시도',
        mode: 'create',
      }),
    });
    assert.equal(dupSubmit.status, 409);
    assert.equal(dupSubmit.json.code, 'DUPLICATE_RESPONSE');

    // Disable editing
    assert.equal(
      (await t1.request('/api/teacher/classes/l1', {
        method: 'PATCH',
        body: JSON.stringify({ allowResponseEdit: false }),
      })).status,
      200
    );
    const blockedEdit = await stu1.request('/api/student/responses', {
      method: 'POST',
      body: JSON.stringify({
        classId: 'l1',
        activityId: 'l1__act-a',
        answer: '수정 제한 우회 시도',
        mode: 'update',
      }),
    });
    assert.equal(blockedEdit.status, 403);
    assert.equal(blockedEdit.json.code, 'EDIT_DISABLED');

    // Re-enable editing & update
    assert.equal(
      (await t1.request('/api/teacher/classes/l1', {
        method: 'PATCH',
        body: JSON.stringify({ allowResponseEdit: true }),
      })).status,
      200
    );
    const allowedEdit = await stu1.request('/api/student/responses', {
      method: 'POST',
      body: JSON.stringify({
        classId: 'l1',
        activityId: 'l1__act-a',
        answer: '수정 허용 후 업데이트된 해석입니다.',
        mode: 'update',
      }),
    });
    assert.equal(allowedEdit.status, 201);
    pass('9. 중복 제출 차단(409) 및 교사 수정 허용/제한 제어 검증');

    // 9. Lifecycle: Create class -> Student submit -> End class -> Delete response -> Delete class cascade -> Retention purge
    const createdRes = await t1.request('/api/teacher/classes', {
      method: 'POST',
      body: JSON.stringify({
        title: '보안 검증용 신규 수업',
        poemId: 'p1',
        retentionDays: 30,
        allowResponseEdit: true,
        activities: [
          {
            activityKey: 'act-a',
            type: 'word-detective',
            name: '시어 탐정',
            description: '시어 찾기',
            duration: 10,
            prompt: '인상 깊은 시어를 찾아보세요.',
          },
        ],
      }),
    });
    assert.equal(createdRes.status, 201);
    const newClassId = createdRes.json.lesson.id;
    const newClassCode = createdRes.json.lesson.code;

    const stuNew = new CookieClient();
    assert.equal(
      (await stuNew.request('/api/student/join', {
        method: 'POST',
        body: JSON.stringify({ code: newClassCode, nickname: '신규수업학생' }),
      })).status,
      200
    );

    const newResp = await stuNew.request('/api/student/responses', {
      method: 'POST',
      body: JSON.stringify({
        classId: newClassId,
        activityId: `${newClassId}__act-a`,
        answer: '신규 수업 응답',
        mode: 'create',
      }),
    });
    assert.equal(newResp.status, 201);
    const newRespId = newResp.json.response.id;

    // End class blocks new submit
    assert.equal(
      (await t1.request(`/api/teacher/classes/${newClassId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'ended' }),
      })).status,
      200
    );
    const endedSubmit = await stuNew.request('/api/student/responses', {
      method: 'POST',
      body: JSON.stringify({
        classId: newClassId,
        activityId: `${newClassId}__act-a`,
        answer: '종료 후 수정 시도',
        mode: 'update',
      }),
    });
    assert.equal(endedSubmit.status, 403);
    assert.equal(endedSubmit.json.code, 'CLASS_ENDED');

    // Delete response
    assert.equal((await t1.request(`/api/teacher/responses/${newRespId}`, { method: 'DELETE' })).status, 200);

    // Delete class -> cascade check
    assert.equal((await t1.request(`/api/teacher/classes/${newClassId}`, { method: 'DELETE' })).status, 200);
    const checkDb = new DatabaseSync(TEST_DB_PATH, { readOnly: true });
    assert.equal(checkDb.prepare('SELECT COUNT(*) AS c FROM activities WHERE class_id = ?').get(newClassId).c, 0);
    assert.equal(checkDb.prepare('SELECT COUNT(*) AS c FROM students WHERE class_id = ?').get(newClassId).c, 0);
    assert.equal(checkDb.prepare('SELECT COUNT(*) AS c FROM responses WHERE class_id = ?').get(newClassId).c, 0);
    checkDb.close();

    // Retention purge test
    const purgeDb = new DatabaseSync(TEST_DB_PATH);
    purgeDb.prepare("UPDATE classes SET expires_at = '2020-01-01T00:00:00.000Z' WHERE id = 'l4'").run();
    purgeDb.close();
    const purgeRes = await t1.request('/api/teacher/retention/purge', { method: 'POST' });
    assert.equal(purgeRes.status, 200);
    assert.ok(purgeRes.json.purgedClasses >= 1);
    pass('10. 수업 종료·응답 삭제·수업 연쇄 삭제(CASCADE)·만료 보관 기록 정리 검증');

    // 10. Supabase SQL RLS migration verification
    const sql = fs.readFileSync(
      path.join(process.cwd(), 'supabase', 'migrations', '001_schema_and_rls.sql'),
      'utf8'
    );
    for (const tbl of ['teachers', 'poems', 'classes', 'activities', 'students', 'responses']) {
      assert.ok(sql.includes(`CREATE TABLE IF NOT EXISTS public.${tbl}`), `Missing table ${tbl}`);
      assert.ok(
        sql.includes(`ALTER TABLE public.${tbl} ENABLE ROW LEVEL SECURITY`),
        `Missing RLS enable on ${tbl}`
      );
    }
    pass('11. Supabase PostgreSQL 마이그레이션 및 6개 테이블 RLS 정의 확인');

    console.log(`\nALL ${results.length} SECURITY & DATABASE TESTS PASSED.`);
  } catch (err) {
    console.error('\nTEST FAILURE:', err);
    console.error('\nServer logs:\n', serverLogs);
    process.exitCode = 1;
  } finally {
    serverProc.kill();
    await new Promise(r => setTimeout(r, 400));
    cleanTestDbFiles();
  }
}

main();
