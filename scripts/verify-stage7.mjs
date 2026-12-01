import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

const PORT = 3101;
const BASE_URL = `http://127.0.0.1:${PORT}`;
const TEST_DB_PATH = path.join(process.cwd(), '.data', 'test-stage7-verify.db');
const TEST_SECRET = 'stage7-verification-secret-key-32-chars!!';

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
  }

  async request(urlPath, options = {}) {
    const headers = {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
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
    return { status: res.status, json, text };
  }
}

async function waitForServer(timeoutMs = 25000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${BASE_URL}/api/health`);
      if (res.ok) return;
    } catch {}
    await new Promise(r => setTimeout(r, 300));
  }
  throw new Error('Next.js server did not become ready in time');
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

  const pass = (label, detail = '') => {
    console.log(`PASS | ${label}${detail ? ` — ${detail}` : ''}`);
  };

  try {
    await waitForServer();

    // 1. All UI pages respond HTTP 200 without server crash
    const uiRoutes = [
      '/',
      '/library',
      '/library/p1',
      '/join',
      '/teacher/login',
      '/teacher/dashboard',
      '/teacher/create',
      '/teacher/lesson/l1/results',
      '/student/lesson/l1',
    ];
    for (const route of uiRoutes) {
      const r = await fetch(`${BASE_URL}${route}`);
      assert.equal(r.status, 200, `Route ${route} should return 200, got ${r.status}`);
      const html = await r.text();
      assert.ok(html.includes('시선'), `Route ${route} HTML missing app content`);
    }
    pass('1. 전체 9개 주요 페이지 라우트 HTTP 200 렌더링 확인');

    // 2. Teacher E2E: Login -> Create class with all 6 activities -> Get code
    const teacher = new CookieClient();
    const loginRes = await teacher.request('/api/auth/teacher/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'teacher@test.com', password: '1234' }),
    });
    assert.equal(loginRes.status, 200);

    const sixActivities = [
      { activityKey: 'act-a', type: 'word-detective', name: '시어 탐정', description: '시어 찾기', duration: 10, prompt: '시어를 찾으세요.' },
      { activityKey: 'act-b', type: 'emotion-thermometer', name: '감정 온도계', description: '감정 측정', duration: 8, prompt: '감정 온도를 고르세요.' },
      { activityKey: 'act-c', type: 'expression-hunter', name: '표현 발견', description: '표현 기법', duration: 12, prompt: '표현법을 찾으세요.' },
      { activityKey: 'act-d', type: 'one-word-review', name: '한 단어 감상', description: '한 단어', duration: 7, prompt: '한 단어로 표현하세요.' },
      { activityKey: 'act-e', type: 'interpretation-battle', name: '해석 대결', description: '토론', duration: 15, prompt: '입장을 선택하세요.', battleTopic: '화자의 태도', battleOptionA: '체념', battleOptionB: '승화' },
      { activityKey: 'act-f', type: 'appreciation-expand', name: '감상 확장', description: '동료 의견', duration: 10, prompt: '친구 생각을 읽고 적으세요.' },
    ];

    const createRes = await teacher.request('/api/teacher/classes', {
      method: 'POST',
      body: JSON.stringify({
        title: 'Stage 7 통합 테스트 수업',
        poemId: 'p1',
        retentionDays: 90,
        allowResponseEdit: true,
        activities: sixActivities,
      }),
    });
    assert.equal(createRes.status, 201);
    const classId = createRes.json.lesson.id;
    const classCode = createRes.json.lesson.code;
    assert.equal(classCode.length, 6);
    pass('2. 교사 로그인 및 6종 활동 포함 수업 개설·참여코드 생성', `${classCode} (${classId})`);

    // 3. Connect Teacher SSE stream before student submits
    const abortCtrl = new AbortController();
    const sseCookie = Array.from(teacher.cookies.entries()).map(([k, v]) => `${k}=${v}`).join('; ');
    const ssePromise = (async () => {
      const res = await fetch(`${BASE_URL}/api/teacher/classes/${classId}/stream`, {
        headers: { Cookie: sseCookie },
        signal: abortCtrl.signal,
      });
      assert.equal(res.status, 200);
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = '';
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        if (buf.includes('response_submitted')) {
          return buf;
        }
      }
      return buf;
    })();

    // Give SSE stream a moment to attach listener
    await new Promise(r => setTimeout(r, 250));

    // 4. Student E2E: QR link (/join?code=...) -> Preview code -> Join -> Read poem -> Submit all 6 activities
    const qrLanding = await fetch(`${BASE_URL}/join?code=${classCode}`);
    assert.equal(qrLanding.status, 200);

    const s1 = new CookieClient();
    const preview = await s1.request(`/api/student/join?code=${classCode}`);
    assert.equal(preview.status, 200);
    assert.equal(preview.json.lesson.poemTitle, '진달래꽃');

    const join1 = await s1.request('/api/student/join', {
      method: 'POST',
      body: JSON.stringify({ code: classCode, nickname: '대표학생1' }),
    });
    assert.equal(join1.status, 200);

    const view1 = await s1.request(`/api/student/classes/${classId}`);
    assert.equal(view1.status, 200);
    assert.ok(view1.json.lesson.poem.content.includes('나 보기가 역겨워'));
    assert.equal(view1.json.lesson.activities.length, 6);

    const payloads = [
      { id: `${classId}__act-a`, ans: '사뿐히 즈려밟고가 인상적입니다.', meta: { selectedWord: '사뿐히 즈려밟고' } },
      { id: `${classId}__act-b`, ans: '깊은 애틋함이 5도로 느껴집니다.', meta: { emotion: '애틋함/그리움', temperature: 5 } },
      { id: `${classId}__act-c`, ans: '죽어도 아니 눈물 흘리오리다는 반어법입니다.', meta: { expressionType: '반어법(Irony)', selectedPhrase: '죽어도 아니 눈물 흘리오리다' } },
      { id: `${classId}__act-d`, ans: '진달래꽃의 숭고함', meta: { coreKeyword: '진달래' } },
      { id: `${classId}__act-e`, ans: '승화의 태도에 공감합니다.', meta: { battleChoice: 'B' } },
      { id: `${classId}__act-f`, ans: '친구의 관점을 보고 넓어졌습니다.', meta: { peerInsight: '관점 확장' } },
    ];

    for (const p of payloads) {
      const sub = await s1.request('/api/student/responses', {
        method: 'POST',
        body: JSON.stringify({ classId, activityId: p.id, answer: p.ans, meta: p.meta, mode: 'create' }),
      });
      assert.equal(sub.status, 201);
    }

    // Verify SSE delivered real-time update to teacher
    const sseReceived = await Promise.race([
      ssePromise,
      new Promise((_, reject) => setTimeout(() => reject(new Error('SSE timeout')), 4000)),
    ]);
    assert.ok(sseReceived.includes('response_submitted'));
    abortCtrl.abort();
    pass('3. 학생 입장·원문 열람·6종 활동 제출 및 교사 실시간 SSE 수신 확인');

    // 5. Concurrency Test: 10 students join & submit simultaneously without overwriting
    const N = 10;
    const studentClients = Array.from({ length: N }, (_, idx) => ({
      client: new CookieClient(),
      nickname: `동시학생_${idx + 1}`,
      word: `시어_${idx + 1}`,
      answer: `동시 제출 응답 내용 번호 ${idx + 1}`,
    }));

    const joinResults = await Promise.all(
      studentClients.map(s =>
        s.client.request('/api/student/join', {
          method: 'POST',
          body: JSON.stringify({ code: classCode, nickname: s.nickname }),
        })
      )
    );
    for (const jr of joinResults) {
      assert.equal(jr.status, 200);
    }

    const submitResults = await Promise.all(
      studentClients.map(s =>
        s.client.request('/api/student/responses', {
          method: 'POST',
          body: JSON.stringify({
            classId,
            activityId: `${classId}__act-a`,
            answer: s.answer,
            meta: { selectedWord: s.word },
            mode: 'create',
          }),
        })
      )
    );
    for (const sr of submitResults) {
      assert.equal(sr.status, 201);
    }

    // Verify peer view in Activity F sees classmates' responses (and NOT own only)
    const peerCheck = await studentClients[0].client.request(`/api/student/classes/${classId}`);
    assert.equal(peerCheck.status, 200);
    assert.ok(peerCheck.json.peerResponses.length >= 5, 'Student should see classmates responses in same class');
    assert.equal(peerCheck.json.myResponses.length, 1);
    assert.equal(peerCheck.json.myResponses[0].answer, studentClients[0].answer);
    pass('4. 10명 동시 접속·제출 덮어쓰기 없음 및 동료 의견(감상 확장) 확인');

    // 6. Persistence across fresh request ("reload") & Teacher analytics check + End class
    const teacherDetail = await teacher.request(`/api/teacher/classes/${classId}`);
    assert.equal(teacherDetail.status, 200);
    assert.equal(teacherDetail.json.students.length, 1 + N);
    // s1 submitted 6 + N students submitted 1 each = 6 + 10 = 16
    assert.equal(teacherDetail.json.responses.length, 6 + N);

    // Check every concurrent student's exact answer was preserved intact
    for (const s of studentClients) {
      const found = teacherDetail.json.responses.find(r => r.studentNickname === s.nickname);
      assert.ok(found, `Missing response from ${s.nickname}`);
      assert.equal(found.answer, s.answer);
    }

    // End class
    const endRes = await teacher.request(`/api/teacher/classes/${classId}`, {
      method: 'PATCH',
      body: JSON.stringify({ status: 'ended' }),
    });
    assert.equal(endRes.status, 200);
    assert.equal(endRes.json.lesson.status, 'ended');
    pass('5. 새로고침 후 데이터 영속성·16건 응답 무결성·수업 종료 확인');

    console.log('\nALL 5 STAGE-7 E2E, CONCURRENCY, SSE, AND PERSISTENCE TESTS PASSED.');
  } catch (err) {
    console.error('\nSTAGE-7 TEST FAILURE:', err);
    console.error('\nServer logs:\n', serverLogs);
    process.exitCode = 1;
  } finally {
    serverProc.kill();
    await new Promise(r => setTimeout(r, 400));
    cleanTestDbFiles();
  }
}

main();
