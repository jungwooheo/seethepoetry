// 학습 활동 6종 타입 및 템플릿 정의

export type ActivityType =
  | 'word-detective'     // 활동 A. 시어 탐정
  | 'emotion-thermometer'// 활동 B. 감정 온도계
  | 'expression-hunter'  // 활동 C. 표현 발견
  | 'one-word-review'    // 활동 D. 한 단어 감상
  | 'interpretation-battle' // 활동 E. 해석 대결
  | 'appreciation-expand'; // 활동 F. 감상 확장

export interface ActivityTemplate {
  id: string;
  type: ActivityType;
  name: string;
  badge: string;
  description: string;
  duration: number; // 예상 소요 시간 (분)
  taskPrompt: string; // 학생이 수행할 과제 안내
  icon: string;
  // 교사가 커스텀 가능한 질문 / 옵션 설정
  defaultTeacherPrompt: string;
  customPrompt?: string; // 교사가 수정한 질문 내용
  
  // 해석 대결(E)을 위한 옵션 설정
  battleTopic?: string;
  battleOptionA?: string;
  battleOptionADesc?: string;
  battleOptionB?: string;
  battleOptionBDesc?: string;
  
  // 표현 발견(C)을 위한 추천 기법 옵션
  expressionOptions?: string[];
  
  // 감정 온도계(B)를 위한 감정 목록
  emotionOptions?: string[];
}

// 6종 기본 활동 템플릿 정의
export const ACTIVITY_TEMPLATES: ActivityTemplate[] = [
  {
    id: 'act-a',
    type: 'word-detective',
    name: '시어 탐정',
    badge: '활동 A',
    description: '작품 속 인상 깊은 시어를 탐색하고 숨겨진 의미와 울림을 추리합니다.',
    duration: 10,
    taskPrompt: '가장 마음을 끄는 시어를 고르고, 선택한 이유와 나만의 의미 해석을 기록하세요.',
    icon: 'Search',
    defaultTeacherPrompt: '작품을 읽으며 가장 마음에 남거나 의문이 드는 시어를 찾아 적고, 그 시어가 시 전체에서 어떤 울림을 주는지 탐정처럼 추리해 보세요.',
  },
  {
    id: 'act-b',
    type: 'emotion-thermometer',
    name: '감정 온도계',
    badge: '활동 B',
    description: '화자의 정서나 시를 읽은 나의 감정을 측정하고 감정의 온도를 매깁니다.',
    duration: 8,
    taskPrompt: '대표 감정을 선택하고 감정 강도(1~5단계)를 설정한 뒤, 그렇게 느낀 이유를 작성하세요.',
    icon: 'Thermometer',
    defaultTeacherPrompt: '시의 화자가 느끼고 있거나, 이 시를 읽고 내 마음에 피어오른 감정은 무엇인가요? 감정의 온도를 매기고 본문의 구절을 들어 설명해 보세요.',
    emotionOptions: ['애틋함/그리움', '쓸쓸함/외로움', '희망/벅참', '불안/고뇌', '비장함/결연함', '평화/따스함', '분노/저항'],
  },
  {
    id: 'act-c',
    type: 'expression-hunter',
    name: '표현 발견',
    badge: '활동 C',
    description: '비유, 역설, 반어, 감각적 심상 등 시의 맛을 살리는 표현 기법을 발견합니다.',
    duration: 12,
    taskPrompt: '표현 기법의 유형을 선택하고, 작품 속 해당 구절과 그 표현이 주는 효과를 설명하세요.',
    icon: 'Sparkles',
    defaultTeacherPrompt: '시인이 자신의 마음이나 생각을 효과적으로 전하기 위해 사용한 특별한 표현 기법을 찾아보고, 그 기법이 시의 느낌을 어떻게 바꾸어 놓았는지 분석해 보세요.',
    expressionOptions: ['역설법(Paradox)', '반어법(Irony)', '공감각적 심상', '직유/은유(비유)', '의인법', '수미상관', '대조/대립'],
  },
  {
    id: 'act-d',
    type: 'one-word-review',
    name: '한 단어 감상',
    badge: '활동 D',
    description: '시 전체를 관통하는 핵심 단어 하나를 직관적으로 떠올려 정의합니다.',
    duration: 7,
    taskPrompt: '작품을 한마디로 요약하거나 떠오르는 핵심 단어 하나를 적고, 선택 이유를 작성하세요.',
    icon: 'Tag',
    defaultTeacherPrompt: '이 시를 압축하는 단 하나의 단어를 정한다면 무엇일까요? 나만의 키워드를 제시하고, 왜 그 단어를 선택했는지 친구들에게 들려주세요.',
  },
  {
    id: 'act-e',
    type: 'interpretation-battle',
    name: '해석 대결',
    badge: '활동 E',
    description: '작품의 해석이 갈리는 지점에서 자신의 입장을 정하고 근거를 들어 논증합니다.',
    duration: 15,
    taskPrompt: '제시된 두 가지 해석 중 자신의 입장을 고르고, 시 본문에서 근거를 찾아 뒷받침하세요.',
    icon: 'Swords',
    defaultTeacherPrompt: '이 시에 대해 다음과 같은 두 가지 서로 다른 해석이 존재합니다. 당신은 어느 쪽 입장에 더 공감하나요?',
    battleTopic: '작품 속 화자의 태도는 ‘체념과 순응’인가, 아니면 ‘승화와 초극’인가?',
    battleOptionA: '입장 A: 주어진 시련과 운명을 슬프지만 묵묵히 받아들이는 체념의 태도이다.',
    battleOptionADesc: '본문의 슬픔과 절망, 수용적 어조에 주목한 해석',
    battleOptionB: '입장 B: 겉으로는 물러서는 듯하지만 내면의 결의로 극복하려는 승화의 태도이다.',
    battleOptionBDesc: '역설적 표현과 내면적 희망, 미래를 향한 다짐에 주목한 해석',
  },
  {
    id: 'act-f',
    type: 'appreciation-expand',
    name: '감상 확장',
    badge: '활동 F',
    description: '동료들의 다양한 생각을 열람하고 공감하며, 나의 시선과 인식을 확장합니다.',
    duration: 10,
    taskPrompt: '다른 친구들의 감상 답변을 살펴보고, 공감하는 점과 새롭게 발견한 나의 생각 변화를 기록하세요.',
    icon: 'Share2',
    defaultTeacherPrompt: '동료 학생들의 다채로운 해석을 읽어보세요. 내가 미처 보지 못했던 새로운 시선은 무엇이었나요? 타인의 감상을 통해 나의 생각이 어떻게 확장되었는지 적어보세요.',
  },
];
