import { POEMS, Poem, EducationalMetadata, THEME_OPTIONS, GRADE_OPTIONS } from './poems';
import { ACTIVITY_TEMPLATES, ActivityTemplate, ActivityType } from './activities';

export type { Poem, EducationalMetadata, ActivityTemplate, ActivityType };
export { POEMS, THEME_OPTIONS, GRADE_OPTIONS, ACTIVITY_TEMPLATES };

export interface Activity {
  id: string;
  name: string;
  description: string;
  icon: string;
  duration: number; // 분
  type?: ActivityType;
  taskPrompt?: string;
  customPrompt?: string;
  battleTopic?: string;
  battleOptionA?: string;
  battleOptionADesc?: string;
  battleOptionB?: string;
  battleOptionBDesc?: string;
}

export interface Lesson {
  id: string;
  title: string;
  poemId: string;
  poem: Poem;
  activities: Activity[];
  status: 'active' | 'ended' | 'draft';
  code: string;
  createdAt: string;
  studentCount: number;
  submittedCount: number;
}

export interface Student {
  id: string;
  nickname: string;
  joinedAt: string;
}

export interface Response {
  studentId: string;
  activityId: string;
  answer: string;
  submittedAt: string;
  // 구조화된 추가 응답 데이터 (활동별)
  meta?: {
    selectedWord?: string;       // 시어 탐정
    emotion?: string;            // 감정 온도계
    temperature?: number;        // 감정 온도 (1~5)
    expressionType?: string;     // 표현 발견
    selectedPhrase?: string;     // 표현 발견 구절
    coreKeyword?: string;        // 한 단어 감상
    battleChoice?: 'A' | 'B';    // 해석 대결 선택
    peerInsight?: string;        // 감상 확장
  };
}

// ============================================================
// 기본 활동 데이터 (ACTIVITIES - 하위 호환)
// ============================================================
export const ACTIVITIES: Activity[] = ACTIVITY_TEMPLATES.map(tmpl => ({
  id: tmpl.id,
  name: tmpl.name,
  description: tmpl.description,
  icon: tmpl.icon,
  duration: tmpl.duration,
  type: tmpl.type,
  taskPrompt: tmpl.taskPrompt,
  customPrompt: tmpl.defaultTeacherPrompt,
  battleTopic: tmpl.battleTopic,
  battleOptionA: tmpl.battleOptionA,
  battleOptionADesc: tmpl.battleOptionADesc,
  battleOptionB: tmpl.battleOptionB,
  battleOptionBDesc: tmpl.battleOptionBDesc,
}));

// ============================================================
// 샘플 수업 데이터 (초기 수업)
// ============================================================
export const SAMPLE_LESSONS: Lesson[] = [
  {
    id: 'l1',
    title: '진달래꽃으로 배우는 한국의 이별 정서',
    poemId: 'p1',
    poem: POEMS[0],
    activities: [ACTIVITIES[0], ACTIVITIES[1], ACTIVITIES[2]], // 시어 탐정, 감정 온도계, 표현 발견
    status: 'active',
    code: 'POEM24',
    createdAt: '2026-11-20',
    studentCount: 28,
    submittedCount: 23,
  },
  {
    id: 'l2',
    title: '윤동주의 별 헤는 밤 - 자아성찰과 시대 감상',
    poemId: 'p4',
    poem: POEMS[3],
    activities: [ACTIVITIES[0], ACTIVITIES[3], ACTIVITIES[4]], // 시어 탐정, 한 단어 감상, 해석 대결
    status: 'active',
    code: 'STAR77',
    createdAt: '2026-11-21',
    studentCount: 31,
    submittedCount: 15,
  },
  {
    id: 'l3',
    title: '서시 - 순결한 양심의 목소리',
    poemId: 'p3',
    poem: POEMS[2],
    activities: [ACTIVITIES[1], ACTIVITIES[2], ACTIVITIES[5]], // 감정 온도계, 표현 발견, 감상 확장
    status: 'ended',
    code: 'MOON11',
    createdAt: '2026-11-15',
    studentCount: 25,
    submittedCount: 25,
  },
  {
    id: 'l4',
    title: '향수 - 감각으로 그린 고향 풍경',
    poemId: 'p5',
    poem: POEMS[4],
    activities: [ACTIVITIES[0], ACTIVITIES[2], ACTIVITIES[3]],
    status: 'ended',
    code: 'HOME55',
    createdAt: '2026-11-10',
    studentCount: 30,
    submittedCount: 29,
  },
];

// ============================================================
// 샘플 학생 데이터
// ============================================================
export const SAMPLE_STUDENTS: Student[] = [
  { id: 's1', nickname: '별빛소나기', joinedAt: '2026-11-20 09:05' },
  { id: 's2', nickname: '달빛여행자', joinedAt: '2026-11-20 09:06' },
  { id: 's3', nickname: '새벽안개', joinedAt: '2026-11-20 09:07' },
  { id: 's4', nickname: '초록바람', joinedAt: '2026-11-20 09:08' },
  { id: 's5', nickname: '은하수길', joinedAt: '2026-11-20 09:09' },
  { id: 's6', nickname: '꽃잎하나', joinedAt: '2026-11-20 09:10' },
];

// ============================================================
// 샘플 응답 데이터
// ============================================================
export const SAMPLE_RESPONSES: Response[] = [
  {
    studentId: 's1',
    activityId: 'act-a',
    answer: '시어 \'사뿐히 즈려밟고\'를 선택했습니다. 사뿐히와 즈려밟는다는 상반된 행동이 겹쳐지면서, 임이 떠나는 아픔을 묵묵히 축복하려는 화자의 절절한 진심이 전해졌기 때문입니다.',
    submittedAt: '2026-11-20 09:25',
    meta: {
      selectedWord: '사뿐히 즈려밟고',
    }
  },
  {
    studentId: 's2',
    activityId: 'act-b',
    answer: '이별의 슬픔이 겉으로는 차분하지만 가슴속에서는 눈물이 터져 나올 듯 끓어오르는 상태라고 느껴서 온도계 강도를 5도로 정했습니다.',
    submittedAt: '2026-11-20 09:28',
    meta: {
      emotion: '애틋함/그리움',
      temperature: 5,
    }
  },
  {
    studentId: 's3',
    activityId: 'act-c',
    answer: '\'죽어도 아니 눈물 흘리오리다\'라는 구절은 대표적인 반어법입니다. 눈물을 흘리지 않겠다는 결연한 다짐 뒤에 오히려 너무 슬퍼서 오열하는 화자의 내면이 더 크게 보입니다.',
    submittedAt: '2026-11-20 09:30',
    meta: {
      expressionType: '반어법(Irony)',
      selectedPhrase: '죽어도 아니 눈물 흘리오리다',
    }
  },
  {
    studentId: 's4',
    activityId: 'act-d',
    answer: '이 시를 한 단어로 표현하면 \'꽃길\'입니다. 나를 버리고 떠나는 사람에게조차 가장 고운 진달래꽃을 따서 뿌려주는 숭고하고도 슬픈 사랑이기 때문입니다.',
    submittedAt: '2026-11-20 09:32',
    meta: {
      coreKeyword: '꽃길',
    }
  },
  {
    studentId: 's5',
    activityId: 'act-e',
    answer: '저는 입장 B(승화와 초극)를 선택합니다. 화자는 떠나는 사람을 저주하거나 매달리지 않고, 스스로 꽃이 되어 밟혀주는 지극한 자기희생을 통해 이별의 아픔을 예술적 아름다움으로 승화하고 있습니다.',
    submittedAt: '2026-11-20 09:35',
    meta: {
      battleChoice: 'B',
    }
  },
  {
    studentId: 's1',
    activityId: 'act-f',
    answer: '초록바람 친구가 \'한국인의 체면 문화\'와 연결 지어 설명한 답변을 읽고 새롭게 놀랐습니다. 단순히 개인적인 슬픔을 넘어, 감정을 겉으로 드러내지 않는 전통적 정서가 담겨 있다는 점을 깨닫게 되었습니다.',
    submittedAt: '2026-11-20 09:45',
    meta: {
      peerInsight: '전통적 체면 문화와 감정 절제의 연계 발견',
    }
  },
];
