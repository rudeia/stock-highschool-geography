import { studentEntry } from './lib/studentEntry.js';
import { waitForStudentSession } from './lib/studentAdmission.js';
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  Activity,
  BadgePercent,
  BellRing,
  Building2,
  ChartNoAxesCombined,
  CheckCircle2,
  ChevronRight,
  CircleAlert,
  Clock3,
  Download,
  Globe2,
  Landmark,
  LogIn,
  Megaphone,
  Monitor,
  Pause,
  PiggyBank,
  Play,
  Radio,
  RotateCcw,
  School,
  Shuffle,
  TrendingUp,
  Trophy,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { LessonPicker, LessonControl, StudentDecision, StudentRecap } from './Lesson.jsx';
import { lessons, lessonQuestion, lessonResult, showStage, forecastSummary, outcomeStory } from './lib/lessonPlan.js';
import { CityAssetArt, CityLessonPath } from './MarketCity.jsx';
import { TeacherDisplayControl } from './ClassroomDisplay.jsx';
import { assetLearningProfiles } from './lib/assetLearningProfiles.js';
import { ClassroomGuide } from './ClassroomGuide.jsx';
import { PrivacyTools } from './PrivacyTools.jsx';
import { getJoinUrl } from './lib/classroomDisplay.js';
import { useMarketProjection } from './lib/useMarketProjection.js';
import { isStudentOrder, parseWonAmount, studentMarketNotice } from './lib/studentMarket.js';
import { buildArchiveRows, encodeArchiveCsv } from './lib/classroomArchive.js';
import { summarizeMarketTrades } from './lib/marketDisplay.js';
import {
  buildNewRoomState,
  buildRegisteredIssue,
  buildRoundLog,
  buildStudentSnapshot,
  buildTradeLog,
  getRoomCapacityState,
} from './lib/classroomStore.js';
import { RULES_VERSION, accountPurchasingPower, lifetimeDepositInterest, rankByReturn, normalizeAssetPolicy, seededRandom, fundAccount, payRoundIncome, settleAccount, exDividendAssets, expectationCorrection, repriceForExpectation, computeQuarterInflation, concentrationFeedback, quarterlyDividendPerShare } from './lib/marketRules.js';
import { guestTeacherRoute, supabaseConfigured } from './lib/supabaseClient.js';
import { GuestRecoveryControl, GuestTeacherGate } from './GuestTeacher.jsx';
import { isEasterEggTeacherId } from './lib/teacherLoginIdentity.js';
import {

  getCurrentAuthSession,
  getTeacherDisplayName,
  isTeacherSession,
  requestTeacherPasswordReset,
  signInTeacher,
  signOutCurrentSession,
  signUpTeacher,
  subscribeAuthChanges,
  updateTeacherPassword,
} from './lib/supabaseAuth.js';
import { connectClassroom } from './lib/classroomSignals.js';
import {
  createRemoteRoom,
  startRemoteClassGame, startRemoteClassRound, beginRemoteClassClose, commitRemoteClassClose, executeRemoteClassOrder,
  deleteRemoteIssue,
  fetchRemoteActiveRoomByOwnerId,

  insertMissingSubmissions,
  fetchRemoteSubmissions,
  fetchRemoteRoomById, isSeatRoom, readSeatRoom,
  fetchRemoteRoomPreviewByPin,
  groupEventsByRound,
  insertRemoteIssue,
  registerRemotePlayer,
  fetchTeacherStatus, seatTeam,
  updateRemoteRoom,
  upsertRemotePlayer,
  upsertRemoteTeamAccount,
  fetchTeacherRoomHistory,
  setRemoteMarketOption,
  upsertRemoteStudentState,
  upsertRemoteSubmission,
} from './lib/supabaseRoomStore.js';

const INITIAL_CASH = 100_000_000;
const ROUND_SALARY = 3_000_000;
const DEFAULT_TOTAL_ROUNDS = 4;
const ROUND_OPTIONS = [4, 12];
const MAX_PLAYERS_PER_ROOM = 40;
const INITIAL_BASE_RATE = 3.5;
const INITIAL_UNEMPLOYMENT_RATE = 3.5;
const MAX_EVENTS_PER_ROUND = 3;
const MAX_CORPORATE_RISKS_PER_ROUND = 1;
const CORPORATE_RISK_PREFIX = 'corp-risk';
const EVENT_SUCCESS_PROBABILITY = 0.7;
const EXPECTATION_IMPACT_MULTIPLIER = 0.7;
const DEFAULT_EVENT_PROBABILITY = EVENT_SUCCESS_PROBABILITY;
const DELISTING_START_ROUND = 9;
const DELISTING_PROBABILITY = 0.2;
const STRONG_NEGATIVE_IMPACT = -0.07;
// 한 라운드는 3개월을 뜻한다. 큰 분기 변동은 허용하되, 입력값 7%→8%처럼
// 작은 차이가 최소 15% 강제로 불연속 확대되지 않도록 모든 이슈를 연속형으로 계산한다.
const REPEATED_EVENT_MULTIPLIERS = { 1: 1, 2: 1.6, 3: 2.2, 4: 2.7 };
const PASSIVE_MARKET_MOVE = 0.05;
// 배당 지급일과 학습 회고 체크포인트는 서로 독립적으로 관리한다.
const DIVIDEND_ROUNDS = Array.from({ length: 12 }, (_, index) => index + 1);
const LEARNING_CHECKPOINT_ROUNDS = [4, 8, 12];

// Week 4 §3.6 — 체크포인트 라운드 학습 질문 (객관식 + 자유 서술)
const REFLECTION_PROMPTS = {
  4: {
    title: 'R4 — 1년 차 점검 (명목 vs 실질)',
    legacyObjective: {
      question: '왜 명목 수익률보다 실질 수익률이 낮을까요?',
      options: ['물가가 함께 올랐기 때문 (구매력 감소)', '예금 금리가 너무 낮아서', '환율이 변동했기 때문', '거래 수수료가 누적됐기 때문'],
      answerIndex: 0,
      explanation: '물가가 오르면 같은 금액으로 살 수 있는 양이 줄어듭니다.',
    },
    objective: {
      question: '같은 금액의 현금을 그대로 보유하면 물가 변화에 따라 구매력은 어떻게 될까요?',
      options: [
        '물가가 오르면 구매력이 줄고, 내리면 구매력이 늘어난다',
        '물가가 오르면 현금으로 더 많이 살 수 있다',
        '물가가 내려가면 현금으로 더 적게 살 수 있다',
        '현금 잔액이 같으면 구매력도 항상 같다',
      ],
      answerIndex: 0,
      explanation: '같은 1만 원으로 살 수 있는 양은 물가가 오르면 줄고, 내리면 늘어납니다. 물가가 그대로라면 구매력도 같습니다.',
    },
    open: {
      label: '한 줄 정리',
      placeholder: '명목/실질 차이를 자기 말로 한 줄 설명해 보세요',
    },
  },
  8: {
    title: 'R8 — 2년 차 점검 (물가의 원인)',
    objective: {
      question: '투자 수익률과 별개로 물가를 직접 높일 수 있는 요인은 무엇일까요?',
      options: [
        '원유·식량 공급 부족으로 생산 비용이 높아짐',
        '환율이 급락해서 수입품 가격이 올랐기 때문',
        '예금 금리가 올라 저축이 늘었기 때문',
      ],
      answerIndex: 0,
      explanation: '물가는 경기·소비 수요, 에너지·식량 공급, 환율과 금리의 시차 효과로 변합니다. 이 수업에서는 학생 투자 수익률을 물가에 직접 연결하지 않습니다.',
    },
    open: {
      label: '내가 관찰한 점',
      placeholder: '어떤 경기·공급·환율 변화가 구매력에 영향을 줬는지 적어 보세요',
    },
  },
  12: {
    title: 'R12 — 3년 차 점검 (장기 자산 배분 회고)',
    objective: null,
    open: {
      label: '다시 시작한다면',
      placeholder: '다시 시작한다면 어떤 자산을 늘리고, 어떤 자산을 줄이겠습니까? 이유도 함께 적어 보세요',
    },
  },
};
const REFLECTION_OPEN_MAX_BYTES = 200; // 자유 서술 200바이트 (한글 약 66자)
const DIVIDEND_TIER_RATES = { growth: 0, stable: 0.03, highYield: 0.06 };
const DIVIDEND_TIER_LABELS = { growth: '성장주(배당 없음)', stable: '안정 배당주', highYield: '고배당주' };
const DIVIDEND_TIER_DISTRIBUTION = [
  { tier: 'growth', weight: 0.40 },
  { tier: 'stable', weight: 0.40 },
  { tier: 'highYield', weight: 0.20 },
];
// Week 2 K — 방 생성 난수 시드(경제 체질 / 이슈 강도 / 트리거 민감도)
const SEED_BASE_RATE_RANGE = [3.0, 4.5];
const SEED_UNEMPLOYMENT_RANGE = [3.0, 4.5];
const SEED_EXCHANGE_RATE_RANGE = [1280, 1430];
const SEED_ISSUE_INTENSITY_RANGE = [0.85, 1.15];
const SEED_TRIGGER_SENSITIVITY_RANGE = [0.90, 1.10];
// 시드 D · 인플레이션 민감도 (방마다 같은 충격에 물가가 얼마나 더 민감하게 반응하는지)
const SEED_INFLATION_SENSITIVITY_RANGE = [0.80, 1.20];

// Week 4 §2.2 — 물가(인플레이션) 상수
//   매 라운드 마감에 물가지수를 갱신한다. 분기 물가가 내릴 수도 있다.
//   학습 목표: 명목수익률과 실질수익률, 경기·공급·환율·금리와 물가의 관계.
// Week 4 §2.2 — A안 (연 ~4% 수준): 한국 고물가기와 비슷한 일반 인플레이션 강도
const INITIAL_PRICE_INDEX = 1.000;
// Week 1 B — 거래 수수료(매수·매도 양쪽) + 매도 시 거래세
const TRADE_FEE_RATE = 0.0025;
const TRADE_TAX_RATE = 0.0018;
// 우량주 vs 중소형주 대립 난수 (PASSIVE 노이즈에 적용)
const PASSIVE_MOVE_LARGE_MULT = 0.7;
const PASSIVE_MOVE_SMALL_MULT = 1.6;
const PASSIVE_MOVE_BOND_MULT = 0.3;
const PASSIVE_MOVE_FOREX_MULT = 0.4;
const PASSIVE_MOVE_GOLD_MULT = 0.6;
// 이슈 impact 에 사이즈 가중치 (호재/악재 진폭도 사이즈 차등)
const SIZE_ISSUE_MULT = { large: 0.8, small: 1.4 };
// 거시지표 임계점 트리거
const MACRO_TRIGGERS = [
  // Week 2 K — sensitivity 적용된 _adj 값이 있으면 우선 사용, 없으면 원본 값 사용 (하위 호환)
  { id: 'emergency-stimulus', when: (m) => (m._adjUnempHigh ?? m.unemploymentRate) > 8.0, metric: '실업률', threshold: '8.0% 초과', valueKey: 'unemploymentRate', unit: '%', cooldown: 3 },
  { id: 'wage-spiral', when: (m) => (m._adjUnempLow ?? m.unemploymentRate) < 2.5, metric: '실업률', threshold: '2.5% 미만', valueKey: 'unemploymentRate', unit: '%', cooldown: 3 },
  { id: 'credit-crunch', when: (m) => (m._adjBaseRateHigh ?? m.baseRate) > 7.0, metric: '기준금리', threshold: '7.0% 초과', valueKey: 'baseRate', unit: '%', cooldown: 4 },
  { id: 'liquidity-flood', when: (m) => (m._adjBaseRateLow ?? m.baseRate) < 1.0, metric: '기준금리', threshold: '1.0% 미만', valueKey: 'baseRate', unit: '%', cooldown: 4 },
  { id: 'fx-intervention', when: (m) => (m._adjExchange ?? m.exchangeRate) > 1600, metric: '원/달러 환율', threshold: '1,600원 초과', valueKey: 'exchangeRate', unit: '원', cooldown: 3 },
  { id: 'realty-cooling-policy', when: (m) => (m._adjProperty ?? m.propertyIndex) > 350000, metric: '부동산지수', threshold: '350,000 초과', valueKey: 'propertyIndex', unit: '', cooldown: 3 },
];
const INITIAL_EXCHANGE_RATE = 1350;
const ROOM_TTL_MS = 24 * 60 * 60 * 1000;
const PLAYER_SESSION_TIMEOUT_MS = 90_000;
const PLAYER_HEARTBEAT_MS = 30_000;
const EMPTY_PORTFOLIO = Object.freeze({});
const RESET_CONFIRM_TEXT = '초기화';
const TEAM_TRADE_LOCK_MS = 60_000;
const teamTemplates = Array.from({ length: 8 }, (_, index) => ({
  key: `team-${index + 1}`,
  name: `${index + 1}모둠`,
}));

function createStudentSessionToken() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function getStudentSessionKey(roomPin, studentNumber) {
  return `market-class-session:${roomPin}:${studentNumber}`;
}

function getStoredStudentSessionToken(roomPin, studentNumber) {
  try {
    return window.localStorage.getItem(getStudentSessionKey(roomPin, studentNumber)) ?? '';
  } catch {
    return '';
  }
}

function storeStudentSessionToken(roomPin, studentNumber, token) {
  try {
    window.localStorage.setItem(getStudentSessionKey(roomPin, studentNumber), token);
  } catch {
    // Storage can be blocked in some browsers; the server-side check still protects remote rooms.
  }
}

function getStudentStateCacheKey(roomScope, studentNumber) {
  return `market-class-state:${roomScope}:${studentNumber}`;
}

function loadCachedStudentState(roomScope, studentNumber) {
  if (!roomScope) return null;
  try {
    const raw = window.localStorage.getItem(getStudentStateCacheKey(roomScope, studentNumber));
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function cacheStudentState(roomScope, studentNumber, state) {
  if (!roomScope || !state) return;
  try {
    window.localStorage.setItem(getStudentStateCacheKey(roomScope, studentNumber), JSON.stringify(state));
  } catch {
    // Server persistence remains the source of truth when browser storage is unavailable.
  }
}

function getRoundNoteDraftCacheKey(roomScope, studentNumber) {
  return `market-class-note-drafts:${roomScope}:${studentNumber}`;
}

function loadRoundNoteDrafts(roomScope, studentNumber) {
  if (!roomScope || !studentNumber) return {};
  try {
    const raw = window.localStorage.getItem(getRoundNoteDraftCacheKey(roomScope, studentNumber));
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function cacheRoundNoteDrafts(roomScope, studentNumber, drafts) {
  if (!roomScope || !studentNumber) return;
  try {
    const key = getRoundNoteDraftCacheKey(roomScope, studentNumber);
    if (Object.keys(drafts ?? {}).length) window.localStorage.setItem(key, JSON.stringify(drafts));
    else window.localStorage.removeItem(key);
  } catch {
    // Draft caching is a convenience; explicit server save remains authoritative.
  }
}

function hasActiveDifferentSession(player, sessionToken) {
  if (!player?.sessionToken || player.sessionToken === sessionToken) return false;
  const lastSeenAt = Number(player.lastSeenAt ?? 0);
  return lastSeenAt && Date.now() - lastSeenAt < PLAYER_SESSION_TIMEOUT_MS;
}

function getPlayerConnectionLabel(player) {
  const lastSeenAt = Number(player?.lastSeenAt ?? 0);
  if (!lastSeenAt) return '접속 확인 대기';
  return Date.now() - lastSeenAt < PLAYER_SESSION_TIMEOUT_MS ? '접속 중' : '재접속 가능';
}

const phaseLabels = {
  setup: '라운드 준비',
  open: '장 진행 중',
  closing: '장 정산 중',
  closed: '장 마감',
  ended: '게임 종료',
  expired: '방 만료',
};

const initialTradableAssets = [
  { id: 'neo', type: 'stock', size: 'large', country: '한국', name: '네오모빌리티', sector: '전기차/자율주행', priceOptions: [86_000, 126_000, 168_000], color: '#2563eb' },
  { id: 'core', type: 'stock', size: 'large', country: '미국', name: '코어실리콘', sector: '반도체', priceOptions: [312_000, 482_000, 548_000], color: '#7c3aed' },
  { id: 'eco', type: 'stock', size: 'small', country: '한국', name: '에코에너지', sector: '재생에너지', priceOptions: [48_000, 74_000, 96_000], color: '#059669' },
  { id: 'oil', type: 'stock', size: 'large', country: '한국', name: '글로벌오일', sector: '정유/원자재', priceOptions: [63_000, 93_000, 118_000], color: '#b45309' },
  { id: 'enter', type: 'stock', size: 'small', country: '미국', name: '유니버스엔터', sector: '미디어/콘텐츠', priceOptions: [38_000, 58_000, 82_000], color: '#db2777' },
  { id: 'food', type: 'stock', size: 'small', country: '한국', name: '미래푸드', sector: '식품/바이오소재', priceOptions: [18_500, 31_500, 46_000], color: '#16a34a' },
  { id: 'air', type: 'stock', size: 'small', country: '한국', name: '스카이항공', sector: '항공/여행', priceOptions: [9_800, 18_200, 27_500], color: '#0891b2' },
  { id: 'bank', type: 'stock', size: 'large', country: '한국', name: '대한은행', sector: '금융', priceOptions: [37_000, 51_000, 68_000], color: '#475569' },
  { id: 'medi', type: 'stock', size: 'large', country: '미국', name: '메디케어', sector: '헬스케어', priceOptions: [142_000, 211_000, 286_000], color: '#0d9488' },
  { id: 'infra', type: 'stock', size: 'small', country: '한국', name: '한빛인프라', sector: '건설/인프라', priceOptions: [5_400, 8_700, 13_800], color: '#ea580c' },
  { id: 'dogemars', type: 'stock', size: 'large', country: '미국', name: '도지인마스', sector: 'AI/우주 반도체', priceOptions: [92_000, 154_000, 238_000], color: '#9333ea' },
  { id: 'riverbank', type: 'stock', size: 'small', country: '한국', name: '한강은행', sector: '금융', priceOptions: [24_000, 39_000, 57_000], color: '#64748b' },
  { id: 'oceanair', type: 'stock', size: 'small', country: '한국', name: '오션항공', sector: '항공/물류', priceOptions: [7_600, 14_400, 22_800], color: '#0284c7' },
  { id: 'purefood', type: 'stock', size: 'small', country: '한국', name: '바른푸드', sector: '식품/농산물', priceOptions: [14_500, 24_500, 38_000], color: '#65a30d' },
  { id: 'metroinfra', type: 'stock', size: 'small', country: '한국', name: '메트로인프라', sector: '건설/인프라', priceOptions: [6_200, 11_600, 19_500], color: '#c2410c' },
  { id: 'bio', type: 'stock', size: 'small', country: '한국', name: '제노믹스바이오', sector: '바이오/신약', priceOptions: [12_500, 24_000, 41_000], color: '#a21caf' },
  { id: 'sp500', type: 'etf', country: '미국', name: 'S&P 500 ETF', sector: '미국 대표지수', priceOptions: [48_000, 62_000, 76_000], color: '#1d4ed8' },
  { id: 'kospi', type: 'etf', country: '한국', name: 'KOSPI 200 ETF', sector: '한국 대표지수', priceOptions: [27_500, 34_500, 42_000], color: '#0f766e' },
  { id: 'realty', type: 'property', country: '한국', name: '도시부동산지수 추종 ETF', sector: '주거/상업 부동산 지수', priceOptions: [180_000, 250_000, 320_000], color: '#a16207' },
  { id: 'oilFut', type: 'futures', country: '글로벌', name: '가상 원유 가격지수', sector: '에너지 원자재', priceOptions: [71_000, 88_000, 104_000], color: '#92400e' },
  { id: 'grainFut', type: 'futures', country: '글로벌', name: '가상 곡물 가격지수', sector: '식량 원자재', priceOptions: [31_000, 45_000, 59_000], color: '#ca8a04' },
  { id: 'goldFut', type: 'futures', country: '글로벌', name: '가상 금 가격지수', sector: '귀금속 안전자산', priceOptions: [78_000, 96_000, 118_000], color: '#d4a017' },
  { id: 'usdKrw', type: 'forex', country: '글로벌', name: '원/달러 환율 추종 ETN', sector: '외환 파생', priceOptions: [12_800, 13_500, 14_200], color: '#7c2d12' },
  { id: 'usBond', type: 'bond', country: '미국', name: '미국 10년 국채', sector: '선진국 국채', priceOptions: [91_000, 100_000, 108_000], color: '#334155', faceValue: 100_000, couponRate: 0.012 },
  { id: 'argBond', type: 'bond', country: '아르헨티나', name: '아르헨티나 국채', sector: '고위험 신흥국 국채', priceOptions: [64_000, 92_000, 115_000], color: '#be123c', faceValue: 100_000, couponRate: 0.040 },
];

// 채권 라운드별 단리 이자 계산
// portfolio: { [assetId]: shares }, assets: 자산 배열
// 반환: { totalInterest, breakdown: [{assetId, name, shares, faceValue, rate, interest}] }


const financialProfileVariants = [
  { key: 'stable', label: '재무 안정형', revenue: 0.96, margin: 1.08, debt: 0.72, cash: 1.28, rd: 0.92, credit: 0.78 },
  { key: 'growth', label: '성장 투자형', revenue: 1.12, margin: 0.92, debt: 1.05, cash: 0.92, rd: 1.34, credit: 1.05 },
  { key: 'leveraged', label: '고부채 확장형', revenue: 1.05, margin: 0.86, debt: 1.45, cash: 0.72, rd: 1.02, credit: 1.32 },
];

const financialBaseByAsset = {
  neo: { revenue: 3.2, margin: 6.8, debt: 118, cash: 0.58, rd: 14, exportRatio: 42, commodityExposure: 72, laborSensitivity: 42, cyclicality: 72, policySensitivity: 62, creditRisk: 48 },
  core: { revenue: 18.6, margin: 24.5, debt: 54, cash: 4.8, rd: 21, exportRatio: 68, commodityExposure: 42, laborSensitivity: 24, cyclicality: 58, policySensitivity: 72, creditRisk: 32 },
  eco: { revenue: 1.8, margin: 5.4, debt: 132, cash: 0.31, rd: 9, exportRatio: 37, commodityExposure: 78, laborSensitivity: 38, cyclicality: 66, policySensitivity: 82, creditRisk: 55 },
  oil: { revenue: 9.7, margin: 7.1, debt: 86, cash: 1.2, rd: 3, exportRatio: 31, commodityExposure: 92, laborSensitivity: 28, cyclicality: 72, policySensitivity: 48, creditRisk: 42 },
  enter: { revenue: 5.4, margin: 11.2, debt: 72, cash: 0.94, rd: 6, exportRatio: 55, commodityExposure: 18, laborSensitivity: 38, cyclicality: 64, policySensitivity: 58, creditRisk: 38 },
  food: { revenue: 2.6, margin: 4.9, debt: 95, cash: 0.42, rd: 5, exportRatio: 24, commodityExposure: 82, laborSensitivity: 44, cyclicality: 38, policySensitivity: 44, creditRisk: 42 },
  air: { revenue: 1.4, margin: 3.2, debt: 214, cash: 0.26, rd: 1, exportRatio: 18, commodityExposure: 88, laborSensitivity: 66, cyclicality: 86, policySensitivity: 50, creditRisk: 78 },
  bank: { revenue: 7.8, margin: 18.1, debt: 135, cash: 2.1, rd: 2, exportRatio: 6, commodityExposure: 8, laborSensitivity: 36, cyclicality: 52, policySensitivity: 74, creditRisk: 44 },
  medi: { revenue: 8.1, margin: 16.7, debt: 61, cash: 1.7, rd: 18, exportRatio: 49, commodityExposure: 16, laborSensitivity: 30, cyclicality: 28, policySensitivity: 70, creditRisk: 30 },
  infra: { revenue: 3.9, margin: 5.9, debt: 156, cash: 0.63, rd: 2, exportRatio: 11, commodityExposure: 76, laborSensitivity: 58, cyclicality: 82, policySensitivity: 76, creditRisk: 62 },
  dogemars: { revenue: 6.8, margin: 13.6, debt: 96, cash: 1.36, rd: 24, exportRatio: 72, commodityExposure: 48, laborSensitivity: 24, cyclicality: 78, policySensitivity: 84, creditRisk: 46 },
  riverbank: { revenue: 4.2, margin: 13.8, debt: 104, cash: 1.4, rd: 3, exportRatio: 4, commodityExposure: 6, laborSensitivity: 34, cyclicality: 58, policySensitivity: 78, creditRisk: 36 },
  oceanair: { revenue: 1.1, margin: 2.7, debt: 246, cash: 0.18, rd: 1, exportRatio: 22, commodityExposure: 91, laborSensitivity: 72, cyclicality: 88, policySensitivity: 52, creditRisk: 84 },
  purefood: { revenue: 1.9, margin: 6.2, debt: 64, cash: 0.52, rd: 6, exportRatio: 18, commodityExposure: 68, laborSensitivity: 42, cyclicality: 34, policySensitivity: 46, creditRisk: 28 },
  metroinfra: { revenue: 2.8, margin: 4.8, debt: 188, cash: 0.34, rd: 2, exportRatio: 8, commodityExposure: 84, laborSensitivity: 64, cyclicality: 86, policySensitivity: 82, creditRisk: 70 },
};

// Week 2 E — 가중확률로 주식 배당 티어 추첨 (성장 40% / 안정 40% / 고배당 20%)
function pickDividendTier() {
  const r = Math.random();
  let acc = 0;
  for (const entry of DIVIDEND_TIER_DISTRIBUTION) {
    acc += entry.weight;
    if (r < acc) return entry.tier;
  }
  return DIVIDEND_TIER_DISTRIBUTION[DIVIDEND_TIER_DISTRIBUTION.length - 1].tier;
}

function createRandomizedAssets() {
  return initialTradableAssets.map((asset) => {
    const price = asset.priceOptions[Math.floor(Math.random() * asset.priceOptions.length)];
    const financials = createInitialFinancials(asset);
    // Week 2 E — 주식 자산에 한해 방 생성 시 배당 티어 난수 부여
    // Week 4 §2.5 — 배당율도 ±1%p 난수를 더해 같은 안정주여도 방마다 4~6%, 같은 고배당주여도 9~11% 사이에서 갈리도록 함.
    //   성장주(0%)는 변동 없이 0 유지. 학습자가 상세 수치 없이도 '성향' 차이를 체감하도록 미세한 분산을 둠.
    const dividendTier = asset.type === 'stock' ? pickDividendTier() : null;
    let dividendRate = 0;
    if (dividendTier === 'stable' || dividendTier === 'highYield') {
      const base = DIVIDEND_TIER_RATES[dividendTier]; // 0.05 또는 0.10
      const jitter = (Math.random() * 2 - 1) * 0.01;  // -0.01 ~ +0.01
      dividendRate = Math.max(0, Math.round((base + jitter) * 10000) / 10000);
    }
    return normalizeAssetPolicy({
      ...asset,
      price,
      history: [price, price, price],
      financialProfile: financials?.profile ?? null,
      financials,
      negativeStreak: 0,
      dividendTier,
      dividendRate,
    });
  });
}

// Week 2 K — 방 생성 시 3가지 난수 시드 생성 + 표시용 짧은 코드
function createEconomicSeed() {
  const baseRate = Number((SEED_BASE_RATE_RANGE[0] + Math.random() * (SEED_BASE_RATE_RANGE[1] - SEED_BASE_RATE_RANGE[0])).toFixed(2));
  const unemploymentRate = Number((SEED_UNEMPLOYMENT_RANGE[0] + Math.random() * (SEED_UNEMPLOYMENT_RANGE[1] - SEED_UNEMPLOYMENT_RANGE[0])).toFixed(2));
  const exchangeRate = Math.round(SEED_EXCHANGE_RATE_RANGE[0] + Math.random() * (SEED_EXCHANGE_RATE_RANGE[1] - SEED_EXCHANGE_RATE_RANGE[0]));
  const issueIntensity = Number((SEED_ISSUE_INTENSITY_RANGE[0] + Math.random() * (SEED_ISSUE_INTENSITY_RANGE[1] - SEED_ISSUE_INTENSITY_RANGE[0])).toFixed(3));
  const triggerSensitivity = Number((SEED_TRIGGER_SENSITIVITY_RANGE[0] + Math.random() * (SEED_TRIGGER_SENSITIVITY_RANGE[1] - SEED_TRIGGER_SENSITIVITY_RANGE[0])).toFixed(3));
  // 시드 D · 인플레이션 민감도 (0.8 ~ 1.2)
  const inflationSensitivity = Number((SEED_INFLATION_SENSITIVITY_RANGE[0] + Math.random() * (SEED_INFLATION_SENSITIVITY_RANGE[1] - SEED_INFLATION_SENSITIVITY_RANGE[0])).toFixed(3));
  // 4자리 16진수 + 하이픈 + 1자리 (시드 D 식별) — 호스트 화면 표시용
  const baseHex = Math.floor(Math.random() * 0xFFFF).toString(16).toUpperCase().padStart(4, '0');
  const inflationHex = Math.floor(Math.random() * 0xF).toString(16).toUpperCase();
  const code = `${baseHex}-${inflationHex}`;
  return {
    code,
    economicConstitution: { baseRate, unemploymentRate, exchangeRate },
    issueIntensity,
    triggerSensitivity,
    inflationSensitivity,
  };
}

// Week 2 K — 시드 적용된 트리거 임계점 (민감도가 높을수록 더 빨리 발동)
function applyTriggerSensitivity(macroSnapshot, sensitivity) {
  // sensitivity > 1 이면 임계점에 더 빨리 닿도록 지표를 약간 부풀려서 비교
  const factor = sensitivity ?? 1;
  return {
    baseRate: macroSnapshot.baseRate,
    propertyIndex: macroSnapshot.propertyIndex,
    exchangeRate: macroSnapshot.exchangeRate,
    unemploymentRate: macroSnapshot.unemploymentRate,
    // 비교용 sensitivity 적용 값 (트리거 when() 에서 사용)
    _adjBaseRateHigh: macroSnapshot.baseRate * factor,
    _adjBaseRateLow: macroSnapshot.baseRate / factor,
    _adjUnempHigh: macroSnapshot.unemploymentRate * factor,
    _adjUnempLow: macroSnapshot.unemploymentRate / factor,
    _adjExchange: macroSnapshot.exchangeRate * factor,
    _adjProperty: macroSnapshot.propertyIndex * factor,
  };
}


// 배당일 라운드 마감 시점에 보유한 주식 수량을 기준으로 배당을 계산한다.


// Week 2 E — 배당락을 자산 가격에 적용 + 히스토리 마지막 값도 동기화


function getInitialPropertyIndexFromAssets(assets) {
  return assets.find((asset) => asset.type === 'property')?.price ?? 250_000;
}

function createInitialAssetBundle() {
  const assets = createRandomizedAssets();
  return {
    assets,
    propertyIndex: getInitialPropertyIndexFromAssets(assets),
  };
}

const assetTypeLabels = {
  stock: '주식',
  etf: 'ETF',
  property: '부동산 ETF',
  futures: '원자재 지수',
  bond: '채권',
  forex: '외환',
};

const assetTypeFilterOptions = [
  { key: 'all', label: '전체' },
  { key: 'domestic-stock', label: '국내 주식' },
  { key: 'overseas-stock', label: '해외 주식' },
  { key: 'etf', label: 'ETF' },
  { key: 'bond', label: '채권' },
  { key: 'futures', label: '원자재 지수' },
  { key: 'property', label: '부동산' },
  { key: 'forex', label: '외환' },
];

const assetSortOptions = [
  { key: 'default', label: '기본 순서' },
  { key: 'gain', label: '상승률 높은 순' },
  { key: 'loss', label: '하락률 큰 순' },
  { key: 'type', label: '상품 종류순' },
  { key: 'theme', label: '테마순' },
];

const assetThemeOptions = [
  { key: 'all', label: '전체 테마', assetIds: null },
  { key: 'growthTech', label: '기술·성장주', assetIds: ['core', 'dogemars', 'neo', 'sp500', 'bio', 'eco'] },
  { key: 'rateSensitive', label: '금리 민감', assetIds: ['bank', 'riverbank', 'realty', 'infra', 'metroinfra', 'usBond', 'kospi'] },
  { key: 'commodityInflation', label: '원자재·인플레이션', assetIds: ['oil', 'oilFut', 'grainFut', 'goldFut', 'food', 'purefood'] },
  { key: 'fxGlobal', label: '환율·글로벌', assetIds: ['usdKrw', 'sp500', 'core', 'dogemars', 'enter', 'medi', 'argBond'] },
  { key: 'cyclical', label: '경기민감·소비/여행', assetIds: ['air', 'oceanair', 'enter', 'infra', 'metroinfra', 'kospi'] },
  { key: 'defensive', label: '방어·안전자산', assetIds: ['usBond', 'goldFut', 'food', 'purefood', 'medi', 'bank'] },
  { key: 'highVolatility', label: '고위험·고변동성', assetIds: ['argBond', 'oilFut', 'grainFut', 'dogemars', 'bio', 'eco'] },
];

const assetTypeOrder = {
  stock: 1,
  etf: 2,
  property: 3,
  futures: 4,
  forex: 5,
  bond: 6,
};

function clampNumber(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function randomRange(min, max, decimals = 2) {
  return Number((min + Math.random() * (max - min)).toFixed(decimals));
}

function createInitialFinancials(asset) {
  if (asset.type !== 'stock') return null;
  const base = financialBaseByAsset[asset.id] ?? {
    revenue: 2.5,
    margin: 6,
    debt: 100,
    cash: 0.4,
    rd: 5,
    exportRatio: 25,
    commodityExposure: 45,
    laborSensitivity: 45,
    cyclicality: 55,
    policySensitivity: 50,
    creditRisk: 45,
  };
  const variant = financialProfileVariants[Math.floor(Math.random() * financialProfileVariants.length)];
  const revenue = clampNumber(base.revenue * variant.revenue * randomRange(0.92, 1.08), 0.3, 30);
  const operatingMargin = clampNumber(base.margin * variant.margin + randomRange(-1.1, 1.1, 1), -4, 35);
  const debtRatio = clampNumber(base.debt * variant.debt + randomRange(-12, 12, 1), 15, 320);
  const cashReserve = clampNumber(base.cash * variant.cash * randomRange(0.86, 1.14), 0.05, 8);
  const rdRatio = clampNumber(base.rd * variant.rd + randomRange(-1.2, 1.2, 1), 0.5, 32);
  const creditRisk = clampNumber(base.creditRisk * variant.credit + randomRange(-5, 5, 1), 5, 95);

  return {
    profile: variant.label,
    revenue: Number(revenue.toFixed(2)),
    operatingMargin: Number(operatingMargin.toFixed(1)),
    debtRatio: Math.round(debtRatio),
    cashReserve: Number(cashReserve.toFixed(2)),
    rdRatio: Number(rdRatio.toFixed(1)),
    exportRatio: Math.round(clampNumber(base.exportRatio + randomRange(-7, 7, 1), 0, 95)),
    commodityExposure: Math.round(clampNumber(base.commodityExposure + randomRange(-8, 8, 1), 0, 100)),
    laborSensitivity: Math.round(clampNumber(base.laborSensitivity + randomRange(-7, 7, 1), 0, 100)),
    cyclicality: Math.round(clampNumber(base.cyclicality + randomRange(-8, 8, 1), 0, 100)),
    policySensitivity: Math.round(clampNumber(base.policySensitivity + randomRange(-7, 7, 1), 0, 100)),
    creditRisk: Math.round(creditRisk),
  };
}

function formatTrillion(value) {
  if (value >= 1) return `${value.toFixed(1)}조 원`;
  return `${Math.round(value * 10000).toLocaleString('ko-KR')}억 원`;
}

function exposureLabel(value) {
  if (value >= 75) return '매우 높음';
  if (value >= 55) return '높음';
  if (value >= 35) return '보통';
  return '낮음';
}

function getFiniteMetric(value, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function getFinancialSignals(financials) {
  const revenue = getFiniteMetric(financials?.revenue, 1);
  const debtRatio = getFiniteMetric(financials?.debtRatio, 100);
  const cashReserve = getFiniteMetric(financials?.cashReserve, 0.1);
  const creditRisk = getFiniteMetric(financials?.creditRisk, 45);
  const rdRatio = getFiniteMetric(financials?.rdRatio, 5);
  const operatingMargin = getFiniteMetric(financials?.operatingMargin, 6);
  const cyclicality = getFiniteMetric(financials?.cyclicality, 50);
  const commodityExposure = getFiniteMetric(financials?.commodityExposure, 45);
  const stability = debtRatio <= 80 && cashReserve / Math.max(revenue, 0.1) >= 0.18
    ? '높음'
    : debtRatio >= 170 || creditRisk >= 70
      ? '낮음'
      : '보통';
  const growth = rdRatio >= 14 || operatingMargin >= 13 ? '높음' : rdRatio <= 3 && operatingMargin <= 4 ? '낮음' : '보통';
  const volatility = cyclicality >= 75 || commodityExposure >= 75 || debtRatio >= 170
    ? '높음'
    : cyclicality <= 35 && debtRatio <= 80
      ? '낮음'
      : '보통';

  return { stability, growth, volatility };
}

function buildFinancialMetrics(asset) {
  if (!asset.financials) return null;
  const financials = asset.financials;
  const profile = financials.profile ?? asset.financialProfile ?? '상품형';
  const revenue = getFiniteMetric(financials.revenue, 0);
  const operatingMargin = getFiniteMetric(financials.operatingMargin, 0);
  const debtRatio = getFiniteMetric(financials.debtRatio, 0);
  const cashReserve = getFiniteMetric(financials.cashReserve, 0);
  const rdRatio = getFiniteMetric(financials.rdRatio, 0);
  const exportRatio = getFiniteMetric(financials.exportRatio, 0);
  const commodityExposure = getFiniteMetric(financials.commodityExposure, 0);
  return [
    ['재무 유형', profile],
    ['매출', formatTrillion(revenue)],
    ['영업이익률', `${operatingMargin.toFixed(1)}%`],
    ['부채비율', `${debtRatio}%`],
    ['현금보유', formatTrillion(cashReserve)],
    ['R&D 비중', `${rdRatio.toFixed(1)}%`],
    ['수출비중', `${exportRatio}%`],
    ['원자재 의존도', exposureLabel(commodityExposure)],
  ];
}

const productLearningDetails = {
  sp500: {
    structure: '미국 대형주 약 500개로 구성된 지수를 한 상품으로 추종합니다. 한 기업의 주식이 아니라 미국 대표 기업 묶음에 투자하는 구조입니다.',
    returnSource: '구성 기업들의 평균적인 주가 변화와 원/달러 환율 변화가 원화 기준 손익을 함께 만듭니다.',
    keyRisk: '분산돼 있어도 미국 시장과 대형 기술주 비중이 높아 미국 금리·기술 규제·경기 충격을 함께 받을 수 있습니다.',
    simulationRule: '게임 속 ETF는 미국 시장 뉴스·금리·환율과 분기별 시장 변동으로 가격을 정합니다. 실제 S&P 500 구성 종목별 비중과 분배금은 계산에서 생략합니다.',
    marketSensitivity: '높음',
    checklist: ['미국 기준금리와 장기 국채금리는 어느 방향인가?', '대형 기술주 비중이 전체 지수에 미치는 영향은 큰가?', '원/달러 환율이 원화 수익률을 돕는가 방해하는가?', 'ETF라고 해서 미국 시장 전체 위험까지 사라지는가?'],
  },
  kospi: {
    structure: '한국 대형주 200개로 구성된 대표지수를 추종합니다. 반도체·자동차·금융 등 국내 주요 산업을 한 번에 담는 상품입니다.',
    returnSource: '국내 대형주의 평균 가격 변화가 핵심이며, 수출 경기와 외국인 자금 흐름이 지수 전체에 영향을 줍니다.',
    keyRisk: '종목 수는 많아도 반도체와 수출 대기업의 영향력이 커서 특정 산업 충격에 지수 전체가 흔들릴 수 있습니다.',
    simulationRule: '게임 속 ETF는 국내 시장 뉴스·거시 지표와 분기별 시장 변동으로 가격을 정합니다. 실제 코스피 200 구성 종목별 비중과 분배금은 계산에서 생략합니다.',
    marketSensitivity: '높음',
    checklist: ['한국 수출과 반도체 경기는 개선 중인가?', '원/달러 환율이 수출주와 외국인 자금에 어떤 영향을 주는가?', '대형 업종 한두 개가 지수 방향을 주도하고 있지 않은가?', '개별주보다 분산됐지만 국내시장 집중 위험은 남아 있지 않은가?'],
  },
  realty: {
    structure: '실제 건물 한 채를 사는 상품이 아니라 도시 주거·상업 부동산 지수의 움직임을 추종하는 가상 ETF입니다.',
    returnSource: '부동산 가격과 거래 심리가 좋아지면 상승 압력이 생기고, 금리·대출 규제·경기 둔화가 부담으로 작용합니다.',
    keyRisk: '부동산은 대출 의존도가 높고 거래가 느립니다. 가격이 버티더라도 거래량 급감과 금융 부실 위험이 먼저 나타날 수 있습니다.',
    simulationRule: '게임에서는 부동산 경기와 금리·대출 관련 뉴스, 분기별 시장 변동이 상품 가격에 반영됩니다. 임대료와 공실은 계산에서 생략합니다.',
    marketSensitivity: '높음',
    checklist: ['기준금리와 대출금리는 오르는가 내리는가?', '대출 규제와 세금 정책은 수요를 늘리는가 줄이는가?', '가격뿐 아니라 거래량과 미분양 위험도 확인했는가?', '현금화가 쉬운 주식과 같은 방식으로 생각하고 있지 않은가?'],
  },
  oilFut: {
    structure: '원유 가격의 움직임을 단순화한 가상 가격지수입니다. 기업의 재무제표보다 세계 원유 수요와 공급이 중요합니다.',
    returnSource: '산유국 감산·전쟁·재고 감소는 공급 부족 기대를, 경기 침체·증산·재고 증가는 수요 또는 공급 완화 기대를 만듭니다.',
    keyRisk: '원유는 지정학과 공급 결정에 매우 민감해 짧은 시간에 큰 폭으로 움직일 수 있습니다. 달러 가치도 가격에 영향을 줍니다.',
    simulationRule: '전액을 내고 매수하는 가상 가격지수입니다. 실제 선물 계약과 다르며 증거금·레버리지·만기 거래를 하지 않습니다.',
    marketSensitivity: '매우 높음',
    checklist: ['가격 변화가 수요 때문인가 공급 때문인가?', '산유국 생산량과 원유 재고는 어떤 방향인가?', '전쟁·운송로 차질이 실제 공급을 줄였는가?', '실제 선물에는 레버리지와 만기 위험이 있다는 점을 구분했는가?'],
  },
  grainFut: {
    structure: '밀·옥수수 등 주요 곡물 가격의 움직임을 반영하는 가상 가격지수입니다.',
    returnSource: '가뭄·홍수·전쟁·수출 제한은 공급 부족 기대를 높이고, 풍작·비료 가격 안정·수출 정상화는 공급 부담을 낮춥니다.',
    keyRisk: '날씨와 정책은 예측이 어렵고 식량은 대체가 제한적이어서 작은 공급 충격도 가격을 크게 움직일 수 있습니다.',
    simulationRule: '전액 매수형 가상 곡물 가격지수입니다. 실제 선물 계약이 아니며 가격 방향과 공급 충격을 학습합니다.',
    marketSensitivity: '매우 높음',
    checklist: ['주요 곡창지대의 작황과 기후는 어떤가?', '수출 제한이나 전쟁이 실제 물류를 막고 있는가?', '비료·에너지 가격이 생산비를 올리는가?', '곡물 상승이 식품기업과 물가까지 어떻게 이어지는가?'],
  },
  goldFut: {
    structure: '국제 금 가격의 움직임을 반영하는 가상 귀금속 가격지수입니다. 기업 실적 대신 실질금리·달러·위기 심리가 핵심 변수입니다.',
    returnSource: '실질금리 하락, 달러 약세, 지정학적 불안이 금 수요를 높일 수 있고 반대 상황에서는 보유 매력이 약해질 수 있습니다.',
    keyRisk: '안전자산이라는 이름과 달리 이자를 주지 않으며 달러와 실질금리가 오르면 위기 상황에서도 하락할 수 있습니다.',
    simulationRule: '전액 매수형 가상 금 가격지수입니다. 실제 선물 계약이 아니며 레버리지·만기·보관 비용을 적용하지 않습니다.',
    marketSensitivity: '높음',
    checklist: ['명목금리가 아니라 물가를 뺀 실질금리는 어떤 방향인가?', '달러가 강해지고 있는가 약해지고 있는가?', '위기 뉴스가 실제 안전자산 수요로 이어졌는가?', '금은 이자와 배당이 없다는 점을 고려했는가?'],
  },
  usdKrw: {
    structure: '원/달러 환율을 추종하는 ETN입니다. 1달러를 사는 데 필요한 원화가 늘면 상품 가격도 오르는 구조입니다.',
    returnSource: '미국 금리 상승·달러 선호·외국인 자금 유출은 상승 압력을, 한국 수출 호조·외환시장 안정은 하락 압력을 만들 수 있습니다.',
    keyRisk: '환율 방향을 맞혀도 ETN에는 발행사 신용위험과 추적오차가 존재합니다. 환율 상승은 한국 경제 전체에 일방적인 호재가 아닙니다.',
    simulationRule: '이 게임에서는 발행사 신용위험·운용보수·추적오차를 생략하고 원/달러 환율 변화만 반영합니다.',
    marketSensitivity: '높음',
    checklist: ['한미 금리차는 확대되는가 축소되는가?', '외국인 자금이 국내로 들어오는가 빠져나가는가?', '한국 수출과 경상수지는 환율을 지지하는가?', '환율 상승의 수혜 업종과 피해 업종을 구분했는가?'],
  },
  usBond: {
    structure: '미국 정부가 발행한 10년 만기 채권을 단순화한 상품입니다. 약속된 이자와 만기 상환 기대를 가격으로 거래합니다.',
    returnSource: '보유 중 받는 쿠폰 이자와 채권 가격 변화가 수익을 만듭니다. 시장금리가 내려가면 기존 채권의 상대적 매력이 커져 가격이 오를 수 있습니다.',
    keyRisk: '신용위험은 낮지만 금리 상승과 인플레이션에는 가격이 하락할 수 있습니다. 한국 투자자에게는 달러 환율 위험도 있습니다.',
    simulationRule: '이 게임에서는 만기 상환을 생략하고 매 라운드 액면가 기준 쿠폰 이자와 시장가격 변화만 반영합니다.',
    marketSensitivity: '보통',
    checklist: ['시장금리와 채권 가격이 반대로 움직이는 이유를 설명할 수 있는가?', '물가 상승이 고정 이자의 실질가치를 낮추지 않는가?', '경기 침체로 안전자산 수요가 늘고 있는가?', '원/달러 환율이 원화 기준 손익에 어떤 영향을 주는가?'],
  },
  argBond: {
    structure: '아르헨티나 정부가 발행한 고금리 국채를 단순화한 상품입니다. 높은 이자는 높은 상환 위험에 대한 보상입니다.',
    returnSource: '쿠폰 이자와 채권 가격 변화가 수익을 만들며, IMF 협상·재정개혁·신용등급 개선은 상환 기대를 높일 수 있습니다.',
    keyRisk: '국가 부도·채무 재조정·통화가치 급락이 발생하면 높은 이자를 받아도 원금을 크게 잃을 수 있습니다.',
    simulationRule: '게임에서는 매 분기 1주당 4,000원(액면가 10만 원의 4%)을 지급합니다. 신용 악화는 가격 하락으로 반영하며, 쿠폰 지급 중단과 만기 상환은 생략합니다.',
    marketSensitivity: '매우 높음',
    checklist: ['높은 이자율이 왜 높은 위험의 신호일 수 있는가?', '정부 재정과 외환보유액은 상환에 충분한가?', 'IMF 협상과 신용등급은 개선되는가 악화되는가?', '통화가치 하락이 이자 수익을 지워버릴 수 있지 않은가?'],
  },
};

function getProductLearningDetail(asset) {
  if (!asset || asset.type === 'stock') return null;
  return productLearningDetails[asset.id] ?? {
    structure: `${asset.name}은 ${asset.sector} 가격 흐름을 추종하도록 단순화한 상품입니다.`,
    returnSource: '보유 중 발생하는 현금흐름과 시장가격 변화가 수익과 손실을 만듭니다.',
    keyRisk: '기초자산, 금리, 환율, 정책 변화가 동시에 작용할 수 있습니다.',
    simulationRule: '실제 상품의 비용과 복잡한 계약 조건 일부는 학습을 위해 생략했습니다.',
    marketSensitivity: '보통',
    checklist: ['무엇의 가격을 추종하는 상품인가?', '수익은 이자·분배금·가격 변화 중 어디서 발생하는가?', '가장 직접적인 거시지표는 무엇인가?', '실제 상품에서 생략된 위험은 무엇인가?'],
  };
}

const scenarioEvents = [
  {
    id: 'rate-up',
    title: '금리 인상',
    detail: '중앙은행이 물가 안정을 위해 기준금리를 0.5%p 인상했습니다.',
    principle: '금리가 오르면 예금의 매력은 커지지만, 기업의 대출 비용과 부동산 매수 부담은 커집니다.',
    affectedAssets: ['예금금리 상승', '은행주 상승 압력', '부동산 하락 압력', '성장·기술주 하락 압력'],
    discussionPrompt: '금리 인상기에 모든 돈을 예금으로 옮기는 전략은 항상 좋은 선택일까요?',
    issueOptions: [
      {
        title: '물가 상승률 예상보다 높게 발표',
        detail: '소비자물가가 시장 예상보다 높게 나오며 기준금리 인상 가능성이 커졌습니다.',
        failureTitle: '물가 충격 완화, 금리 인상 우려 진정',
        failureDetail: '추가 자료에서 물가 상승이 일시적이라는 분석이 나오며 시장 영향은 제한적이었습니다.',
      },
      {
        title: '중앙은행 총재, 긴축 가능성 언급',
        detail: '중앙은행 총재가 물가 안정을 위해 긴축 기조를 유지할 수 있다고 발언했습니다.',
        failureTitle: '총재 발언 해석 엇갈려 시장 영향 제한',
        failureDetail: '후속 발언에서 급격한 금리 인상은 없을 것이라는 해석이 나오며 이슈가 약화됐습니다.',
      },
      {
        title: '가계대출 증가세 재확대',
        detail: '가계대출이 다시 빠르게 늘며 금리 인상 압력이 커졌습니다.',
        failureTitle: '대출 증가세 둔화 확인',
        failureDetail: '세부 통계에서 증가분이 일부 계절 요인으로 확인되며 시장 반응은 크지 않았습니다.',
      },
    ],
    impact: { bank: 0.08, riverbank: 0.07, infra: -0.07, metroinfra: -0.09, air: -0.05, oceanair: -0.08, enter: -0.04, core: -0.05, dogemars: -0.07, neo: -0.03, bio: -0.05, realty: -0.08, kospi: -0.03, sp500: -0.02, usBond: -0.06, argBond: -0.05, goldFut: -0.04, usdKrw: -0.02 },
  },
  {
    id: 'rate-down',
    title: '금리 인하',
    detail: '경기 부양을 위해 기준금리가 0.5%p 인하되었습니다.',
    principle: '금리가 내려가면 돈을 빌리는 부담이 줄어 투자와 소비가 늘 수 있지만, 예금의 매력은 낮아집니다.',
    affectedAssets: ['부동산 상승 압력', '성장·기술주 상승 압력', 'ETF 상승 압력', '은행주 하락 압력'],
    discussionPrompt: '금리가 내려가면 왜 부동산과 성장주가 동시에 좋아질 수 있을까요?',
    issueOptions: [
      {
        title: '경기 둔화 우려에 금리 인하 기대 확산',
        detail: '소비와 투자가 둔화되며 중앙은행이 경기 부양에 나설 수 있다는 전망이 커졌습니다.',
        failureTitle: '경기 둔화 우려 과장으로 확인',
        failureDetail: '고용 지표가 양호하게 나오며 금리 인하 기대가 빠르게 약해졌습니다.',
      },
      {
        title: '중앙은행, 완화적 통화정책 검토',
        detail: '중앙은행이 경기 회복을 위해 금리 인하 가능성을 열어두겠다고 밝혔습니다.',
        failureTitle: '금리 인하 검토 부인',
        failureDetail: '중앙은행 관계자가 당장 금리 인하를 논의하지 않는다고 설명했습니다.',
      },
    ],
    impact: { realty: 0.09, infra: 0.05, metroinfra: 0.07, neo: 0.04, enter: 0.04, core: 0.05, dogemars: 0.06, bio: 0.05, bank: -0.04, riverbank: -0.04, kospi: 0.04, sp500: 0.03, usBond: 0.06, argBond: 0.04, goldFut: 0.04, usdKrw: 0.02 },
  },
  {
    id: 'deposit-special',
    title: '예금 특판 출시',
    detail: '은행권이 고금리 정기예금 상품을 내놓으며 안전자산 선호가 커졌습니다.',
    principle: '예금 금리가 높아지면 위험한 투자보다 확정 이자를 선호하는 사람이 늘어날 수 있습니다.',
    affectedAssets: ['예금 선호 상승', '은행주 상승 압력', '위험자산 수요 둔화', '부동산 하락 압력'],
    discussionPrompt: '수익률이 낮아도 예금을 선택하는 이유는 무엇일까요?',
    issueOptions: [
      {
        title: '시중은행, 고금리 정기예금 특판 출시',
        detail: '주요 은행들이 고객 유치를 위해 평소보다 높은 예금 금리를 제시했습니다.',
        failureTitle: '예금 특판 조기 축소',
        failureDetail: '은행권이 한도 소진과 비용 부담을 이유로 특판 규모를 줄이며 시장 영향이 약해졌습니다.',
      },
      {
        title: '안전자산 선호 심리 확대',
        detail: '증시 변동성이 커지며 학생 투자자들 사이에서도 예금 선호가 높아졌습니다.',
        failureTitle: '위험자산 선호 회복',
        failureDetail: '증시가 빠르게 안정되며 예금 쏠림은 예상보다 강하지 않았습니다.',
      },
    ],
    impact: { bank: 0.05, riverbank: 0.06, enter: -0.02, dogemars: -0.03, neo: -0.02, realty: -0.03 },
  },
  {
    id: 'growth-boom',
    title: '경기 호황',
    detail: '소비와 기업 투자가 함께 늘며 경기 회복 기대가 강해졌습니다.',
    principle: '경기가 좋아지면 기업 매출과 고용 기대가 커지고, 주식과 부동산 같은 위험자산 선호가 높아질 수 있습니다.',
    affectedAssets: ['경기민감주 상승 압력', '부동산 상승 압력', '채권 가격 하락 압력', '실업률 하락 압력'],
    discussionPrompt: '경기 호황이 모든 기업에 같은 크기의 호재로 작용하지 않는 이유는 무엇일까요?',
    financialLinks: ['경기민감도', '영업이익률', '고용', '소비심리'],
    issueOptions: [
      {
        title: '소매판매와 설비투자 동반 증가',
        detail: '소비 지출과 기업 설비투자가 함께 늘며 경기 확장 기대가 커졌습니다.',
        failureTitle: '소비 증가세 일시적 요인으로 확인',
        failureDetail: '세부 통계에서 계절 행사와 일회성 지출 영향이 컸다는 분석이 나오며 경기 호황 기대가 약해졌습니다.',
      },
      {
        title: '기업 실적 전망 상향',
        detail: '주요 기업들이 매출 전망을 올리며 투자자들의 위험자산 선호가 살아났습니다.',
        failureTitle: '실적 전망 상향 폭 제한',
        failureDetail: '비용 부담이 여전히 크다는 평가가 나오며 시장 영향은 제한됐습니다.',
      },
    ],
    impact: { kospi: 0.08, sp500: 0.06, enter: 0.08, air: 0.09, oceanair: 0.1, neo: 0.05, realty: 0.05, bank: 0.04, riverbank: 0.04, usBond: -0.05, argBond: -0.04, goldFut: -0.03 },
  },
  {
    id: 'recession-risk',
    title: '경기 침체 우려',
    detail: '소비와 투자가 둔화되며 기업 매출 감소와 위험자산 회피 우려가 커졌습니다.',
    principle: '경기가 나빠질 것 같으면 기업 이익 기대가 낮아지고, 투자자는 주식보다 현금성 자산이나 안전자산을 선호할 수 있습니다.',
    affectedAssets: ['경기민감주 하락 압력', '부동산 하락 압력', '미국 국채 선호', '실업률 상승 압력'],
    discussionPrompt: '경기 침체 우려가 커질 때 방어주와 안전자산이 상대적으로 주목받는 이유는 무엇일까요?',
    financialLinks: ['경기민감도', '현금보유', '고용', '안전자산 선호'],
    issueOptions: [
      {
        title: '소비자심리지수 급락',
        detail: '가계가 지출을 줄일 가능성이 커지며 소비 관련 기업의 실적 우려가 확대됐습니다.',
        failureTitle: '소비심리 급락세 반등',
        failureDetail: '후속 조사에서 고용과 임금 기대가 개선되며 소비 둔화 우려가 완화됐습니다.',
      },
      {
        title: '기업 투자 계획 축소',
        detail: '주요 기업들이 신규 투자 일정을 늦추며 경기 둔화 가능성이 부각됐습니다.',
        failureTitle: '투자 축소 발표 제한적',
        failureDetail: '일부 업종에 국한된 조정으로 확인되며 전체 경기 영향은 작게 평가됐습니다.',
      },
    ],
    impact: { kospi: -0.09, sp500: -0.07, enter: -0.08, air: -0.12, oceanair: -0.13, neo: -0.06, realty: -0.06, infra: -0.06, metroinfra: -0.07, usBond: 0.08, food: 0.03, purefood: 0.04, goldFut: 0.08 },
  },
  {
    id: 'jobs-improve',
    title: '고용 개선',
    detail: '취업자 수가 늘고 임금 흐름이 안정되며 소비 여력이 개선됐습니다.',
    principle: '고용이 좋아지면 가계 소득과 소비 기대가 커져 여행, 콘텐츠, 금융, 부동산에 긍정적으로 작용할 수 있습니다.',
    affectedAssets: ['소비 관련주 상승 압력', '항공·여행 상승 압력', '은행 대출 기대 상승', '실업률 하락'],
    discussionPrompt: '고용 개선이 주식시장과 부동산 심리에 동시에 영향을 줄 수 있는 이유는 무엇일까요?',
    financialLinks: ['실업률', '소비심리', '매출 성장', '대출 수요'],
    issueOptions: [
      {
        title: '취업자 수 예상보다 큰 폭 증가',
        detail: '고용 지표가 예상보다 좋게 나오며 소비와 대출 수요 회복 기대가 커졌습니다.',
        failureTitle: '고용 증가 질적 개선 부족',
        failureDetail: '단기 일자리 증가 비중이 큰 것으로 확인되며 시장 영향은 제한됐습니다.',
      },
      {
        title: '청년 고용률 개선',
        detail: '청년층 고용률이 개선되며 소비 회복 기대가 높아졌습니다.',
        failureTitle: '청년 고용 개선 일시적',
        failureDetail: '계절 채용 영향이 컸다는 분석이 나오며 기대감이 약해졌습니다.',
      },
    ],
    impact: { enter: 0.08, air: 0.1, oceanair: 0.09, bank: 0.05, riverbank: 0.04, realty: 0.04, kospi: 0.05, sp500: 0.03, food: 0.03, purefood: 0.03 },
  },
  {
    id: 'unemployment-worse',
    title: '실업률 악화',
    detail: '실업률이 오르고 채용 계획이 줄어들며 소비 둔화 우려가 커졌습니다.',
    principle: '실업률이 오르면 가계 소비가 줄고 경기민감 업종의 매출 기대가 약해질 수 있습니다. 동시에 안전자산 선호가 커질 수 있습니다.',
    affectedAssets: ['소비·여행 하락 압력', '부동산 하락 압력', '미국 국채 선호', '은행 신용위험 점검'],
    discussionPrompt: '실업률 상승이 주가뿐 아니라 은행과 부동산에도 부담이 되는 이유는 무엇일까요?',
    financialLinks: ['실업률', '소비심리', '신용위험', '현금흐름'],
    issueOptions: [
      {
        title: '실업률 예상보다 높게 발표',
        detail: '고용시장이 식고 있다는 신호가 나오며 소비와 대출 상환 능력에 대한 우려가 커졌습니다.',
        failureTitle: '실업률 상승 일시적 요인',
        failureDetail: '구직활동 증가에 따른 통계 효과가 컸다는 분석이 나오며 충격이 완화됐습니다.',
      },
      {
        title: '기업 채용 계획 축소',
        detail: '주요 기업들이 채용 계획을 줄이며 경기 둔화 우려가 커졌습니다.',
        failureTitle: '채용 축소 일부 업종에 그쳐',
        failureDetail: '서비스업과 공공부문 채용이 유지되며 전체 고용 충격은 제한됐습니다.',
      },
    ],
    impact: { enter: -0.1, air: -0.12, oceanair: -0.14, bank: -0.06, riverbank: -0.07, realty: -0.06, kospi: -0.06, sp500: -0.04, usBond: 0.07, argBond: -0.05 },
  },
  {
    id: 'inflation-cool',
    title: '물가 둔화',
    detail: '소비자물가 상승률이 낮아지며 금리 부담 완화 기대가 커졌습니다.',
    principle: '물가가 안정되면 중앙은행이 금리를 덜 올리거나 내릴 여지가 생기고, 성장주와 채권 가격에 긍정적으로 작용할 수 있습니다.',
    affectedAssets: ['성장주 상승 압력', '채권 가격 상승 압력', '원자재 지수 하락 압력', '예금 매력 일부 둔화'],
    discussionPrompt: '물가가 안정되면 왜 주식과 채권이 동시에 좋아질 수 있을까요?',
    financialLinks: ['물가', '할인율', '원자재 의존도', '금리 민감도'],
    issueOptions: [
      {
        title: '소비자물가 예상보다 낮게 발표',
        detail: '물가 상승률이 예상보다 낮아 금리 부담이 줄어들 수 있다는 기대가 커졌습니다.',
        failureTitle: '근원물가 여전히 높음',
        failureDetail: '에너지 제외 물가가 높게 유지되며 금리 부담 완화 기대가 약해졌습니다.',
      },
      {
        title: '국제 원자재 가격 안정',
        detail: '원유와 곡물 가격이 안정되며 기업 원가 부담 완화 기대가 커졌습니다.',
        failureTitle: '원자재 가격 안정세 제한적',
        failureDetail: '일부 품목 가격은 여전히 높아 전체 물가 영향은 제한적이었습니다.',
      },
    ],
    impact: { core: 0.07, dogemars: 0.09, neo: 0.06, sp500: 0.06, kospi: 0.05, usBond: 0.08, argBond: 0.04, oilFut: -0.07, grainFut: -0.06, bank: -0.03, riverbank: -0.03 },
  },
  {
    id: 'inflation-rebound',
    title: '물가 재상승',
    detail: '물가가 다시 오르며 금리 인상과 기업 비용 부담 우려가 커졌습니다.',
    principle: '물가가 다시 오르면 금리 부담이 커지고 원가가 높은 기업의 이익 기대가 낮아질 수 있습니다. 원자재와 예금 선호는 커질 수 있습니다.',
    affectedAssets: ['성장주 하락 압력', '채권 가격 하락 압력', '원자재 지수 상승 압력', '은행주 변동성 확대'],
    discussionPrompt: '물가 상승이 기업 매출에는 좋아 보여도 이익과 주가에는 부담이 될 수 있는 이유는 무엇일까요?',
    financialLinks: ['물가', '원자재 의존도', '부채비율', '금리 민감도'],
    issueOptions: [
      {
        title: '근원물가 재상승',
        detail: '서비스와 임금 관련 물가가 다시 오르며 금리 인상 우려가 커졌습니다.',
        failureTitle: '물가 재상승 우려 완화',
        failureDetail: '세부 항목에서 일시적 요인이 확인되며 시장 충격이 줄었습니다.',
      },
      {
        title: '에너지·식품 가격 동반 상승',
        detail: '생활 물가에 직접 연결되는 에너지와 식품 가격이 함께 오르며 비용 부담이 커졌습니다.',
        failureTitle: '에너지·식품 가격 상승세 진정',
        failureDetail: '재고와 공급 계약 안정으로 가격 상승 압력이 빠르게 낮아졌습니다.',
      },
    ],
    impact: { core: -0.08, dogemars: -0.1, neo: -0.07, sp500: -0.06, kospi: -0.05, usBond: -0.09, argBond: -0.05, oilFut: 0.08, grainFut: 0.08, bank: 0.04, riverbank: 0.04, air: -0.07, oceanair: -0.08, food: -0.05, purefood: -0.04 },
  },
  {
    id: 'fx-stabilize',
    title: '환율 안정',
    detail: '원/달러 환율 변동성이 줄고 원화 가치가 안정되며 수입 비용 부담이 완화됐습니다.',
    principle: '환율이 안정되면 해외 비용이 큰 기업의 부담이 줄고, 외국인 투자 심리가 개선될 수 있습니다. 다만 미국 자산의 환산 이익 기대는 약해질 수 있습니다.',
    affectedAssets: ['항공·식품 비용 부담 완화', '국내 지수 안정', '미국 ETF 환산가치 부담', '신흥국 채권 안정'],
    discussionPrompt: '환율 안정이 수출 기업과 수입 비용 기업에 서로 다르게 작용하는 이유는 무엇일까요?',
    financialLinks: ['환율노출', '해외 비용', '수출비중', '달러 자산'],
    issueOptions: [
      {
        title: '외환시장 안정 조치 효과',
        detail: '외환시장 안정 조치와 달러 약세가 겹치며 환율 변동성이 줄었습니다.',
        failureTitle: '환율 안정 효과 제한',
        failureDetail: '미국 금리 전망이 다시 강해지며 환율 안정 기대가 약해졌습니다.',
      },
      {
        title: '원화 강세 전환',
        detail: '외국인 자금 유입과 무역수지 개선으로 원화가 안정되는 흐름을 보였습니다.',
        failureTitle: '원화 강세 흐름 둔화',
        failureDetail: '달러 수요가 다시 늘며 원화 안정세가 오래 이어지지 못했습니다.',
      },
    ],
    impact: { air: 0.1, oceanair: 0.11, food: 0.05, purefood: 0.05, kospi: 0.02, argBond: 0.05, sp500: -0.04, core: -0.02, dogemars: -0.02, usdKrw: -0.04, goldFut: -0.02 },
  },
  {
    id: 'fx-volatility',
    title: '환율 불안 확대',
    detail: '원/달러 환율이 크게 출렁이며 수출입 기업과 해외 자산의 손익 전망이 불안정해졌습니다.',
    principle: '환율 변동성이 커지면 수출 기업에는 기회가 될 수 있지만, 해외 비용과 달러 부채가 큰 기업에는 부담이 됩니다.',
    affectedAssets: ['항공·식품 비용 부담', '미국 ETF 환산가치 변동', '신흥국 채권 부담', '수출주 차별화'],
    discussionPrompt: '환율이 오른다는 사실보다 변동성이 커지는 것이 기업에 더 부담이 될 수 있는 이유는 무엇일까요?',
    financialLinks: ['환율노출', '달러 부채', '수출비중', '해외 비용'],
    issueOptions: [
      {
        title: '달러 수요 급증',
        detail: '글로벌 불확실성으로 달러 수요가 늘며 환율 변동성이 커졌습니다.',
        failureTitle: '달러 수요 급증세 진정',
        failureDetail: '외환 유동성 공급과 위험 심리 개선으로 환율 불안이 완화됐습니다.',
      },
      {
        title: '외국인 자금 유출 우려',
        detail: '외국인 투자자금 유출 가능성이 제기되며 국내 금융시장 변동성이 커졌습니다.',
        failureTitle: '외국인 자금 유입 전환',
        failureDetail: '국내 기업 실적 기대가 유지되며 자금 유출 우려가 약해졌습니다.',
      },
    ],
    impact: { air: -0.1, oceanair: -0.12, food: -0.05, purefood: -0.04, kospi: -0.05, argBond: -0.07, sp500: 0.05, core: 0.03, dogemars: 0.03, neo: 0.03, usdKrw: 0.04, goldFut: 0.05 },
  },
  {
    id: 'property-ease',
    title: '부동산 규제 완화',
    detail: '대출 규제와 세금 부담이 일부 완화되며 부동산 투자 심리가 회복됐습니다.',
    principle: '규제가 완화되면 부동산을 사기 쉬워지고 관련 산업의 기대 수익도 함께 높아질 수 있습니다.',
    affectedAssets: ['부동산 상승 압력', '건설/인프라 상승 압력', '은행 대출 기대 상승', '국내 지수 일부 상승'],
    discussionPrompt: '부동산 규제 완화가 건설회사와 은행에도 영향을 주는 이유는 무엇일까요?',
    issueOptions: [
      {
        title: '정부, 부동산 대출 규제 완화 검토',
        detail: '주택 거래 회복을 위해 대출 규제를 일부 완화하는 방안이 논의되고 있습니다.',
        failureTitle: '대출 규제 완화 보류',
        failureDetail: '가계부채 우려가 커지며 정부가 규제 완화 결정을 미뤘습니다.',
      },
      {
        title: '재건축 규제 완화 기대감 확산',
        detail: '주요 도심 지역의 재건축 규제 완화 가능성이 제기되며 부동산 심리가 살아났습니다.',
        failureTitle: '재건축 완화안 국회 논의 지연',
        failureDetail: '정책 처리 일정이 늦어지며 기대감이 실제 가격에는 반영되지 못했습니다.',
      },
    ],
    impact: { realty: 0.12, infra: 0.05, metroinfra: 0.08, bank: 0.03, riverbank: 0.03, kospi: 0.02 },
  },
  {
    id: 'property-tighten',
    title: '부동산 규제 강화',
    detail: '가계부채와 집값 불안을 잡기 위해 대출 규제와 세금 부담을 다시 높이는 방안이 부각됐습니다.',
    principle: '부동산을 사기 어려워지면 거래와 개발 기대가 약해지고, 건설사와 은행의 관련 수익 기대도 함께 줄 수 있습니다.',
    affectedAssets: ['부동산 하락 압력', '건설/인프라 부담 가능성', '은행 대출 성장 둔화', '국내 지수 일부 부담'],
    discussionPrompt: '부동산 규제 강화가 집값뿐 아니라 건설회사와 은행에도 영향을 줄 수 있는 이유는 무엇일까요?',
    issueOptions: [
      {
        title: '정부, 주택담보대출 규제 강화 검토',
        detail: '가계부채 관리 차원에서 대출 한도와 심사 기준을 강화하는 방안이 논의되고 있습니다.',
        failureTitle: '대출 규제 강화안 보류',
        failureDetail: '경기 둔화 우려가 커지며 대출 규제 강화 결정이 미뤄졌습니다.',
      },
      {
        title: '부동산 세제 강화 논의',
        detail: '투기 수요를 억제하기 위한 보유세·거래세 강화 논의가 부동산 심리를 위축시켰습니다.',
        failureTitle: '세제 강화안 후퇴',
        failureDetail: '정책 부담 우려로 세제 강화안이 축소되며 시장 충격이 줄었습니다.',
      },
    ],
    impact: { realty: -0.13, infra: -0.06, metroinfra: -0.08, bank: -0.04, riverbank: -0.04, kospi: -0.03 },
  },
  {
    id: 'us-rally',
    title: '미국 증시 강세',
    detail: '빅테크 실적 호조로 미국 대표지수가 상승했습니다.',
    principle: '미국 대형 기업의 실적이 좋아지면 글로벌 투자 심리가 개선되고 미국 지수 ETF가 직접 영향을 받습니다.',
    affectedAssets: ['S&P 500 ETF 상승 압력', '반도체 상승 압력', '한국 지수 일부 상승'],
    discussionPrompt: '미국 증시 뉴스가 한국 투자자에게도 중요한 이유는 무엇일까요?',
    issueOptions: [
      {
        title: '미국 빅테크 기업 실적 발표',
        detail: '미국 대형 기술 기업들이 예상보다 좋은 실적을 발표했습니다.',
        failureTitle: '빅테크 실적 기대 이하로 판명',
        failureDetail: '세부 실적에서 비용 증가가 확인되며 미국 증시 강세 기대가 꺾였습니다.',
      },
      {
        title: 'S&P 500 사상 최고치 근접',
        detail: '미국 대표지수가 대형 기술주 강세에 힘입어 사상 최고치에 가까워졌습니다.',
        failureTitle: '미국 증시 상승세 차익실현에 둔화',
        failureDetail: '단기 급등 부담으로 매물이 나오며 지수 강세가 이어지지 못했습니다.',
      },
      {
        title: 'AI 투자 확대 소식',
        detail: '미국 기업들의 AI 데이터센터 투자가 확대되며 기술주 기대감이 커졌습니다.',
        failureTitle: 'AI 투자 비용 부담 부각',
        failureDetail: '투자 확대보다 비용 부담이 더 크게 해석되며 시장 영향은 제한됐습니다.',
      },
    ],
    impact: { sp500: 0.1, core: 0.04, dogemars: 0.09, enter: 0.04, kospi: 0.02 },
  },
  {
    id: 'korea-export',
    title: '한국 수출 호조',
    detail: '반도체와 자동차 수출 증가로 국내 대표지수가 상승했습니다.',
    principle: '수출이 늘면 기업 매출과 이익 기대가 커지고, 국내 대표지수에도 긍정적으로 작용할 수 있습니다.',
    affectedAssets: ['KOSPI ETF 상승 압력', '국내 제조업 상승 압력', '전기차·배터리 상승 압력', '은행주 일부 상승'],
    discussionPrompt: '수출이 늘면 왜 주식시장 전체 분위기가 좋아질 수 있을까요?',
    issueOptions: [
      {
        title: '반도체 수출 두 자릿수 증가',
        detail: '반도체 수출이 크게 늘며 국내 기업 실적 회복 기대가 커졌습니다.',
        failureTitle: '반도체 수출 증가 일시적 요인으로 확인',
        failureDetail: '일부 대형 주문 영향이 컸다는 분석이 나오며 시장 반응은 제한됐습니다.',
      },
      {
        title: '자동차·배터리 수출 호조',
        detail: '자동차와 배터리 수출이 늘며 국내 제조업 전반의 기대감이 높아졌습니다.',
        failureTitle: '수출 호조에도 환율 부담 확대',
        failureDetail: '환율과 물류비 부담이 커지며 수출 증가의 긍정 효과가 약해졌습니다.',
      },
    ],
    impact: { kospi: 0.09, neo: 0.05, eco: 0.02, bank: 0.02, riverbank: 0.02 },
  },
  {
    id: 'rare',
    title: '희토류 수출 통제',
    detail: '주요 생산국이 희토류 수출 제한을 발표했습니다.',
    principle: '핵심 원재료 공급이 줄면 생산 비용이 오르고, 관련 제조업의 이익 기대가 낮아질 수 있습니다.',
    affectedAssets: ['반도체 하락 압력', '전기차 하락 압력', '재생에너지 하락 압력', '국내 지수 부담'],
    discussionPrompt: '같은 뉴스가 어떤 기업에는 악재이고 어떤 기업에는 호재가 되는 이유는 무엇일까요?',
    issueOptions: [
      {
        title: '희토류 공급 차질 우려',
        detail: '주요 생산국의 수출 제한 가능성으로 핵심 원재료 공급 불안이 커졌습니다.',
        failureTitle: '희토류 공급 차질 우려 완화',
        failureDetail: '대체 공급 계약 소식이 나오며 원재료 부족 우려가 줄었습니다.',
      },
      {
        title: '전기차 핵심 소재 가격 급등',
        detail: '전기차와 반도체에 필요한 핵심 소재 가격이 급등했습니다.',
        failureTitle: '소재 가격 급등세 진정',
        failureDetail: '재고 물량이 충분하다는 발표가 나오며 가격 급등 우려가 완화됐습니다.',
      },
    ],
    impact: { core: -0.11, dogemars: -0.1, neo: -0.08, eco: -0.04, kospi: -0.03 },
  },
  {
    id: 'housing',
    title: '인프라 예산 확대',
    detail: '대규모 도로, 철도, 데이터센터 투자가 확정됐습니다.',
    principle: '정부 지출이 늘면 관련 기업의 수주 기대가 커지고 주변 부동산 가치에도 영향을 줄 수 있습니다.',
    affectedAssets: ['건설/인프라 상승 압력', '부동산 상승 압력', '재생에너지 설비 수요', '은행주 일부 상승'],
    discussionPrompt: '정부의 인프라 투자는 왜 민간 기업의 주가에도 영향을 줄까요?',
    issueOptions: [
      {
        title: '국가 인프라 예산 확대 발표',
        detail: '정부가 철도, 도로, 데이터센터 등 대규모 인프라 투자 계획을 발표했습니다.',
        failureTitle: '인프라 예산안 처리 지연',
        failureDetail: '예산안 심사가 늦어지며 관련 기업의 수주 기대가 바로 반영되지 못했습니다.',
      },
      {
        title: '신도시 교통망 투자 확대',
        detail: '신도시와 주요 산업단지를 연결하는 교통망 투자 계획이 공개됐습니다.',
        failureTitle: '교통망 투자 계획 축소',
        failureDetail: '재정 부담 우려로 사업 규모가 조정되며 기대감이 약해졌습니다.',
      },
    ],
    impact: { infra: 0.16, metroinfra: 0.18, realty: 0.06, bank: 0.03, riverbank: 0.02, eco: 0.02 },
  },
  {
    id: 'green-subsidy',
    title: '친환경 보조금 확대',
    detail: '정부와 주요국이 재생에너지와 전기차 전환 지원을 늘릴 수 있다는 기대가 커졌습니다.',
    principle: '친환경 지원이 늘면 관련 설비와 소재 수요 기대가 높아지고, 화석연료 의존 산업에는 상대적인 부담이 생길 수 있습니다.',
    affectedAssets: ['재생에너지 상승 압력', '전기차 상승 압력', '원유 관련주 부담 가능성', '국내 지수 일부 상승'],
    discussionPrompt: '정책 지원만으로도 아직 실적이 나오지 않은 산업의 주가가 먼저 움직일 수 있는 이유는 무엇일까요?',
    issueOptions: [
      {
        title: '재생에너지 설비 보조금 확대 검토',
        detail: '태양광, 풍력, ESS 설비 지원 확대 가능성이 제기되며 친환경 관련주 기대가 커졌습니다.',
        failureTitle: '보조금 확대안 재검토',
        failureDetail: '재정 부담 우려가 커지며 친환경 지원 확대 논의가 속도를 내지 못했습니다.',
      },
      {
        title: '전기차 전환 세제 혜택 논의',
        detail: '전기차와 배터리 산업 지원을 위한 세제 혜택 확대 논의가 부각됐습니다.',
        failureTitle: '세제 혜택 확대 지연',
        failureDetail: '정책 협의가 길어지며 전기차 지원 기대가 시장에 크게 이어지지 못했습니다.',
      },
    ],
    impact: { eco: 0.14, neo: 0.06, kospi: 0.03, oil: -0.04, oilFut: -0.05 },
  },
  {
    id: 'us-regulation',
    title: '미국 기술 규제 강화',
    detail: '미국 정부가 대형 기술 기업에 대한 규제를 강화할 수 있다는 소식이 나왔습니다.',
    principle: '규제가 강해지면 해당 국가의 기업은 비용 부담과 성장 둔화 우려를 받을 수 있습니다.',
    affectedAssets: ['미국 기술주 하락 압력', 'S&P 500 ETF 하락 압력', '한국 일부 기업 반사이익 가능성'],
    discussionPrompt: '한 나라의 규제가 그 나라 기업 주가에 직접 영향을 주는 이유는 무엇일까요?',
    issueOptions: [
      {
        title: '미국, 대형 기술기업 반독점 조사 확대',
        detail: '미국 정부가 플랫폼과 반도체 기업의 시장 지배력 조사를 확대했습니다.',
        failureTitle: '미국 기술 규제 우려 완화',
        failureDetail: '조사 범위가 예상보다 제한적인 것으로 알려지며 시장 충격은 크지 않았습니다.',
      },
      {
        title: '미국 의회, AI 기업 규제 법안 논의',
        detail: 'AI와 데이터 산업에 대한 규제 법안이 논의되며 미국 기술주 투자심리가 약해졌습니다.',
        failureTitle: 'AI 규제 법안 처리 지연',
        failureDetail: '의회 논의가 길어지며 당장 기업 실적에 미치는 영향은 제한적이었습니다.',
      },
    ],
    impact: { core: -0.1, dogemars: -0.13, enter: -0.08, sp500: -0.05, kospi: 0.01 },
  },
  {
    id: 'drug-breakthrough',
    title: '신약 승인 기대',
    detail: '바이오 기업의 임상 결과와 신약 승인 가능성이 부각되며 헬스케어 업종 기대가 커졌습니다.',
    principle: '헬스케어 기업은 생산설비보다 임상 성공과 승인 여부가 미래 매출 기대를 크게 좌우할 수 있습니다.',
    affectedAssets: ['헬스케어·바이오 상승 압력', '성장주 심리 개선 가능성', '국내 지수 일부 상승'],
    discussionPrompt: '바이오 기업은 현재 매출보다 미래 승인 가능성이 더 크게 가격에 반영될 수 있는 이유가 무엇일까요?',
    issueOptions: [
      {
        title: '신약 3상 결과 기대 확대',
        detail: '주요 치료제의 임상 3상 결과 발표를 앞두고 시장 기대가 빠르게 커졌습니다.',
        failureTitle: '임상 기대감 과열 진정',
        failureDetail: '세부 일정과 결과 불확실성이 부각되며 기대감이 가격에 크게 반영되지 못했습니다.',
      },
      {
        title: '해외 보건당국 승인 심사 진전',
        detail: '핵심 신약 후보의 승인 심사가 진전되고 있다는 소식이 전해졌습니다.',
        failureTitle: '승인 심사 진전 확인 지연',
        failureDetail: '추가 자료 요청 가능성이 제기되며 승인 기대가 다소 약해졌습니다.',
      },
    ],
    impact: { medi: 0.16, bio: 0.18, kospi: 0.02, sp500: 0.01 },
  },
  {
    id: 'drug-setback',
    title: '임상 실패 우려',
    detail: '핵심 신약 후보의 임상 지연과 약가 규제 우려가 겹치며 헬스케어 업종 변동성이 커졌습니다.',
    principle: '바이오 기업은 임상 실패나 약가 부담이 생기면 미래 매출 기대가 빠르게 낮아질 수 있습니다.',
    affectedAssets: ['헬스케어·바이오 하락 압력', '성장주 변동성 확대 가능성', '국내 지수 일부 부담'],
    discussionPrompt: '바이오 기업은 왜 단일 임상 결과 하나로도 가격 변동 폭이 커질 수 있을까요?',
    issueOptions: [
      {
        title: '주요 임상 일정 지연',
        detail: '핵심 치료제의 임상 결과 발표가 늦어질 수 있다는 공시가 나오며 불안이 커졌습니다.',
        failureTitle: '임상 일정 지연 우려 완화',
        failureDetail: '회사 측이 일정 차질이 크지 않다고 설명하며 시장 충격이 줄었습니다.',
      },
      {
        title: '약가 인하 압박 부각',
        detail: '보건당국의 약가 통제 강화 가능성이 부각되며 헬스케어 수익성 우려가 커졌습니다.',
        failureTitle: '약가 인하 압박 완화',
        failureDetail: '정책 논의가 장기 과제로 밀리며 단기 부담은 제한됐습니다.',
      },
    ],
    impact: { medi: -0.16, bio: -0.2, kospi: -0.02, sp500: -0.01 },
  },
  {
    id: 'fx-spike',
    title: '원/달러 환율 급등',
    detail: '달러 강세로 원/달러 환율이 크게 오르며 수출입 기업의 손익 전망이 엇갈렸습니다.',
    principle: '환율이 오르면 수출 기업은 유리할 수 있지만, 해외 비용이 큰 기업은 부담을 받을 수 있습니다.',
    affectedAssets: ['한국 수출주 상승 압력', '항공주 하락 압력', '미국 ETF 환산가치 상승 압력'],
    discussionPrompt: '환율이 오르면 모든 한국 기업에 좋은 일일까요?',
    issueOptions: [
      {
        title: '달러 강세, 원/달러 환율 급등',
        detail: '달러 가치가 오르며 수출 기업과 해외 비용이 큰 기업의 전망이 엇갈렸습니다.',
        failureTitle: '환율 급등세 진정',
        failureDetail: '외환시장 안정 조치와 달러 약세 전환으로 환율 영향이 제한됐습니다.',
      },
      {
        title: '미국 금리 장기화 전망에 달러 강세',
        detail: '미국 금리가 오래 높게 유지될 수 있다는 전망이 나오며 달러가 강세를 보였습니다.',
        failureTitle: '미국 금리 전망 완화로 달러 약세',
        failureDetail: '후속 지표가 둔화되며 달러 강세 압력이 빠르게 줄었습니다.',
      },
    ],
    impact: { neo: 0.05, core: 0.04, dogemars: 0.05, air: -0.09, oceanair: -0.11, food: -0.04, purefood: -0.03, oil: -0.04, kospi: -0.02, sp500: 0.05, usdKrw: 0.07, goldFut: 0.04 },
  },
  {
    id: 'korea-us-chip-tension',
    title: '한미 반도체 갈등',
    detail: '반도체 보조금과 수출 규정을 둘러싼 한미 협의가 난항을 겪고 있습니다.',
    principle: '국가 간 산업 정책 갈등은 특정 업종의 비용과 매출 전망을 크게 바꿀 수 있습니다.',
    affectedAssets: ['미국 반도체 기업 하락 압력', '한국 지수 하락 압력', '공급망 불확실성 확대'],
    discussionPrompt: '같은 반도체 산업이라도 국가 정책에 따라 기업별 영향이 다른 이유는 무엇일까요?',
    issueOptions: [
      {
        title: '한미 반도체 보조금 협상 난항',
        detail: '보조금 조건과 기술 이전 규정을 둘러싼 협상이 길어지며 반도체 기업 불확실성이 커졌습니다.',
        failureTitle: '한미 반도체 협상 진전',
        failureDetail: '양국이 핵심 쟁점에 잠정 합의하며 반도체 갈등 우려가 완화됐습니다.',
      },
      {
        title: '미국, 첨단 반도체 수출 규정 강화 검토',
        detail: '미국이 첨단 반도체 수출 규정을 강화할 수 있다는 보도가 나왔습니다.',
        failureTitle: '수출 규정 강화 보도 부인',
        failureDetail: '미국 정부가 당장 추가 규제를 검토하지 않는다고 밝히며 시장 영향이 줄었습니다.',
      },
    ],
    impact: { core: -0.12, dogemars: -0.14, kospi: -0.05, neo: -0.04, sp500: -0.03 },
  },
  {
    id: 'oil-supply-shock',
    title: '산유국 감산',
    detail: '주요 산유국이 원유 생산량을 줄일 수 있다는 소식이 나오며 에너지 가격 불확실성이 커졌습니다.',
    principle: '원유 공급이 줄어들면 에너지 가격 기대가 움직이고, 유류비 부담이 큰 산업의 변동 가능성이 커집니다.',
    affectedAssets: ['원유 가격지수 변동성 확대', '정유/원자재 변동성 확대', '항공주 부담 가능성', '물가 압력 가능성'],
    discussionPrompt: '원유 가격 이슈가 항공, 식품, 채권까지 연결될 수 있는 이유는 무엇일까요?',
    financialLinks: ['원유 가격지수', '유류비', '원자재 의존도', '물가'],
    issueOptions: [
      {
        title: 'OPEC+ 감산 연장 논의',
        detail: '주요 산유국들이 원유 생산량 감축을 더 오래 유지할 가능성이 제기됐습니다.',
        failureTitle: '감산 연장 합의 불발',
        failureDetail: '산유국 간 이해관계가 엇갈리며 감산 연장 가능성이 낮아졌습니다.',
      },
      {
        title: '중동 해상 운송 차질 우려',
        detail: '중동 지역 해상 운송 불안으로 원유 공급 일정이 흔들릴 수 있다는 보도가 나왔습니다.',
        failureTitle: '해상 운송 차질 우려 완화',
        failureDetail: '주요 항로가 정상 운항 중이라는 확인이 나오며 시장 영향이 줄었습니다.',
      },
      {
        title: '원유 재고 예상보다 큰 폭 감소',
        detail: '글로벌 원유 재고가 예상보다 빠르게 줄었다는 통계가 발표됐습니다.',
        failureTitle: '원유 재고 감소폭 재해석',
        failureDetail: '일시적 통계 요인이 컸다는 분석이 나오며 공급 부족 우려가 약해졌습니다.',
      },
    ],
    impact: { oilFut: 0.18, oil: 0.1, air: -0.12, oceanair: -0.15, food: -0.04, purefood: -0.03, grainFut: 0.03, usBond: 0.02 },
  },
  {
    id: 'oil-supply-relief',
    title: '원유 공급 안정',
    detail: '산유국 증산과 재고 증가 기대가 겹치며 원유 가격 부담이 완화될 수 있다는 전망이 나왔습니다.',
    principle: '원유 공급이 안정되면 에너지 가격 부담이 줄고, 유류비 비중이 큰 산업은 비용 완화 기대를 받을 수 있습니다.',
    affectedAssets: ['원유 가격지수 하락 압력', '정유/원자재 조정 가능성', '항공주 비용 부담 완화', '식품 원가 부담 완화'],
    discussionPrompt: '유가가 안정되면 왜 항공과 식품처럼 비용 민감 업종이 상대적으로 좋아질 수 있을까요?',
    financialLinks: ['원유 가격지수', '유류비', '원자재 의존도', '물가'],
    issueOptions: [
      {
        title: '산유국 증산 가능성 부각',
        detail: '주요 산유국이 생산량을 늘릴 수 있다는 보도가 나오며 유가 안정 기대가 커졌습니다.',
        failureTitle: '증산 기대 약화',
        failureDetail: '산유국이 실제 증산에는 신중한 태도를 보이며 공급 안정 기대가 줄었습니다.',
      },
      {
        title: '원유 재고 예상보다 큰 폭 증가',
        detail: '글로벌 원유 재고가 예상보다 빠르게 늘었다는 통계가 발표됐습니다.',
        failureTitle: '원유 재고 증가 일시적 해석',
        failureDetail: '단기 통계 왜곡이라는 분석이 나오며 유가 안정 기대가 약해졌습니다.',
      },
      {
        title: '해상 운송 정상화 확인',
        detail: '주요 항로 운송 차질 우려가 완화되며 원유 공급 불안이 줄었습니다.',
        failureTitle: '운송 정상화 기대 후퇴',
        failureDetail: '일부 항로 불안이 다시 부각되며 공급 안정 기대가 이어지지 못했습니다.',
      },
    ],
    impact: { oilFut: -0.18, oil: -0.1, air: 0.12, oceanair: 0.15, food: 0.04, purefood: 0.04, usBond: -0.02, grainFut: -0.03 },
  },
  {
    id: 'grain-shock',
    title: '곡물 공급 충격',
    detail: '주요 곡물 생산 지역의 작황과 수출 정책이 흔들리며 식량 원자재 불확실성이 커졌습니다.',
    principle: '곡물 가격 기대가 움직이면 식품 원가, 소비자물가, 일부 국가의 재정과 통화가치까지 영향을 받을 수 있습니다.',
    affectedAssets: ['곡물 가격지수 변동성 확대', '식품 기업 원가 부담 가능성', '물가 압력 가능성', '신흥국 채권 변동성 확대'],
    discussionPrompt: '식량 가격 변화가 왜 한 기업의 문제가 아니라 경제 전체 이슈가 될 수 있을까요?',
    financialLinks: ['곡물 가격지수', '식품 원가', '원자재 의존도', '물가'],
    issueOptions: [
      {
        title: '주요 곡창지대 가뭄 확산',
        detail: '곡물 생산 지역의 가뭄이 길어지며 수확량 감소 우려가 커졌습니다.',
        failureTitle: '가뭄 피해 예상보다 제한적',
        failureDetail: '비 예보와 관개 시설 효과가 확인되며 곡물 공급 우려가 완화됐습니다.',
      },
      {
        title: '곡물 수출국 수출 제한 검토',
        detail: '식량 안보를 이유로 주요 수출국이 곡물 수출 제한을 검토한다는 소식이 나왔습니다.',
        failureTitle: '곡물 수출 제한 보류',
        failureDetail: '국제 협의 이후 수출 제한 논의가 보류되며 시장 영향이 줄었습니다.',
      },
      {
        title: '비료 가격 급등',
        detail: '천연가스와 운송비 부담으로 비료 가격이 올라 농산물 생산비가 커질 수 있다는 분석이 나왔습니다.',
        failureTitle: '비료 공급 계약 안정',
        failureDetail: '장기 공급 계약과 재고가 확인되며 비료 가격 충격이 제한됐습니다.',
      },
    ],
    impact: { grainFut: 0.2, food: -0.11, purefood: -0.08, argBond: 0.04, usBond: 0.02, kospi: -0.02 },
  },
  {
    id: 'grain-relief',
    title: '곡물 공급 안정',
    detail: '풍작 기대와 수출 제한 완화 가능성이 겹치며 식량 원자재 가격 부담이 낮아질 수 있다는 전망이 나왔습니다.',
    principle: '곡물 공급이 안정되면 식품 기업의 원가 부담이 줄고, 물가 압력도 일부 완화될 수 있습니다.',
    affectedAssets: ['곡물 가격지수 하락 압력', '식품 기업 원가 완화 가능성', '물가 부담 완화 가능성', '고위험 수출국 채권 변수 점검'],
    discussionPrompt: '곡물 가격이 내려가면 식품 기업과 물가, 금리 기대에 어떤 변화가 생길 수 있을까요?',
    financialLinks: ['곡물 가격지수', '식품 원가', '원자재 의존도', '물가'],
    issueOptions: [
      {
        title: '주요 곡창지대 풍작 전망',
        detail: '기상 여건이 개선되며 주요 곡물 생산량이 늘어날 것이라는 전망이 확산됐습니다.',
        failureTitle: '풍작 전망 과도 평가',
        failureDetail: '병해충과 지역별 기상 차이로 실제 수확량 증가 기대가 약해졌습니다.',
      },
      {
        title: '곡물 수출 제한 완화 기대',
        detail: '주요 수출국이 식량 안보 우려 완화에 따라 수출 제한을 완화할 수 있다는 보도가 나왔습니다.',
        failureTitle: '수출 제한 완화 지연',
        failureDetail: '국내 물가 우려가 남아 수출 제한 완화 논의가 미뤄졌습니다.',
      },
      {
        title: '비료 가격 안정세 확인',
        detail: '에너지 가격 안정과 공급 계약 확대로 비료 가격이 진정되고 있다는 분석이 나왔습니다.',
        failureTitle: '비료 가격 안정세 제한적',
        failureDetail: '물류비 부담이 남아 있어 생산비 완화 기대가 크게 이어지지 못했습니다.',
      },
    ],
    impact: { grainFut: -0.18, food: 0.11, purefood: 0.09, usBond: 0.03, kospi: 0.02, argBond: -0.03 },
  },
  {
    id: 'us-yield-spike',
    title: '미국 국채금리 급등',
    detail: '미국 물가와 재정 우려로 장기 국채금리가 급등하며 글로벌 자산 가격의 할인율 부담이 커졌습니다.',
    principle: '금리가 오르면 채권 가격은 부담을 받고, 미래 이익 기대가 큰 성장자산의 현재 가치도 흔들릴 수 있습니다.',
    affectedAssets: ['미국 국채 가격 변동성 확대', '성장주 부담 가능성', '고위험 채권 부담 가능성', '은행주 변동성 확대'],
    discussionPrompt: '국채가 안전자산인데도 금리가 급등하면 가격이 흔들리는 이유는 무엇일까요?',
    financialLinks: ['금리 민감도', '부채비율', '할인율', '안전자산'],
    issueOptions: [
      {
        title: '미국 인플레이션 예상 상회',
        detail: '미국 물가 지표가 예상보다 높게 나오며 장기 금리 상승 압력이 커졌습니다.',
        failureTitle: '미국 물가 충격 일시적 평가',
        failureDetail: '세부 지표에서 일시 요인이 확인되며 금리 급등 우려가 완화됐습니다.',
      },
      {
        title: '미국 재정적자 우려 확대',
        detail: '미국 정부의 재정 부담이 커질 수 있다는 전망이 국채시장 불안을 키웠습니다.',
        failureTitle: '재정 우려 완화 발언',
        failureDetail: '정책 당국의 재정 안정화 계획 발표로 국채시장 불안이 줄었습니다.',
      },
      {
        title: '연준 긴축 장기화 전망',
        detail: '미국 기준금리가 더 오래 높게 유지될 수 있다는 전망이 확산됐습니다.',
        failureTitle: '연준 완화 가능성 재부각',
        failureDetail: '경기 둔화 신호가 나오며 긴축 장기화 전망이 약해졌습니다.',
      },
    ],
    impact: { usBond: -0.12, sp500: -0.06, core: -0.07, dogemars: -0.11, enter: -0.05, argBond: -0.08, bank: 0.04, riverbank: 0.03 },
  },
  {
    id: 'us-yield-cooldown',
    title: '미국 국채시장 안정',
    detail: '미국 물가 둔화와 재정 우려 완화가 겹치며 장기 국채금리가 안정되고 채권 가격 부담이 줄었습니다.',
    principle: '장기 금리가 내려가면 채권 가격은 오를 수 있고, 미래 이익 기대가 큰 성장자산의 할인율 부담도 완화될 수 있습니다.',
    affectedAssets: ['미국 국채 가격 상승 압력', '성장주 부담 완화 가능성', '고위험 채권 안정 가능성', '은행주 금리 기대 조정'],
    discussionPrompt: '장기 금리가 안정되면 왜 채권과 성장주가 함께 안도할 수 있을까요?',
    financialLinks: ['금리 민감도', '부채비율', '할인율', '안전자산'],
    issueOptions: [
      {
        title: '미국 물가 지표 안정',
        detail: '미국 물가 상승세가 예상보다 빠르게 둔화되며 장기 금리 부담이 줄었습니다.',
        failureTitle: '물가 둔화 신호 재해석',
        failureDetail: '세부 지표에서 끈질긴 물가 압력이 확인되며 채권시장 안도감이 약해졌습니다.',
      },
      {
        title: '미국 재정 안정화 방안 발표',
        detail: '재정 적자 관리 방안이 제시되며 국채시장 불안이 완화됐습니다.',
        failureTitle: '재정 안정화 신뢰 부족',
        failureDetail: '시장에서는 정책 실효성에 의문을 제기하며 장기 금리 안정이 이어지지 못했습니다.',
      },
      {
        title: '연준 완화 가능성 재부각',
        detail: '경기 둔화 신호가 나오며 연준이 긴축을 오래 끌지 않을 것이라는 기대가 커졌습니다.',
        failureTitle: '연준 완화 기대 후퇴',
        failureDetail: '연준 인사들의 매파적 발언으로 채권시장 안도감이 줄었습니다.',
      },
    ],
    impact: { usBond: 0.14, sp500: 0.06, core: 0.07, dogemars: 0.1, enter: 0.04, argBond: 0.06, bank: -0.03, riverbank: -0.03 },
  },
  {
    id: 'em-credit-stress',
    title: '신흥국 신용위험 확대',
    detail: '저신용 국가의 채무 상환 능력에 대한 의심이 커지며 고위험 채권과 위험자산 변동성이 확대됐습니다.',
    principle: '국가 신용위험이 커지면 높은 이자를 기대한 투자도 손실 위험이 커지고, 자금은 안전자산으로 이동할 수 있습니다.',
    affectedAssets: ['고위험 신흥국 채권 변동성 확대', '미국 국채 선호 가능성', '위험자산 회피 가능성', '은행 신용위험 점검'],
    discussionPrompt: '높은 이자를 주는 채권이 오히려 위험할 수 있는 이유는 무엇일까요?',
    financialLinks: ['신용위험', '통화가치', '국가 부채', '안전자산 선호'],
    issueOptions: [
      {
        title: '아르헨티나 IMF 협상 지연',
        detail: '채무 조정과 지원 조건을 둘러싼 협상이 늦어지며 상환 불확실성이 커졌습니다.',
        failureTitle: 'IMF 협상 진전',
        failureDetail: '핵심 조건에 대한 합의가 알려지며 신용위험 우려가 줄었습니다.',
      },
      {
        title: '신흥국 통화가치 급락',
        detail: '달러 강세와 자금 유출 우려로 일부 신흥국 통화가 빠르게 약세를 보였습니다.',
        failureTitle: '신흥국 통화 안정 조치',
        failureDetail: '외환시장 안정 조치와 자금 유입으로 통화 급락 우려가 진정됐습니다.',
      },
      {
        title: '국가 신용등급 하향 경고',
        detail: '국제 신용평가사가 일부 신흥국의 신용등급 하향 가능성을 경고했습니다.',
        failureTitle: '신용등급 유지 확인',
        failureDetail: '신용평가사가 단기 등급 조정 가능성을 낮게 평가하며 시장 충격이 제한됐습니다.',
      },
    ],
    impact: { argBond: -0.22, usBond: 0.08, sp500: -0.03, kospi: -0.04, bank: -0.03, riverbank: -0.03 },
  },
  {
    id: 'em-credit-relief',
    title: '신흥국 신용안정 기대',
    detail: 'IMF 협상 진전과 재정 안정 신호가 겹치며 고위험 국가 채권에 대한 불안이 다소 완화됐습니다.',
    principle: '신용위험이 완화되면 높은 이자를 받는 대신 감수해야 했던 손실 우려가 줄고, 위험자산 선호도 일부 회복될 수 있습니다.',
    affectedAssets: ['고위험 신흥국 채권 반등 가능성', '미국 국채 선호 완화 가능성', '위험자산 심리 회복 가능성'],
    discussionPrompt: '고위험 채권도 정책 신뢰가 회복되면 왜 가격이 반등할 수 있을까요?',
    financialLinks: ['신용위험', '통화가치', '국가 부채', '안전자산 선호'],
    issueOptions: [
      {
        title: '아르헨티나 IMF 협상 진전',
        detail: '채무 조정과 지원 조건에 대한 합의 가능성이 높아지며 시장 불안이 완화됐습니다.',
        failureTitle: 'IMF 협상 진전 보도 부인',
        failureDetail: '핵심 조건 이견이 남아 있다는 보도가 나오며 신용안정 기대가 약해졌습니다.',
      },
      {
        title: '신흥국 통화 안정 조치 효과',
        detail: '외환시장 안정 조치와 자금 유입으로 일부 신흥국 통화가치 급락 우려가 진정됐습니다.',
        failureTitle: '통화 안정 조치 효과 제한',
        failureDetail: '달러 강세 압력이 이어지며 통화 안정 기대가 충분히 이어지지 못했습니다.',
      },
      {
        title: '국가 신용등급 전망 상향',
        detail: '국제 신용평가사가 재정 개선 가능성을 반영해 일부 신흥국의 전망을 높였습니다.',
        failureTitle: '신용등급 전망 상향 보류',
        failureDetail: '정치 불확실성이 남아 있어 등급 전망 조정이 보류됐습니다.',
      },
    ],
    impact: { argBond: 0.2, usBond: -0.05, sp500: 0.03, kospi: 0.04, bank: 0.03, riverbank: 0.03 },
  },
  {
    id: 'war-risk',
    title: '지정학적 긴장 확대',
    detail: '주요 지역의 군사적 긴장이 높아지며 원자재, 항공, 안전자산 변동성이 커졌습니다.',
    principle: '전쟁 위험은 공급망과 물류를 흔들고, 투자자는 위험자산을 줄이고 안전자산을 찾을 수 있습니다.',
    affectedAssets: ['원유 가격지수 변동성 확대', '항공주 부담 가능성', '미국 국채 선호 가능성', '글로벌 ETF 부담 가능성'],
    discussionPrompt: '전쟁 위험이 기업 실적과 투자 심리에 동시에 영향을 주는 이유는 무엇일까요?',
    financialLinks: ['안전자산 선호', '물류비', '유류비', '공급망'],
    issueOptions: [
      {
        title: '중동 지역 군사 긴장 고조',
        detail: '주요 산유 지역의 군사적 긴장이 높아지며 원유 공급과 해상 운송 우려가 커졌습니다.',
        failureTitle: '중동 긴장 완화 합의',
        failureDetail: '외교 협의가 진전되며 군사 충돌 우려가 낮아졌습니다.',
      },
      {
        title: '해상 운송로 봉쇄 우려',
        detail: '주요 해상 운송로가 불안해질 수 있다는 보도가 나오며 물류비 상승 우려가 확대됐습니다.',
        failureTitle: '운송로 정상 운항 확인',
        failureDetail: '국제 감시단이 주요 운송로가 정상 운영 중이라고 확인했습니다.',
      },
      {
        title: '방산·에너지 안보 이슈 부각',
        detail: '각국이 에너지 안보와 전략 물자 확보를 강조하며 시장 불확실성이 커졌습니다.',
        failureTitle: '안보 이슈 시장 영향 제한',
        failureDetail: '구체적인 충돌이나 공급 차질이 확인되지 않아 시장 영향은 제한됐습니다.',
      },
    ],
    impact: { oilFut: 0.18, oil: 0.12, air: -0.15, oceanair: -0.17, usBond: 0.08, sp500: -0.06, dogemars: -0.05, kospi: -0.05, grainFut: 0.06 },
  },
  {
    id: 'peace-progress',
    title: '지정학적 긴장 완화',
    detail: '휴전 협상과 운송 정상화 기대가 겹치며 전쟁 관련 불안이 다소 누그러졌습니다.',
    principle: '전쟁 위험이 줄면 공급망과 물류비 부담이 완화되고, 위험자산 투자심리도 회복될 수 있습니다.',
    affectedAssets: ['항공주 부담 완화 가능성', '원유 가격지수 안정 가능성', '미국 국채 선호 완화 가능성', '글로벌 ETF 심리 회복'],
    discussionPrompt: '전쟁 위험이 줄어들면 왜 항공, ETF, 원자재 가격이 함께 반응할 수 있을까요?',
    financialLinks: ['안전자산 선호', '물류비', '유류비', '공급망'],
    issueOptions: [
      {
        title: '휴전 협상 진전 보도',
        detail: '분쟁 지역에서 휴전 협상이 진전되고 있다는 보도가 나오며 군사 충돌 우려가 낮아졌습니다.',
        failureTitle: '휴전 협상 진전 보도 후퇴',
        failureDetail: '핵심 쟁점에서 합의가 이뤄지지 않으며 긴장 완화 기대가 약해졌습니다.',
      },
      {
        title: '주요 해상 운송로 정상화 기대',
        detail: '국제 감시와 호위 강화로 해상 운송 차질 우려가 줄었습니다.',
        failureTitle: '운송로 정상화 기대 제한',
        failureDetail: '국지적 충돌 우려가 남아 있어 운송 정상화 기대가 충분히 이어지지 못했습니다.',
      },
      {
        title: '에너지 안보 협력 발표',
        detail: '각국이 전략 비축분 활용과 공급망 협력을 발표하며 시장 불안이 완화됐습니다.',
        failureTitle: '에너지 안보 협력 실효성 논란',
        failureDetail: '실제 공급 차질 우려가 남아 있어 시장 안도감이 제한됐습니다.',
      },
    ],
    impact: { oilFut: -0.15, oil: -0.08, air: 0.14, oceanair: 0.16, usBond: -0.06, sp500: 0.06, dogemars: 0.05, kospi: 0.05, grainFut: -0.05 },
  },
  {
    id: 'election-risk',
    title: '정치 불확실성 확대',
    detail: '선거와 정책 갈등으로 규제, 세금, 재정 지출 방향이 불확실해졌습니다.',
    principle: '정치 불확실성은 기업의 투자 계획과 국가 신용위험, 환율 흐름에 영향을 줄 수 있습니다.',
    affectedAssets: ['국내 지수 변동성 확대', '은행·건설 정책 민감도 확대', '신흥국 채권 부담 가능성'],
    discussionPrompt: '정치 뉴스가 기업의 실제 매출이 바뀌기 전에도 가격에 반영되는 이유는 무엇일까요?',
    financialLinks: ['정책 민감도', '규제 위험', '국가 부채', '환율'],
    issueOptions: [
      {
        title: '주요 선거 결과 불확실성 확대',
        detail: '경제 정책 방향이 크게 달라질 수 있다는 전망이 나오며 투자자들이 관망세를 보였습니다.',
        failureTitle: '정책 연속성 확인',
        failureDetail: '주요 후보들이 핵심 경제정책의 연속성을 강조하며 불확실성이 줄었습니다.',
      },
      {
        title: '기업 규제 강화 법안 논의',
        detail: '대기업과 플랫폼에 대한 규제 강화 법안이 논의되며 일부 성장 산업 부담이 커졌습니다.',
        failureTitle: '규제 법안 처리 지연',
        failureDetail: '정치권 협의가 늦어지며 단기 시장 영향은 제한됐습니다.',
      },
      {
        title: '재정 지출 확대 논쟁',
        detail: '대규모 재정 지출 가능성이 제기되며 금리와 국가부채 우려가 함께 커졌습니다.',
        failureTitle: '재정 지출안 축소',
        failureDetail: '재정 건전성 우려로 지출안 규모가 조정됐습니다.',
      },
    ],
    impact: { kospi: -0.08, bank: -0.06, riverbank: -0.05, infra: -0.06, metroinfra: -0.08, realty: -0.04, argBond: -0.08, usBond: 0.04 },
  },
  {
    id: 'policy-stability',
    title: '정책 불확실성 완화',
    detail: '선거 이후 정책 방향이 비교적 명확해지고 재정·규제 계획이 정리되며 시장 불안이 줄었습니다.',
    principle: '정책 방향이 분명해지면 기업은 투자 계획을 세우기 쉬워지고, 정책 민감 업종의 할인 요인도 줄 수 있습니다.',
    affectedAssets: ['국내 지수 심리 회복', '은행·건설 정책 민감도 완화', '부동산 심리 안정 가능성', '신흥국 채권 불안 완화 가능성'],
    discussionPrompt: '정치 불확실성이 줄어들면 실제 실적이 바로 바뀌지 않아도 왜 가격이 움직일 수 있을까요?',
    financialLinks: ['정책 민감도', '규제 위험', '국가 부채', '환율'],
    issueOptions: [
      {
        title: '선거 이후 정책 연속성 확인',
        detail: '핵심 경제정책의 큰 방향이 유지될 것이라는 신호가 나오며 투자자들의 불안이 줄었습니다.',
        failureTitle: '정책 연속성 신호 혼선',
        failureDetail: '구체적 실행 계획이 부족하다는 평가로 시장 안도감이 오래가지 못했습니다.',
      },
      {
        title: '기업 규제안 조정 발표',
        detail: '시장과의 협의를 거쳐 기업 규제안이 완화 조정되며 성장 산업 부담 우려가 줄었습니다.',
        failureTitle: '규제안 조정 효과 제한',
        failureDetail: '정치권 이견이 남아 있어 규제 부담 완화 기대가 충분히 반영되지 못했습니다.',
      },
      {
        title: '재정 계획 명확화',
        detail: '정부가 지출 우선순위와 재정 관리 계획을 함께 제시하며 시장 신뢰가 회복됐습니다.',
        failureTitle: '재정 계획 신뢰도 부족',
        failureDetail: '실행 방안이 불분명하다는 평가로 시장 반응이 제한됐습니다.',
      },
    ],
    impact: { kospi: 0.08, bank: 0.05, riverbank: 0.05, infra: 0.06, metroinfra: 0.08, realty: 0.05, argBond: 0.05, usBond: -0.04 },
  },
  {
    id: 'argentina-reform',
    title: '아르헨티나 개혁안 충돌',
    detail: '아르헨티나의 재정 개혁과 통화 안정 정책을 둘러싼 정치 갈등이 커졌습니다.',
    principle: '저신용 국가 채권은 높은 이자 기대가 있지만, 정치·환율·재정 문제가 생기면 가격 변동 가능성이 매우 커집니다.',
    affectedAssets: ['아르헨티나 국채 변동성 확대', '신흥국 위험 회피', '미국 국채 선호 가능성'],
    discussionPrompt: '국가가 발행한 채권도 왜 주식처럼 위험해질 수 있을까요?',
    financialLinks: ['국가 신용등급', '통화가치', '재정적자', 'IMF 협상'],
    issueOptions: [
      {
        title: '아르헨티나 재정 개혁안 의회 부결',
        detail: '재정 지출을 줄이려던 개혁안이 의회에서 막히며 국가 신용위험 우려가 커졌습니다.',
        failureTitle: '개혁안 수정 통과',
        failureDetail: '수정안이 의회를 통과하며 재정 불안 우려가 일부 완화됐습니다.',
      },
      {
        title: '페소화 급락 우려 확대',
        detail: '통화가치 하락과 외환보유고 감소 우려가 커지며 채권 상환 능력에 의문이 제기됐습니다.',
        failureTitle: '외환시장 안정 조치 발표',
        failureDetail: '중앙은행의 안정 조치와 외화 유입 소식으로 통화 급락 우려가 줄었습니다.',
      },
      {
        title: '국가 신용등급 하향',
        detail: '신용평가사가 재정과 정치 불확실성을 이유로 국가 신용등급을 낮췄습니다.',
        failureTitle: '신용등급 전망 유지',
        failureDetail: '신용평가사가 등급을 유지하며 추가 하락 우려가 진정됐습니다.',
      },
    ],
    impact: { argBond: -0.24, usBond: 0.06, sp500: -0.03, kospi: -0.03, grainFut: 0.04 },
  },
  {
    id: 'emergency-stimulus',
    triggerOnly: true,
    title: '실업률 급등 → 긴급 경기부양 패키지 발동',
    detail: '실업률이 8%를 돌파하자 정부와 중앙은행이 동시 완화 정책을 가동했습니다.',
    principle: '경기 침체 신호가 짙어지면 정부는 재정지출을 늘리고 중앙은행은 금리를 낮춥니다.',
    affectedAssets: ['위험자산 단기 반등', '건설/인프라 수혜', '은행 마진 축소', '안전자산 동반 강세'],
    discussionPrompt: '실업률이 너무 높을 때 정부가 돈을 푸는 정책은 어떤 효과와 부작용이 있을까요?',
    issueOptions: [
      {
        title: '대규모 경기부양 패키지 발표',
        detail: '재정지출 확대와 금리 인하가 동시 발표됐습니다. 시장은 단기 반등에 들어갑니다.',
        failureTitle: '부양책 효과 제한',
        failureDetail: '부양책이 발표됐지만 시장 신뢰가 약해 반응이 미약했습니다.',
      },
    ],
    impact: { kospi: 0.05, sp500: 0.04, neo: 0.06, enter: 0.05, realty: 0.04, infra: 0.06, metroinfra: 0.07, bank: -0.03, riverbank: -0.03, usBond: 0.04, goldFut: 0.03, usdKrw: 0.02 },
  },
  {
    id: 'wage-spiral',
    triggerOnly: true,
    title: '완전고용 진입 → 임금-물가 악순환 우려',
    detail: '실업률이 2.5% 아래로 내려가며 임금 상승이 가파릅니다.',
    principle: '실업률이 너무 낮으면 임금이 빠르게 올라 기업 비용과 물가가 함께 상승합니다.',
    affectedAssets: ['금융 수익성 개선', '식품/항공 마진 압박', '안전자산 약세', '원자재 강세'],
    discussionPrompt: '완전고용은 좋은 일인데 왜 중앙은행은 추가 긴축을 시사할까요?',
    issueOptions: [
      {
        title: '인건비 급등에 따른 마진 압박',
        detail: '기업들이 임금 인상을 발표하며 물가 자극이 우려됩니다.',
        failureTitle: '임금 상승 일시적 안정',
        failureDetail: '임금 상승세가 잠시 둔화돼 우려가 가라앉았습니다.',
      },
    ],
    impact: { food: -0.04, purefood: -0.05, air: -0.05, oceanair: -0.06, enter: -0.03, bank: 0.05, riverbank: 0.04, usBond: -0.04, goldFut: 0.05, oilFut: 0.04 },
  },
  {
    id: 'credit-crunch',
    triggerOnly: true,
    title: '고금리 장기화 → 신용경색 현실화',
    detail: '기준금리가 7%를 넘기며 기업 차입과 가계 대출이 급격히 위축됐습니다.',
    principle: '금리가 장기간 높으면 부채가 많은 기업과 신흥국이 자금난을 겪습니다.',
    affectedAssets: ['부채 많은 기업 직격탄', '신흥국 채권 폭락', '안전자산 선호 강화', '금 강세'],
    discussionPrompt: '금리가 높을수록 모두에게 좋을까요? 누구에게 가장 큰 부담이 될까요?',
    issueOptions: [
      {
        title: '기업 부도 우려 확산',
        detail: '부채가 많은 기업과 신흥국 채권에서 자금이 빠르게 이탈하고 있습니다.',
        failureTitle: '신용시장 일시 안정',
        failureDetail: '중앙은행 구두 개입으로 우려가 잠시 진정됐습니다.',
      },
    ],
    impact: { realty: -0.12, infra: -0.10, metroinfra: -0.13, neo: -0.08, core: -0.06, dogemars: -0.10, bio: -0.12, bank: -0.05, riverbank: -0.07, argBond: -0.14, usBond: 0.05, goldFut: 0.08, usdKrw: 0.04 },
  },
  {
    id: 'liquidity-flood',
    triggerOnly: true,
    title: '초저금리 지속 → 유동성 과잉 경고',
    detail: '기준금리가 1% 아래로 내려가며 시중에 자금이 넘쳐납니다.',
    principle: '금리가 너무 낮으면 자산 가격이 급등하지만, 거품 위험이 함께 쌓입니다.',
    affectedAssets: ['위험자산 급등', '성장·기술주 과열', '부동산 과열', '금융주 마진 압박', '안전자산 약세'],
    discussionPrompt: '자산 가격이 빠르게 오르는 것이 모두에게 좋은 일일까요?',
    issueOptions: [
      {
        title: '유동성 파티 — 자산 가격 급등',
        detail: '저금리로 풀린 자금이 위험자산에 몰리며 단기 급등이 나타납니다.',
        failureTitle: '유동성 효과 제한',
        failureDetail: '시장이 향후 긴축을 미리 반영해 반응이 약했습니다.',
      },
    ],
    impact: { realty: 0.10, neo: 0.09, core: 0.08, dogemars: 0.12, bio: 0.10, enter: 0.07, kospi: 0.06, sp500: 0.05, argBond: 0.06, goldFut: 0.06, usBond: 0.03, bank: -0.04 },
  },
  {
    id: 'fx-intervention',
    triggerOnly: true,
    title: '환율 1,600원 돌파 → 외환당국 시장 개입',
    detail: '원화 약세가 심화되자 외환보유고를 동원한 시장 안정화에 들어갔습니다.',
    principle: '환율이 급등하면 외환당국은 보유한 달러를 풀어 환율을 진정시킵니다.',
    affectedAssets: ['환율 단기 하락', '항공/수입주 회복', '국내 지수 안정', '미국 ETF 환차익 축소'],
    discussionPrompt: '외환보유고를 사용해 환율을 막는 정책의 한계는 무엇일까요?',
    issueOptions: [
      {
        title: '외환당국 강력 개입',
        detail: '대규모 달러 매도로 환율이 단기 진정됐습니다.',
        failureTitle: '개입 효과 제한',
        failureDetail: '시장 압력이 강해 개입 효과가 오래가지 않았습니다.',
      },
    ],
    impact: { usdKrw: -0.05, air: 0.06, oceanair: 0.07, food: 0.03, purefood: 0.03, kospi: 0.02, sp500: -0.03 },
  },
  {
    id: 'realty-cooling-policy',
    triggerOnly: true,
    title: '부동산 과열 → 정부 규제 패키지 발표',
    detail: '부동산 지수가 과열권에 진입하자 대출 규제와 보유세 강화가 발표됐습니다.',
    principle: '자산 가격이 과열되면 정부는 대출 규제와 세금으로 수요를 억제합니다.',
    affectedAssets: ['부동산 ETF 조정', '건설 약세', '금융주 부담', '안전자산 선호'],
    discussionPrompt: '정부가 자산 가격을 직접 통제하는 것은 시장 원리에 어긋날까요?',
    issueOptions: [
      {
        title: '부동산 규제 종합 패키지 시행',
        detail: '대출 규제와 보유세 강화가 동시 발표되며 부동산 자산이 조정에 들어갑니다.',
        failureTitle: '규제 효과 제한',
        failureDetail: '규제가 발표됐지만 시장 충격은 예상보다 작았습니다.',
      },
    ],
    impact: { realty: -0.10, infra: -0.06, metroinfra: -0.07, bank: -0.04, riverbank: -0.05, usBond: 0.04, goldFut: 0.03 },
  },
];

const won = new Intl.NumberFormat('ko-KR', {
  style: 'currency',
  currency: 'KRW',
  maximumFractionDigits: 0,
});

const percent = new Intl.NumberFormat('ko-KR', {
  signDisplay: 'exceptZero',
  maximumFractionDigits: 1,
});

// Week 3 G — UTF-8 바이트 길이 측정 (한글 1자 = 3바이트)
function getByteLength(str) {
  if (!str) return 0;
  try {
    return new TextEncoder().encode(str).length;
  } catch {
    // Fallback: 대략 추정
    let bytes = 0;
    for (let i = 0; i < str.length; i++) {
      const code = str.charCodeAt(i);
      if (code < 0x80) bytes += 1;
      else if (code < 0x800) bytes += 2;
      else bytes += 3;
    }
    return bytes;
  }
}

// Week 3 G — 입력 문자열을 maxBytes 이하로 자르기 (한글자 단위 절단 보장)
function clampToByteLength(str, maxBytes) {
  if (!str) return '';
  if (getByteLength(str) <= maxBytes) return str;
  let result = str;
  while (getByteLength(result) > maxBytes && result.length > 0) {
    result = result.slice(0, -1);
  }
  return result;
}

function formatWon(value) {
  return won.format(Math.round(value));
}

function formatPercent(value) {
  return `${percent.format(value)}%`;
}

function formatDateTime(value) {
  return new Intl.DateTimeFormat('ko-KR', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value));
}

function getInitialRoomPin() {
  if (typeof window === 'undefined') return '';
  return studentEntry(window.location).pin;
}

function getInitialView() {
  if (typeof window === 'undefined') return 'entry';
  const params = new URLSearchParams(window.location.search);
  if (studentEntry(window.location).fromQr) return 'student';
  if (guestTeacherRoute) return 'guest';
  if (params.get('view') === 'host-login' || params.has('classroom')) return 'host-login';
  return 'entry';
}

function getInitialStudentEntryAllowed() {
  if (typeof window === 'undefined') return false;
  return studentEntry(window.location).fromQr;
}

function getPortfolioValue(portfolio, assets) {
  return assets.reduce((sum, asset) => sum + (portfolio[asset.id] ?? 0) * asset.price, 0);
}

function getTotalAsset({ cash, deposit, portfolio, assets }) {
  return cash + deposit + getPortfolioValue(portfolio, assets);
}

function getPaidRoundCount({ gameStarted, round, phase }) {
  if (!gameStarted) return 0;
  return phase === 'setup' ? Math.max(0, round - 1) : round;
}

function getInvestedPrincipal({ gameStarted, round, phase, memberCount = 1, salaryPaidRounds = null }) {
  if (!gameStarted) return 0;
  // 가능하면 실제로 지급된 급여 횟수(salaryPaidRounds)를 기준으로 원금을 계산해
  //   "phase는 open으로 바뀌었지만 급여 effect가 아직 실행되지 않은 한 박자"에
  //   원금만 먼저 부풀어 수익률이 잠깐 -%로 표시되는 깜빡임을 막는다.
  // salaryPaidRounds가 주어지지 않으면(팀 모드/교사 산출) 기존 phase 기반 추정값 사용.
  const paidCount = Array.isArray(salaryPaidRounds)
    ? salaryPaidRounds.length
    : getPaidRoundCount({ gameStarted, round, phase });
  return INITIAL_CASH + ROUND_SALARY * paidCount * Math.max(1, memberCount);
}

function getInvestmentReturnRate(totalAsset, investedPrincipal) {
  if (!investedPrincipal) return 0;
  return ((totalAsset - investedPrincipal) / investedPrincipal) * 100;
}

function getHoldingSummary(portfolio, assets) {
  const rows = getHoldingRows(portfolio, assets);
  return rows.length
    ? rows.map(({ asset, shares }) => `${asset.name} ${shares.toLocaleString('ko-KR')}주`).join(', ')
    : '보유 종목 없음';
}

function getPassiveMarketMove(asset, volatilityMode = 'standard', random = Math.random) {
  if (asset.id === 'usdKrw') return 0;
  let mult = 1;
  if (asset?.type === 'stock') {
    if (asset.size === 'large') mult = PASSIVE_MOVE_LARGE_MULT;
    else if (asset.size === 'small') mult = PASSIVE_MOVE_SMALL_MULT;
  } else if (asset?.type === 'bond') mult = PASSIVE_MOVE_BOND_MULT;
  else if (asset?.type === 'forex') mult = PASSIVE_MOVE_FOREX_MULT;
  else if (asset?.type === 'futures' && asset.id === 'goldFut') mult = PASSIVE_MOVE_GOLD_MULT;
  // Week 1 M — 변동성 학습 모드: ±5% → ±8% (1.6배)
  const volatilityBoost = volatilityMode === 'volatility' ? 1.6 : 1;
  const raw = (random() * 2 - 1) * PASSIVE_MARKET_MOVE * mult * volatilityBoost;
  return Number(raw.toFixed(3));
}

function getQuarterlyEventCap(asset, repeated = false) {
  if (asset?.type === 'stock') return repeated ? 0.65 : 0.4;
  if (asset?.type === 'futures') return repeated ? 0.8 : 0.5;
  if (asset?.type === 'etf') return repeated ? 0.3 : 0.18;
  if (asset?.type === 'bond' || asset?.type === 'property') return repeated ? 0.4 : 0.28;
  if (asset?.type === 'forex') return repeated ? 0.25 : 0.18;
  return repeated ? 0.5 : 0.35;
}

function normalizeEventImpact(impact = {}, assets = []) {
  const assetMap = Object.fromEntries(assets.map((asset) => [asset.id, asset]));
  return Object.fromEntries(
    Object.entries(impact).map(([assetId, value]) => {
      if (value === 0) return [assetId, 0];
      const direction = value > 0 ? 1 : -1;
      const absoluteImpact = Math.abs(value);
      const max = getQuarterlyEventCap(assetMap[assetId]);
      const adjustedValue = direction * clampNumber(absoluteImpact, 0, max);
      return [assetId, Number(adjustedValue.toFixed(3))];
    }),
  );
}

function getRepeatedImpactMultiplier(count) {
  if (count <= 1) return 1;
  if (REPEATED_EVENT_MULTIPLIERS[count]) return REPEATED_EVENT_MULTIPLIERS[count];
  return REPEATED_EVENT_MULTIPLIERS[4] + (count - 4) * 0.4;
}

function normalizeRepeatedEventImpact(impact = {}, repeatedCount = 2, assets = []) {
  const assetMap = Object.fromEntries(assets.map((asset) => [asset.id, asset]));
  const multiplier = getRepeatedImpactMultiplier(repeatedCount);
  return Object.fromEntries(
    Object.entries(impact).map(([assetId, value]) => {
      if (value === 0) return [assetId, 0];
      const max = getQuarterlyEventCap(assetMap[assetId], true);
      return [assetId, Number(clampNumber(value * multiplier, -max, max).toFixed(3))];
    }),
  );
}

function getAppliedEventTypeCounts(events) {
  return events.reduce((acc, event) => {
    if (!event.didApply) return acc;
    const eventKey = getEventKey(event);
    acc[eventKey] = (acc[eventKey] ?? 0) + 1;
    return acc;
  }, {});
}

const eventMacroImpacts = {
  'rate-up': { baseRateDelta: 0.5, propertyMove: -0.04, exchangeMove: -0.01, unemploymentDelta: 0.1 },
  'rate-down': { baseRateDelta: -0.5, propertyMove: 0.04, exchangeMove: 0.01, unemploymentDelta: -0.08 },
  'deposit-special': { baseRateDelta: 0, propertyMove: -0.005, exchangeMove: 0, unemploymentDelta: 0 },
  'growth-boom': { baseRateDelta: 0.25, propertyMove: 0.035, exchangeMove: -0.01, unemploymentDelta: -0.18 },
  'recession-risk': { baseRateDelta: -0.15, propertyMove: -0.04, exchangeMove: 0.015, unemploymentDelta: 0.22 },
  'jobs-improve': { baseRateDelta: 0.15, propertyMove: 0.025, exchangeMove: -0.005, unemploymentDelta: -0.25 },
  'unemployment-worse': { baseRateDelta: -0.1, propertyMove: -0.035, exchangeMove: 0.015, unemploymentDelta: 0.3 },
  'inflation-cool': { baseRateDelta: -0.25, propertyMove: 0.02, exchangeMove: -0.01, unemploymentDelta: -0.04 },
  'inflation-rebound': { baseRateDelta: 0.3, propertyMove: -0.025, exchangeMove: 0.015, unemploymentDelta: 0.06 },
  'fx-stabilize': { baseRateDelta: 0, propertyMove: 0.01, exchangeMove: -0.035, unemploymentDelta: -0.04 },
  'fx-volatility': { baseRateDelta: 0, propertyMove: -0.015, exchangeMove: 0.045, unemploymentDelta: 0.06 },
  'property-ease': { baseRateDelta: 0, propertyMove: 0.06, exchangeMove: 0, unemploymentDelta: -0.05 },
  'property-tighten': { baseRateDelta: 0.05, propertyMove: -0.06, exchangeMove: 0.005, unemploymentDelta: 0.06 },
  'us-rally': { baseRateDelta: 0, propertyMove: 0.01, exchangeMove: -0.015, unemploymentDelta: -0.08 },
  'korea-export': { baseRateDelta: 0, propertyMove: 0.01, exchangeMove: -0.01, unemploymentDelta: -0.12 },
  rare: { baseRateDelta: 0, propertyMove: -0.01, exchangeMove: 0.02, unemploymentDelta: 0.05 },
  housing: { baseRateDelta: 0, propertyMove: 0.04, exchangeMove: 0, unemploymentDelta: -0.08 },
  'green-subsidy': { baseRateDelta: 0, propertyMove: 0.01, exchangeMove: -0.005, unemploymentDelta: -0.04 },
  'us-regulation': { baseRateDelta: 0, propertyMove: -0.01, exchangeMove: 0.01, unemploymentDelta: 0.08 },
  'drug-breakthrough': { baseRateDelta: 0, propertyMove: 0, exchangeMove: 0, unemploymentDelta: -0.03 },
  'drug-setback': { baseRateDelta: 0, propertyMove: -0.005, exchangeMove: 0.005, unemploymentDelta: 0.03 },
  'fx-spike': { baseRateDelta: 0, propertyMove: -0.01, exchangeMove: 0.06, unemploymentDelta: 0.04 },
  'korea-us-chip-tension': { baseRateDelta: 0, propertyMove: -0.01, exchangeMove: 0.02, unemploymentDelta: 0.08 },
  'oil-supply-shock': { baseRateDelta: 0.1, propertyMove: -0.01, exchangeMove: 0.025, unemploymentDelta: 0.08 },
  'oil-supply-relief': { baseRateDelta: -0.1, propertyMove: 0.01, exchangeMove: -0.02, unemploymentDelta: -0.06 },
  'grain-shock': { baseRateDelta: 0.1, propertyMove: -0.005, exchangeMove: 0.015, unemploymentDelta: 0.06 },
  'grain-relief': { baseRateDelta: -0.08, propertyMove: 0.005, exchangeMove: -0.01, unemploymentDelta: -0.04 },
  'us-yield-spike': { baseRateDelta: 0.3, propertyMove: -0.03, exchangeMove: 0.03, unemploymentDelta: 0.1 },
  'us-yield-cooldown': { baseRateDelta: -0.2, propertyMove: 0.025, exchangeMove: -0.025, unemploymentDelta: -0.06 },
  'em-credit-stress': { baseRateDelta: 0, propertyMove: -0.02, exchangeMove: 0.035, unemploymentDelta: 0.12 },
  'em-credit-relief': { baseRateDelta: -0.05, propertyMove: 0.015, exchangeMove: -0.025, unemploymentDelta: -0.08 },
  'war-risk': { baseRateDelta: 0.1, propertyMove: -0.025, exchangeMove: 0.04, unemploymentDelta: 0.15 },
  'peace-progress': { baseRateDelta: -0.08, propertyMove: 0.02, exchangeMove: -0.03, unemploymentDelta: -0.12 },
  'election-risk': { baseRateDelta: 0.05, propertyMove: -0.025, exchangeMove: 0.025, unemploymentDelta: 0.08 },
  'policy-stability': { baseRateDelta: -0.02, propertyMove: 0.02, exchangeMove: -0.015, unemploymentDelta: -0.06 },
  'argentina-reform': { baseRateDelta: 0, propertyMove: -0.01, exchangeMove: 0.025, unemploymentDelta: 0.05 },
  'emergency-stimulus': { baseRateDelta: -0.4, propertyMove: 0.02, exchangeMove: 0.005, unemploymentDelta: -0.3 },
  'wage-spiral': { baseRateDelta: 0.3, propertyMove: -0.01, exchangeMove: -0.005, unemploymentDelta: 0.05 },
  'credit-crunch': { baseRateDelta: 0, propertyMove: -0.04, exchangeMove: 0.01, unemploymentDelta: 0.4 },
  'liquidity-flood': { baseRateDelta: 0, propertyMove: 0.04, exchangeMove: -0.005, unemploymentDelta: -0.1 },
  'fx-intervention': { baseRateDelta: 0, propertyMove: 0, exchangeMove: -0.025, unemploymentDelta: 0 },
  'realty-cooling-policy': { baseRateDelta: 0.05, propertyMove: -0.05, exchangeMove: 0, unemploymentDelta: 0.1 },
};

function combineEventMacroImpacts(events) {
  return events.reduce(
    (acc, event) => {
      // Week 3 H — 반전 이슈도 매크로 영향 반영 (강도 reverseFactor, 기본 -0.5)
      const isReverse = event.outcomeType === 'reverse';
      const isExpectation = event.outcomeType === 'expectation';
      if (!event.didApply && !isReverse) return acc;
      const factor = isReverse
        ? (event.reverseFactor ?? -0.5)
        : (isExpectation ? EXPECTATION_IMPACT_MULTIPLIER : 1);
      const impact = event.macroImpact ?? eventMacroImpacts[getEventKey(event)] ?? {};
      return {
        baseRateDelta: acc.baseRateDelta + (impact.baseRateDelta ?? 0) * factor,
        propertyMove: acc.propertyMove + (impact.propertyMove ?? 0) * factor,
        exchangeMove: acc.exchangeMove + (impact.exchangeMove ?? 0) * factor,
        unemploymentDelta: acc.unemploymentDelta + (impact.unemploymentDelta ?? 0) * factor,
      };
    },
    { baseRateDelta: 0, propertyMove: 0, exchangeMove: 0, unemploymentDelta: 0 },
  );
}

function combineResolvedImpacts(events) {
  const groupedImpacts = events.reduce((groups, event) => {
    // Week 3 H — 반전 이슈(outcomeType === 'reverse')도 가격 합산 대상에 포함
    const isReverse = event.outcomeType === 'reverse';
    if (!event.didApply && !isReverse) return groups;
    const groupKey = event.repeatedVolatility ? getEventKey(event) : event.id;
    const group = groups[groupKey] ?? {};

    Object.entries(event.resolvedImpact).forEach(([assetId, value]) => {
      const currentValue = group[assetId] ?? 0;
      group[assetId] = event.repeatedVolatility && Math.abs(currentValue) >= Math.abs(value)
        ? currentValue
        : currentValue + value;
    });

    groups[groupKey] = group;
    return groups;
  }, {});

  return Object.values(groupedImpacts).reduce((acc, group) => {
    Object.entries(group).forEach(([assetId, value]) => {
      acc[assetId] = (acc[assetId] ?? 0) + value;
    });
    return acc;
  }, {});
}

function getQuarterlyCombinedImpactCap(asset) {
  if (asset?.type === 'stock') return asset.size === 'small' ? 0.85 : 0.6;
  if (asset?.type === 'futures') return 0.85;
  if (asset?.type === 'etf') return 0.4;
  if (asset?.type === 'bond' || asset?.type === 'property') return 0.45;
  if (asset?.type === 'forex') return 0.3;
  return 0.6;
}

function clampQuarterlyImpactMap(impactMap = {}, assets = []) {
  const assetMap = Object.fromEntries(assets.map((asset) => [asset.id, asset]));
  return Object.fromEntries(
    Object.entries(impactMap).map(([assetId, value]) => {
      const cap = getQuarterlyCombinedImpactCap(assetMap[assetId]);
      return [assetId, Number(clampNumber(value, -cap, cap).toFixed(3))];
    }),
  );
}

// 사이즈 팩터: 우량주 vs 중소형주 — 같은 이슈에 다른 진폭으로 반응
function applySizeFactor(impactMap, assetsList) {
  if (!impactMap || !assetsList) return impactMap;
  const out = {};
  const assetMap = {};
  for (const a of assetsList) assetMap[a.id] = a;
  for (const id of Object.keys(impactMap)) {
    const a = assetMap[id];
    const val = impactMap[id];
    if (a?.type === 'stock' && a.size && SIZE_ISSUE_MULT[a.size]) {
      out[id] = Number((val * SIZE_ISSUE_MULT[a.size]).toFixed(3));
    } else {
      out[id] = val;
    }
  }
  return out;
}

// 거시지표 임계점 트리거 감지 (다음 라운드에 자동 발동될 이슈 결정)
function detectMacroTriggers(macroSnapshot, triggerCooldowns) {
  const fired = [];
  const nextCooldowns = { ...(triggerCooldowns ?? {}) };
  for (const trig of MACRO_TRIGGERS) {
    const onCooldown = (nextCooldowns[trig.id] ?? 0) > 0;
    if (!onCooldown && trig.when(macroSnapshot)) {
      fired.push(trig.id);
      nextCooldowns[trig.id] = trig.cooldown;
    }
  }
  for (const id of Object.keys(nextCooldowns)) {
    nextCooldowns[id] = Math.max(0, (nextCooldowns[id] ?? 0) - 1);
  }
  return { fired, nextCooldowns };
}

// 학습용 비교 시뮬레이션: 같은 총 납입금으로 정기예금 vs 정기적금 만기 금액 비교
function simulateSavingsComparison(totalAmount, rounds, annualRate) {
  // 정기예금: 라운드 0에 totalAmount 일시 예치, 만기까지 분기 복리
  const quarterly = annualRate / 100 / 4;
  const timeDepositFinal = Math.round(totalAmount * Math.pow(1 + quarterly, rounds));
  // 정기적금: 매 라운드 monthly만큼 납입 (회차별로 잔여 기간이 다름)
  const monthly = totalAmount / rounds;
  let recurringFinal = 0;
  for (let r = 1; r <= rounds; r++) {
    // r번째 납입은 (rounds - r + 1) 라운드 동안 이자 받음... 단순화: (rounds - r)
    const remaining = rounds - r + 1;
    recurringFinal += monthly * Math.pow(1 + quarterly, remaining);
  }
  recurringFinal = Math.round(recurringFinal);
  return {
    timeDepositFinal,
    recurringFinal,
    timeDepositInterest: timeDepositFinal - totalAmount,
    recurringInterest: recurringFinal - totalAmount,
    diff: timeDepositFinal - recurringFinal,
  };
}


function getRandomMacroDelta(max, decimals = 2) {
  return Number(((Math.random() * 2 - 1) * max).toFixed(decimals));
}

function getScaledMacroImpact(value, referenceMove, positiveEffect, negativeEffect = -positiveEffect) {
  if (!value || !referenceMove) return 0;
  const scale = clampNumber(Math.abs(value) / referenceMove, 0, 2);
  return Number(((value > 0 ? positiveEffect : negativeEffect) * scale).toFixed(4));
}

function createMacroMove({ baseRate, propertyIndex, exchangeRate, unemploymentRate, eventMacroImpact = {}, randomMacroImpact = null }) {
  const randomBaseRateDelta = randomMacroImpact?.baseRateDelta ?? getRandomMacroDelta(0.2, 2);
  const randomPropertyMove = randomMacroImpact?.propertyMove ?? getRandomMacroDelta(0.03, 3);
  const randomExchangeMove = randomMacroImpact?.exchangeMove ?? getRandomMacroDelta(0.04, 3);
  const randomUnemploymentDelta = randomMacroImpact?.unemploymentDelta ?? getRandomMacroDelta(0.18, 2);
  const baseRateDelta = Number((randomBaseRateDelta + (eventMacroImpact.baseRateDelta ?? 0)).toFixed(2));
  const propertyMove = Number((randomPropertyMove + (eventMacroImpact.propertyMove ?? 0)).toFixed(3));
  const exchangeMove = Number((randomExchangeMove + (eventMacroImpact.exchangeMove ?? 0)).toFixed(3));
  const unemploymentDelta = Number((randomUnemploymentDelta + (eventMacroImpact.unemploymentDelta ?? 0)).toFixed(2));
  const nextBaseRate = Math.max(0, Number((baseRate + baseRateDelta).toFixed(2)));
  const nextPropertyIndex = Math.max(80, Math.round(propertyIndex * (1 + propertyMove)));
  const nextExchangeRate = Math.max(900, Math.round(exchangeRate * (1 + exchangeMove)));
  const nextUnemploymentRate = clampNumber(Number((unemploymentRate + unemploymentDelta).toFixed(2)), 1.5, 14);
  const assetImpact = {
    bank: getScaledMacroImpact(baseRateDelta, 0.5, 0.03, -0.03),
    riverbank: getScaledMacroImpact(baseRateDelta, 0.5, 0.025, -0.025),
    neo: getScaledMacroImpact(baseRateDelta, 0.5, -0.03, 0.03),
    core: getScaledMacroImpact(baseRateDelta, 0.5, -0.03, 0.03),
    dogemars: getScaledMacroImpact(baseRateDelta, 0.5, -0.035, 0.035),
    bio: getScaledMacroImpact(baseRateDelta, 0.5, -0.025, 0.025),
    enter: getScaledMacroImpact(baseRateDelta, 0.5, -0.03, 0.03),
    realty: propertyMove * 0.8 + getScaledMacroImpact(baseRateDelta, 0.5, -0.03, 0.03),
    infra: propertyMove * 0.5,
    metroinfra: propertyMove * 0.65,
    sp500: exchangeMove * 0.8,
    // 환율 4% 변화를 기준 충격으로 삼아 작은 변화는 비례 축소한다.
    kospi: getScaledMacroImpact(exchangeMove, 0.04, -0.02, 0.02),
    air: getScaledMacroImpact(exchangeMove, 0.04, -0.04, 0.03),
    oceanair: getScaledMacroImpact(exchangeMove, 0.04, -0.05, 0.035),
    food: getScaledMacroImpact(exchangeMove, 0.04, -0.03, 0.02),
    purefood: getScaledMacroImpact(exchangeMove, 0.04, -0.02, 0.015),
    // 채권: 금리 변동에 선형 비례 직접 충격 (금리 +0.5%p → 채권 -4%)
    usBond: -baseRateDelta * 0.08,
    // 아르헨티나 국채는 한국 원/달러 환율이 아니라 금리·신용 이슈에 반응한다.
    argBond: -baseRateDelta * 0.05,
    // 금: 실질금리 ↑ 시 약세, 환율 변동성 보호
    goldFut: -baseRateDelta * 0.04 + getScaledMacroImpact(exchangeMove, 0.04, 0.02, -0.01),
    // USD/KRW: 환율 변화 직접 추종
    usdKrw: exchangeMove * 1.0,
  };
  const unemploymentImpact = unemploymentDelta === 0 ? {} : {
    air: getScaledMacroImpact(unemploymentDelta, 0.25, -0.03, 0.025),
    oceanair: getScaledMacroImpact(unemploymentDelta, 0.25, -0.04, 0.03),
    enter: getScaledMacroImpact(unemploymentDelta, 0.25, -0.03, 0.025),
    realty: getScaledMacroImpact(unemploymentDelta, 0.25, -0.025, 0.02),
    infra: getScaledMacroImpact(unemploymentDelta, 0.25, -0.02, 0.018),
    metroinfra: getScaledMacroImpact(unemploymentDelta, 0.25, -0.03, 0.02),
    bank: getScaledMacroImpact(unemploymentDelta, 0.25, -0.015, 0.012),
    riverbank: getScaledMacroImpact(unemploymentDelta, 0.25, -0.02, 0.012),
    usBond: getScaledMacroImpact(unemploymentDelta, 0.25, 0.02, -0.01),
    food: getScaledMacroImpact(unemploymentDelta, 0.25, 0.01, 0),
    purefood: getScaledMacroImpact(unemploymentDelta, 0.25, 0.015, 0),
  };

  return {
    baseRateDelta,
    propertyMove,
    exchangeMove,
    unemploymentDelta,
    nextBaseRate,
    nextPropertyIndex,
    nextExchangeRate,
    nextUnemploymentRate,
    assetImpact: combineImpacts(assetImpact, unemploymentImpact),
    eventMacroImpact,
    randomMacroImpact: {
      baseRateDelta: randomBaseRateDelta,
      propertyMove: randomPropertyMove,
      exchangeMove: randomExchangeMove,
      unemploymentDelta: randomUnemploymentDelta,
    },
  };
}

function combineImpacts(...impacts) {
  return impacts.reduce((acc, impact = {}) => {
    Object.entries(impact).forEach(([assetId, value]) => {
      acc[assetId] = (acc[assetId] ?? 0) + value;
    });
    return acc;
  }, {});
}

function getDirectlyAffectedAssetIds(events = []) {
  return new Set(
    events.flatMap((event) => {
      const isReverse = event.outcomeType === 'reverse';
      if (!event.didApply && !isReverse) return [];
      return Object.entries(event.resolvedImpact ?? {})
        .filter(([, value]) => Number(value) !== 0)
        .map(([assetId]) => assetId);
    }),
  );
}

function excludeDirectAssetMacroImpact(macroImpact = {}, directAssetIds = new Set()) {
  return Object.fromEntries(
    Object.entries(macroImpact).filter(([assetId, value]) => !directAssetIds.has(assetId) && value !== 0),
  );
}

function limitFinancialImpactAgainstDirect(financialImpact = {}, directImpact = {}, directAssetIds = new Set()) {
  return Object.fromEntries(
    Object.entries(financialImpact).map(([assetId, value]) => {
      if (!directAssetIds.has(assetId)) return [assetId, value];
      const directMagnitude = Math.abs(directImpact[assetId] ?? 0);
      const cap = Math.max(0.005, directMagnitude * 0.35);
      return [assetId, Number(clampNumber(value, -cap, cap).toFixed(3))];
    }),
  );
}

function getFinancialSensitivityImpact(asset, macroMove, resolvedEvents) {
  if (asset.type !== 'stock' || !asset.financials) return 0;
  const financials = asset.financials;
  const appliedEventKeys = new Set(resolvedEvents.filter((event) => event.didApply).map(getEventKey));
  let impact = 0;

  if (macroMove.baseRateDelta > 0) {
    impact -= clampNumber((financials.debtRatio - 60) / 260, 0, 1) * 0.035;
  } else if (macroMove.baseRateDelta < 0) {
    impact += clampNumber((financials.debtRatio - 60) / 260, 0, 1) * 0.025;
  }

  impact += macroMove.exchangeMove * ((financials.exportRatio - financials.commodityExposure * 0.45) / 100) * 0.45;

  if (macroMove.unemploymentDelta > 0) {
    impact -= ((financials.cyclicality + financials.laborSensitivity) / 200) * 0.025;
  } else if (macroMove.unemploymentDelta < 0) {
    impact += ((financials.cyclicality + financials.laborSensitivity) / 200) * 0.015;
  }

  if (appliedEventKeys.has('oil-supply-shock') || appliedEventKeys.has('war-risk')) {
    impact -= (financials.commodityExposure / 100) * 0.022;
  }
  if (appliedEventKeys.has('grain-shock') && asset.sector.includes('식품')) {
    impact -= (financials.commodityExposure / 100) * 0.026;
  }
  if (appliedEventKeys.has('rare') && (asset.sector.includes('반도체') || asset.sector.includes('전기차') || asset.sector.includes('재생'))) {
    impact -= (financials.commodityExposure / 100) * 0.024;
  }
  if (appliedEventKeys.has('us-regulation') && asset.country === '미국') {
    impact -= (financials.policySensitivity / 100) * 0.024;
  }
  if ((appliedEventKeys.has('housing') || appliedEventKeys.has('property-ease')) && asset.sector.includes('인프라')) {
    impact += (financials.policySensitivity / 100) * 0.022;
  }
  if (appliedEventKeys.has('growth-boom') || appliedEventKeys.has('jobs-improve')) {
    impact += (financials.cyclicality / 100) * 0.018;
  }
  if (appliedEventKeys.has('recession-risk') || appliedEventKeys.has('unemployment-worse')) {
    impact -= ((financials.cyclicality + financials.creditRisk) / 200) * 0.026;
  }
  if (appliedEventKeys.has('inflation-cool')) {
    impact += clampNumber((financials.debtRatio - 60) / 260, 0, 1) * 0.018;
    impact += (financials.rdRatio / 100) * 0.025;
  }
  if (appliedEventKeys.has('inflation-rebound')) {
    impact -= (financials.commodityExposure / 100) * 0.02;
    impact -= clampNumber((financials.debtRatio - 80) / 260, 0, 1) * 0.018;
  }
  if (appliedEventKeys.has('fx-stabilize') && financials.commodityExposure > financials.exportRatio) {
    impact += ((financials.commodityExposure - financials.exportRatio) / 100) * 0.018;
  }
  if (appliedEventKeys.has('fx-volatility') && financials.commodityExposure > 55) {
    impact -= (financials.commodityExposure / 100) * 0.018;
  }

  if (impact < 0) {
    const cashBuffer = clampNumber((financials.cashReserve / Math.max(financials.revenue, 0.1)) * 0.12, 0, 0.25);
    impact *= (1 - cashBuffer);
    if (financials.debtRatio >= 180) impact *= 1.15;
  }

  return Number(clampNumber(impact, -0.04, 0.04).toFixed(3));
}

function getFinancialImpactMap(assets, macroMove, resolvedEvents) {
  return Object.fromEntries(
    assets
      .map((asset) => [asset.id, getFinancialSensitivityImpact(asset, macroMove, resolvedEvents)])
      .filter(([, impact]) => impact !== 0),
  );
}

function updateAssetFinancials(asset, totalImpact, macroMove) {
  if (!asset.financials) return null;
  const financials = asset.financials;
  const revenueMove = clampNumber(
    totalImpact * 0.45
      + macroMove.exchangeMove * ((financials.exportRatio - financials.commodityExposure * 0.35) / 100)
      - Math.max(0, macroMove.unemploymentDelta) * 0.015,
    -0.08,
    0.08,
  );
  const marginDelta = clampNumber(
    totalImpact * 5
      - Math.max(0, macroMove.baseRateDelta) * (financials.debtRatio / 240) * 0.8
      - Math.max(0, macroMove.unemploymentDelta) * (financials.laborSensitivity / 100),
    -2.4,
    2.4,
  );
  const debtDelta = macroMove.baseRateDelta * (financials.debtRatio >= 150 ? 8 : 4) - totalImpact * 10;
  const nextMargin = clampNumber(financials.operatingMargin + marginDelta, -8, 38);

  return {
    ...financials,
    revenue: Number(clampNumber(financials.revenue * (1 + revenueMove), 0.2, 40).toFixed(2)),
    operatingMargin: Number(nextMargin.toFixed(1)),
    debtRatio: Math.round(clampNumber(financials.debtRatio + debtDelta + (nextMargin < 2 ? 4 : 0), 10, 360)),
    cashReserve: Number(clampNumber(financials.cashReserve * (1 + nextMargin / 1000 + totalImpact * 0.08), 0.02, 10).toFixed(2)),
    creditRisk: Math.round(clampNumber(financials.creditRisk + macroMove.unemploymentDelta * 2 + Math.max(0, macroMove.baseRateDelta) * 2 - totalImpact * 8, 3, 98)),
  };
}


function moveAssetsLocally(currentAssets, modifier = {}, delistedIds = [], roundNumber = 1, macroMove = null, negativeStreakByAsset = {}, volatilityMode = 'standard', passiveImpactMap = null) {
  return currentAssets.map((asset) => {
    if (asset.delisted) return asset;
    if (delistedIds.includes(asset.id)) {
      return {
        ...asset,
        delisted: true,
        delistedRound: roundNumber,
        negativeStreak: negativeStreakByAsset[asset.id] ?? asset.negativeStreak ?? 0,
        price: 0,
        history: [...asset.history, 0].slice(-13),
      };
    }
    const eventImpact = modifier[asset.id] ?? 0;
    const marketMove = passiveImpactMap?.[asset.id] ?? getPassiveMarketMove(asset, volatilityMode);
    const nextPrice = asset.id === 'usdKrw' && macroMove?.startExchangeRate > 0
      ? Math.max(1, Math.round((asset.openingReferencePrice ?? asset.history.at(-1) ?? asset.price) * macroMove.nextExchangeRate / macroMove.startExchangeRate))
      : Math.max(1, Math.round(asset.price * (1 + marketMove + eventImpact)));
    return {
      ...asset,
      price: nextPrice,
      history: [...asset.history, nextPrice].slice(-13),
      negativeStreak: negativeStreakByAsset[asset.id] ?? asset.negativeStreak ?? 0,
      financials: macroMove ? updateAssetFinancials(asset, eventImpact + marketMove, macroMove) ?? asset.financials : asset.financials,
    };
  });
}

function getChange(asset) {
  const before = asset.openingReferencePrice ?? asset.history.at(-2) ?? asset.price;
  if (!before) return 0;
  return ((asset.price - before) / before) * 100;
}

function assetMatchesTypeFilter(asset, filterKey) {
  if (filterKey === 'domestic-stock') return asset.type === 'stock' && asset.country === '한국';
  if (filterKey === 'overseas-stock') return asset.type === 'stock' && asset.country !== '한국';
  if (filterKey === 'property') return asset.type === 'property';
  if (filterKey === 'all') return true;
  return asset.type === filterKey;
}

function assetMatchesThemeFilter(asset, themeKey) {
  const theme = assetThemeOptions.find((option) => option.key === themeKey);
  if (!theme || !theme.assetIds) return true;
  return theme.assetIds.includes(asset.id);
}

function getPrimaryThemeIndex(asset) {
  const index = assetThemeOptions.findIndex((option) => option.assetIds?.includes(asset.id));
  return index === -1 ? assetThemeOptions.length : index;
}

function getPrimaryThemeLabel(asset) {
  return assetThemeOptions.find((option) => option.assetIds?.includes(asset.id))?.label ?? '기타';
}

function getAssetFilterLabel(options, value) {
  return options.find((option) => option.key === value)?.label ?? '전체';
}

function getVisibleAssets(assets, { typeFilter = 'all', themeFilter = 'all', sortMode = 'default' } = {}) {
  const filtered = assets.filter((asset) => assetMatchesTypeFilter(asset, typeFilter) && assetMatchesThemeFilter(asset, themeFilter));
  return [...filtered].sort((a, b) => {
    if (sortMode === 'gain') return getChange(b) - getChange(a);
    if (sortMode === 'loss') return getChange(a) - getChange(b);
    if (sortMode === 'type') {
      const typeDiff = (assetTypeOrder[a.type] ?? 99) - (assetTypeOrder[b.type] ?? 99);
      if (typeDiff !== 0) return typeDiff;
      return a.name.localeCompare(b.name, 'ko-KR');
    }
    if (sortMode === 'theme') {
      const themeDiff = getPrimaryThemeIndex(a) - getPrimaryThemeIndex(b);
      if (themeDiff !== 0) return themeDiff;
      return a.name.localeCompare(b.name, 'ko-KR');
    }
    return 0;
  });
}

function getDepositRate(baseRate) {
  return Math.max(0.5, baseRate + 0.8);
}

function getAssetProfile(asset) {
  const fallbackProfile = {
    story: `${asset.name}은 ${asset.sector} 흐름을 단순화한 가상 자산입니다. 가격만 보지 말고 어떤 이슈에서 변동 가능성이 커지는지 함께 확인해보세요.`,
    metrics: [['자산 유형', assetTypeLabels[asset.type] ?? asset.type], ['국가', asset.country], ['분야', asset.sector], ['현재가', formatAssetPrice(asset)]],
    signals: { stability: '보통', growth: '보통', volatility: '보통' },
    riskTags: ['이슈민감', '분산투자필요'],
    sensitivity: ['금리 변화', '정책 변화', '시장 심리'],
    prompt: '이 자산은 어떤 뉴스에서 변동 가능성이 커질까요?',
  };
  const baseProfile = {
    ...fallbackProfile,
    ...(assetLearningProfiles[asset.id] ?? {}),
    metrics: assetLearningProfiles[asset.id]?.metrics ?? fallbackProfile.metrics,
    signals: assetLearningProfiles[asset.id]?.signals ?? fallbackProfile.signals,
    riskTags: assetLearningProfiles[asset.id]?.riskTags ?? fallbackProfile.riskTags,
    sensitivity: assetLearningProfiles[asset.id]?.sensitivity ?? fallbackProfile.sensitivity,
    prompt: assetLearningProfiles[asset.id]?.prompt ?? fallbackProfile.prompt,
  };
  const financialMetrics = buildFinancialMetrics(asset);
  if (!financialMetrics) return baseProfile;

  return {
    ...baseProfile,
    metrics: financialMetrics,
    signals: getFinancialSignals(asset.financials),
    riskTags: [...new Set([
      ...baseProfile.riskTags,
      asset.financials.profile ?? asset.financialProfile ?? '재무체크',
      getFiniteMetric(asset.financials.debtRatio, 0) >= 160 ? '부채주의' : '재무체크',
    ])],
  };
}

function getAssetSummaryLine(asset) {
  if (!asset) return '';
  const productDetail = getProductLearningDetail(asset);
  if (productDetail) return productDetail.structure;
  const profile = getAssetProfile(asset);
  return profile?.story ?? `${asset.name}은 ${asset.sector} 흐름을 단순화한 가상 자산입니다.`;
}

// Week 4 §4.9 — ?debug=1 쿼리스트링 감지 훅
function useDebugMode() {
  const [enabled, setEnabled] = useState(() => {
    try {
      if (typeof window === 'undefined') return false;
      const params = new URLSearchParams(window.location.search || '');
      return params.get('debug') === '1';
    } catch {
      return false;
    }
  });
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const onPopState = () => {
      try {
        const params = new URLSearchParams(window.location.search || '');
        setEnabled(params.get('debug') === '1');
      } catch {
        /* ignore */
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);
  return enabled;
}

// Week 4 §4.9 — 회귀 자동 점검: 5종 검사를 순수 함수로 수행
// returns: [{ id, label, status: 'ok'|'fail'|'warn', detail }]
function runRegressionChecks({ round, phase, gameStarted, salaryPaidRounds, tradeLogs, assets, macroTimeline, macroAlertsByRound, economicSeed, initialSeedSensitivity }) {
  const checks = [];

  // (1) 생활소득 누락 검사 — R5~R11 각 1회 입금
  {
    const expectedRounds = [];
    for (let r = 5; r <= Math.min(11, round); r += 1) expectedRounds.push(r);
    if (!gameStarted || expectedRounds.length === 0) {
      checks.push({ id: 'salary', label: '생활소득 입금 (R5~R11)', status: 'ok', detail: '아직 생활소득 라운드 진입 전' });
    } else {
      const missing = expectedRounds.filter((r) => !(salaryPaidRounds || []).includes(r));
      if (missing.length === 0) {
        checks.push({ id: 'salary', label: '생활소득 입금 (R5~R11)', status: 'ok', detail: `${expectedRounds.length}회 모두 입금` });
      } else {
        checks.push({ id: 'salary', label: '생활소득 입금 (R5~R11)', status: 'fail', detail: `누락 라운드: ${missing.join(', ')}` });
      }
    }
  }

  // (2) 배당 지급 검사 — 지정 배당일 종료 후 배당 로그 확인
  {
    const checkpoints = DIVIDEND_ROUNDS.filter((r) => r < round || (r === round && phase === 'closed'));
    if (!gameStarted || checkpoints.length === 0) {
      checks.push({ id: 'dividend', label: '배당 지급 (R3·R6·R9·R11)', status: 'ok', detail: '아직 배당 체크포인트 미도달' });
    } else {
      // 배당 가능 자산 = stock + dividendTier !== 'growth'
      const dividendAssets = (assets || []).filter((a) => a.type === 'stock' && a.dividendTier && a.dividendTier !== 'growth');
      const dividendAssetIds = new Set(dividendAssets.map((a) => a.id));
      // 호스트 화면에서는 portfolio가 비어 있을 수 있으므로 학생 모드에서만 정밀 검사
      const logsAll = (tradeLogs || []).filter((l) => typeof l === 'string' || typeof l === 'object');
      const dividendLogs = logsAll.filter((l) => {
        const msg = typeof l === 'string' ? l : (l?.message || '');
        return msg.includes('배당 지급');
      });
      if (dividendLogs.length === 0 && dividendAssetIds.size > 0) {
        checks.push({ id: 'dividend', label: '배당 지급 (R3·R6·R9·R11)', status: 'warn', detail: `체크포인트 ${checkpoints.length}회 통과했으나 배당 로그 없음 (마감 보유분 없음 가능)` });
      } else {
        checks.push({ id: 'dividend', label: '배당 지급 (R3·R6·R9·R11)', status: 'ok', detail: `배당 로그 ${dividendLogs.length}건 확인` });
      }
    }
  }

  // (3) 트리거 발동 검사 — 거시 임계치 돌파 라운드에서 pending/active/byRound 중 어디에든 기록되어 있어야 함
  {
    const tl = Array.isArray(macroTimeline) ? macroTimeline : [];
    if (tl.length === 0) {
      checks.push({ id: 'trigger', label: '거시 트리거 발동', status: 'ok', detail: '아직 라운드 진행 없음' });
    } else {
      // 임계치 위반 라운드 카운트
      let violationRounds = 0;
      let recordedRounds = 0;
      tl.forEach((p) => {
        const violatesRate = p.baseRate >= 7.0 || p.baseRate <= 1.0;
        const violatesFx = p.exchangeRate >= 1600 || p.exchangeRate <= 1100;
        const violatesUnemp = p.unemploymentRate >= 6.0 || p.unemploymentRate <= 2.0;
        if (violatesRate || violatesFx || violatesUnemp) {
          violationRounds += 1;
          if (p.hasMacroAlert || (macroAlertsByRound && macroAlertsByRound[p.round + 1])) {
            recordedRounds += 1;
          }
        }
      });
      if (violationRounds === 0) {
        checks.push({ id: 'trigger', label: '거시 트리거 발동', status: 'ok', detail: '임계치 위반 라운드 없음' });
      } else if (recordedRounds >= violationRounds) {
        checks.push({ id: 'trigger', label: '거시 트리거 발동', status: 'ok', detail: `위반 ${violationRounds}회, 모두 기록됨` });
      } else {
        checks.push({ id: 'trigger', label: '거시 트리거 발동', status: 'warn', detail: `위반 ${violationRounds}회 중 ${recordedRounds}회만 기록 (쿨다운 가능)` });
      }
    }
  }

  // CPI can decrease; only finite, positive indices are an invariant.
  {
    const valid = (macroTimeline ?? []).every((point) => Number.isFinite(point.priceIndex) && point.priceIndex > 0);
    checks.push({ id: 'inflation-valid', label: '물가지수 유효성', status: valid ? 'ok' : 'fail', detail: '경기·공급·환율·금리로 계산 · 디플레이션 허용' });
  }

  // (5) 시드 D 일관성 — economicSeed.inflationSensitivity가 초기값과 동일
  {
    if (!economicSeed) {
      checks.push({ id: 'seed-d', label: '시드 D 일관성', status: 'ok', detail: '게임 시작 전' });
    } else {
      const current = economicSeed.inflationSensitivity;
      if (initialSeedSensitivity === null || initialSeedSensitivity === undefined) {
        checks.push({ id: 'seed-d', label: '시드 D 일관성', status: 'ok', detail: `현재 시드 D = ${current?.toFixed?.(3) ?? current}` });
      } else if (Math.abs(current - initialSeedSensitivity) < 1e-9) {
        checks.push({ id: 'seed-d', label: '시드 D 일관성', status: 'ok', detail: `시드 D = ${current.toFixed(3)} (변동 없음)` });
      } else {
        checks.push({ id: 'seed-d', label: '시드 D 일관성', status: 'fail', detail: `초기 ${initialSeedSensitivity.toFixed(3)} → 현재 ${current.toFixed(3)} 불일치` });
      }
    }
  }

  // (6) 경제 모델 기본 방향 검사 — 거시 변화가 0이면 방향성 영향도 0이어야 함
  {
    const neutralMacro = createMacroMove({
      baseRate: INITIAL_BASE_RATE,
      propertyIndex: 250000,
      exchangeRate: 1350,
      unemploymentRate: INITIAL_UNEMPLOYMENT_RATE,
      eventMacroImpact: { baseRateDelta: 0, propertyMove: 0, exchangeMove: 0, unemploymentDelta: 0 },
      randomMacroImpact: { baseRateDelta: 0, propertyMove: 0, exchangeMove: 0, unemploymentDelta: 0 },
    });
    const phantomAssets = Object.entries(neutralMacro.assetImpact ?? {})
      .filter(([, value]) => Math.abs(value) > 0.0001)
      .map(([assetId]) => assetId);
    if (phantomAssets.length === 0) {
      checks.push({ id: 'macro-zero', label: '거시 0 변화 처리', status: 'ok', detail: '금리·환율·실업률 0 변화에서 추가 방향성 없음' });
    } else {
      checks.push({ id: 'macro-zero', label: '거시 0 변화 처리', status: 'fail', detail: `0 변화인데 영향 발생: ${phantomAssets.join(', ')}` });
    }
  }

  // (7) 핵심 테마 반응 누락 검사 — 같은 테마의 대표 자산이 이슈에 함께 연결되는지 확인
  {
    const eventMap = Object.fromEntries(scenarioEvents.map((event) => [event.id, event]));
    const missing = [];
    if (!eventMap['drug-breakthrough']?.impact?.bio) missing.push('신약 승인 기대→제노믹스바이오');
    if (!eventMap['drug-setback']?.impact?.bio) missing.push('임상 실패 우려→제노믹스바이오');
    if (!eventMap['rate-up']?.impact?.core) missing.push('금리 인상→코어실리콘');
    if (!eventMap['rate-down']?.impact?.core) missing.push('금리 인하→코어실리콘');
    if (missing.length === 0) {
      checks.push({ id: 'theme-coverage', label: '테마 반응표 핵심 누락', status: 'ok', detail: '바이오·기술주 핵심 반응 연결 확인' });
    } else {
      checks.push({ id: 'theme-coverage', label: '테마 반응표 핵심 누락', status: 'warn', detail: `누락: ${missing.join(', ')}` });
    }
  }

  // (8) 직접 영향 연속성 검사 — 7%와 8% 사이에 비정상적인 최소폭 점프가 없어야 함
  {
    const testAssets = assets?.length ? assets : createRandomizedAssets();
    const seven = applySizeFactor(normalizeEventImpact({ core: 0.07 }, testAssets), testAssets).core;
    const eight = applySizeFactor(normalizeEventImpact({ core: 0.08 }, testAssets), testAssets).core;
    const continuous = eight > seven && Math.abs(eight - seven) <= 0.02;
    if (continuous) {
      checks.push({ id: 'impact-continuity', label: '직접 영향 연속성', status: 'ok', detail: `7%→${formatPercent(seven * 100)}, 8%→${formatPercent(eight * 100)}` });
    } else {
      checks.push({ id: 'impact-continuity', label: '직접 영향 연속성', status: 'fail', detail: `7%=${seven}, 8%=${eight}` });
    }
  }

  // (9) 반복 이슈 비례 검사 — 원래 카드 강도를 보존하면서 완만하게 확대되어야 함
  {
    const testAssets = assets?.length ? assets : createRandomizedAssets();
    const once = normalizeEventImpact({ core: 0.12 }, testAssets).core;
    const twice = normalizeRepeatedEventImpact({ core: 0.12 }, 2, testAssets).core;
    const triple = normalizeRepeatedEventImpact({ core: 0.12 }, 3, testAssets).core;
    const proportional = once < twice && twice < triple && twice < 0.5 && triple < 0.7;
    checks.push({
      id: 'repeated-proportional',
      label: '반복 이슈 비례 확대',
      status: proportional ? 'ok' : 'fail',
      detail: `1회 ${formatPercent(once * 100)} → 2회 ${formatPercent(twice * 100)} → 3회 ${formatPercent(triple * 100)}`,
    });
  }

  // (10) 거시 변화량 비례 검사 — 작은 변화와 큰 변화가 같은 충격을 만들면 안 됨
  {
    const macroFor = (baseRateDelta) => createMacroMove({
      baseRate: INITIAL_BASE_RATE,
      propertyIndex: 250000,
      exchangeRate: 1350,
      unemploymentRate: INITIAL_UNEMPLOYMENT_RATE,
      eventMacroImpact: { baseRateDelta, propertyMove: 0, exchangeMove: 0, unemploymentDelta: 0 },
      randomMacroImpact: { baseRateDelta: 0, propertyMove: 0, exchangeMove: 0, unemploymentDelta: 0 },
    });
    const small = Math.abs(macroFor(0.05).assetImpact.core ?? 0);
    const large = Math.abs(macroFor(0.5).assetImpact.core ?? 0);
    checks.push({
      id: 'macro-proportional',
      label: '거시 변화량 비례',
      status: small > 0 && small < large ? 'ok' : 'fail',
      detail: `금리 +0.05%p ${formatPercent(small * 100)} / +0.50%p ${formatPercent(large * 100)}`,
    });
  }

  // (11) 상충 양쪽 동시 차단 방지 — 겹치는 정책 조합에서도 반대 카드가 모두 사라지면 안 됨
  {
    const conflictEvents = [
      { id: 'test-rate-up', templateId: 'rate-up', title: '금리 인상', impact: { bank: 0.08 }, probability: 0.7 },
      { id: 'test-rate-down', templateId: 'rate-down', title: '금리 인하', impact: { bank: -0.04 }, probability: 0.7 },
      { id: 'test-property-ease', templateId: 'property-ease', title: '부동산 완화', impact: { realty: 0.09 }, probability: 0.7 },
    ];
    const outcome = getConflictOutcomeMap(conflictEvents);
    const blockedRateCount = ['test-rate-up', 'test-rate-down'].filter((id) => outcome[id]?.blocked).length;
    const hasWinnerMetadata = ['test-rate-up', 'test-rate-down'].some((id) => outcome[id] && !outcome[id].blocked);
    checks.push({
      id: 'conflict-single-winner',
      label: '상충 단일 승자 보장',
      status: blockedRateCount === 1 && hasWinnerMetadata ? 'ok' : 'fail',
      detail: `금리 카드 차단 ${blockedRateCount}개 · 승자 설명 ${hasWinnerMetadata ? '있음' : '없음'}`,
    });
  }

  return checks;
}

// Week 4 §4.9 — 회귀 자동 점검 DEV 패널 (?debug=1 시에만 노출, 호스트 전용 우하단 floating)
function DevPanel({ checks, onRecheck, round }) {
  const [expanded, setExpanded] = useState(false);
  const failCount = checks.filter((c) => c.status === 'fail').length;
  const warnCount = checks.filter((c) => c.status === 'warn').length;
  const totalBad = failCount + warnCount;
  const isExpanded = expanded || failCount > 0;

  // console.warn 출력
  useEffect(() => {
    if (typeof console === 'undefined') return;
    checks.forEach((c) => {
      if (c.status === 'fail') {
        console.warn(`[DevPanel·FAIL] R${round} ${c.label}: ${c.detail}`);
      }
    });
  }, [checks, round]);

  let statusClass = 'ok';
  if (failCount > 0) statusClass = 'fail';
  else if (warnCount > 0) statusClass = 'warn';

  return (
    <aside className={`dev-panel ${isExpanded ? 'expanded' : 'collapsed'}`} aria-label="회귀 자동 점검 DEV 패널">
      <button
        type="button"
        className={`dev-panel-toggle ${statusClass}`}
        onClick={() => setExpanded(!isExpanded)}
        aria-expanded={isExpanded}
      >
        <span className="dev-panel-dot" />
        <span className="dev-panel-toggle-label">DEV · {failCount + warnCount === 0 ? 'OK' : `${totalBad}건`}</span>
      </button>
      {isExpanded ? (
        <div className="dev-panel-body">
          <header className="dev-panel-head">
            <strong>회귀 자동 점검</strong>
            <button type="button" className="dev-panel-recheck" onClick={onRecheck} aria-label="재검사">재검사</button>
          </header>
          <ul className="dev-panel-list">
            {checks.map((c) => (
              <li key={c.id} className={`dev-panel-item ${c.status}`}>
                <div className="dev-panel-item-head">
                  <span className={`dev-panel-status ${c.status}`}>{c.status === 'ok' ? 'OK' : c.status === 'warn' ? 'WARN' : 'FAIL'}</span>
                  <strong>{c.label}</strong>
                </div>
                <p className="dev-panel-item-detail">{c.detail}</p>
              </li>
            ))}
          </ul>
          <p className="dev-panel-help">?debug=1 쿼리스트링이 붙은 호스트 화면에만 노출. 매 라운드 종료 후 자동 재실행.</p>
        </div>
      ) : null}
    </aside>
  );
}

// Week 4 §4.8 — 거시 시계열 라이트 차트 (5개 SmallMultiples + demandPull 누적 영역 + 트리거 점선 마커)
function MacroTimelineSparklines({ timeline, compact = false, title = '거시 시계열' }) {
  if (!Array.isArray(timeline) || timeline.length === 0) return null;
  const formatters = {
    baseRate: (v) => `${(Number(v) || 0).toFixed(2)}%`,
    priceIndex: (v) => (Number(v) || 0).toFixed(3),
    exchangeRate: (v) => `${Math.round(Number(v) || 0)}원`,
    unemploymentRate: (v) => `${(Number(v) || 0).toFixed(1)}%`,
    aggregateReturn: (v) => `${((Number(v) || 0) * 100).toFixed(1)}%`,
  };
  const series = [
    { key: 'baseRate', label: '기준금리', color: '#60a5fa' },
    { key: 'priceIndex', label: '물가지수', color: '#f59e0b', withDemandPull: true },
    { key: 'exchangeRate', label: '환율', color: '#a78bfa' },
    { key: 'unemploymentRate', label: '실업률', color: '#fb923c' },
    { key: 'aggregateReturn', label: '집계 수익률', color: '#34d399' },
  ];
  function buildPathPoints(values) {
    if (values.length === 0) return { line: '', points: [] };
    const min = Math.min(...values);
    const max = Math.max(...values);
    const range = max - min || 1;
    const W = 100;
    const H = 28;
    const pad = 2;
    const xs = values.map((_, i) => values.length === 1 ? W / 2 : (i / (values.length - 1)) * (W - pad * 2) + pad);
    const ys = values.map((v) => H - pad - ((v - min) / range) * (H - pad * 2));
    const line = xs.map((x, i) => `${i === 0 ? 'M' : 'L'} ${x.toFixed(2)} ${ys[i].toFixed(2)}`).join(' ');
    return { line, points: xs.map((x, i) => ({ x, y: ys[i] })), W, H };
  }
  function buildDemandPullArea(timelineData) {
    const pi = timelineData.map((p) => Number(p.priceIndex) || 1.0);
    const dp = timelineData.map((p) => Number(p.demandPullDelta) || 0);
    let acc = 0;
    const ratios = dp.map((d) => { acc += d; return acc; });
    if (Math.max(...ratios) <= 0) return null;
    const min = Math.min(...pi);
    const max = Math.max(...pi);
    const range = max - min || 1;
    const W = 100;
    const H = 28;
    const pad = 2;
    const xs = pi.map((_, i) => pi.length === 1 ? W / 2 : (i / (pi.length - 1)) * (W - pad * 2) + pad);
    const ysTop = pi.map((v) => H - pad - ((v - min) / range) * (H - pad * 2));
    const piRise = pi[pi.length - 1] - pi[0];
    const dpRise = ratios[ratios.length - 1];
    if (piRise <= 0) return null;
    const dpRatio = Math.min(1, Math.max(0, dpRise / piRise));
    if (dpRatio <= 0) return null;
    const baselineY = H - pad;
    const fillHeight = (H - pad * 2) * dpRatio;
    const ysFillTop = ysTop.map((y) => Math.max(y, baselineY - fillHeight));
    const path = [
      `M ${xs[0].toFixed(2)} ${baselineY.toFixed(2)}`,
      ...xs.map((x, i) => `L ${x.toFixed(2)} ${ysFillTop[i].toFixed(2)}`),
      `L ${xs[xs.length - 1].toFixed(2)} ${baselineY.toFixed(2)}`,
      'Z',
    ].join(' ');
    return { path, ratio: dpRatio };
  }
  return (
    <section className={compact ? 'macro-timeline compact' : 'macro-timeline'} aria-label={title}>
      <header className="macro-timeline-head">
        <strong>{title}</strong>
        <span>{timeline.length}라운드 · 점선은 거시 경보 발동 라운드</span>
      </header>
      <div className="macro-timeline-grid">
        {series.map(({ key, label, color, withDemandPull }) => {
          const values = timeline.map((p) => Number(p[key]) || 0);
          const { line, points, W = 100, H = 28 } = buildPathPoints(values);
          const last = values[values.length - 1];
          const first = values[0];
          const delta = values.length > 1 ? last - first : 0;
          const deltaTone = delta > 0 ? 'up' : delta < 0 ? 'down' : 'flat';
          const dpArea = withDemandPull ? buildDemandPullArea(timeline) : null;
          return (
            <div className="macro-timeline-cell" key={key}>
              <div className="macro-timeline-cell-head">
                <span className="macro-timeline-label">{label}</span>
                <strong className="macro-timeline-value">{formatters[key](last)}</strong>
              </div>
              <svg className="macro-timeline-svg" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
                {dpArea ? (<path d={dpArea.path} fill={color} opacity="0.18" />) : null}
                <path d={line} fill="none" stroke={color} strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
                {points && points.map((pt, i) => {
                  const point = timeline[i];
                  if (!point?.hasMacroAlert) return null;
                  return (
                    <line key={`marker-${key}-${i}`} x1={pt.x} y1={0} x2={pt.x} y2={H} stroke="#f97316" strokeWidth="0.6" strokeDasharray="1.2 1.2" opacity="0.7" />
                  );
                })}
                {points && points.length > 0 ? (
                  <circle cx={points[points.length - 1].x} cy={points[points.length - 1].y} r="1.4" fill={color} />
                ) : null}
              </svg>
              <div className={`macro-timeline-delta ${deltaTone}`}>
                {delta === 0 ? '변동 없음' : `${delta >= 0 ? '+' : ''}${formatters[key](Math.abs(delta)).replace('-', '')}`}
                {withDemandPull && dpArea ? (
                  <span className="macro-timeline-dp-note"> · 수요견인 비중 {(dpArea.ratio * 100).toFixed(0)}%</span>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>
      <div className="sr-only">
        <table aria-label={`${title} 라운드별 값`}>
          <thead>
            <tr>
              <th>라운드</th>
              {series.map((s) => <th key={s.key}>{s.label}</th>)}
            </tr>
          </thead>
          <tbody>
            {timeline.map((p) => (
              <tr key={`sr-${p.round}`}>
                <td>R{p.round}</td>
                {series.map((s) => <td key={`sr-${p.round}-${s.key}`}>{formatters[s.key](p[s.key])}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function Sparkline({ history, color }) {
  const width = 150;
  const height = 48;
  const min = Math.min(...history);
  const max = Math.max(...history);
  const range = max - min || 1;
  const points = history
    .map((value, index) => {
      const x = (index / (history.length - 1 || 1)) * width;
      const y = height - ((value - min) / range) * (height - 8) - 4;
      return `${x},${y}`;
    })
    .join(' ');

  return (
    <svg className="sparkline" viewBox={`0 0 ${width} ${height}`} role="img" aria-label="가격 추이">
      <polyline points={points} fill="none" stroke={color} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function getEventKey(event) {
  return event.templateId ?? event.id;
}

function getSimpleExplanation(event) {
  if (isCorporateRiskEvent(event)) {
    return '기업 리스크 = 시장 전체가 아니라 선택한 기업 하나에 직접 영향';
  }

  const explanations = {
    'rate-up': '금리 인상 = 돈을 빌리는 비용 증가',
    'rate-down': '금리 인하 = 돈을 빌리는 부담 감소',
    'deposit-special': '예금 특판 = 안전하게 받을 수 있는 이자 증가',
    'growth-boom': '경기 호황 = 소비와 기업 투자가 함께 좋아짐',
    'recession-risk': '경기 침체 우려 = 소비와 기업 투자가 둔화될 가능성',
    'jobs-improve': '고용 개선 = 가계 소득과 소비 여력 증가',
    'unemployment-worse': '실업률 악화 = 소비 둔화와 신용위험 우려',
    'inflation-cool': '물가 둔화 = 금리 부담 완화 기대',
    'inflation-rebound': '물가 재상승 = 금리와 원가 부담 증가',
    'fx-stabilize': '환율 안정 = 수입 비용과 금융시장 불안 완화',
    'fx-volatility': '환율 불안 = 수출입 손익과 외국인 자금 불확실성',
    'property-ease': '부동산 규제 완화 = 집이나 건물을 사기 쉬워짐',
    'property-tighten': '부동산 규제 강화 = 대출과 거래 부담 증가',
    'us-rally': '미국 증시 강세 = 글로벌 투자 분위기 개선',
    'korea-export': '한국 수출 호조 = 국내 기업 실적 기대 증가',
    rare: '희토류 통제 = 핵심 원재료 공급 불안',
    housing: '인프라 예산 확대 = 정부가 관련 산업에 돈을 더 씀',
    'green-subsidy': '친환경 보조금 확대 = 재생에너지 수요 기대 증가',
    'us-regulation': '미국 기술 규제 = 미국 기업 성장 부담',
    'drug-breakthrough': '신약 승인 기대 = 미래 매출 가능성 확대',
    'drug-setback': '임상 실패 우려 = 미래 매출 기대 약화',
    'fx-spike': '환율 급등 = 수출입 기업의 손익 변화',
    'korea-us-chip-tension': '국가 간 반도체 갈등 = 공급망 불확실성 증가',
    'oil-supply-shock': '산유국 감산 = 원유 공급 기대 변화',
    'oil-supply-relief': '원유 공급 안정 = 에너지 비용 부담 완화 기대',
    'grain-shock': '곡물 공급 충격 = 식품 원가와 물가 불확실성 증가',
    'grain-relief': '곡물 공급 안정 = 식품 원가 부담 완화 기대',
    'us-yield-spike': '미국 국채금리 급등 = 글로벌 돈값 상승',
    'us-yield-cooldown': '미국 국채시장 안정 = 장기 금리 부담 완화',
    'em-credit-stress': '신흥국 신용위험 = 높은 이자 뒤의 상환 위험 부각',
    'em-credit-relief': '신흥국 신용안정 = 상환 불안 일부 완화',
    'war-risk': '지정학적 긴장 = 공급망과 안전자산 선호 변화',
    'peace-progress': '지정학 완화 = 물류와 위험자산 심리 회복',
    'election-risk': '정치 불확실성 = 정책 방향 예측 어려움',
    'policy-stability': '정책 불확실성 완화 = 투자 계획 세우기 쉬워짐',
    'argentina-reform': '개혁안 충돌 = 국가 신용위험 확대',
    'emergency-stimulus': '긴급 경기부양 = 정부와 중앙은행이 돈을 풀어 경기 하락을 막으려는 상황',
    'wage-spiral': '임금-물가 악순환 = 임금 상승이 물가 상승으로 이어지는 상황',
    'credit-crunch': '신용경색 = 돈 빌리기가 어려워져 기업과 가계가 위축되는 상황',
    'liquidity-flood': '유동성 과잉 = 시장에 돈이 너무 많이 풀려 자산 가격이 과열되는 상황',
    'fx-intervention': '외환시장 개입 = 환율 급등을 막기 위해 정부가 달러를 푸는 상황',
    'realty-cooling-policy': '부동산 과열 억제 = 집값 상승을 막기 위해 대출·규제를 조이는 상황',
  };

  return explanations[getEventKey(event)] ?? '뉴스가 투자자의 기대를 바꾸면 가격도 움직일 수 있습니다.';
}

// 학생 몰입을 위한 수업용 가상 뉴스 취재 노트. 실존 언론사·인물의 보도가 아니며,
// 등록된 세부 헤드라인과 결합해 학생 화면·교사 화면·라운드 해설에서 함께 사용한다.
const eventNewsroomDetails = {
  'rate-up': {
    dateline: '서울 금융시장',
    scene: '채권시장에서는 금리 상승을 반영한 매물이 늘었고, 은행 창구에는 예금금리를 묻는 문의가 이어졌습니다. 대출 의존도가 높은 성장기업과 부동산 관련주는 자금조달 부담을 먼저 반영하는 모습입니다.',
    quote: '이번 결정은 단순히 예금 이자가 오르는 뉴스가 아니라, 기업과 가계가 앞으로 치러야 할 돈의 가격이 높아졌다는 뜻입니다.',
    watch: '대출금리, 은행 예대마진, 주택 거래량, 성장기업 부채비율',
  },
  'rate-down': {
    dateline: '서울 금융시장',
    scene: '시장금리 하락 기대가 퍼지며 장기 자금을 많이 쓰는 성장기업과 부동산 관련 자산에 매수세가 유입됐습니다. 반면 은행주는 이자수익 둔화 가능성을 따져보는 분위기입니다.',
    quote: '금리 인하는 모든 자산에 똑같은 호재가 아닙니다. 빚 부담이 줄어드는 기업과 이자수익이 줄어드는 금융회사의 표정이 다를 수 있습니다.',
    watch: '기업대출 증가율, 주택담보대출, 은행 순이자마진, 소비심리',
  },
  'deposit-special': {
    dateline: '시중은행 창구',
    scene: '한정 판매 고금리 상품이 공개되자 만기를 앞둔 예금 자금과 투자 대기자금이 은행으로 이동했습니다. 증권시장에서는 위험자산에 들어올 신규 자금이 줄어들 수 있다는 경계가 나타났습니다.',
    quote: '은행의 특판은 중앙은행의 기준금리 인상과 다릅니다. 다만 투자자가 비교하는 안전수익률을 높여 주식의 매력을 낮출 수 있습니다.',
    watch: '특판 한도와 기간, 예금 잔액, 증시 고객예탁금, 은행 조달비용',
  },
  'growth-boom': {
    dateline: '서울 산업·소비 현장',
    scene: '유통·여행·설비투자 지표가 함께 개선되면서 기업들이 매출 전망을 높이기 시작했습니다. 안전자산보다 경기 회복의 혜택을 직접 받는 업종으로 자금이 옮겨가는 모습입니다.',
    quote: '호황의 핵심은 뉴스 한 건이 아니라 소비, 고용, 투자가 같은 방향으로 움직이는지에 있습니다.',
    watch: '소매판매, 설비투자, 기업이익 전망, 장기금리',
  },
  'recession-risk': {
    dateline: '서울 경제부',
    scene: '기업 주문과 소비 지표가 둔화했다는 소식에 경기민감 업종의 실적 전망이 낮아졌습니다. 투자자들은 현금흐름이 안정적인 자산과 국채로 이동할지를 검토하고 있습니다.',
    quote: '침체 우려는 현재 매출보다 앞으로 주문이 줄어들 가능성을 먼저 가격에 반영하게 만듭니다.',
    watch: '제조업 신규주문, 소비심리, 실업률, 기업 현금보유액',
  },
  'jobs-improve': {
    dateline: '고용시장 현장',
    scene: '채용 공고와 취업자 수가 늘면서 여행·외식·콘텐츠 소비가 회복될 것이란 전망이 나왔습니다. 은행권도 가계의 대출 상환 능력이 개선될지 주목하고 있습니다.',
    quote: '고용이 늘면 월급을 받는 가구가 많아지고, 그 소득이 다시 소비와 기업 매출로 이어질 수 있습니다.',
    watch: '취업자 수, 임금상승률, 카드 사용액, 연체율',
  },
  'unemployment-worse': {
    dateline: '고용시장 현장',
    scene: '채용 축소와 실업률 상승 소식에 소비 관련 기업의 매출 전망이 낮아졌습니다. 금융시장에서는 가계대출 연체와 부동산 거래 위축 가능성까지 함께 점검하는 분위기입니다.',
    quote: '실업률은 한 사람의 일자리 문제를 넘어 소비, 대출 상환, 기업 매출을 연결하는 경기 신호입니다.',
    watch: '실업급여 신청, 소매판매, 가계대출 연체율, 주택 거래량',
  },
  'inflation-cool': {
    dateline: '물가·채권시장',
    scene: '원재료와 서비스 가격 상승세가 둔화했다는 발표 뒤 추가 금리 인상 우려가 낮아졌습니다. 채권과 성장주에서는 미래 이익의 현재가치를 다시 높게 평가하려는 움직임이 나타났습니다.',
    quote: '물가가 안정되면 기업 원가뿐 아니라 시장이 적용하는 할인율도 낮아질 수 있습니다.',
    watch: '소비자물가, 근원물가, 국채금리, 원자재 가격',
  },
  'inflation-rebound': {
    dateline: '물가·채권시장',
    scene: '에너지와 생활물가가 다시 오르면서 기업의 비용 부담과 추가 긴축 우려가 동시에 커졌습니다. 원가를 판매가격에 전가하기 어려운 기업부터 실적 전망이 흔들리고 있습니다.',
    quote: '물가 재상승은 비용 증가와 높은 금리라는 두 경로로 기업가치를 압박할 수 있습니다.',
    watch: '에너지 가격, 근원물가, 기준금리 전망, 기업 영업이익률',
  },
  'fx-stabilize': {
    dateline: '서울 외환시장',
    scene: '원/달러 환율의 급한 움직임이 진정되면서 달러로 원재료를 사는 항공·식품 기업의 비용 불안이 줄었습니다. 외국인 투자자도 환차손 위험을 다시 계산하고 있습니다.',
    quote: '환율 안정은 방향보다 예측 가능성이 높아졌다는 점이 중요합니다. 기업이 가격과 비용 계획을 세우기 쉬워집니다.',
    watch: '원/달러 변동폭, 외국인 순매수, 수입단가, 달러 부채',
  },
  'fx-volatility': {
    dateline: '서울 외환시장',
    scene: '환율이 짧은 시간에 크게 출렁이자 수출기업과 수입기업의 희비가 엇갈렸습니다. 항공·식품업체는 비용 추정이 어려워졌고 외국인 자금 흐름도 불안정해졌습니다.',
    quote: '환율은 오르느냐 내리느냐뿐 아니라 얼마나 빠르게 움직이느냐도 기업 실적에 영향을 줍니다.',
    watch: '환율 일중 변동폭, 외국인 자금, 수출비중, 원재료 수입비중',
  },
  'property-ease': {
    dateline: '주택·건설시장',
    scene: '대출과 거래 규제 완화 기대에 매수 문의가 늘고 건설사의 신규 사업 전망도 개선됐습니다. 은행권은 주택담보대출 수요가 실제 계약으로 이어질지 살피고 있습니다.',
    quote: '규제 완화 발표만으로 가격이 오를 수 있지만, 거래량과 대출 실행이 뒤따라야 흐름이 오래갑니다.',
    watch: '주택 거래량, 미분양, 주택담보대출, 건설사 수주잔고',
  },
  'property-tighten': {
    dateline: '주택·건설시장',
    scene: '대출 한도 축소와 세금 부담 우려로 매수자들이 계약을 미루기 시작했습니다. 건설·인프라 기업은 분양과 신규 수주가 늦어질 가능성을 반영하고 있습니다.',
    quote: '부동산 규제는 가격보다 거래량을 먼저 줄일 수 있고, 그 충격이 건설과 금융으로 이어질 수 있습니다.',
    watch: '거래량, 미분양, 대출 승인액, 건설사 현금흐름',
  },
  'us-rally': {
    dateline: '뉴욕 증시 마감',
    scene: '미국 대형 기술주에 매수세가 몰리며 대표지수가 강세를 보였고, 아시아 시장에도 위험자산 선호가 번졌습니다. 다만 상승이 일부 대형 종목에 집중됐는지가 변수로 남았습니다.',
    quote: '지수가 올랐다는 사실과 시장 전체 기업의 실적이 좋아졌다는 것은 같은 말이 아닙니다.',
    watch: '상승 종목 수, 대형 기술주 비중, 미국 국채금리, 원/달러 환율',
  },
  'korea-export': {
    dateline: '부산항·수출 산업',
    scene: '반도체·자동차·배터리 수출 주문이 늘었다는 소식에 국내 제조업의 매출 회복 기대가 커졌습니다. 물동량 증가가 은행 대출과 설비투자로 이어질지도 관심입니다.',
    quote: '수출 금액뿐 아니라 판매량, 환율, 원가를 함께 봐야 기업의 실제 이익 증가를 판단할 수 있습니다.',
    watch: '수출 물량, 무역수지, 원/달러 환율, 제조업 영업이익률',
  },
  rare: {
    dateline: '글로벌 공급망',
    scene: '핵심 광물의 수출 허가가 늦어지면서 반도체·전기차·재생에너지 기업들이 재고 확보에 나섰습니다. 대체 공급처를 구하지 못한 기업은 생산 차질과 원가 상승을 동시에 걱정하고 있습니다.',
    quote: '작은 비중의 원재료라도 대체가 어렵다면 완제품 생산 전체를 멈추게 할 수 있습니다.',
    watch: '핵심 광물 재고, 대체 공급 계약, 소재 가격, 기업 원자재 의존도',
  },
  housing: {
    dateline: '정부 예산·건설 현장',
    scene: '도로·철도·데이터센터 사업 일정이 공개되자 관련 건설사와 설비기업의 수주 기대가 높아졌습니다. 시장은 발표된 예산이 실제 발주와 공사로 이어지는 속도를 살피고 있습니다.',
    quote: '예산 발표는 출발점입니다. 기업 실적에는 수주, 착공, 대금 지급이 차례로 확인돼야 합니다.',
    watch: '예산 집행률, 신규 수주, 착공 일정, 원자재·인건비',
  },
  'green-subsidy': {
    dateline: '친환경 산업 현장',
    scene: '전기차와 재생에너지 지원 확대 논의에 설비·배터리 수요 기대가 커졌습니다. 반대로 화석연료 관련 기업은 장기 수요 감소 가능성을 가격에 반영하기 시작했습니다.',
    quote: '보조금은 수요를 앞당길 수 있지만, 지원 기간과 기업의 원가 경쟁력이 함께 확인돼야 합니다.',
    watch: '지원 대상과 기간, 전기차 판매량, 설비 수주, 정책 종료 후 수익성',
  },
  'us-regulation': {
    dateline: '워싱턴·뉴욕',
    scene: '반독점과 AI 규제 논의가 확대되자 미국 기술기업의 법률 비용과 사업 확장 속도에 대한 우려가 커졌습니다. 투자자들은 법안의 적용 대상과 시행 시점을 구분해 보고 있습니다.',
    quote: '규제 논의와 실제 시행 사이에는 시간이 있습니다. 어떤 기업의 어떤 사업이 대상인지가 주가 반응을 가릅니다.',
    watch: '법안 적용 대상, 시행 시점, 규제 대응 비용, 미국 기술주 비중',
  },
  'drug-breakthrough': {
    dateline: '바이오 연구 현장',
    scene: '임상 데이터와 승인 기대가 알려지자 아직 매출이 크지 않은 바이오 기업에 매수세가 몰렸습니다. 시장은 보도자료 제목보다 환자 수와 부작용, 통계적 유의성을 확인하려 하고 있습니다.',
    quote: '신약 뉴스는 성공 확률과 성공했을 때의 시장 규모가 동시에 가격에 반영됩니다.',
    watch: '임상 단계, 환자 수, 효능·부작용, 승인 일정과 현금보유액',
  },
  'drug-setback': {
    dateline: '바이오 연구 현장',
    scene: '임상 일정 지연과 안전성 우려가 나오며 미래 매출 기대가 빠르게 낮아졌습니다. 추가 시험 비용이 늘 경우 기업이 새 자금을 조달해야 할 가능성도 제기됐습니다.',
    quote: '매출이 아직 없는 바이오 기업은 한 번의 임상 결과가 기업가치 대부분을 바꿀 수 있습니다.',
    watch: '실패 원인, 추가 임상 비용, 현금 소진 속도, 대체 후보물질',
  },
  'fx-spike': {
    dateline: '서울 외환시장 긴급판',
    scene: '원/달러 환율이 급등하자 달러 매출이 많은 수출기업과 달러 비용이 큰 항공·식품기업의 주가가 엇갈렸습니다. 해외자산의 원화 환산가치도 빠르게 변했습니다.',
    quote: '환율 급등은 수출기업에 무조건 호재가 아닙니다. 원재료와 달러 부채까지 함께 계산해야 합니다.',
    watch: '달러 매출·비용, 외화부채, 항공유 가격, 외국인 자금 유출',
  },
  'korea-us-chip-tension': {
    dateline: '서울·워싱턴 공급망',
    scene: '반도체 장비와 보조금 조건을 둘러싼 갈등으로 기업들의 투자 일정이 불투명해졌습니다. 어느 국가의 생산시설과 고객에 노출돼 있는지에 따라 종목별 반응이 달라졌습니다.',
    quote: '반도체 갈등은 기술력뿐 아니라 생산지역, 장비 공급, 정부 보조금 조건을 함께 봐야 합니다.',
    watch: '수출 제한 품목, 생산지역, 장비 조달, 보조금 조건',
  },
  'oil-supply-shock': {
    dateline: '국제 원유시장',
    scene: '산유국 감산과 운송 차질 우려로 원유 가격지수 매수세가 강해졌습니다. 정유사는 판매가격 상승 가능성과 원유 조달비용 증가를 함께 계산하고, 항공사는 유류비 부담을 경계하고 있습니다.',
    quote: '유가 상승은 에너지 기업의 매출을 높일 수 있지만 모든 관련 기업의 이익을 자동으로 늘리지는 않습니다.',
    watch: '산유국 생산량, 원유 재고, 운송로, 정제마진과 항공유 가격',
  },
  'oil-supply-relief': {
    dateline: '국제 원유시장',
    scene: '증산과 재고 증가 소식에 공급 부족 우려가 낮아지며 원유 가격이 안정됐습니다. 항공·식품기업은 비용 부담 완화를 기대하지만 정유사는 판매가격과 마진 하락을 살피고 있습니다.',
    quote: '유가 하락은 소비기업에는 비용 호재지만 에너지 생산·정유기업에는 수익성 부담이 될 수 있습니다.',
    watch: '원유 재고, 증산 이행률, 정제마진, 운송·포장 비용',
  },
  'grain-shock': {
    dateline: '글로벌 곡물시장',
    scene: '가뭄·수출 제한·운송 차질 우려로 밀과 옥수수 선물 가격이 뛰었습니다. 식품기업은 재고가 소진된 뒤 높아진 원가가 제품가격에 반영될 가능성을 점검하고 있습니다.',
    quote: '곡물 가격 충격은 선물시장에서 시작해 식품 원가와 소비자물가로 시차를 두고 전달됩니다.',
    watch: '작황, 수출 제한, 비료 가격, 식품기업 원재료 재고',
  },
  'grain-relief': {
    dateline: '글로벌 곡물시장',
    scene: '강수량 개선과 수출 정상화 소식에 곡물 공급 우려가 완화됐습니다. 식품기업은 낮아진 선물가격이 실제 구매계약 단가에 반영되는 시점을 기다리고 있습니다.',
    quote: '원재료 가격이 내려도 기존에 비싸게 사둔 재고가 남아 있으면 기업 이익은 천천히 회복될 수 있습니다.',
    watch: '수확량 전망, 수출 물량, 구매계약 가격, 재고 회전기간',
  },
  'us-yield-spike': {
    dateline: '뉴욕 채권시장',
    scene: '미국 장기 국채 매물이 늘며 금리가 급등했고, 미래 이익 비중이 큰 성장주와 고위험 채권의 할인율 부담이 커졌습니다. 은행주는 금리 수익과 보유채권 평가손실을 함께 따지고 있습니다.',
    quote: '국채금리는 전 세계 자산가격이 비교하는 기준 수익률이어서 미국 밖의 자산에도 영향을 줍니다.',
    watch: '10년물 금리, 국채 입찰, 미국 물가, 성장주 밸류에이션',
  },
  'us-yield-cooldown': {
    dateline: '뉴욕 채권시장',
    scene: '물가 둔화와 재정 우려 완화로 미국 장기 금리가 안정되자 채권 가격이 회복됐습니다. 성장기업도 미래 이익에 적용되는 할인율 부담이 낮아졌다는 평가를 받았습니다.',
    quote: '금리 안정이 지속되려면 한 번의 지표보다 물가와 재정 흐름이 같은 방향을 보여야 합니다.',
    watch: '10년물 금리, 근원물가, 재정적자, 연준 발언',
  },
  'em-credit-stress': {
    dateline: '신흥국 채권시장',
    scene: '저신용 국가의 상환 능력에 의문이 커지며 고금리 채권에서 자금이 빠져나갔습니다. 투자자들은 높은 쿠폰 이자가 원금 손실 위험을 보상할 수 있는지 다시 계산하고 있습니다.',
    quote: '높은 이자는 선물이 아니라 높은 상환 위험을 감수하는 대가일 수 있습니다.',
    watch: '외환보유액, 국가부채, 신용등급, IMF 협상과 만기 일정',
  },
  'em-credit-relief': {
    dateline: '신흥국 채권시장',
    scene: '국제기구 협상과 재정 개선 신호에 고위험 채권의 상환 불안이 낮아졌습니다. 다만 단기 유동성 지원이 장기 재정 문제까지 해결했는지는 의견이 엇갈립니다.',
    quote: '신용 회복은 발표보다 실제 외화 유입과 재정수지 개선으로 확인해야 합니다.',
    watch: '외환보유액, 재정수지, 신용등급 전망, 다음 채권 만기',
  },
  'war-risk': {
    dateline: '국제 분쟁지역·시장',
    scene: '군사적 긴장과 운송로 차질 우려로 원유·곡물 가격이 오르고 항공·물류기업의 비용 부담이 커졌습니다. 투자자들은 위험자산을 줄이고 국채 등 안전자산을 찾기 시작했습니다.',
    quote: '전쟁 뉴스는 실제 공급 차질과 투자심리 위축이라는 두 경로로 시장을 움직입니다.',
    watch: '운송로 통제, 원유·곡물 공급, 항공편, 휴전 협상',
  },
  'peace-progress': {
    dateline: '국제 외교·시장',
    scene: '휴전 협상과 운송 정상화 기대가 커지며 항공·물류 비용 부담이 낮아졌습니다. 전쟁 프리미엄이 붙었던 원유와 안전자산에서는 일부 차익실현 움직임이 나타났습니다.',
    quote: '긴장 완화 보도는 합의 서명, 현장 이행, 운송 정상화가 확인될 때 신뢰도가 높아집니다.',
    watch: '휴전 이행, 운송로 재개, 원유 공급, 난민·물류 정상화',
  },
  'election-risk': {
    dateline: '정치·정책 현장',
    scene: '선거 결과에 따라 세금·규제·재정지출 방향이 달라질 수 있다는 전망에 정책 민감 업종의 변동성이 커졌습니다. 기업들은 투자 결정을 미루며 결과를 기다리고 있습니다.',
    quote: '시장은 어느 후보가 좋은지보다 정책이 얼마나 크게 바뀌고 예측하기 어려운지를 가격에 반영합니다.',
    watch: '공약의 재원, 규제 대상, 의회 구성, 정책 시행 가능성',
  },
  'policy-stability': {
    dateline: '정치·정책 현장',
    scene: '세금과 규제 방향이 명확해지면서 기업들이 보류했던 투자계획을 다시 검토하기 시작했습니다. 은행·건설 등 정책 민감 업종의 불확실성 할인도 완화되는 모습입니다.',
    quote: '기업은 유리한 정책뿐 아니라 예측 가능한 정책에서도 투자 결정을 내리기 쉬워집니다.',
    watch: '법안 통과 일정, 예산 확보, 기업 투자계획, 정책 연속성',
  },
  'argentina-reform': {
    dateline: '부에노스아이레스 채권시장',
    scene: '재정 개혁안과 통화 안정 정책을 둘러싼 갈등으로 국채 상환 능력에 대한 우려가 커졌습니다. 높은 이자보다 외화 확보와 정치적 실행력이 더 중요한 변수로 떠올랐습니다.',
    quote: '국가채권은 정부가 세금과 외화를 확보해 약속한 돈을 갚을 수 있는지를 보는 투자입니다.',
    watch: '의회 표결, 외환보유액, IMF 협상, 신용등급과 통화가치',
  },
  'emergency-stimulus': {
    dateline: '정부·중앙은행 긴급 브리핑',
    scene: '실업률 급등에 정부 지출과 금리 인하가 동시에 발표되며 위험자산이 단기 반등했습니다. 시장은 부양책 규모보다 실제 고용과 소비가 회복되는지를 기다리고 있습니다.',
    quote: '긴급 부양책은 추락 속도를 늦출 수 있지만 경기 회복을 즉시 보장하지는 않습니다.',
    watch: '재정 집행 속도, 기준금리, 신규 고용, 소비 회복',
  },
  'wage-spiral': {
    dateline: '노동·물가 긴급판',
    scene: '구인난으로 임금이 빠르게 오르자 서비스 가격과 기업 인건비가 함께 상승했습니다. 중앙은행이 추가 긴축에 나설 수 있다는 전망도 커졌습니다.',
    quote: '임금 상승이 생산성 개선보다 빠르면 가계소득 호재가 기업 비용과 물가 부담으로 바뀔 수 있습니다.',
    watch: '임금상승률, 생산성, 서비스물가, 기업 인건비 비중',
  },
  'credit-crunch': {
    dateline: '금융시장 비상 점검',
    scene: '높은 금리와 부실 우려로 은행과 채권투자자가 대출·투자를 줄이면서 기업 자금조달이 막히기 시작했습니다. 부채가 많은 기업과 고위험 채권부터 매물이 늘었습니다.',
    quote: '신용경색은 돈의 가격이 높은 단계를 넘어, 돈을 빌리고 싶어도 빌릴 수 없는 상황입니다.',
    watch: '대출 승인율, 회사채 금리, 연체율, 기업 만기 부채',
  },
  'liquidity-flood': {
    dateline: '자산시장 과열 경보',
    scene: '낮은 금리로 풀린 자금이 성장주와 부동산에 몰리며 가격이 실적보다 빠르게 올랐습니다. 시장에서는 추가 상승 기대와 거품 붕괴 우려가 동시에 커지고 있습니다.',
    quote: '유동성은 가격을 올릴 수 있지만 기업의 실제 이익까지 자동으로 늘려 주지는 않습니다.',
    watch: '신용융자, 거래대금, 기업이익 대비 주가, 부동산 거래량',
  },
  'fx-intervention': {
    dateline: '외환당국 긴급 브리핑',
    scene: '환율 급등을 막기 위한 달러 매도 개입이 시작되자 원/달러 환율이 단기 하락하고 항공·수입기업의 비용 불안이 줄었습니다. 시장은 외환보유액을 계속 사용할 수 있는지 주목하고 있습니다.',
    quote: '시장 개입은 급한 움직임을 늦출 수 있지만 경제의 근본적인 달러 수급까지 바꾸지는 못할 수 있습니다.',
    watch: '외환보유액, 개입 지속 기간, 외국인 자금, 무역수지',
  },
  'realty-cooling-policy': {
    dateline: '정부 부동산 대책 발표',
    scene: '집값 과열에 대출 규제와 세금 강화가 발표되면서 부동산·건설·은행 관련 자산이 조정을 받았습니다. 시장은 실수요와 투기수요 중 어느 쪽이 더 크게 줄어들지 살피고 있습니다.',
    quote: '과열 억제 정책은 가격보다 대출과 거래량을 먼저 움직이며 금융권에도 영향을 줄 수 있습니다.',
    watch: '대출 한도, 거래량, 미분양, 은행 주택대출 연체율',
  },
};

function getNewsDeskLabel(event) {
  if (isCorporateRiskEvent(event)) return '기업 단독';
  const key = getEventKey(event);
  if (['rate-up', 'rate-down', 'deposit-special', 'us-yield-spike', 'us-yield-cooldown', 'credit-crunch'].includes(key)) return '금융·채권';
  if (['fx-stabilize', 'fx-volatility', 'fx-spike', 'fx-intervention'].includes(key)) return '외환';
  if (['oil-supply-shock', 'oil-supply-relief', 'grain-shock', 'grain-relief', 'rare'].includes(key)) return '원자재·공급망';
  if (['war-risk', 'peace-progress', 'election-risk', 'policy-stability'].includes(key)) return '국제·정책';
  if (['property-ease', 'property-tighten', 'housing', 'realty-cooling-policy'].includes(key)) return '부동산·정책';
  if (['drug-breakthrough', 'drug-setback', 'us-regulation', 'korea-us-chip-tension', 'green-subsidy'].includes(key)) return '산업·기술';
  if (['em-credit-stress', 'em-credit-relief', 'argentina-reform'].includes(key)) return '글로벌 채권';
  return '경제·시장';
}

function getNewsArticleData(event) {
  const key = getEventKey(event);
  const newsroom = eventNewsroomDetails[key];
  const corporateTarget = event.affectedAssets?.[0] ?? '선택 기업';
  const fallback = isCorporateRiskEvent(event)
    ? {
        dateline: `${corporateTarget} 기업 현장`,
        scene: `${corporateTarget}에 발생한 기업 고유 뉴스가 알려지며 투자자들이 매출, 비용, 현금흐름에 미칠 영향을 다시 계산하고 있습니다. 같은 업종의 다른 기업보다 해당 기업에 직접적인 주가 반응이 나타날 수 있습니다.`,
        quote: event.principle ?? '기업 고유 뉴스는 시장 전체보다 해당 기업의 미래 현금흐름과 신뢰도에 직접 영향을 줍니다.',
        watch: (event.financialLinks ?? ['매출', '영업이익률', '현금흐름', '부채비율']).join(', '),
      }
    : {
        dateline: '경제와시장 뉴스룸',
        scene: `${event.detail} 투자자들은 이 변화가 실제 기업 실적과 자산 수급으로 이어지는지 확인하고 있습니다.`,
        quote: event.principle ?? getSimpleExplanation(event),
        watch: (event.affectedAssets ?? ['관련 시장 지표']).join(', '),
      };
  const article = newsroom ?? fallback;
  return {
    ...article,
    desk: getNewsDeskLabel(event),
    badge: event.triggered ? '긴급 경보' : isCorporateRiskEvent(event) ? '기업 단독' : '시장 속보',
    edition: event.round ? `R${event.round} · 3개월 시장` : '분기 시장 프리뷰',
  };
}

function NewsArticleContent({ event, compact = false, showLead = true }) {
  const article = getNewsArticleData(event);
  return (
    <div className={compact ? 'news-article-content compact' : 'news-article-content'}>
      <div className="news-article-meta">
        <b>{article.badge}</b>
        <span>경제와시장 뉴스룸 · {article.desk} · {article.edition}</span>
      </div>
      {showLead ? <p className="news-article-lead"><strong>{article.dateline}</strong> — {event.detail}</p> : null}
      <p className="news-market-scene"><strong>시장 현장</strong>{article.scene}</p>
      <blockquote>
        <strong>가상 전문가 코멘트</strong>
        “{article.quote}”
      </blockquote>
      <p className="news-watch-point"><strong>다음 확인 지표</strong>{article.watch}</p>
      <small className="news-fiction-notice">수업용 가상 뉴스 · 실제 언론 보도나 투자 권유가 아닙니다.</small>
    </div>
  );
}

function NewsArticlePreview({ event }) {
  return (
    <details className="news-article-preview">
      <summary>기사 미리보기</summary>
      <NewsArticleContent event={event} compact />
    </details>
  );
}

function getCausalChain(event) {
  const chains = {
    'rate-up': ['이자가 오름', '대출 부담 증가', '부동산·성장주 부담'],
    'rate-down': ['이자가 내려감', '투자·소비 기대 증가', '부동산·성장주 선호'],
    'deposit-special': ['예금 이자 증가', '안전자산 선호', '위험자산 수요 둔화'],
    'growth-boom': ['소비·투자 증가', '기업 매출 기대 상승', '경기민감주·부동산 선호'],
    'recession-risk': ['소비·투자 둔화', '기업 이익 기대 하락', '안전자산 선호와 위험자산 부담'],
    'jobs-improve': ['고용 개선', '가계 소득·소비 기대 증가', '여행·콘텐츠·금융 상승 압력'],
    'unemployment-worse': ['실업률 상승', '소비와 대출 상환 우려', '경기민감주·부동산 하락 압력'],
    'inflation-cool': ['물가 안정', '금리 부담 완화 기대', '성장주·채권 가격 상승 압력'],
    'inflation-rebound': ['물가 재상승', '금리와 원가 부담 증가', '성장주·채권 가격 하락 압력'],
    'fx-stabilize': ['환율 변동성 완화', '수입 비용 부담 감소', '국내 투자심리 개선'],
    'fx-volatility': ['환율 변동성 확대', '수출입 손익 불확실', '항공·식품·신흥국 채권 부담'],
    'property-ease': ['규제 부담 감소', '거래 기대 증가', '부동산·건설주 선호'],
    'property-tighten': ['대출·세금 부담 증가', '거래 기대 둔화', '부동산·건설주 부담'],
    'us-rally': ['미국 대형주 기대 증가', '글로벌 투자심리 개선', '미국 ETF 상승 압력'],
    'korea-export': ['수출 증가', '기업 매출 기대 증가', 'KOSPI·제조업 상승 압력'],
    rare: ['원재료 공급 불안', '생산 비용 증가', '제조업 하락 압력'],
    housing: ['정부 투자 확대', '수주 기대 증가', '인프라·부동산 상승 압력'],
    'green-subsidy': ['정책 지원 확대 기대', '친환경 설비 수요 증가', '재생에너지·전기차 선호'],
    'us-regulation': ['미국 규제 강화', '비용·성장 부담', '미국 기술주 하락 압력'],
    'drug-breakthrough': ['임상·승인 기대 확대', '미래 매출 기대 상승', '헬스케어 강세 가능성'],
    'drug-setback': ['임상 차질·약가 우려', '미래 매출 기대 하락', '헬스케어 변동성 확대'],
    'fx-spike': ['달러 강세', '수출입 손익 변화', '업종별 주가 차별화'],
    'korea-us-chip-tension': ['정책 갈등', '수출·보조금 불확실', '반도체주 하락 압력'],
    'oil-supply-shock': ['원유 공급 우려', '에너지 비용 기대 변화', '유가 민감 산업 변동성 확대'],
    'oil-supply-relief': ['원유 공급 안정 기대', '에너지 비용 부담 완화', '항공·식품 심리 개선'],
    'grain-shock': ['곡물 공급 우려', '식품 원가·물가 부담', '식량 민감 자산 변동성 확대'],
    'grain-relief': ['곡물 공급 안정 기대', '식품 원가 완화', '물가 부담 일부 둔화'],
    'us-yield-spike': ['미국 금리 상승', '채권 가격·할인율 부담', '성장자산·고위험채 변동성 확대'],
    'us-yield-cooldown': ['장기 금리 안정', '채권 가격 회복', '성장자산 할인율 부담 완화'],
    'em-credit-stress': ['상환 위험 부각', '위험자산 회피', '고위험 채권 부담·안전자산 선호'],
    'em-credit-relief': ['상환 불안 완화', '위험자산 심리 회복', '고위험 채권 반등 가능성'],
    'war-risk': ['군사 긴장 확대', '원자재·물류 불안', '안전자산 선호와 위험자산 부담'],
    'peace-progress': ['군사 긴장 완화', '물류·공급망 안정 기대', '위험자산 심리 회복'],
    'election-risk': ['정책 방향 불확실', '투자 심리 위축', '정책 민감 업종 변동성 확대'],
    'policy-stability': ['정책 방향 명확화', '투자 계획 정상화', '정책 민감 업종 할인 완화'],
    'argentina-reform': ['재정 개혁 불확실', '통화·신용위험 확대', '고위험 국채 부담'],
  };

  return chains[getEventKey(event)] ?? ['뉴스 발생', '기대 변화', '가격 변동'];
}

function getFinancialLinks(event) {
  const links = {
    'rate-up': ['부채비율', '금리 민감도', '현금보유', '대출 의존도'],
    'rate-down': ['성장성', '금리 민감도', '투자 계획', '부동산 지수'],
    'deposit-special': ['예금금리', '안정성', '현금흐름', '위험자산 선호'],
    'growth-boom': ['경기민감도', '영업이익률', '고용', '소비심리'],
    'recession-risk': ['경기민감도', '현금보유', '고용', '안전자산 선호'],
    'jobs-improve': ['실업률', '소비심리', '매출 성장', '대출 수요'],
    'unemployment-worse': ['실업률', '소비심리', '신용위험', '현금흐름'],
    'inflation-cool': ['물가', '할인율', '원자재 의존도', '금리 민감도'],
    'inflation-rebound': ['물가', '원자재 의존도', '부채비율', '금리 민감도'],
    'fx-stabilize': ['환율노출', '해외 비용', '수출비중', '달러 자산'],
    'fx-volatility': ['환율노출', '달러 부채', '수출비중', '해외 비용'],
    'property-ease': ['대출 의존도', '부동산 민감도', '수주 기대', '가계부채'],
    'property-tighten': ['대출 의존도', '부동산 민감도', '수주 기대', '가계부채'],
    'us-rally': ['국가노출', '성장성', '기술주 비중', '환율노출'],
    'korea-export': ['수출비중', '환율노출', '제조업 경기', '매출 성장'],
    rare: ['원자재 의존도', '공급망', 'R&D 비중', '재고 부담'],
    housing: ['수주잔고', '부채비율', '원자재 의존도', '정책 민감도'],
    'green-subsidy': ['정책 민감도', '설비 투자', '원자재 의존도', '미래 수요'],
    'us-regulation': ['국가노출', '규제 민감도', 'R&D 비중', '플랫폼 의존도'],
    'drug-breakthrough': ['R&D 비중', '임상 일정', '현금보유', '승인 가능성'],
    'drug-setback': ['R&D 비중', '임상 일정', '현금보유', '약가 규제'],
    'fx-spike': ['수출비중', '환율노출', '해외 비용', '달러 부채'],
    'korea-us-chip-tension': ['국가노출', '공급망', '수출규제', '반도체 의존도'],
    'oil-supply-shock': ['원유 가격지수', '유류비', '원자재 의존도', '물가'],
    'oil-supply-relief': ['원유 가격지수', '유류비', '원자재 의존도', '물가'],
    'grain-shock': ['곡물 가격지수', '식품 원가', '원자재 의존도', '물가'],
    'grain-relief': ['곡물 가격지수', '식품 원가', '원자재 의존도', '물가'],
    'us-yield-spike': ['금리 민감도', '부채비율', '할인율', '안전자산'],
    'us-yield-cooldown': ['금리 민감도', '부채비율', '할인율', '안전자산'],
    'em-credit-stress': ['신용위험', '통화가치', '국가 부채', '안전자산 선호'],
    'em-credit-relief': ['신용위험', '통화가치', '국가 부채', '안전자산 선호'],
    'war-risk': ['안전자산 선호', '물류비', '유류비', '공급망'],
    'peace-progress': ['안전자산 선호', '물류비', '유류비', '공급망'],
    'election-risk': ['정책 민감도', '규제 위험', '국가 부채', '환율'],
    'policy-stability': ['정책 민감도', '규제 위험', '국가 부채', '환율'],
    'argentina-reform': ['국가 신용등급', '통화가치', '재정적자', 'IMF 협상'],
  };

  return event.financialLinks ?? links[getEventKey(event)] ?? ['부채비율', '현금보유', '원자재 의존도', '국가노출'];
}

function getResultLabel(event, compact) {
  if (event.outcomeType === 'event') return compact ? '사건 실현 · 기대와 비교' : '실제 이벤트 발생 · 기대 대비 재평가';
  if (event.outcomeType === 'expectation') return compact ? '기대감이 가격을 움직였어요' : '이슈 기대감 반영';
  // Week 3 H — 반전 케이스 라벨
  if (event.outcomeType === 'reverse') return compact ? '예상이 빗나가 반대로 움직였어요' : '이슈 무산, 반대 흐름 부각';
  if (event.outcomeType === 'failed') return compact ? '무산 · 선반영 기대 재평가' : '이슈 무산 · 기대 조정';
  return event.didApply ? '영향 반영' : '영향 미반영';
}

function getResultClass(event) {
  if (event.outcomeType === 'event') return 'applied';
  if (event.outcomeType === 'expectation') return 'expectation';
  // Week 3 H — 반전 케이스 색상 클래스 (파랑 계열)
  if (event.outcomeType === 'reverse') return 'reverse';
  return 'skipped';
}

function getEventMovers(event, assets) {
  return Object.entries(event.resolvedImpact ?? event.impact)
    .map(([assetId, change]) => {
      const asset = assets.find((item) => item.id === assetId);
      return asset ? { name: asset.name, change } : null;
    })
    .filter(Boolean)
    .sort((a, b) => Math.abs(b.change) - Math.abs(a.change))
    .slice(0, 4);
}

function getImpactBreakdownRows(summary, assets) {
  const breakdown = summary?.impactBreakdown ?? summary?.macroMove?.impactBreakdown ?? {};
  const assetMap = new Map(assets.map((asset) => [asset.id, asset]));
  return Object.entries(breakdown)
    .map(([assetId, impact]) => {
      const asset = assetMap.get(assetId);
      return asset ? { asset, ...impact } : null;
    })
    .filter((row) => row && Math.abs(row.total ?? 0) >= 0.001)
    .sort((a, b) => Math.abs(b.total) - Math.abs(a.total));
}

const impactContributionLabels = [
  ['direct', '기대 대비'],
  ['macro', '거시'],
  ['financial', '재무'],
  ['passive', '시장'],
];

function ImpactBreakdown({ rows, limit = 6 }) {
  return (
    <article className="impact-breakdown-summary">
      <div className="explain-head">
        <strong>종목별 최종 변동 계산</strong>
        <b className="result-badge expectation">분기 기여도</b>
        <span>공개 가격에 이미 반영된 기대와 실제 결과의 차이, 기본 시장 변동을 합산했습니다. 배당락은 별도입니다.</span>
      </div>
      <div className="impact-breakdown-list">
        {rows.slice(0, limit).map((row) => (
          <div className="impact-breakdown-row" key={row.asset.id}>
            <div>
              <strong>{row.asset.name}</strong>
              <b className={(row.total ?? 0) >= 0 ? 'impact-total positive' : 'impact-total negative'}>
                {formatPercent((row.total ?? 0) * 100)}
              </b>
            </div>
            <div className="impact-contributions">
              {impactContributionLabels.map(([key, label]) => (
                Math.abs(row[key] ?? 0) >= 0.0005 ? (
                  <span className={(row[key] ?? 0) >= 0 ? 'positive' : 'negative'} key={key}>
                    {label} {formatPercent((row[key] ?? 0) * 100)}
                  </span>
                ) : null
              ))}
            </div>
          </div>
        ))}
      </div>
    </article>
  );
}

function formatAssetPrice(asset) {
  return asset.delisted ? '상장폐지' : formatWon(asset.price);
}

// Week 4 §2.2 Phase B — 인플레이션 체크포인트 카드
//   R4·R8·R12 종료 시점에 학생/교사 화면 모두에 노출.
//   학습 목표: "명목수익률 ≠ 실질수익률"을 숫자로 직접 체험.
//   물가의 원인은 투자수익률과 분리해 안내한다.
// Week 4 §3.6 — 체크포인트 학습 질문 패널 (객관식 1 + 자유 서술 1)
function ReflectionPrompt({ round, reflection, onReflectionChange, readOnly = false }) {
  const questionGroup = useId();
  const basePrompt = REFLECTION_PROMPTS[round];
  const legacyAnswer = basePrompt?.legacyObjective && (reflection?.promptVersion ?? 1) === 1 && Number.isInteger(reflection?.selected);
  const prompt = legacyAnswer ? { ...basePrompt, objective: basePrompt.legacyObjective } : basePrompt;
  if (!prompt) return null;
  const current = reflection || {};
  const selectedIndex = Number.isInteger(current.selected) ? current.selected : null;
  const openText = current.open ?? '';
  const isAnswered = prompt.objective ? selectedIndex !== null : openText.trim().length > 0;
  const isCorrect = prompt.objective && selectedIndex === prompt.objective.answerIndex;

  return (
    <div className="reflection-prompt" aria-label={`${prompt.title} 학습 질문`}>
      <header className="reflection-prompt-head">
        <strong>학습 질문</strong>
        <span>{prompt.title}</span>
      </header>

      {prompt.objective ? (
        <div className="reflection-objective">
          <p className="reflection-question">{prompt.objective.question}</p>
          <ul className="reflection-options" role="radiogroup" aria-label={prompt.objective.question}>
            {prompt.objective.options.map((option, idx) => {
              const isSelected = selectedIndex === idx;
              const isAnswerKey = prompt.objective.answerIndex === idx;
              let optionClass = 'reflection-option';
              if (isSelected) optionClass += ' selected';
              if (selectedIndex !== null && isAnswerKey) optionClass += ' correct';
              if (isSelected && !isAnswerKey && selectedIndex !== null) optionClass += ' wrong';
              return (
                <li key={idx} className={optionClass}>
                  <label>
                    <input
                      type="radio"
                      name={questionGroup}
                      value={idx}
                      checked={isSelected}
                      onChange={() => !readOnly && onReflectionChange(round, { ...current, selected: idx, promptVersion: legacyAnswer ? 1 : 2 })}
                      disabled={readOnly}
                    />
                    <span>{option}</span>
                  </label>
                </li>
              );
            })}
          </ul>
          {selectedIndex !== null ? (
            <p className={isCorrect ? 'reflection-feedback correct' : 'reflection-feedback wrong'}>
              {isCorrect ? '정답입니다. ' : '한 번 더 생각해 보세요. '}
              {prompt.objective.explanation}
            </p>
          ) : null}
        </div>
      ) : null}

      <div className="reflection-open">
        <label className="reflection-open-label">
          {prompt.open.label}
          {!readOnly ? (
            <span className="reflection-open-meter">{getByteLength(openText)}/{REFLECTION_OPEN_MAX_BYTES}바이트</span>
          ) : null}
        </label>
        {readOnly ? (
          openText.trim() ? (
            <p className="reflection-open-readonly">{openText}</p>
          ) : (
            <p className="reflection-open-readonly empty">작성 전</p>
          )
        ) : (
          <textarea
            className="reflection-open-input"
            value={openText}
            onChange={(event) => {
              const clamped = clampToByteLength(event.target.value, REFLECTION_OPEN_MAX_BYTES);
              onReflectionChange(round, { ...current, open: clamped });
            }}
            placeholder={prompt.open.placeholder}
            rows={2}
            aria-label={prompt.open.label}
          />
        )}
      </div>

      {isAnswered ? (
        <p className="reflection-status done">기록됨 · 회고 화면에서 다시 볼 수 있습니다.</p>
      ) : (
        <p className="reflection-status pending">{prompt.objective ? '보기를 고르고 ' : ''}한 줄 정리를 적어 보세요.</p>
      )}
    </div>
  );
}

function InflationCheckpointCard({ round, totalAsset, investedPrincipal, realPrincipal, scope, priceIndex, aggregateReturn, totalRounds = DEFAULT_TOTAL_ROUNDS, compact = false, roundReflection = null, onRoundReflectionChange = null, macroTimeline = null }) {
  if (!LEARNING_CHECKPOINT_ROUNDS.includes(round)) return null;
  if (priceIndex == null || priceIndex <= 0) return null;
  if (investedPrincipal == null || investedPrincipal <= 0) return null;

  const cumulativeInflationPct = (priceIndex - 1) * 100;
  const nominalReturnPct = ((totalAsset - investedPrincipal) / investedPrincipal) * 100;
  const realNetWorth = totalAsset / priceIndex;
  const realReturnPct = getInvestmentReturnRate(realNetWorth, realPrincipal);
  const purchasingPowerChange = realNetWorth - totalAsset;
  const gapPct = nominalReturnPct - realReturnPct;
  const yearLabel = round === 4 ? '1년' : round === 8 ? '2년' : '3년';
  const closingMessage = round < totalRounds
    ? '다음 분기에는 물가 변화를 고려해 현금·예금·투자 비중을 정해 보세요.'
    : '최종 결과에서는 통장에 찍힌 숫자와 실제 구매력을 함께 비교해 보세요.';

  const marketReturnNote = aggregateReturn == null ? '' : `학급 합산 투자수익률은 ${(aggregateReturn * 100).toFixed(1)}%입니다. 물가는 학생 수익률과 독립된 경기·공급·환율·금리 조건으로 계산합니다.`;

  return (
    <section className={compact ? 'inflation-checkpoint-card compact' : 'inflation-checkpoint-card'} aria-label={`R${round} 인플레이션 체크포인트`}>
      <header className="inflation-checkpoint-head">
        <strong>R{round} · {yearLabel} 구매력 점검{scope ? ` · ${scope}` : ''}</strong>
        <span>명목수익률과 실질수익률을 비교해 보세요.</span>
      </header>
      <div className="inflation-checkpoint-grid">
        <div className="inflation-row">
          <span>받은 원금 합계</span>
          <strong>{formatWon(investedPrincipal)}</strong>
        </div>
        <div className="inflation-row">
          <span>현재 순자산 (명목)</span>
          <strong>{formatWon(totalAsset)} <em className={nominalReturnPct >= 0 ? 'pos' : 'neg'}>({nominalReturnPct >= 0 ? '+' : ''}{nominalReturnPct.toFixed(1)}%)</em></strong>
        </div>
        <div className="inflation-row">
          <span>물가지수</span>
          <strong>{priceIndex.toFixed(3)} <em className="neutral">({cumulativeInflationPct >= 0 ? '+' : ''}{cumulativeInflationPct.toFixed(1)}%)</em></strong>
        </div>
        <div className="inflation-row real">
          <span>실질 순자산</span>
          <strong>{formatWon(Math.round(realNetWorth))} <em className={realReturnPct >= 0 ? 'pos' : 'neg'}>({realReturnPct >= 0 ? '+' : ''}{realReturnPct.toFixed(1)}%)</em></strong>
        </div>
        <div className="inflation-row loss">
          <span>물가에 따른 구매력 변화</span>
          <strong className={purchasingPowerChange < 0 ? 'neg' : purchasingPowerChange > 0 ? 'pos' : 'neutral'}>{formatWon(purchasingPowerChange)}</strong>
        </div>
      </div>
      <p className="inflation-checkpoint-note">
        받은 원금을 각 지급 시점의 물가로 환산하면 {formatWon(realPrincipal)}입니다. 명목수익률은 {nominalReturnPct >= 0 ? '+' : ''}{nominalReturnPct.toFixed(1)}%, 실질수익률은 {realReturnPct >= 0 ? '+' : ''}{realReturnPct.toFixed(1)}%입니다.
        명목과 실질 수익률의 차이는 <strong>{Math.abs(gapPct).toFixed(1)}%p</strong>입니다. {closingMessage}
      </p>
      {marketReturnNote ? <p className="inflation-checkpoint-demand-pull">{marketReturnNote}</p> : null}
      {/* Week 4 §4.8 — 체크포인트에서 거시 시계열 라이트 차트 노출 */}
      {Array.isArray(macroTimeline) && macroTimeline.length > 0 ? (
        <MacroTimelineSparklines timeline={macroTimeline} compact title="거시 흐름 점검" />
      ) : null}
      {/* Week 4 §3.6 — 체크포인트 학습 질문 */}
      {onRoundReflectionChange ? (
        <ReflectionPrompt
          round={round}
          reflection={roundReflection}
          onReflectionChange={onRoundReflectionChange}
        />
      ) : null}
    </section>
  );
}

function RoundExplanation({ summary, assets, compact = false }) {
  const [expandedRound, setExpandedRound] = useState(null);
  const detailsOpen = Number(expandedRound) === Number(summary?.round);

  if (!summary?.round) {
    return (
      <section className="explain-panel muted" aria-label="라운드 해설">
        <div className="panel-heading">
          <BadgePercent size={22} aria-hidden="true" />
          <h2>라운드 해설</h2>
        </div>
        <p>아직 해설할 이벤트가 없습니다. 이벤트를 선택한 뒤 다음 라운드를 시작하면 해설이 표시됩니다.</p>
      </section>
    );
  }

  const events = summary.events ?? [];
  const directCount = events.filter((event) => event.didApply && event.outcomeType !== 'expectation').length;
  const expectationCount = summary.pricing ? events.length : events.filter((event) => event.outcomeType === 'expectation').length;
  const reverseCount = events.filter((event) => event.outcomeType === 'reverse').length;
  const skippedCount = events.filter((event) => event.didApply === false && event.outcomeType !== 'reverse').length;
  const impactBreakdownRows = getImpactBreakdownRows(summary, assets);

  return (
    <section className={compact ? 'explain-panel compact' : 'explain-panel'} aria-label="라운드 해설">
      <div className="panel-heading split">
        <div className="explanation-title">
          <BadgePercent size={22} aria-hidden="true" />
          <h2>{summary.round}라운드 해설</h2>
        </div>
        <button
          className="explanation-toggle"
          type="button"
          onClick={() => setExpandedRound(detailsOpen ? null : summary.round)}
          aria-expanded={detailsOpen}
        >
          {detailsOpen ? '핵심만 보기' : '자세히 보기'}
        </button>
      </div>
      <p className="explanation-guide">결과를 먼저 확인한 뒤, 내 자산이 왜 움직였는지 살펴보세요.</p>
      <div className="explanation-overview" aria-label="라운드 결과 요약">
        <div><span>사건 실현</span><strong>{directCount}개</strong></div>
        <div><span>기대 반영 뉴스</span><strong>{expectationCount}개</strong></div>
        <div><span>반대 흐름</span><strong>{reverseCount}개</strong></div>
        <div><span>미반영</span><strong>{skippedCount}개</strong></div>
      </div>
      <div className="explain-list">
        {summary.macroMove && !compact ? (
          <article className="macro-summary">
            <div className="explain-head">
              <strong>거시 지표 변화</strong>
              <b className="result-badge expectation">시장 환경 변화</b>
              <span>선택된 이슈와 라운드별 시장 흐름이 함께 반영되어 금리, 부동산, 환율, 실업률이 움직였습니다.</span>
            </div>
            <div className="impact-chips">
              <span className={summary.macroMove.baseRateDelta >= 0 ? 'up-chip' : 'down-chip'}>
                기준금리 {formatPercent(summary.macroMove.baseRateDelta)}
              </span>
              <span className={summary.macroMove.propertyMove >= 0 ? 'up-chip' : 'down-chip'}>
                부동산지수 {formatPercent(summary.macroMove.propertyMove * 100)}
              </span>
              <span className={summary.macroMove.exchangeMove >= 0 ? 'up-chip' : 'down-chip'}>
                원/달러 환율 {formatPercent(summary.macroMove.exchangeMove * 100)}
              </span>
              <span className={summary.macroMove.unemploymentDelta >= 0 ? 'up-chip' : 'down-chip'}>
                실업률 {formatPercent(summary.macroMove.unemploymentDelta)}
              </span>
            </div>
          </article>
        ) : null}
        {detailsOpen && impactBreakdownRows.length ? (
          <ImpactBreakdown rows={impactBreakdownRows} limit={compact ? 4 : 8} />
        ) : null}
        {summary.delistedAssets?.length ? (
          <article className="delist-summary">
            <div className="explain-head">
              <strong>상장폐지 발생</strong>
              <b className="result-badge skipped">분산투자 경고</b>
            </div>
            <p>9라운드 이후 강한 부정 이슈가 실제로 반영되며 일부 기업이 거래 불가능 상태가 되었습니다.</p>
            <div className="impact-chips">
              {summary.delistedAssets.map((asset) => (
                <span className="down-chip" key={asset.id}>{asset.name}</span>
              ))}
            </div>
          </article>
        ) : null}
        {summary.macroAlerts?.map((alert, index) => (
          <article className="macro-summary" key={`macro-${summary.round}-${alert.id}-${index}`}>
            <div className="explain-head">
              <strong>{alert.title}</strong>
              <b className="result-badge expectation">거시 트리거 적용</b>
              <span>{alert.triggerReason ?? alert.detail}</span>
            </div>
            <p className="simple-explain">{alert.principle}</p>
            {alert.affectedAssets?.length ? (
              <div className="impact-chips">
                {alert.affectedAssets.map((item) => <span key={item}>{item}</span>)}
              </div>
            ) : null}
          </article>
        ))}
        {events.map((event, index) => {
          const movers = getEventMovers(event, assets);
          const financialLinks = getFinancialLinks(event);
          return (
            <article key={`${summary.round}-${event.id}-${index}`}>
              <div className="explain-head">
                <strong>{event.title}</strong>
                {event.resolved ? <b className={`result-badge ${getResultClass(event)}`}>{getResultLabel(event, compact)}</b> : null}
                <span>{event.affectedAssets.join(' · ')}</span>
              </div>
              <p className="simple-explain">{getSimpleExplanation(event)}</p>
              {summary.pricing ? <p className="help-text">뉴스 공개 때 기대가 가격에 반영됐습니다. 아래 이슈별 수치는 사건 자체의 영향이며, 실제 추가 변동은 이미 반영한 기대와 비교해 결정됩니다.</p> : null}
              {(event.didApply !== false || event.outcomeType === 'reverse') && movers.length ? (
                <div className="impact-chips summary-impact" aria-label={`${event.title} 주요 영향 자산`}>
                  {movers.slice(0, 3).map((mover) => (
                    <span className={mover.change >= 0 ? 'up-chip' : 'down-chip'} key={mover.name}>
                      {mover.name} {formatPercent(mover.change * 100)}
                    </span>
                  ))}
                </div>
              ) : null}
              {detailsOpen ? (
                <div className="explanation-details">
                  <NewsArticleContent event={event} compact showLead={false} />
                  <p>{event.principle}</p>
                  <div className="causal-chain" aria-label={`${event.title} 인과 흐름`}>
                    {getCausalChain(event).map((step) => (
                      <span key={step}>{step}</span>
                    ))}
                  </div>
                  <div className="financial-links" aria-label={`${event.title} 연결 지표`}>
                    <strong>같이 볼 재무·시장 신호</strong>
                    <div>
                      {financialLinks.map((link) => (
                        <span key={link}>{link}</span>
                      ))}
                    </div>
                  </div>
                  {movers.length > 3 ? (
                    <div className="impact-chips" aria-label={`${event.title} 추가 영향 자산`}>
                      {movers.slice(3).map((mover) => (
                        <span className={mover.change >= 0 ? 'up-chip' : 'down-chip'} key={mover.name}>
                          {mover.name} {formatPercent(mover.change * 100)}
                        </span>
                      ))}
                    </div>
                  ) : null}
                  <em>{event.discussionPrompt}</em>
                </div>
              ) : null}
              {event.outcomeType === 'expectation' ? (
                <p className="expectation-note">
                  <strong>{event.expectationTitle}</strong>
                  <span>{event.expectationDetail}</span>
                </p>
              ) : null}
              {/* Week 3 H — 반전 안내 (failure 대신 표시) */}
              {event.outcomeType === 'reverse' ? (
                <p className="reverse-note">
                  <strong>{event.reverseTitle}</strong>
                  <span>{event.reverseDetail}</span>
                </p>
              ) : null}
              {event.repeatedVolatility ? (
                <p className="volatility-note">
                  <strong>동일 유형 이슈 반복 적용</strong>
                  <span>같은 유형의 이슈가 {event.repeatedCount ?? 2}회 실제로 반영되어 시장 변동성이 단계적으로 확대되었습니다.</span>
                </p>
              ) : null}
              {event.didApply === false && event.outcomeType !== 'reverse' ? (
                <p className="no-impact">
                  <strong>{event.failureTitle}</strong>
                  <span>{event.failureDetail} 이 사건은 실현되지 않았지만 공개 때 반영한 기대가 되돌려질 수 있습니다. 최종 가격에는 다른 이슈와 시장 변동도 함께 반영됩니다.</span>
                </p>
              ) : null}
              {event.conflictLabel && event.didApply ? (
                <p className="expectation-note">
                  <strong>{event.conflictLabel}</strong>
                  <span>상충 이슈 중 이 경향성이 실제로 우세하게 반영되었습니다.</span>
                </p>
              ) : null}
            </article>
          );
        })}
      </div>
    </section>
  );
}

function IssueTicker({ events, phase, compact = false }) {
  if (!events.length) {
    return (
      <section className={compact ? 'issue-panel compact muted' : 'issue-panel muted'} aria-label="공개 이슈">
        <div className="panel-heading">
          <Megaphone size={22} aria-hidden="true" />
          <h2>공개 이슈</h2>
        </div>
        <p>아직 등록된 이슈가 없습니다.</p>
      </section>
    );
  }

  return (
    <section className={compact ? 'issue-panel compact' : 'issue-panel'} aria-label="공개 이슈">
      <div className="panel-heading split">
        <div>
          <Megaphone size={22} aria-hidden="true" />
          <h2>{phase === 'open' ? '진행 중 공개 이슈' : '등록된 이슈'}</h2>
        </div>
        <span className="limit-pill">{events.length}/{MAX_EVENTS_PER_ROUND}</span>
      </div>
      <div className="issue-list">
        {events.map((event) => (
          <article key={event.id}>
            <strong>{event.title}</strong>
            <small className="friendly-term">{getSimpleExplanation(event)}</small>
            <NewsArticleContent event={event} compact={compact} />
            {phase === 'open' ? <em>공개 시 반영한 기대와 장 마감의 실제 결과가 어떻게 달랐는지 확인해보세요.</em> : null}
          </article>
        ))}
      </div>
    </section>
  );
}

function CorporateRiskTicker({ events, assets, phase, compact = false }) {
  if (!events.length) return null;
  return (
    <section className={compact ? 'issue-panel compact corporate-risk-ticker' : 'issue-panel corporate-risk-ticker'} aria-label="기업 리스크">
      <div className="panel-heading split">
        <div>
          <CircleAlert size={22} aria-hidden="true" />
          <h2>{phase === 'open' ? '진행 중 기업 리스크' : '등록된 기업 리스크'}</h2>
        </div>
        <span className="limit-pill">{events.length}/{MAX_CORPORATE_RISKS_PER_ROUND}</span>
      </div>
      <div className="issue-list">
        {events.map((event) => {
          const targetAssetId = getCorporateRiskTargetAssetId(event);
          const targetAsset = assets.find((asset) => asset.id === targetAssetId);
          return (
            <article key={event.id}>
              <strong>{event.title}</strong>
              <small className="friendly-term">{targetAsset?.name ?? event.affectedAssets?.[0] ?? '선택 기업'} 직접 영향</small>
              <NewsArticleContent event={event} compact={compact} />
              {phase === 'open' ? <em>장 마감 후 실제 기업가치에 반영됐는지 확인해보세요.</em> : null}
            </article>
          );
        })}
      </div>
    </section>
  );
}

function CorporateRiskPanel({
  assets,
  corporateRiskEvents = [],
  selectedAssetId,
  onSelectedAssetChange,
  onRegisterCorporateRisk,
  onCancelIssue,
  onClearCorporateRisks,
  canRegisterCorporateRisk,
  phase,
  gameStarted,
  roomExpired,
}) {
  const stockAssets = assets.filter((asset) => asset.type === 'stock' && !asset.delisted);
  const selectedAsset = stockAssets.find((asset) => asset.id === selectedAssetId) ?? stockAssets[0];
  const riskOptions = getCorporateRiskOptions(selectedAsset);
  const limitReached = corporateRiskEvents.length >= MAX_CORPORATE_RISKS_PER_ROUND;
  const disabled = !canRegisterCorporateRisk || !selectedAsset;

  return (
    <section className="corporate-risk-panel" aria-labelledby="corporate-risk-heading">
      <div className="panel-heading split">
        <div>
          <CircleAlert size={22} aria-hidden="true" />
          <h2 id="corporate-risk-heading">기업 리스크 확장팩</h2>
        </div>
        <span className={limitReached ? 'limit-pill full' : 'limit-pill'}>
          {corporateRiskEvents.length}/{MAX_CORPORATE_RISKS_PER_ROUND}
        </span>
      </div>
      <p className="teacher-hint">
        시장 전체 이슈와 별개로 특정 기업 하나에만 적용되는 뉴스입니다. 거시 지표에는 직접 영향을 주지 않고, 선택한 기업 가격에만 반영됩니다.
      </p>
      {!gameStarted ? <p className="teacher-hint warning">게임 시작 전에는 기업 리스크를 등록하지 않습니다.</p> : null}
      {phase !== 'setup' ? <p className="teacher-hint">장이 진행 중이거나 마감된 뒤에는 기업 리스크를 새로 등록할 수 없습니다.</p> : null}
      {roomExpired ? <p className="teacher-hint warning">만료된 방에서는 기업 리스크를 등록할 수 없습니다.</p> : null}
      {limitReached ? <p className="teacher-hint warning">이번 라운드 기업 리스크 한도에 도달했습니다.</p> : null}

      <label className="corporate-risk-picker">
        기업 선택
        <select
          value={selectedAsset?.id ?? ''}
          onChange={(event) => onSelectedAssetChange(event.target.value)}
          disabled={!stockAssets.length || phase !== 'setup' || roomExpired}
        >
          {stockAssets.map((asset) => (
            <option key={asset.id} value={asset.id}>
              {asset.name} · {asset.sector}
            </option>
          ))}
        </select>
      </label>

      {corporateRiskEvents.length ? (
        <div className="draft-issue-list corporate" aria-label="선택된 기업 리스크">
          <div className="panel-heading split">
            <div>
              <CircleAlert size={18} aria-hidden="true" />
              <h3>선택된 기업 리스크</h3>
            </div>
            <button className="command secondary" type="button" onClick={onClearCorporateRisks} disabled={phase !== 'setup'}>
              초기화
            </button>
          </div>
          {corporateRiskEvents.map((event) => (
            <article key={event.id}>
              <div>
                <strong>{event.title}</strong>
                <small className="friendly-term">{getSimpleExplanation(event)}</small>
                <NewsArticleContent event={event} compact />
              </div>
              <button type="button" onClick={() => onCancelIssue(event.id)} disabled={phase !== 'setup'}>
                취소
              </button>
            </article>
          ))}
        </div>
      ) : null}

      <div className="corporate-risk-grid">
        {riskOptions.map((risk) => (
          <article className={risk.impactValue >= 0 ? 'risk-option-card positive' : 'risk-option-card negative'} key={risk.id}>
            <div>
              <strong>{risk.title}</strong>
              <span>{risk.detail}</span>
              <small>{risk.principle}</small>
            </div>
            <button type="button" onClick={() => onRegisterCorporateRisk(selectedAsset.id, risk)} disabled={disabled}>
              적용
            </button>
          </article>
        ))}
      </div>
    </section>
  );
}

// Week 4 §2.4 — 거시 경보 배너 (트리거 전용 UI, 이슈와 채널 완전 분리)
//   거시 지표가 임계치를 돌파하면 교사 선택과 무관하게 라운드 시작과 동시에 자동 발동.
//   학생/교사 모두 IssueTicker 위쪽에 별도 색·아이콘으로 표시되어 이슈와 시각적으로 구별된다.
function MacroAlertBanner({ alerts, compact = false }) {
  if (!alerts || alerts.length === 0) return null;
  return (
    <section
      className={compact ? 'macro-alert-banner compact' : 'macro-alert-banner'}
      aria-label="거시 경보"
    >
      <div className="macro-alert-banner__head">
        <strong>거시 경보 — 임계치 돌파에 따른 자동 발동</strong>
        <span>교사가 선택한 이슈와 별개로, 거시 지표가 기준을 넘어 라운드 시작과 동시에 적용된 변수입니다.</span>
      </div>
      <ul className="macro-alert-list">
        {alerts.map((alert) => (
          <li key={alert.uniqueId ?? alert.id} className="macro-alert-item">
            <strong>{alert.title}</strong>
            <small className="friendly-term">{getSimpleExplanation(alert)}</small>
            <NewsArticleContent event={alert} compact={compact} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function MacroTriggerPanel({ alertsByRound = {}, activeAlerts = [], compact = false }) {
  const history = Object.entries(alertsByRound)
    .flatMap(([triggerRound, alerts]) => (alerts ?? []).map((alert) => ({ ...alert, triggerRound: Number(triggerRound) })))
    .sort((a, b) => a.triggerRound - b.triggerRound);
  const rows = history.length ? history : activeAlerts.map((alert) => ({ ...alert, triggerRound: null }));
  if (!rows.length) return null;

  return (
    <section className={compact ? 'macro-alert-banner compact' : 'macro-alert-banner'} aria-label="거시경제 트리거 작용 기록">
      <div className="macro-alert-banner__head">
        <strong>거시경제 트리거 작용</strong>
        <span>지표가 임계치를 넘으면 다음 라운드에 자동으로 작동하며, 교사가 고른 이슈와 별도로 계산됩니다.</span>
      </div>
      <ul className="macro-alert-list">
        {rows.map((alert, index) => (
          <li className="macro-alert-item" key={`${alert.triggerRound ?? 'active'}-${alert.id}-${index}`}>
            <strong>{alert.triggerRound ? `R${alert.triggerRound} · ` : ''}{alert.title}</strong>
            <small className="friendly-term">{getSimpleExplanation(alert)}</small>
            <NewsArticleContent event={{ ...alert, detail: alert.triggerReason ?? alert.detail }} compact />
            {alert.affectedAssets?.length ? <span>관련 자산: {alert.affectedAssets.join(' · ')}</span> : null}
          </li>
        ))}
      </ul>
    </section>
  );
}

// Week 3 H — 교사 대시보드: 라운드별 이슈 분석 탭
function TeacherRoundIssuesPanel({ triggeredEventsByRound, totalRounds }) {
  const roundsWithData = Object.keys(triggeredEventsByRound ?? {})
    .map((k) => Number(k))
    .filter((r) => Number.isFinite(r) && (triggeredEventsByRound[r] ?? []).length > 0)
    .sort((a, b) => a - b);
  const [selected, setSelected] = useState(null);
  const activeRound = selected && roundsWithData.includes(selected)
    ? selected
    : (roundsWithData.at(-1) ?? null);
  const events = activeRound ? (triggeredEventsByRound[activeRound] ?? []) : [];
  return (
    <section className="round-issues-panel" aria-label="라운드별 이슈 분석">
      <div className="panel-heading split">
        <div>
          <Activity size={20} aria-hidden="true" />
          <h2>라운드별 이슈 분석</h2>
        </div>
        <span className="limit-pill">{roundsWithData.length}/{totalRounds} 라운드 기록</span>
      </div>
      {roundsWithData.length === 0 ? (
        <p className="teacher-hint" style={{ padding: 12 }}>
          아직 등록된 이슈가 없습니다. 라운드를 시작하면 여기에 라운드별로 누적됩니다.
        </p>
      ) : (
        <>
          <div className="round-selector" role="tablist" aria-label="라운드 선택">
            {roundsWithData.map((r) => {
              const list = triggeredEventsByRound[r] ?? [];
              const triggered = list.filter((e) => e.triggered).length;
              return (
                <button
                  key={r}
                  type="button"
                  className={r === activeRound ? 'active' : ''}
                  onClick={() => setSelected(r)}
                  title={triggered > 0 ? `트리거 자동 발동 ${triggered}건 포함` : undefined}
                >
                  R{r}
                  {triggered > 0 ? <span style={{ marginLeft: 4, color: '#d97706' }}>•</span> : null}
                </button>
              );
            })}
          </div>
          <div className="round-issues-list" style={{ display: 'grid', gap: 8, padding: 12 }}>
            {events.length === 0 ? (
              <p>이 라운드에는 등록된 이슈가 없습니다.</p>
            ) : (
              events.map((event) => {
                const resolved = event.resolved === true;
                const applied = resolved && event.didApply === true;
                const isReverse = event.outcomeType === 'reverse';
                const status = !resolved
                  ? '미마감'
                  : applied
                  ? (event.outcomeType === 'expectation' ? '기대 선반영' : '실제 발생')
                  : isReverse
                  ? '반대 흐름'
                  : '발생 안 함';
                const statusColor = !resolved
                  ? '#6b7280'
                  : applied
                  ? (event.outcomeType === 'expectation' ? '#d97706' : '#047857')
                  : isReverse
                  ? '#2563eb'
                  : '#9ca3af';
                return (
                  <article
                    key={event.uniqueId ?? event.id}
                    style={{
                      border: '1px solid var(--border, #d1d5db)',
                      borderRadius: 8,
                      padding: '10px 12px',
                      background: event.triggered ? '#fffbeb' : (isReverse ? '#eff6ff' : '#fff'),
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
                      <strong style={{ fontSize: 13 }}>
                        {event.triggered ? '[트리거] ' : ''}{event.title}
                      </strong>
                      <span style={{ fontSize: 11, color: statusColor, fontWeight: 600 }}>{status}</span>
                    </div>
                    <NewsArticleContent event={event} compact />
                  </article>
                );
              })
            )}
          </div>
        </>
      )}
    </section>
  );
}

function CloseDashboard({ phase, players }) {
  if (phase !== 'closed') return null;

  return (
    <section className="close-dashboard" aria-label="장 마감 순위">
      <div className="panel-heading">
        <Trophy size={22} aria-hidden="true" />
        <h2>장 마감 순위</h2>
      </div>
      <ol className="close-ranks">
        {rankByReturn(players).map((player) => (
          <li key={player.id}>
            <span>{player.rank}위</span>
            <strong>{player.name}</strong>
          </li>
        ))}
      </ol>
    </section>
  );
}

function getHoldingRows(portfolio, assets) {
  return assets
    .map((asset) => {
      const shares = portfolio[asset.id] ?? 0;
      return shares > 0
        ? {
            asset,
            shares,
            value: shares * asset.price,
            change: getChange(asset),
          }
        : null;
    })
    .filter(Boolean);
}

function createDefaultTeamAccounts() {
  return createTeamAccounts(false);
}

function createTeamAccounts(funded) {
  return teamTemplates.map((team) => ({
    ...team,
    cash: funded ? INITIAL_CASH : 0,
    deposit: 0,
    depositInterestEarned: 0,
    portfolio: {},
    lastDividendRound: 0,
    tradeHolder: null,
    tradeHolderExpiresAt: null,
    negativeRounds: 0,
    bankrupt: false,
  }));
}


function getStudentDisplayName(studentNumber, nickname) {
  return studentNumber ? `${studentNumber}번 ${nickname}` : nickname;
}

function hashStudentPasscode(roomPin, studentNumber, passcode) {
  const source = `${roomPin}:${studentNumber}:${passcode}`;
  let hash = 0;
  for (let index = 0; index < source.length; index += 1) {
    hash = ((hash << 5) - hash + source.charCodeAt(index)) | 0;
  }
  return `mc-${Math.abs(hash).toString(36)}`;
}

function isTeamTradeLockActive(team, studentLabel) {
  return Boolean(
    team?.tradeHolder
      && team.tradeHolder === studentLabel
      && team.tradeHolderExpiresAt
      && team.tradeHolderExpiresAt > Date.now(),
  );
}

function cleanTeamTradeLock(team) {
  if (!team?.tradeHolderExpiresAt || team.tradeHolderExpiresAt > Date.now()) return team;
  return { ...team, tradeHolder: null, tradeHolderExpiresAt: null };
}

function getTeamParticipantRows(teamAccounts, assets, players = [], gameStarted = false, round = 1, phase = 'setup') {
  return teamAccounts.filter((team) => players.some((player) => player.teamKey === team.key)).map((team) => {
    const cleanTeam = cleanTeamTradeLock(team);
    const holdingsValue = getPortfolioValue(cleanTeam.portfolio, assets);
    const totalAsset = cleanTeam.cash + cleanTeam.deposit + holdingsValue;
    const memberCount = players.filter((player) => player.teamKey === cleanTeam.key).length;
    const investedPrincipal = cleanTeam.contributedPrincipal || getInvestedPrincipal({ gameStarted, round, phase, memberCount });
    return {
      id: cleanTeam.key,
      name: cleanTeam.name,
      cash: cleanTeam.cash,
      deposit: cleanTeam.deposit,
      totalAsset,
      cashLikeAsset: cleanTeam.cash + cleanTeam.deposit,
      investmentAsset: holdingsValue,
      investedPrincipal,
      returnRate: getInvestmentReturnRate(totalAsset, investedPrincipal),
      holdings: getHoldingRows(cleanTeam.portfolio, assets).map(({ asset, shares }) => `${asset.name} ${shares.toLocaleString('ko-KR')}주`),
      bankrupt: cleanTeam.bankrupt,
    };
  });
}

function buildPortfolioSnapshot(portfolio, assets, totalAsset) {
  return getHoldingRows(portfolio ?? {}, assets).map(({ asset, shares, value }) => ({
    assetId: asset.id,
    name: asset.name,
    country: asset.country,
    type: assetTypeLabels[asset.type] ?? asset.type,
    bucket: getAssetBucket(asset),
    shares,
    price: asset.price,
    value,
    ratio: totalAsset > 0 ? value / totalAsset : 0,
  }));
}

function getRoundTradeLogs(tradeLogs = [], roundNumber) {
  return (tradeLogs ?? [])
    .filter((log) => Number(log.round) === Number(roundNumber))
    .sort((a, b) => String(a.id ?? '').localeCompare(String(b.id ?? '')));
}

function buildAccountPerformanceSnapshot({
  cash,
  deposit,
  portfolio,
  assets,
  investedPrincipal,
  priceIndex = INITIAL_PRICE_INDEX,
  tradeLogs, roundLogs, roundResults, round,
}) {
  const safeCash = Number(cash ?? 0);
  const safeDeposit = Number(deposit ?? 0);
  const investmentAsset = getPortfolioValue(portfolio ?? {}, assets);
  const totalAsset = safeCash + safeDeposit + investmentAsset;
  const safePriceIndex = priceIndex > 0 ? priceIndex : 1;
  const purchasingPower = accountPurchasingPower({ totalAsset, investedPrincipal, priceIndex: safePriceIndex, tradeLogs, roundLogs, roundResults, round });
  return {
    cash: safeCash,
    deposit: safeDeposit,
    cashLikeAsset: safeCash + safeDeposit,
    investmentAsset,
    totalAsset,
    investedPrincipal,
    nominalGain: totalAsset - investedPrincipal,
    nominalReturnRate: getInvestmentReturnRate(totalAsset, investedPrincipal),
    ...purchasingPower,
    realReturnRate: purchasingPower.realReturnRate * 100,
    priceIndex: safePriceIndex,
    portfolioSnapshot: buildPortfolioSnapshot(portfolio, assets, totalAsset),
  };
}

function getSnapshotHoldingText(snapshot = []) {
  return snapshot.length
    ? snapshot.map((item) => `${item.name} ${Number(item.shares).toLocaleString('ko-KR')}주`).join(', ')
    : '보유 상품 없음';
}

function buildFinalResultRows({
  roomMode,
  players,
  teamAccounts,
  studentStates,
  assets,
  gameStarted,
  round,
  priceIndex, roundResults, phase,
}) {
  if (roomMode === 'team') {
    return rankByReturn(teamAccounts.filter((team) => players.some((player) => player.teamKey === team.key)).map((team) => {
      const cleanTeam = cleanTeamTradeLock(team);
      const members = players.filter((player) => player.teamKey === cleanTeam.key);
      const investedPrincipal = cleanTeam.contributedPrincipal || getInvestedPrincipal({
        gameStarted,
        round,
        phase,
        memberCount: Math.max(1, members.length),
      });
      const snapshot = buildAccountPerformanceSnapshot({
        tradeLogs: cleanTeam.tradeLogs, roundLogs: cleanTeam.roundLogs, roundResults, round,
        cash: cleanTeam.cash,
        deposit: cleanTeam.deposit,
        portfolio: cleanTeam.portfolio,
        assets,
        investedPrincipal,
        priceIndex,
      });
      return {
        id: cleanTeam.key,
        name: cleanTeam.name,
        members: members.map((member) => getStudentDisplayName(member.studentNumber, member.name)).join(', '),
        ...snapshot,
      };
    }));
  }

  const stateByNumber = new Map((studentStates ?? []).map((state) => [Number(state.studentNumber), state]));
  return rankByReturn((players ?? []).map((player) => {
    const state = stateByNumber.get(Number(player.studentNumber));
    const portfolio = state?.portfolio ?? {};
    const cash = state?.cash ?? player.cash ?? 0;
    const deposit = state?.deposit ?? player.deposit ?? 0;
    const investedPrincipal = state?.contributedPrincipal || getInvestedPrincipal({ gameStarted, round, phase, salaryPaidRounds: state?.salaryPaidRounds });
    const snapshot = buildAccountPerformanceSnapshot({
      tradeLogs: state?.tradeLogs, roundLogs: state?.roundLogs, roundResults, round,
      cash,
      deposit,
      portfolio,
      assets,
      investedPrincipal,
      priceIndex,
    });
    const totalAsset = state ? snapshot.totalAsset : player.totalAsset ?? snapshot.totalAsset;
    const adjustedSnapshot = state
      ? snapshot
      : {
          ...snapshot,
          totalAsset,
          nominalGain: totalAsset - investedPrincipal,
          nominalReturnRate: getInvestmentReturnRate(totalAsset, investedPrincipal),
          realNetWorth: totalAsset / (priceIndex > 0 ? priceIndex : 1),
          realGain: totalAsset / (priceIndex > 0 ? priceIndex : 1) - snapshot.realPrincipal,
          realReturnRate: getInvestmentReturnRate(totalAsset / (priceIndex > 0 ? priceIndex : 1), snapshot.realPrincipal),
        };
    return {
      id: player.id ?? `${player.studentNumber}-${player.name}`,
      studentNumber: player.studentNumber,
      name: getStudentDisplayName(player.studentNumber, player.name),
      members: '',
      ...adjustedSnapshot,
    };
  }));
}

function getAssetBucket(asset) {
  if (asset.type === 'futures') return '원자재 지수';
  if (asset.type === 'bond') return '채권';
  if (asset.type === 'etf') return asset.country === '미국' ? '해외 ETF' : '국내 ETF';
  if (asset.type === 'property') return '부동산';
  if (asset.type === 'stock') return asset.country === '미국' ? '해외 주식' : '국내 주식';
  return assetTypeLabels[asset.type] ?? '기타';
}

function getInvestorType({ cashLikeAsset, holdingsValue, portfolioRows, totalAsset }) {
  const cashLikeRatio = totalAsset > 0 ? cashLikeAsset / totalAsset : 0;
  const buckets = portfolioRows.reduce((acc, row) => {
    const bucket = getAssetBucket(row.asset);
    acc[bucket] = (acc[bucket] ?? 0) + row.value;
    return acc;
  }, {});
  const overseasValue = (buckets['해외 주식'] ?? 0) + (buckets['해외 ETF'] ?? 0);
  const futuresValue = buckets['원자재 지수'] ?? 0;
  const stableValue = cashLikeAsset + (buckets['채권'] ?? 0);
  const domesticStockValue = buckets['국내 주식'] ?? 0;

  if (totalAsset <= 0) return '파산 위험형 투자자';
  if (futuresValue / totalAsset >= 0.3) return '고변동성 승부형 투자자';
  if (overseasValue / totalAsset >= 0.45) return '글로벌 공격형 투자자';
  if (stableValue / totalAsset >= 0.65) return '안정 추구형 투자자';
  if (cashLikeRatio >= 0.55) return '현금 방어형 투자자';
  if (domesticStockValue / totalAsset >= 0.45) return '국내 산업 분석형 투자자';
  if (holdingsValue / totalAsset >= 0.75) return '공격적 성장형 투자자';
  return '균형 분산형 투자자';
}

function buildFinalSubmissionReport({ nickname, studentNumber = null, mode = 'individual', teamKey = '', teamName = '', submissionMethod = 'student', cash, deposit, depositInterestEarned = 0, investedPrincipal = INITIAL_CASH, portfolio, assets, tradeLogs, roundLogs, roundResults = [], roundNotes = {}, roundReflections = {}, reflection, priceIndex = INITIAL_PRICE_INDEX, demandPullCumulative = 0 }) {
  const portfolioRows = getHoldingRows(portfolio, assets);
  const investmentAsset = portfolioRows.reduce((sum, row) => sum + row.value, 0);
  const cashLikeAsset = cash + deposit;
  const totalAsset = cashLikeAsset + investmentAsset;
  const returnRate = getInvestmentReturnRate(totalAsset, investedPrincipal);
  const investorType = getInvestorType({ cashLikeAsset, holdingsValue: investmentAsset, portfolioRows, totalAsset });
  const portfolioReport = portfolioRows.map(({ asset, shares, value }) => ({
    name: asset.name,
    country: asset.country,
    type: assetTypeLabels[asset.type] ?? asset.type,
    bucket: getAssetBucket(asset),
    shares,
    value,
    ratio: totalAsset > 0 ? value / totalAsset : 0,
  }));

  // Week 4 §2.2 Phase C — 명목 vs 실질 KPI
  //   누적 인플레이션으로 화폐가치가 깎인 만큼을 실질로 환산.
  const safePriceIndex = priceIndex > 0 ? priceIndex : 1;
  const cumulativeInflation = safePriceIndex - 1;
  const { realPrincipal, realNetWorth, realReturnRate, realGain } = accountPurchasingPower({ totalAsset, investedPrincipal, priceIndex: safePriceIndex, tradeLogs, roundLogs, roundResults });
  const nominalGain = totalAsset - investedPrincipal;
  const inflationLoss = Math.max(0, totalAsset - realNetWorth);
  // 수요견인 비중: 전체 인플레이션 중 demand-pull 누적분이 차지하는 비율
  const demandPullShare = cumulativeInflation > 0
    ? Math.min(1, Math.max(0, demandPullCumulative / cumulativeInflation))
    : 0;

  return {
    nickname,
    studentNumber: studentNumber == null ? null : Number(studentNumber),
    mode,
    teamKey,
    teamName,
    submissionMethod,
    totalAsset,
    cash,
    deposit,
    depositInterestEarned: lifetimeDepositInterest(depositInterestEarned, tradeLogs),
    investedPrincipal,
    cashLikeAsset,
    investmentAsset,
    returnRate,
    investorType,
    portfolio: portfolioReport,
    tradeLogs,
    roundLogs,
    roundResults,
    roundNotes: { ...roundNotes },
    roundReflections: { ...roundReflections },
    reflection,
    // Week 4 §2.2 Phase C — 인플레이션 KPI
    priceIndex: safePriceIndex,
    cumulativeInflation,
    realPrincipal,
    realNetWorth,
    realReturnRate,
    nominalGain,
    realGain,
    inflationLoss,
    demandPullCumulative,
    demandPullShare,
    submittedAt: Date.now(),
  };
}

function buildRoundSummaryFromLog(log) {
  if (!log?.eventAnalysis?.length && !log?.macroAlerts?.length) return null;

  return {
    round: log.round,
    events: log.eventAnalysis,
    macroAlerts: log.macroAlerts ?? [],
    macroMove: log.macroMove ?? null,
    impactBreakdown: log.impactBreakdown ?? log.macroMove?.impactBreakdown ?? null,
    delistedAssets: log.delistedAssets ?? [],
  };
}

function mergeRoundResultsIntoLogs(roundLogs = [], roundResults = []) {
  const byRound = new Map(roundLogs.map((log) => [Number(log.round), log]));
  roundResults.forEach((result) => {
    const existing = byRound.get(Number(result.round)) ?? {};
    byRound.set(Number(result.round), {
      id: existing.id ?? `room-result-${result.round}`,
      totalAsset: existing.totalAsset ?? 0,
      holdings: existing.holdings ?? '보유 기록은 학생 계좌 기록을 확인하세요.',
      events: existing.events ?? (result.events ?? []).map((event) => `${event.title}: ${getResultLabel(event, false)}`).join(' / '),
      ...existing,
      round: Number(result.round),
      eventAnalysis: result.events ?? existing.eventAnalysis ?? [],
      macroAlerts: result.macroAlerts ?? existing.macroAlerts ?? [],
      macroMove: result.macroMove ?? existing.macroMove ?? null,
      impactBreakdown: result.impactBreakdown ?? result.macroMove?.impactBreakdown ?? existing.impactBreakdown ?? null,
      delistedAssets: result.delistedAssets ?? existing.delistedAssets ?? [],
      priceIndex: result.priceIndex ?? existing.priceIndex,
    });
  });
  return [...byRound.values()].sort((a, b) => a.round - b.round);
}

function formatRoundReflectionAnswer(roundNumber, answer) {
  if (!answer) return '';
  const prompt = REFLECTION_PROMPTS[roundNumber];
  const objective = (answer.promptVersion ?? 1) === 1 ? prompt?.legacyObjective ?? prompt?.objective : prompt?.objective;
  const selectedText = Number.isInteger(answer.selected)
    ? objective?.options?.[answer.selected] ?? ''
    : '';
  const openText = String(answer.open ?? '').trim();
  return [selectedText ? `선택: ${selectedText}` : '', openText ? `서술: ${openText}` : ''].filter(Boolean).join(' · ');
}

function buildParticipantRecord(bundle, player, submissionMethod = 'draft') {
  const { room, assets, players, teams, studentStates, roundResults } = bundle;
  const student = studentStates.find((item) => Number(item.studentNumber) === Number(player.studentNumber));
  const team = room.mode === 'team' && teams.find((item) => item.key === player.teamKey);
  const account = team || student;
  const investedPrincipal = account?.contributedPrincipal || getInvestedPrincipal({
    gameStarted: room.game_started, round: room.current_round, phase: room.phase,
    memberCount: team ? players.filter((item) => item.teamKey === player.teamKey).length : 1,
    salaryPaidRounds: team ? null : student?.salaryPaidRounds,
  });
  const report = buildFinalSubmissionReport({
    nickname: getStudentDisplayName(player.studentNumber, player.name), studentNumber: player.studentNumber,
    mode: room.mode, teamKey: team?.key, teamName: team?.name, submissionMethod,
    cash: account?.cash ?? player.cash ?? 0, deposit: account?.deposit ?? player.deposit ?? 0,
    depositInterestEarned: account?.depositInterestEarned, investedPrincipal,
    portfolio: account?.portfolio ?? {}, assets,
    tradeLogs: account?.tradeLogs ?? [], roundLogs: account?.roundLogs ?? [],
    roundResults, roundNotes: student?.roundNotes ?? {}, roundReflections: student?.roundReflections ?? {},
    reflection: student?.reflection ?? {}, priceIndex: Number(room.price_index) || 1,
    demandPullCumulative: Number(room.demand_pull_cumulative) || 0,
  });
  report.authUserId = student?.authUserId || player.authUserId;
  if (!account && player.totalAsset > report.totalAsset) {
    report.totalAsset = player.totalAsset;
    report.investmentAsset = player.totalAsset - report.cashLikeAsset;
    report.returnRate = getInvestmentReturnRate(player.totalAsset, investedPrincipal);
    Object.assign(report, accountPurchasingPower({ ...report, round: room.current_round }));
  }
  return report;
}

function downloadRoomArchive(bundle, submissions) {
  if (!bundle || !['closed', 'ended'].includes(bundle.room.phase) || Number(bundle.room.current_round) !== Number(bundle.room.total_rounds)) {
    throw new Error('마지막 분기를 마감한 뒤 종합 기록을 받을 수 있습니다.');
  }
  const reports = bundle.players.map((player) => {
    const submitted = submissions.find((item) => submissionMatchesPlayer(item, player));
    const account = buildParticipantRecord(bundle, player);
    if (!submitted) return account;
    // Financial records come from the settled account; personal responses are frozen on submission.
    const hasSettledAccount = bundle.room.mode === 'team'
      ? bundle.teams.some((team) => team.key === player.teamKey)
      : bundle.studentStates.some((state) => Number(state.studentNumber) === Number(player.studentNumber));
    return { ...(hasSettledAccount ? account : submitted), submissionMethod: submitted.submissionMethod,
      submittedAt: submitted.submittedAt, roundNotes: submitted.roundNotes, roundReflections: submitted.roundReflections, reflection: submitted.reflection };
  });
  for (const submitted of submissions) {
    if (!bundle.players.some((player) => submissionMatchesPlayer(submitted, player))) reports.push(submitted);
  }
  const complete = reports.every((report) => report.submissionMethod !== 'draft');
  const label = complete ? '제출마감본' : '분기마감본';
  const rows = buildArchiveRows({
    pin: bundle.room.pin, roomMode: bundle.room.mode, totalRounds: Number(bundle.room.total_rounds), phase: label,
    reports, results: bundle.roundResults.map((result) => ({
      ...result, events: (result.events ?? []).map((event) => ({ ...event, resultLabel: getResultLabel(event, false) })),
    })), prompts: REFLECTION_PROMPTS,
  });
  const filename = '모의투자-' + bundle.room.pin + '-' + label + '.csv';
  const blob = new Blob([encodeArchiveCsv(rows)], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return { complete, filename };
}

// A complete teacher snapshot is immutable after final settlement. Reuse it
// in the click handler so downloading does not depend on another network trip.
function confirmedArchive(snapshot, roomId) {
  const { bundle, submissions } = snapshot ?? {};
  const room = bundle?.room;
  const rounds = Number(room?.total_rounds);
  const fullHistory = logs => rounds > 0 && logs?.length === rounds
    && Array.from({ length: rounds }, (_, i) => i + 1).every(q => logs.some(row => Number(row.round) === q));
  if (!room || !roomId || room.id !== roomId || !['closed', 'ended'].includes(room.phase)
    || Number(room.current_round) !== Number(room.total_rounds)
    || !bundle.players.length || bundle.players.length !== submissions?.length
    || !fullHistory(bundle.roundResults)) return null;
  const complete = bundle.players.every(player => {
    const account = room.mode === 'team'
      ? bundle.teams.find(team => team.key === player.teamKey)
      : bundle.studentStates.find(state => Number(state.studentNumber) === Number(player.studentNumber));
    return fullHistory(account?.roundLogs)
      && submissions.some(item => submissionMatchesPlayer(item, player) && ['student', 'teacher-close'].includes(item.submissionMethod));
  });
  return complete ? snapshot : null;
}

async function fetchArchiveRecords(roomId) {
  const [bundle, submissions] = await Promise.all([fetchRemoteRoomById(roomId), fetchRemoteSubmissions(roomId)]);
  if (!bundle) throw new Error('수업 방의 기록을 불러올 수 없습니다.');
  return { bundle, submissions };
}

function archiveDownloadKey(roomId, complete) {
  return 'market-class-archive:v1:' + roomId + (complete ? ':final' : ':close');
}

function HoldingsDashboard({ portfolio, assets, onSelectAsset, onSetTradeAmount }) {
  const rows = getHoldingRows(portfolio, assets);

  return (
    <section className="holdings-panel" aria-label="내 보유 종목">
      <div className="panel-heading">
        <Wallet size={20} aria-hidden="true" />
        <h2>내 보유 종목</h2>
      </div>
      {rows.length ? (
        <div className="holding-list">
          {rows.map(({ asset, shares, value, change }) => (
            <article key={asset.id}>
              <div>
                <strong>{asset.name}</strong>
                <span>{asset.country} · {shares.toLocaleString('ko-KR')}주</span>
              </div>
              <div>
                <strong>{formatWon(value)}</strong>
                <em className={change >= 0 ? 'up' : 'down'}>분기 등락 {formatPercent(change)}</em>
              </div>
              <button
                type="button"
                onClick={() => {
                  onSelectAsset(asset.id);
                  onSetTradeAmount(String(value));
                }}
                disabled={asset.delisted}
              >
                전량 매도 준비
              </button>
            </article>
          ))}
        </div>
      ) : (
        <p className="empty-note">아직 보유한 투자 상품이 없습니다.</p>
      )}
    </section>
  );
}

function PortfolioDonut({ cash, deposit, portfolio, assets }) {
  const holdingRows = getHoldingRows(portfolio, assets);
  const slices = [
    { label: '현금', value: cash, color: '#94a3b8' },
    { label: '예금', value: deposit, color: '#16a34a' },
    ...holdingRows.map(({ asset, value }) => ({ label: asset.name, value, color: asset.color })),
  ].filter((item) => item.value > 0);
  const total = slices.reduce((sum, item) => sum + item.value, 0);
  let offset = 25;

  if (!total) return null;

  const feedback = concentrationFeedback({ cash, deposit, holdings: holdingRows.map(({ asset, value }) => ({ label: asset.name, value })) });
  const lightStatus = feedback.status;
  const lightLabel = feedback.label;
  const holdingCount = holdingRows.length;
  const diversificationScore = feedback.score;

  return (
    <section className="portfolio-donut-panel" aria-label="내 자산 구성 원 그래프">
      <div className="panel-heading">
        <BadgePercent size={20} aria-hidden="true" />
        <h2>내 자산 구성</h2>
      </div>
      <div className="donut-layout">
        <svg className="donut-chart" viewBox="0 0 42 42" role="img" aria-label="자산 구성 비율">
          <circle cx="21" cy="21" r="15.915" fill="transparent" stroke="#e2e8f0" strokeWidth="6" />
          {slices.map((slice) => {
            const ratio = (slice.value / total) * 100;
            const currentOffset = offset;
            offset -= ratio;
            return (
              <circle
                key={slice.label}
                cx="21"
                cy="21"
                r="15.915"
                fill="transparent"
                stroke={slice.color}
                strokeWidth="6"
                strokeDasharray={`${ratio} ${100 - ratio}`}
                strokeDashoffset={currentOffset}
              />
            );
          })}
        </svg>
        <div className="donut-legend">
          {slices.slice(0, 6).map((slice) => (
            <span key={slice.label}>
              <i style={{ background: slice.color }} />
              {slice.label} {Math.round((slice.value / total) * 100)}%
            </span>
          ))}
        </div>
      </div>
      <div className={`concentration-alert light-${lightStatus}`} role="status" aria-live="polite">
        <span className="signal-light" aria-hidden="true">
          <i className={lightStatus === 'red' ? 'on' : ''} data-color="red" />
          <i className={lightStatus === 'amber' ? 'on' : ''} data-color="amber" />
          <i className={lightStatus === 'green' ? 'on' : ''} data-color="green" />
        </span>
        <div className="concentration-text">
          <strong>{lightLabel}</strong>
          <span>{diversificationScore == null ? '투자 분산도는 투자 상품 보유 후 표시됩니다.' : `종목 분산도 ${diversificationScore}점 / 100점 (보유 ${holdingCount}종)`}</span>
          <span>{feedback.note}</span>
        </div>
      </div>
    </section>
  );
}

function TeacherStudentMonitor({ players, activeStudent, assets, studentStates, roomMode }) {
  const stateByStudentNumber = new Map(
    (studentStates ?? []).map((state) => [Number(state.studentNumber), state]),
  );
  const monitoredStudents = [
    ...(activeStudent.name.includes('(대기)') ? [] : [activeStudent]),
    ...players.filter((player) => getStudentDisplayName(player.studentNumber, player.name) !== activeStudent.name).map((player) => {
      const state = roomMode === 'individual'
        ? stateByStudentNumber.get(Number(player.studentNumber))
        : null;
      const holdingRows = state ? getHoldingRows(state.portfolio ?? {}, assets) : [];
      const cash = Number(state?.cash ?? player.cash ?? 0);
      const deposit = Number(state?.deposit ?? player.deposit ?? 0);
      const totalAsset = state
        ? getTotalAsset({ cash, deposit, portfolio: state.portfolio ?? {}, assets })
        : player.totalAsset ?? Math.round(INITIAL_CASH * (1 + player.returnRate / 100));
      const teamName = roomMode === 'team'
        ? teamTemplates.find((team) => team.key === player.teamKey)?.name
        : '';
      return {
        id: player.id,
        name: getStudentDisplayName(player.studentNumber, player.name),
        totalAsset,
        holdings: holdingRows.map(({ asset, shares, value }) => ({
          id: asset.id,
          label: `${asset.name} ${shares.toLocaleString('ko-KR')}주`,
          value,
        })),
        cash,
        deposit,
        teamName,
        updatedAt: state?.updatedAt ?? null,
        connectionLabel: getPlayerConnectionLabel(player),
      };
    }),
  ];

  return (
    <section className="student-monitor" aria-label="참여 학생 모니터링">
      <div className="panel-heading">
        <Users size={22} aria-hidden="true" />
        <h2>참여 학생 현황</h2>
      </div>
      <div className="student-monitor-list">
        {monitoredStudents.map((student) => (
          <article key={student.id}>
            <div>
              <strong>{student.name}</strong>
              <span>{formatWon(student.totalAsset)} · {student.connectionLabel ?? '현재 화면'}</span>
            </div>
            {roomMode === 'team' ? (
              <p>{student.teamName ? `${student.teamName} 공동 계좌 · 아래 모둠 계좌 현황에서 확인` : '모둠 배정 대기'}</p>
            ) : (
              <>
                <p>
                  {student.holdings.length
                    ? student.holdings.map((holding) => (
                        typeof holding === 'string'
                          ? holding
                          : `${holding.label} (${formatWon(holding.value)})`
                      )).join(', ')
                    : '보유 종목 없음'}
                </p>
                <small className="student-account-breakdown">
                  현금 {formatWon(student.cash ?? 0)} · 예금 {formatWon(student.deposit ?? 0)}
                  {student.updatedAt ? ` · ${formatDateTime(student.updatedAt)} 동기화` : ' · 계좌 동기화 대기'}
                </small>
              </>
            )}
          </article>
        ))}
      </div>
    </section>
  );
}

function TeacherTeamPanel({ roomMode, teamAccounts, assets, players, gameStarted, round, phase }) {
  if (roomMode !== 'team') return null;

  const rows = getTeamParticipantRows(teamAccounts, assets, players, gameStarted, round, phase);

  return (
    <section className="team-dashboard-panel" aria-label="모둠 계좌 현황">
      <div className="panel-heading">
        <Users size={22} aria-hidden="true" />
        <h2>모둠 계좌 현황</h2>
      </div>
      <div className="team-dashboard-list">
        {rows.map((team) => {
          const sourceTeam = teamAccounts.find((item) => item.key === team.id);
          const members = players.filter((player) => player.teamKey === team.id);
          return (
            <article className={team.bankrupt ? 'bankrupt' : ''} key={team.id}>
              <div className="team-dashboard-head">
                <div>
                  <strong>{team.name}</strong>
                  <span>{members.length ? members.map((member) => getStudentDisplayName(member.studentNumber, member.name)).join(', ') : '모둠원 대기'}</span>
                </div>
                <em>{team.bankrupt ? '파산' : sourceTeam?.tradeHolder ? `${sourceTeam.tradeHolder} 거래권` : '거래권 없음'}</em>
              </div>
              <div className="team-dashboard-metrics">
                <span>현금 {formatWon(team.cash)}</span>
                <span>예금 {formatWon(team.deposit)}</span>
                <span>투자 {formatWon(team.investmentAsset)}</span>
                <span>총자산 {formatWon(team.totalAsset)}</span>
              </div>
              <p>
                {team.bankrupt
                  ? '2라운드 연속 잔고 문제가 발생해 거래가 중단되었습니다.'
                  : (sourceTeam?.negativeRounds ?? 0) > 0
                    ? `잔고 경고 ${sourceTeam.negativeRounds}/2라운드`
                    : '잔고 정상'}
              </p>
            </article>
          );
        })}
      </div>
    </section>
  );
}

function getSubmissionParticipantNames(players) {
  return [...new Set(players.map((player) => getStudentDisplayName(player.studentNumber, player.name)).filter(Boolean))];
}

function submissionMatchesPlayer(submission, player) {
  if (submission?.studentNumber != null && player?.studentNumber != null) {
    return Number(submission.studentNumber) === Number(player.studentNumber);
  }
  return submission?.nickname === getStudentDisplayName(player?.studentNumber, player?.name);
}

function reportsMatchParticipant(first, second) {
  if (first?.studentNumber != null && second?.studentNumber != null) {
    return Number(first.studentNumber) === Number(second.studentNumber);
  }
  return first?.nickname === second?.nickname;
}

function TeacherSubmissionPanel({ players, submissions, gameFinished, allSubmissionsComplete, finalReportsDownloaded, onCloseSubmissions, onDownloadSubmissions }) {
  const participantNames = getSubmissionParticipantNames(players);
  const submittedRows = [...submissions].sort((a, b) => Number(a.studentNumber) - Number(b.studentNumber));
  const submittedPlayerCount = players.filter((player) => submissions.some((submission) => submissionMatchesPlayer(submission, player))).length;
  const missingNames = players
    .filter((player) => !submissions.some((submission) => submissionMatchesPlayer(submission, player)))
    .map((player) => getStudentDisplayName(player.studentNumber, player.name));

  return (
    <section className="submission-panel" aria-label="최종 제출 현황">
      <div className="panel-heading split">
        <div>
          <Download size={22} aria-hidden="true" />
          <h2>최종 제출 현황</h2>
        </div>
        <span className="limit-pill">{submittedPlayerCount}/{participantNames.length}</span>
      </div>
      {!gameFinished ? <p className="empty-note">최종 라운드 종료 후 학생 제출과 다운로드를 사용할 수 있습니다.</p> : null}
      <div className="submission-actions">
        <button className="command secondary" type="button" onClick={() => window.print()} disabled={!gameFinished || !submittedRows.length}>
          보고서 인쇄
        </button>
        <button className="command secondary" type="button" onClick={onCloseSubmissions} disabled={!gameFinished || allSubmissionsComplete}>
          제출 마감
        </button>
        <button className="command primary" type="button" onClick={onDownloadSubmissions} disabled={!gameFinished}>
          {finalReportsDownloaded ? '종합 기록 CSV 다시 받기' : '종합 기록 CSV 받기'}
        </button>
      </div>
      {gameFinished && !allSubmissionsComplete ? <p className="teacher-hint warning">지금 받으면 미제출 학생은 저장된 초안으로 표시됩니다. 제출 마감을 누르면 남은 학생의 후기 작성이 종료됩니다.</p> : null}
      {finalReportsDownloaded ? <p className="teacher-hint success">제출마감본 다운로드를 요청했습니다. 브라우저의 다운로드 목록에서 파일을 확인하세요.</p> : null}
      <div className="submission-list">
        {submittedRows.map((submission) => (
          <article key={submission.nickname}>
            <span>{submission.submissionMethod==='teacher-close'?'교사 마감':'학생 제출'}</span>
            <strong>{submission.nickname}</strong>
            <em>{['good','improve','next'].filter(k=>submission.reflection?.[k]?.trim()).length}/3개 후기 작성</em>
            <small>
              {submission.mode === 'team' ? `${submission.teamName || '모둠'} · ` : ''}
              {submission.submissionMethod === 'teacher-close' ? '교사 마감 제출 · ' : ''}
              {formatWon(submission.totalAsset)} · {formatPercent(submission.returnRate)}
            </small>
          </article>
        ))}
        {missingNames.map((name) => (
          <article className="missing" key={name}>
            <span>미제출</span>
            <strong>{name}</strong>
            <em>대기 중</em>
            <small>학생 화면에서 최종 제출하기를 눌러야 합니다.</small>
          </article>
        ))}
      </div>
    </section>
  );
}

function TeacherRankingPanel({ rows, gameFinished }) {
  return (
    <section className="ranking-panel">
      <div className="panel-heading">
        <Trophy size={22} aria-hidden="true" />
        <h2>{gameFinished ? '최종 순위' : '실시간 수익률 랭킹'}</h2>
      </div>
      <ol className="ranking-list detailed">
        {rows.map((player) => {
          const total = player.totalAsset || 1;
          const cashRatio = ((player.cashLikeAsset ?? 0) / total) * 100;
          const investmentRatio = ((player.investmentAsset ?? 0) / total) * 100;
          return (
            <li key={player.id}>
              <span className="rank">{player.rank}</span>
              <div>
                <strong>{player.name}</strong>
                <small>현금성 {cashRatio.toFixed(0)}% · 투자 {investmentRatio.toFixed(0)}%</small>
              </div>
              <em className={player.nominalReturnRate >= 0 ? 'up' : 'down'}>{formatPercent(player.nominalReturnRate)}</em>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function TeacherFinalResultsModal({ open, rows, roomMode, onClose }) {
  if (!open) return null;

  const sortedRows = rankByReturn(rows);

  return (
    <section className="choice-modal-backdrop final-results-backdrop" aria-label="최종 수익 순위 팝업">
      <div className="choice-modal final-results-modal">
        <div className="final-results-header">
          <div>
            <p className="eyebrow">최종 라운드 마감</p>
            <h2>수익 순위와 실질 구매력</h2>
            <p>
              {roomMode === 'team'
                ? '모둠 계좌 기준으로 원금, 현재 자산, 명목 수익, 실질 수익을 비교합니다.'
                : '학생별 원금, 현재 자산, 보유 상품, 명목 수익, 실질 수익을 비교합니다.'}
            </p>
          </div>
          <button className="command secondary" type="button" onClick={onClose}>
            닫기
          </button>
        </div>

        <div className="final-results-table" role="table" aria-label="최종 수익 순위">
          <div className="final-results-row head" role="row">
            <span>순위</span>
            <span>{roomMode === 'team' ? '모둠' : '학생'}</span>
            <span>원금</span>
            <span>현재 가치</span>
            <span>보유 상품</span>
            <span>명목 수익</span>
            <span>실질 수익</span>
          </div>
          {sortedRows.length ? sortedRows.map((row) => (
            <div className="final-results-row" role="row" key={row.id ?? row.name}>
              <strong>{row.rank}위</strong>
              <div>
                <b>{row.name}</b>
                {row.members ? <small>{row.members}</small> : null}
              </div>
              <span>{formatWon(row.investedPrincipal ?? INITIAL_CASH)}</span>
              <span>{formatWon(row.totalAsset ?? 0)}</span>
              <span className="holdings-cell">{getSnapshotHoldingText(row.portfolioSnapshot ?? [])}</span>
              <span className={(row.nominalGain ?? 0) >= 0 ? 'up' : 'down'}>
                {formatWon(row.nominalGain ?? 0)} · {formatPercent(row.nominalReturnRate ?? 0)}
              </span>
              <span className={(row.realReturnRate ?? 0) >= 0 ? 'up' : 'down'}>
                {formatWon(row.realGain ?? 0)} · {formatPercent(row.realReturnRate ?? 0)}
              </span>
            </div>
          )) : (
            <p className="empty-note">아직 최종 결과로 표시할 참여자가 없습니다.</p>
          )}
        </div>
      </div>
    </section>
  );
}

function EndGameFlowPanel({ finalRoundClosed, submittedCount, participantCount, allSubmissionsComplete, finalReportsDownloaded, phase }) {
  if (phase === 'ended') {
    return (
      <section className="end-flow-panel complete" aria-label="게임 종료 상태">
        <strong>게임이 종료되었습니다.</strong>
        <span>이제 새 게임 시작으로 다음 수업 방을 만들 수 있습니다.</span>
      </section>
    );
  }

  return (
    <section className="end-flow-panel" aria-label="게임 종료 조건">
      <div>
        <strong>종료 전 확인</strong>
        <span>마지막 라운드가 끝난 뒤 제출과 다운로드가 완료되어야 게임을 종료할 수 있습니다.</span>
      </div>
      <ol>
        <li className={finalRoundClosed ? 'done' : ''}>최종 라운드 마감</li>
        <li className={allSubmissionsComplete ? 'done' : ''}>학생 제출 {submittedCount}/{participantCount}</li>
        <li className={finalReportsDownloaded ? 'done' : ''}>CSV 다운로드</li>
      </ol>
    </section>
  );
}

function ResetRoomModal({ value, error, onChange, onCancel, onConfirm }) {
  return (
    <section className="choice-modal-backdrop" aria-label="방 초기화 확인 문구 입력">
      <form className="choice-modal reset-modal" onSubmit={onConfirm}>
        <div>
          <p className="eyebrow">방 초기화</p>
          <h2>‘초기화’를 입력하세요.</h2>
          <p>로그인한 교사 소유의 현재 방 데이터를 지우고 같은 PIN으로 새로 시작합니다.</p>
        </div>
        <label>
          확인 문구
          <input
            value={value}
            onChange={(event) => onChange(event.target.value)}
            placeholder="초기화"
            aria-label="초기화 확인 문구"
          />
        </label>
        {error ? <p className="auth-error">{error}</p> : null}
        <div className="choice-actions">
          <button className="command danger" type="submit">
            <RotateCcw size={18} aria-hidden="true" />
            초기화 실행
          </button>
          <button className="command secondary" type="button" onClick={onCancel}>
            취소
          </button>
        </div>
      </form>
    </section>
  );
}

function HostLoginView({
  login,
  mode,
  error,
  message,
  pending,
  configured,
  onLoginChange,
  onModeChange,
  onSubmit,
  onLocalPractice,
}) {
  const isSignup = mode === 'signup';
  const isForgot = mode === 'forgot';
  const isPasswordUpdate = mode === 'update-password';
  const acceptsTeacherId = mode === 'signin';
  const title = isSignup
    ? '교사 계정을 만들어보세요.'
    : isForgot
      ? '비밀번호 재설정 메일을 받으세요.'
      : isPasswordUpdate
        ? '새 비밀번호를 설정하세요.'
        : '교사용 대시보드에 접속하세요.';
  const submitLabel = isSignup
    ? '회원가입'
    : isForgot
      ? '재설정 메일 보내기'
      : isPasswordUpdate
        ? '새 비밀번호 저장'
        : '로그인';

  return (
    <main className="auth-screen">
      <section className="auth-card">
        <p className="eyebrow">교사용 계정</p>
        <h1>{title}</h1>
        {!isForgot && !isPasswordUpdate ? (
          <div className="auth-mode-switch" role="tablist" aria-label="교사 계정 방식">
            <button className={mode === 'signin' ? 'active' : ''} type="button" onClick={() => onModeChange('signin')}>로그인</button>
            <button className={mode === 'signup' ? 'active' : ''} type="button" onClick={() => onModeChange('signup')}>회원가입</button>
          </div>
        ) : null}
        <form onSubmit={onSubmit}>
          {isSignup ? (
            <label>
              교사 이름
              <input
                value={login.displayName}
                onChange={(event) => onLoginChange((current) => ({ ...current, displayName: event.target.value }))}
                autoComplete="name"
                placeholder="예: 김지리"
                aria-label="교사 이름"
              />
            </label>
          ) : null}
          {!isPasswordUpdate ? (
            <label>
              {acceptsTeacherId ? '아이디 또는 이메일' : '이메일'}
              <input
                type={acceptsTeacherId ? 'text' : 'email'}
                value={login.email}
                onChange={(event) => onLoginChange((current) => ({ ...current, email: event.target.value }))}
                autoComplete={acceptsTeacherId ? 'username' : 'email'}
                placeholder={acceptsTeacherId ? '교사 아이디 또는 이메일' : 'teacher@school.kr'}
                aria-label={acceptsTeacherId ? '교사 아이디 또는 이메일' : '교사 이메일'}
              />
            </label>
          ) : null}
          {!isForgot ? (
            <label>
              비밀번호
              <input
                type="password"
                value={login.password}
                onChange={(event) => onLoginChange((current) => ({ ...current, password: event.target.value }))}
                autoComplete={isSignup ? 'new-password' : 'current-password'}
                placeholder={isSignup || isPasswordUpdate ? '영문과 숫자를 포함한 8자리 이상' : '비밀번호'}
                aria-label={isPasswordUpdate ? '새 비밀번호' : '교사 비밀번호'}
              />
            </label>
          ) : null}
          {isSignup || isPasswordUpdate ? (
            <label>
              비밀번호 확인
              <input
                type="password"
                value={login.confirmPassword}
                onChange={(event) => onLoginChange((current) => ({ ...current, confirmPassword: event.target.value }))}
                autoComplete="new-password"
                placeholder="비밀번호를 한 번 더 입력"
                aria-label="비밀번호 확인"
              />
            </label>
          ) : null}
          {isSignup && <PrivacyTools />}
          {error ? <p className="auth-error">{error}</p> : null}
          {message ? <p className="auth-message" role="status">{message}</p> : null}
          {!configured ? <p className="auth-config-note">현재 기기에는 Supabase 환경변수가 없어 실제 회원가입 대신 로컬 연습만 가능합니다.</p> : null}
          <button className="command primary wide" type="submit" disabled={pending || !configured}>
            <LogIn size={19} aria-hidden="true" />
            {pending ? '처리 중' : submitLabel}
          </button>
        </form>
        <div className="auth-link-buttons">
          {mode === 'signin' ? <button type="button" onClick={() => onModeChange('forgot')}>비밀번호를 잊었나요?</button> : null}
          {isForgot || isPasswordUpdate ? <button type="button" onClick={() => onModeChange('signin')}>로그인으로 돌아가기</button> : null}
        </div>
        {!configured ? (
          <button className="command secondary wide" type="button" onClick={onLocalPractice}>
            로컬 연습 모드로 계속
          </button>
        ) : null}
      </section>
    </main>
  );
}

function EntryView({ roomPin, onRoomPinChange, onStudentEntry, onTeacherEntry }) {
  const validRoomPin = /^[0-9]{6}$/.test(roomPin);

  return (
    <main className="auth-screen">
      <section className="auth-card entry-card">
        <div>
          <p className="eyebrow">모의 주식 수업</p>
          <h1>어떻게 입장하시나요?</h1>
          <p className="entry-intro">학생은 교사가 알려준 방 PIN 6자리를 입력하세요.</p>
        </div>
        <form onSubmit={(event) => {
          event.preventDefault();
          if (validRoomPin) onStudentEntry();
        }}>
          <label>
            학생 방 PIN
            <input
              value={roomPin}
              onChange={(event) => onRoomPinChange(event.target.value.replace(/[^\d]/g, '').slice(0, 6))}
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              placeholder="숫자 6자리"
              aria-label="학생 방 PIN"
            />
          </label>
          <button className="command primary wide" type="submit" disabled={!validRoomPin}>
            <LogIn size={19} aria-hidden="true" />
            학생으로 입장
          </button>
        </form>
        <div className="entry-divider"><span>또는</span></div>
        {supabaseConfigured && <a className="command primary wide" href="/?view=guest">
          <Radio size={19} aria-hidden="true" />로그인 없이 교사 방 열기
        </a>}
        {supabaseConfigured && <a className="command secondary wide" href="/?view=guest&resume=1">교사 코드로 이어하기</a>}
        <button className="command secondary wide" type="button" onClick={onTeacherEntry}>
          <School size={19} aria-hidden="true" />
          {supabaseConfigured ? '교사 계정으로 입장' : '교사용 대시보드'}
        </button>
        {supabaseConfigured && <a className="command secondary wide" href="/?view=display"><Monitor size={19} aria-hidden="true" />교실 앞 화면 연결</a>}
        <ClassroomGuide />
        <PrivacyTools studentDevice />
      </section>
    </main>
  );
}

function RoomExpiryNotice({ roomPin, expiresAt, expired, canCreateRoom, onCreateRoom }) {
  return (
    <section className={expired ? 'expiry-notice expired' : 'expiry-notice'} aria-label="방 유지 시간">
      <div>
        <strong>{expired ? '방이 자동 폐기되었습니다.' : `방 ${roomPin} 유지 중`}</strong>
        <span>{expired ? '24시간이 지나 새 방 생성이 필요합니다.' : `${formatDateTime(expiresAt)}까지 유지됩니다.`}</span>
      </div>
      {canCreateRoom ? (
        <button className="command secondary" type="button" onClick={onCreateRoom}>
          <Radio size={18} aria-hidden="true" />
          새 방 생성
        </button>
      ) : null}
    </section>
  );
}

function JoinQrCard({ roomPin }) {
  const [copied, setCopied] = useState(false);
  const joinUrl = getJoinUrl(roomPin);

  async function handleCopyLink() {
    try {
      await navigator.clipboard.writeText(joinUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  }

  return (
    <section className="join-qr-card" aria-label="학생 접속 QR">
      <div className="qr-box">
        <QRCodeSVG value={joinUrl} size={148} level="M" includeMargin />
      </div>
      <div className="qr-copy">
        <span>학생 접속 QR</span>
        <strong>{roomPin}</strong>
        <p>학생은 QR을 스캔하거나 PIN을 입력해 입장합니다.</p>
        <button className="command secondary" type="button" onClick={handleCopyLink}>
          {copied ? '복사 완료' : '접속 링크 복사'}
        </button>
      </div>
    </section>
  );
}

function HeroMarketGraphic() {
  const bars = [42, 68, 54, 86, 62, 92, 74, 108];

  return (
    <section className="hero-market-graphic" aria-label="시장 차트 미리보기">
      <div className="market-graphic-head">
        <span>LIVE CLASS MARKET</span>
        <strong>RISK / RETURN</strong>
      </div>
      <div className="market-chart">
        {bars.map((height, index) => (
          <span
            className={index % 3 === 1 ? 'loss' : 'gain'}
            key={`${height}-${index}`}
            style={{ height: `${height}px` }}
          />
        ))}
        <Sparkline history={[72, 86, 64, 112, 92, 128, 98, 146]} color="#f59e0b" />
      </div>
      <div className="market-tickers">
        <div>
          <span>NEO</span>
          <strong className="up">+12.4%</strong>
        </div>
        <div>
          <span>KOSPI ETF</span>
          <strong className="up">+5.1%</strong>
        </div>
        <div>
          <span>AIR</span>
          <strong className="down">-8.7%</strong>
        </div>
      </div>
    </section>
  );
}

function FinalReport({
  nickname,
  mode,
  teamName,
  cash,
  deposit,
  depositInterestEarned,
  investedPrincipal,
  portfolio,
  assets,
  tradeLogs,
  roundLogs,
  roundResults,
  reflection,
  submission,
  finalRoundEditor,
  onSubmitReport,
  submitting,
  onReflectionChange,
  roundNotes, // Week 3 G — 라운드별 메모
  roundReflections, // Week 4 §3.6 — 체크포인트 학습 질문 응답
  // Week 4 §2.2 Phase C — 인플레이션 KPI
  priceIndex = INITIAL_PRICE_INDEX,
  demandPullCumulative = 0,
}) {
  const holdingsValue = getPortfolioValue(portfolio, assets);
  const totalAsset = cash + deposit + holdingsValue;
  const returnRate = getInvestmentReturnRate(totalAsset, investedPrincipal);
  const reportRoundResults = submission?.roundResults?.length ? submission.roundResults : (roundResults ?? []);
  const reportRoundLogs = mergeRoundResultsIntoLogs(
    submission?.roundLogs?.length ? submission.roundLogs : roundLogs,
    reportRoundResults,
  );
  const reportRoundNotes = submission?.roundNotes ?? roundNotes ?? {};
  const reportRoundReflections = submission?.roundReflections ?? roundReflections ?? {};
  const reportReflection = submission?.reflection ?? reflection;
  const reportTradeLogs = submission?.tradeLogs ?? tradeLogs ?? [];
  const investorType = submission?.investorType ?? buildFinalSubmissionReport({ nickname, mode, teamName, cash, deposit, depositInterestEarned, investedPrincipal, portfolio, assets, tradeLogs: reportTradeLogs, roundLogs: reportRoundLogs, roundResults: reportRoundResults, roundNotes: reportRoundNotes, roundReflections: reportRoundReflections, reflection: reportReflection, priceIndex, demandPullCumulative }).investorType;
  // Week 4 §2.2 Phase C — 명목 vs 실질 KPI (submission이 있으면 거기서 가져오고, 없으면 즉시 계산)
  const finalPriceIndex = submission?.priceIndex ?? priceIndex;
  const safePriceIndex = finalPriceIndex > 0 ? finalPriceIndex : 1;
  const cumulativeInflationPct = (safePriceIndex - 1) * 100;
  const nominalReturnPct = returnRate;
  const { realPrincipal, realNetWorth, realReturnRate } = accountPurchasingPower({ totalAsset, investedPrincipal, priceIndex: safePriceIndex, tradeLogs: reportTradeLogs, roundLogs: reportRoundLogs, roundResults: reportRoundResults });
  const realReturnPct = realReturnRate * 100;
  const purchasingPowerChange = realNetWorth - totalAsset;
  const sortedRoundLogs = reportRoundLogs;
  const [selectedRoundPreference, setSelectedRoundPreference] = useState(null);
  const selectedRound = sortedRoundLogs.some((log) => log.round === selectedRoundPreference)
    ? selectedRoundPreference
    : (sortedRoundLogs.at(-1)?.round ?? null);
  const selectedRoundLog = sortedRoundLogs.find((log) => log.round === selectedRound) ?? sortedRoundLogs.at(-1) ?? null;
  const selectedRoundSummary = buildRoundSummaryFromLog(selectedRoundLog);
  const selectedRoundTrades = selectedRoundLog?.tradeLogsThisRound?.length
    ? selectedRoundLog.tradeLogsThisRound
    : getRoundTradeLogs(reportTradeLogs, selectedRound);
  const selectedRoundPortfolio = selectedRoundLog?.portfolioSnapshot ?? [];
  const selectedRoundNote = reportRoundNotes?.[selectedRound] ?? selectedRoundLog?.roundNote ?? '';
  const selectedRoundReflection = reportRoundReflections?.[selectedRound] ?? selectedRoundLog?.checkpointReflection;
  const selectedRoundReflectionText = formatRoundReflectionAnswer(selectedRound, selectedRoundReflection);
  const reportMacroAlertsByRound = Object.fromEntries(
    reportRoundResults
      .filter((result) => (result.macroAlerts ?? []).length)
      .map((result) => [result.round, result.macroAlerts]),
  );

  return (
    <section className="final-report" aria-label="나의 투자 결과 보고서">
      <div className="panel-heading split">
        <div>
          <BadgePercent size={22} aria-hidden="true" />
          <h2>나의 투자 결과 보고서</h2>
        </div>
        <button className="command secondary print-hide" type="button" onClick={() => window.print()}>
          PDF 저장
        </button>
      </div>

      {!submission && (
        <a
          className="command secondary print-hide final-record-shortcut"
          href="#final-record-editor"
          onClick={(event) => {
            // Keep the QR fragment intact for a refresh after jumping to the form.
            if (window.location.pathname !== '/join.html') return;
            event.preventDefault();
            document.getElementById('final-record-editor')?.scrollIntoView();
          }}
        >
          마지막 분기 기록·후기 작성하기
        </a>
      )}
      <div className="report-summary">
        <div>
          <span>이름</span>
          <strong>{nickname}</strong>
        </div>
        <div>
          <span>투자 방식</span>
          <strong>{mode === 'team' ? teamName : '개인 투자'}</strong>
        </div>
        <div>
          <span>현금성 자산</span>
          <strong>{formatWon(cash + deposit)}</strong>
        </div>
        <div>
          <span>투입 원금</span>
          <strong>{formatWon(investedPrincipal)}</strong>
        </div>
        <div>
          <span>최종 수익률</span>
          <strong className={returnRate >= 0 ? 'up' : 'down'}>{formatPercent(returnRate)}</strong>
        </div>
      </div>

      <div className="submission-box">
        <div>
          <span>투자 성향</span>
          <strong>{investorType}</strong>
          <p>최종 자산은 현금과 예금을 현금성 자산으로 합산해 계산합니다.</p>
        </div>
      </div>

      {/* Week 4 §2.2 Phase C — 명목 vs 실질 수익률 비교 (인플레이션 영향 시각화) */}
      <div className="report-section final-inflation-section" aria-label="명목 실질 비교">
        <h3>명목수익률 vs 실질수익률</h3>
        <p className="final-inflation-lead">
          게임 기간 동안 누적된 물가지수는 <strong>{safePriceIndex.toFixed(3)}</strong> ({cumulativeInflationPct >= 0 ? '+' : ''}{cumulativeInflationPct.toFixed(1)}%)
          입니다. 물가는 경기·공급·환율·금리 조건으로 계산하며 학생 투자수익률과 직접 연결하지 않습니다.
        </p>
        <div className="final-inflation-grid">
          <div className="final-inflation-bar">
            <div className="bar-label">
              <span>명목 수익률</span>
              <strong className={nominalReturnPct >= 0 ? 'up' : 'down'}>{nominalReturnPct >= 0 ? '+' : ''}{nominalReturnPct.toFixed(1)}%</strong>
            </div>
            {(() => {
              const maxAbs = Math.max(Math.abs(nominalReturnPct), Math.abs(realReturnPct), Math.abs(cumulativeInflationPct), 1);
              const w = (val) => `${Math.min(100, Math.abs(val) / maxAbs * 100)}%`;
              return (
                <>
                  <div className="bar-track"><div className={`bar-fill ${nominalReturnPct >= 0 ? 'pos' : 'neg'}`} style={{ width: w(nominalReturnPct) }}></div></div>
                  <div className="bar-label" style={{ marginTop: 8 }}>
                    <span>실질 수익률</span>
                    <strong className={realReturnPct >= 0 ? 'up' : 'down'}>{realReturnPct >= 0 ? '+' : ''}{realReturnPct.toFixed(1)}%</strong>
                  </div>
                  <div className="bar-track"><div className={`bar-fill ${realReturnPct >= 0 ? 'pos' : 'neg'}`} style={{ width: w(realReturnPct) }}></div></div>
                  <div className="bar-label" style={{ marginTop: 8 }}>
                    <span>누적 인플레이션</span>
                    <strong className="neutral">{cumulativeInflationPct >= 0 ? '+' : ''}{cumulativeInflationPct.toFixed(1)}%</strong>
                  </div>
                  <div className="bar-track"><div className="bar-fill inflation" style={{ width: w(cumulativeInflationPct) }}></div></div>
                </>
              );
            })()}
          </div>
          <div className="final-inflation-kpis">
            <div><span>최종 순자산 (명목)</span><strong>{formatWon(totalAsset)}</strong></div>
            <div><span>실질 순자산 (구매력)</span><strong>{formatWon(Math.round(realNetWorth))}</strong></div>
            <div><span>물가에 따른 구매력 변화</span><strong className={purchasingPowerChange < 0 ? 'neg' : purchasingPowerChange > 0 ? 'pos' : 'neutral'}>{formatWon(purchasingPowerChange)}</strong></div>
            <div><span>물가 결정</span><strong>경기·공급·환율·금리</strong></div>
          </div>
        </div>
        <p className="final-inflation-note">
          실질수익률은 지급 시점별 구매력으로 환산한 원금 {formatWon(realPrincipal)}과 최종 순자산의 구매력을 비교합니다.
        </p>
      </div>

      <div className="report-section">
        <h3>최종 보유 현황</h3>
        <p>{getHoldingSummary(portfolio, assets)}</p>
        <p>현금성 자산 {formatWon(cash + deposit)} · 투자 평가금 {formatWon(holdingsValue)} · 총자산 {formatWon(totalAsset)}</p>
        <p>누적 예금 이자 {formatWon(depositInterestEarned)} · 예금은 라운드마다 이자가 원금에 더해지는 분기 복리로 계산됩니다.</p>
      </div>

      <div className="report-section">
        <h3>거래 로그</h3>
        {reportTradeLogs.length ? (
          <div className="report-list">
            {reportTradeLogs.map((log) => (
              <article key={log.id}>
                <strong>R{log.round} · {log.type}</strong>
                <span>{log.detail}</span>
              </article>
            ))}
          </div>
        ) : (
          <p>아직 기록된 거래가 없습니다.</p>
        )}
      </div>

      <div className="report-section">
        <h3>라운드별 이벤트 분석</h3>
        {sortedRoundLogs.length ? (
          <div className="round-analysis-panel">
            <div className="round-selector" role="tablist" aria-label="라운드 선택">
              {sortedRoundLogs.map((log) => (
                <button
                  key={log.id}
                  className={log.round === selectedRound ? 'active' : ''}
                  type="button"
                  onClick={() => setSelectedRoundPreference(log.round)}
                >
                  {log.round}라운드
                </button>
              ))}
            </div>
            {selectedRoundLog ? (
              <div className="round-analysis-card">
                <div className="round-analysis-meta">
                  <strong>{selectedRoundLog.round}라운드 · 총자산 {formatWon(selectedRoundLog.totalAsset)}</strong>
                  <span>{selectedRoundLog.events}</span>
                  <em>{selectedRoundLog.holdings}</em>
                </div>
                {selectedRoundSummary ? (
                  <RoundExplanation summary={selectedRoundSummary} assets={assets} />
                ) : (
                  <p>이 라운드의 상세 이슈 분석 데이터는 아직 저장되지 않았습니다.</p>
                )}
                <div className="round-evidence-grid">
                  <article>
                    <strong>라운드 메모</strong>
                    <p>{selectedRoundNote?.trim() ? selectedRoundNote : '저장된 메모가 없습니다.'}</p>
                  </article>
                  <article>
                    <strong>체크포인트 답변</strong>
                    <p>{selectedRoundReflectionText || '이 라운드에는 체크포인트 답변이 없습니다.'}</p>
                  </article>
                  <article>
                    <strong>분기 계좌 기록 · 학생 주문 {selectedRoundTrades.filter(isStudentOrder).length}건</strong>
                    {selectedRoundTrades.length ? (
                      <ul>
                        {selectedRoundTrades.map((log) => (
                          <li key={log.id}>{log.type}: {log.detail}</li>
                        ))}
                      </ul>
                    ) : (
                      <p>이 분기에는 계좌 기록이 없습니다.</p>
                    )}
                  </article>
                  <article>
                    <strong>라운드 마감 포트폴리오</strong>
                    {selectedRoundPortfolio.length ? (
                      <ul>
                        {selectedRoundPortfolio.map((item) => (
                          <li key={item.assetId}>
                            {item.name} {Number(item.shares).toLocaleString('ko-KR')}주 · {formatWon(item.value)} · {Math.round((item.ratio ?? 0) * 100)}%
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p>{selectedRoundLog?.holdings ?? '저장된 포트폴리오 스냅샷이 없습니다.'}</p>
                    )}
                  </article>
                </div>
              </div>
            ) : null}
          </div>
        ) : (
          <p>라운드 마감 기록이 아직 없습니다.</p>
        )}
      </div>

      <MacroTriggerPanel alertsByRound={reportMacroAlertsByRound} />

      {/* Week 3 H — 회고 작성 보조용: 전체 라운드 이슈 타임라인 (스크롤로 한 번에 확인) */}
      {sortedRoundLogs.some((log) => (log.eventAnalysis ?? []).length > 0) ? (
        <details className="report-section round-issue-timeline" open>
          <summary>
            <strong>라운드별 이슈 타임라인</strong>
            <span style={{ marginLeft: 8, fontSize: 12, color: '#6b7280' }}>
              회고 작성 시 참고
            </span>
          </summary>
          <div style={{ display: 'grid', gap: 12, marginTop: 8 }}>
            {sortedRoundLogs.map((log) => {
              const events = log.eventAnalysis ?? [];
              if (events.length === 0) return null;
              return (
                <article
                  key={log.id}
                  style={{
                    border: '1px solid var(--border, #d1d5db)',
                    borderRadius: 8,
                    padding: 10,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, marginBottom: 6 }}>
                    <strong style={{ fontSize: 13 }}>{log.round}라운드</strong>
                    <span style={{ fontSize: 11, color: '#6b7280' }}>총자산 {formatWon(log.totalAsset)}</span>
                  </div>
                  <ul style={{ margin: 0, paddingLeft: 18, display: 'grid', gap: 4 }}>
                    {events.map((ev, idx) => {
                      const resolved = ev.resolved === true;
                      const applied = resolved && ev.didApply === true;
                      const expectation = applied && ev.outcomeType === 'expectation';
                      const isReverse = ev.outcomeType === 'reverse';
                      const status = !resolved
                        ? '미마감'
                        : applied
                        ? (expectation ? '기대 선반영' : '실제 발생')
                        : isReverse
                        ? '반대 흐름'
                            : '발생 안 함 · 직접 영향 0';
                      const color = !resolved
                        ? '#6b7280'
                        : applied
                        ? (expectation ? '#d97706' : '#047857')
                        : isReverse
                        ? '#2563eb'
                        : '#9ca3af';
                      return (
                        <li key={`${log.round}-${ev.id}-${idx}`} style={{ fontSize: 12, lineHeight: 1.5 }}>
                          <span style={{ fontWeight: 600 }}>
                            {ev.triggered ? '[트리거] ' : ''}{ev.title}
                          </span>
                          <span style={{ marginLeft: 6, color, fontSize: 11, fontWeight: 600 }}>
                            {status}
                          </span>
                          {ev.affectedAssets?.length ? (
                            <div style={{ color: '#6b7280', fontSize: 11 }}>
                              영향: {ev.affectedAssets.join(' · ')}
                            </div>
                          ) : null}
                        </li>
                      );
                    })}
                  </ul>
                </article>
              );
            })}
          </div>
        </details>
      ) : null}

      {/* Week 3 G — 라운드별 메모 회고 타임라인 */}
      {Object.keys(reportRoundNotes).filter((k) => (reportRoundNotes[k] ?? '').trim().length > 0).length > 0 ? (
        <details className="round-notes-timeline print-hide" open>
          <summary>
            <strong>라운드별 한 줄 메모 회고</strong>
            <span className="round-notes-count">
              {Object.keys(reportRoundNotes).filter((k) => (reportRoundNotes[k] ?? '').trim().length > 0).length}건
            </span>
          </summary>
          <ol className="round-notes-list">
            {Object.entries(reportRoundNotes)
              .filter(([, note]) => (note ?? '').trim().length > 0)
              .sort(([a], [b]) => Number(a) - Number(b))
              .map(([noteRound, note]) => {
              return (
                <li key={`note-${noteRound}`} className="round-note-item">
                  <span className="round-note-label">R{noteRound}</span>
                  <p className="round-note-text">{note}</p>
                </li>
              );
            })}
          </ol>
          <p className="round-notes-help">
            라운드별로 남긴 결정 이유를 시간순으로 다시 봅니다. 어떤 판단이 결과로 이어졌는지 추적해 보세요.
          </p>
        </details>
      ) : null}

      {/* Week 4 §3.6 — 체크포인트 학습 질문 회고 (R4·R8·R12) */}
      {LEARNING_CHECKPOINT_ROUNDS.some((r) => {
        const ref = reportRoundReflections[r];
        return ref && (Number.isInteger(ref.selected) || (ref.open ?? '').trim().length > 0);
      }) ? (
        <details className="reflection-timeline print-hide" open>
          <summary>
            <strong>체크포인트 학습 질문 회고</strong>
            <span className="reflection-timeline-count">
              {LEARNING_CHECKPOINT_ROUNDS.filter((r) => {
                const ref = reportRoundReflections[r];
                return ref && (Number.isInteger(ref.selected) || (ref.open ?? '').trim().length > 0);
              }).length}건
            </span>
          </summary>
          <div className="reflection-timeline-list">
            {LEARNING_CHECKPOINT_ROUNDS.map((r) => {
              const ref = reportRoundReflections[r];
              if (!ref || (!Number.isInteger(ref.selected) && !(ref.open ?? '').trim())) return null;
              return (
                <div key={`reflection-${r}`} className="reflection-timeline-item">
                  <ReflectionPrompt
                    round={r}
                    reflection={ref}
                    onReflectionChange={() => {}}
                    readOnly
                  />
                </div>
              );
            })}
          </div>
          <p className="reflection-timeline-help">
            체크포인트 라운드(R4·R8·R12)에서 답한 학습 질문을 다시 봅니다. 명목/실질, 물가의 원인, 장기 자산 배분 회고 순서로 정리되어 있어요.
          </p>
        </details>
      ) : null}

      {finalRoundEditor}
      <h3 className="print-hide">나의 최종 후기</h3>
      {Object.values(reportRoundReflections).some(a=>a?.forecast) && <section className="mc-plan">
        <strong>한 분기를 골라 예상과 결과가 달랐던 이유를 적어 보세요.</strong>
        {Object.entries(reportRoundReflections).map(([q,a])=>{
          const f=a?.forecast;
          const actual=reportRoundResults.find(x=>Number(x.round)===Number(q))?.pricing?.comparison;
          return f && <p key={q}>{q}분기 · {f.name} {f.direction} 예상 ({f.reason}){actual?.id===f.asset?' → 실제 '+actual.direction:''}</p>;
        })}
      </section>}
      <div className="reflection-grid print-hide">
        <label>
          잘한 점
          <textarea value={reportReflection.good ?? ''} onChange={(event) => onReflectionChange('good', event.target.value)} disabled={Boolean(submission) || submitting} />
        </label>
        <label>
          부족한 점
          <textarea value={reportReflection.improve ?? ''} onChange={(event) => onReflectionChange('improve', event.target.value)} disabled={Boolean(submission) || submitting} />
        </label>
        <label>
          다음에는 어떻게 할 것인가
          <textarea value={reportReflection.next ?? ''} onChange={(event) => onReflectionChange('next', event.target.value)} disabled={Boolean(submission) || submitting} />
        </label>
      </div>

      <div className="report-section print-only">
        <h3>분기별 학습 기록</h3>
        {Object.entries(reportRoundNotes).filter(([, note]) => String(note).trim())
          .sort(([a], [b]) => Number(a) - Number(b))
          .map(([r, note]) => <p key={'note-' + r}><strong>{r}분기 메모</strong> {note}</p>)}
        {LEARNING_CHECKPOINT_ROUNDS.map((r) => {
          const answer = formatRoundReflectionAnswer(r, reportRoundReflections[r]);
          return answer && <p key={'checkpoint-' + r}><strong>{r}분기 체크포인트</strong> {answer}</p>;
        })}
      </div>

      <div className="report-section print-only">
        <h3>나의 투자 분석</h3>
        <p><strong>잘한 점</strong> {reportReflection.good || '작성 전'}</p>
        <p><strong>부족한 점</strong> {reportReflection.improve || '작성 전'}</p>
        <p><strong>다음에는 어떻게 할 것인가</strong> {reportReflection.next || '작성 전'}</p>
      </div>

      <div className="submission-box final-submit-box print-hide">
        <div>
          <span>최종 보고서 제출</span>
          <strong>{submission?.submissionMethod === 'teacher-close' ? '교사가 저장된 기록으로 마감했습니다.' : submission ? '제출이 완료되었습니다.' : '작성한 회고와 투자 기록을 제출합니다.'}</strong>
          <p>최종 제출에는 작성 중인 메모도 포함됩니다. 제출이 확인되면 수정이 마감됩니다.</p>
        </div>
        <button className="command primary" type="button" onClick={onSubmitReport} disabled={Boolean(submission) || submitting}>
          {submission ? '제출 완료' : submitting ? '제출 확인 중…' : '최종 제출하기'}
        </button>
      </div>
    </section>
  );
}

const macroGuideItems = {
  baseRate: {
    title: '기준금리',
    summary: '중앙은행이 경제 전체의 돈값을 조절하기 위해 정하는 대표 금리입니다.',
    up: '오르면 예금은 매력적이지만, 대출 부담이 커져 부동산과 성장주는 부담을 받을 수 있습니다.',
    down: '내리면 돈을 빌리기 쉬워져 투자와 소비가 늘고, 부동산과 성장주 기대가 커질 수 있습니다.',
    examples: ['은행주', '부동산지수', '성장주', '예금'],
  },
  depositRate: {
    title: '예금금리',
    summary: '개장 시 기준금리에 0.8%p를 더한 연이율을 고정합니다(최저 연 0.5%). 분기 마감 예금 잔액에 연이율의 4분의 1을 적용하고 원 단위로 반올림합니다.',
    up: '오르면 안정적으로 이자를 받으려는 사람이 늘어 주식보다 예금을 선호할 수 있습니다.',
    down: '내리면 예금 매력이 줄어 일부 자금이 주식, ETF, 부동산으로 이동할 수 있습니다.',
    examples: ['현금 관리', '안전자산', '주식 수요', '위험자산'],
  },
  propertyIndex: {
    title: '부동산지수',
    summary: '부동산 시장의 평균적인 가격 흐름을 보여주는 지표입니다.',
    up: '오르면 건설, 은행, 인프라 관련 기대가 함께 좋아질 수 있습니다.',
    down: '내리면 대출 부실 우려와 소비 위축 우려가 커져 관련 업종이 부담을 받을 수 있습니다.',
    examples: ['건설/인프라', '은행', '소비심리', '대출'],
  },
  exchangeRate: {
    title: '원/달러 환율',
    summary: '1달러를 사기 위해 필요한 원화 가격입니다. 환율이 오르면 원화 가치가 약해졌다는 뜻입니다.',
    up: '오르면 수출 기업과 미국 자산 환산가치는 유리할 수 있지만, 항공·식품처럼 달러 비용이 큰 산업은 부담을 받을 수 있습니다.',
    down: '내리면 수입 비용 부담은 줄지만, 수출 기업의 원화 환산 매출 기대는 약해질 수 있습니다.',
    examples: ['해외 ETF', '항공', '식품', '수출주'],
  },
  unemploymentRate: {
    title: '실업률',
    summary: '일할 의사가 있지만 일자리를 얻지 못한 사람의 비율입니다. 경기의 체온계처럼 소비와 기업 실적 기대에 영향을 줍니다.',
    up: '오르면 소비가 줄고 여행, 콘텐츠, 건설 같은 경기민감 업종은 부담을 받을 수 있습니다. 안전자산 선호는 커질 수 있습니다.',
    down: '내리면 소비와 고용이 좋아졌다는 신호로 해석되어 경기민감 업종과 주식시장 심리가 개선될 수 있습니다.',
    examples: ['항공', '콘텐츠', '건설', '미국 국채'],
  },
  // Week 4 §2.2 — 물가지수 (인플레이션) 가이드
  priceIndex: {
    title: '물가지수',
    summary: '게임 시작 시점(1.000)을 기준으로 한 누적 인플레이션입니다. 매 분기(라운드) 종료 시점에 연 2%를 분기로 환산한 기준치(약 0.50%)에 경기·공급·환율·금리의 영향을 더합니다.',
    up: '오르면 화폐가치가 떨어져 명목수익률보다 실질수익률이 작아집니다. 경기·공급·환율·금리가 물가를 바꾸며, 학생 투자수익률은 직접 반영하지 않습니다.',
    down: '내리면 같은 돈으로 더 많이 살 수 있습니다. 게임에서는 공급 개선이나 경기 둔화로 분기 물가가 하락할 수 있습니다.',
    examples: ['실질수익률', '명목수익률', '수요견인', '구매력'],
  },
};

function MacroGuide({ baseRate, depositRate, propertyIndex, exchangeRate, unemploymentRate, priceIndex }) {
  const [selectedGuide, setSelectedGuide] = useState('baseRate');
  const item = macroGuideItems[selectedGuide];
  const cumulativeInflationPct = priceIndex != null ? ((priceIndex - 1) * 100).toFixed(1) : '0.0';
  const currentValue = {
    baseRate: `${baseRate.toFixed(1)}%`,
    depositRate: `연 ${depositRate.toFixed(2)}%`,
    propertyIndex: propertyIndex ? formatWon(propertyIndex) : '-',
    exchangeRate: `${exchangeRate.toLocaleString('ko-KR')}원`,
    unemploymentRate: `${unemploymentRate.toFixed(1)}%`,
    // Week 4 §2.2 — 물가지수 표시: 1.025 (+2.5%) 형태
    priceIndex: priceIndex != null ? `${priceIndex.toFixed(3)} (${Number(cumulativeInflationPct) >= 0 ? '+' : ''}${cumulativeInflationPct}%)` : '1.000 (+0.0%)',
  }[selectedGuide];

  return (
    <section className="macro-guide" aria-label="경제 지표 설명">
      <div className="panel-heading">
        <Landmark size={20} aria-hidden="true" />
        <h2>지표 설명</h2>
      </div>
      <div className="macro-guide-tabs" role="tablist" aria-label="지표 선택">
        {Object.entries(macroGuideItems).map(([key, guide]) => (
          <button className={selectedGuide === key ? 'active' : ''} type="button" key={key} onClick={() => setSelectedGuide(key)}>
            {guide.title}
          </button>
        ))}
      </div>
      <article className="macro-guide-card">
        <div>
          <strong>{item.title}</strong>
          <span>{currentValue}</span>
        </div>
        <p>{item.summary}</p>
        <div className="macro-effects">
          <p><b>오르면</b>{item.up}</p>
          <p><b>내리면</b>{item.down}</p>
        </div>
        <div className="impact-chips">
          {item.examples.map((example) => (
            <span key={example}>{example}</span>
          ))}
        </div>
      </article>
    </section>
  );
}

function AssetLearningPanel({ asset }) {
  if (!asset) return null;
  let profile;
  const productDetail = getProductLearningDetail(asset);
  try {
    profile = getAssetProfile(asset);
  } catch {
    return (
      <section className="asset-learning-panel" aria-label="자산 분석">
        <p style={{ padding: '12px', color: '#64748b', fontSize: '13px' }}>자산 정보를 불러올 수 없습니다.</p>
      </section>
    );
  }
  if (!profile || !profile.signals) {
    return (
      <section className="asset-learning-panel" aria-label="자산 분석">
        <p style={{ padding: '12px', color: '#64748b', fontSize: '13px' }}>자산 정보를 불러올 수 없습니다.</p>
      </section>
    );
  }
  // Week 4 §2.4 — 배당 성향을 주식 티어 라벨(성장주 / 안정주 / 고배당주)로 노출.
  //   - 주식: dividendTier → 성장주 / 안정주 / 고배당주
  //   - 채권: 라운드마다 쿠폰 이자가 들어오므로 '이자 지급'으로 별도 라벨
  //   - 그 외(ETF·외환·선물·부동산): '배당 없음'
  let dividendTendency;
  if (asset.type === 'stock' && asset.dividendTier) {
    dividendTendency = { growth: '성장주', stable: '안정주', highYield: '고배당주' }[asset.dividendTier] || '성장주';
  } else if (asset.type === 'bond') {
    dividendTendency = '이자 지급';
  } else {
    dividendTendency = '배당 없음';
  }
  const signalEntries = asset.type === 'stock'
    ? [
        ['안정성', profile.signals.stability],
        ['성장성', profile.signals.growth],
        ['변동성', profile.signals.volatility],
        ['배당 성향', dividendTendency],
      ]
    : [
        ['안정성', profile.signals.stability],
        ['시장 민감도', productDetail?.marketSensitivity ?? '보통'],
        ['변동성', profile.signals.volatility],
        ['현금흐름', asset.type === 'bond' ? '이자 지급' : '없음'],
      ];
  const checklist = productDetail?.checklist ?? [
    '이 기업은 어떤 나라와 산업에 연결되어 있나?',
    '부채비율, 현금보유, 원자재 의존도 중 무엇이 눈에 띄나?',
    '지금 공개된 이슈가 실제 이벤트가 아니어도 기대감만으로 움직일 수 있나?',
    '전 재산을 넣었을 때 상장폐지나 급락을 버틸 수 있나?',
  ];

  // 주당배당금은 방 생성 시 고정하고 연간/분기 단위를 함께 공시한다.
  // 종목 설명에 배당/이자 안내를 별도 박스로 노출 (CSS 누락 환경에서도 보이도록 inline-style)
  let incomeNote = null;
  if (asset.type === 'stock' && asset.dividendTier) {
    const tierLabel = { growth: '성장주', stable: '안정주', highYield: '고배당주' }[asset.dividendTier];
    if (asset.dividendTier === 'growth') {
      incomeNote = `배당 성향: ${tierLabel}. 매 라운드 종료 시점에도 배당 지급이 없고, 수익은 가격 변동(자본이득)만으로 발생합니다.`;
    } else {
      incomeNote = `배당 성향: ${tierLabel}. 연 주당배당금 ${formatWon(asset.annualDividendPerShare)} · 1분기 기준 ${formatWon(quarterlyDividendPerShare(asset, 1))}. 매 라운드 마감 때 보유한 수량을 기준으로 배당이 지급되며, 주가는 1주당 배당금 전액만큼 배당락이 적용됩니다.`;
    }
  } else if (asset.type === 'bond' && asset.couponRate) {
    const coupon = Math.round(asset.faceValue * asset.couponRate);
    incomeNote = `게임 규칙: 라운드마다 액면가 ${formatWon(asset.faceValue)} 기준 단리 ${(asset.couponRate * 100).toFixed(1)}% 이자가 지급됩니다 (1주 보유 시 매 라운드 +${formatWon(coupon)}).`;
  } else if (asset.type !== 'stock' && asset.type !== 'bond') {
    incomeNote = '게임 규칙: 이 상품에는 배당·이자를 지급하지 않으며, 수익은 가격 변동만으로 결정됩니다. 실제 상품에는 분배금·보수·만기 등 추가 조건이 있을 수 있습니다.';
  }

  return (
    <section className="asset-learning-panel" aria-label={`${asset.name} 분석`}>
      <div className="panel-heading split">
        <div>
          {asset.type === 'stock' ? <Building2 size={20} aria-hidden="true" /> : <ChartNoAxesCombined size={20} aria-hidden="true" />}
          <h2>{asset.type === 'stock' ? '기업 분석' : '상품 분석'}</h2>
        </div>
        <span className="limit-pill">{assetTypeLabels[asset.type] ?? asset.type}</span>
      </div>

      <article className="asset-story">
        <div>
          <strong>{asset.name}</strong>
          <span>{asset.country} · {asset.sector}</span>
          {/* Week 3 H — 기업 정보에 배당 티어 노출 */}
          {asset.type === 'stock' && asset.dividendTier ? (
            <span
              className={`dividend-tier-badge tier-${asset.dividendTier}`}
              title="매 라운드 마감 보유 수량 기준 배당 지급, 주당배당금 전액 배당락"
              style={{ marginTop: 4 }}
            >
              배당: {DIVIDEND_TIER_LABELS[asset.dividendTier]}
            </span>
          ) : null}
          {asset.type === 'bond' && asset.couponRate ? (
            <span
              className="dividend-tier-badge tier-stable"
              title="라운드마다 액면가 기준 단리 이자 지급"
              style={{ marginTop: 4 }}
            >
              쿠폰: 라운드당 {(asset.couponRate * 100).toFixed(1)}%
            </span>
          ) : null}
          {/* Week 4 §2.1 — 배당/이자 없는 자산(외환·ETF·선물·부동산ETF) 침묵 방지 */}
          {asset.type !== 'stock' && asset.type !== 'bond' ? (
            <span
              className="dividend-tier-badge tier-growth"
              title="이 자산은 배당·이자가 없습니다. 수익은 가격 변동(자본이득)만으로 발생합니다."
              style={{ marginTop: 4 }}
            >
              배당 없음 · 가격 변동만
            </span>
          ) : null}
        </div>
        <p>{profile.story}</p>
        {incomeNote ? (
          <p
            className="asset-income-note"
            style={{
              marginTop: 8,
              padding: '10px 12px',
              borderLeft: '4px solid #2563eb',
              background: '#eff6ff',
              color: '#1e3a8a',
              fontSize: 13,
              lineHeight: 1.55,
              borderRadius: 4,
              fontWeight: 500,
            }}
          >
            {incomeNote}
          </p>
        ) : null}
      </article>

      {productDetail ? (
        <div className="product-mechanics-grid" aria-label={`${asset.name} 상품 구조`}> 
          <article>
            <strong>무엇을 사는 상품인가</strong>
            <p>{productDetail.structure}</p>
          </article>
          <article>
            <strong>수익과 손실의 원천</strong>
            <p>{productDetail.returnSource}</p>
          </article>
          <article>
            <strong>가장 중요한 위험</strong>
            <p>{productDetail.keyRisk}</p>
          </article>
          <article>
            <strong>게임에서 단순화한 부분</strong>
            <p>{productDetail.simulationRule}</p>
          </article>
        </div>
      ) : null}

      <div className="metric-grid" aria-label={`${asset.name} 간단 재무표`}>
        {profile.metrics.map(([label, value]) => (
          <div key={label}>
            <span>{label}</span>
            <strong>{value}</strong>
          </div>
        ))}
      </div>

      <div className="signal-grid" aria-label={`${asset.name} 재무 신호`}>
        {signalEntries.map(([label, value]) => {
          // 배당 성향은 위험 신호가 아니라 정보이므로 hot/cool 색 강조를 적용하지 않는다.
          const isDividend = label === '배당 성향' || label === '현금흐름';
          const tone = isDividend
            ? ''
            : (value === '높음' || value === '매우 높음' ? 'hot' : value === '낮음' ? 'cool' : '');
          return (
            <div className={`signal ${tone}`} key={label}>
              <span>{label}</span>
              <strong>{value}</strong>
            </div>
          );
        })}
      </div>

      <div className="risk-tag-list" aria-label={`${asset.name} 위험 태그`}>
        {profile.riskTags.map((tag) => (
          <span key={tag}>{tag}</span>
        ))}
      </div>

      <div className="sensitivity-list">
        <strong>변동 가능성이 커지는 이슈</strong>
        <div>
          {profile.sensitivity.map((item) => (
            <span key={item}>{item}</span>
          ))}
        </div>
      </div>

      <div className="precheck-list">
        <strong>투자 전 체크</strong>
        {checklist.map((item) => (
          <p key={item}>{item}</p>
        ))}
      </div>

      <p className="student-prompt">{profile.prompt}</p>
    </section>
  );
}

function AppHeader({ setView, joined, hostAuthenticated, hostId, onTeacherSignOut }) {
  return (
    <header className="topbar">
      <button
        className="brand"
        type="button"
        onClick={() => guestTeacherRoute ? window.location.assign('/') : setView(joined ? 'student' : 'entry')}
        aria-label={joined ? '학생 화면으로 이동' : '첫 입장 화면으로 이동'}
      >
        <ChartNoAxesCombined size={26} aria-hidden="true" />
        <span>
          통장에 1억이 찍혔다.
          <small>마켓 시티 · 모의 투자 수업</small>
        </span>
      </button>
      {hostAuthenticated && (!joined || !supabaseConfigured) ? (
        <div className="teacher-account-chip">
          <span>{hostId}</span>
          {!supabaseConfigured && joined ? <><button type="button" onClick={() => setView('host')}>교사 연습 화면</button><button type="button" onClick={() => setView('student')}>학생 연습 화면</button></> : null}
          <button type="button" onClick={onTeacherSignOut}>{guestTeacherRoute ? '게스트 로그아웃' : '로그아웃'}</button>
        </div>
      ) : null}
    </header>
  );
}

function AppToast({ toast, onDismiss }) {
  if (!toast) return null;
  const Icon = toast.tone === 'success' ? CheckCircle2 : toast.tone === 'error' ? CircleAlert : BellRing;
  return (
    <div
      className={`app-toast ${toast.tone ?? 'info'}`}
      role={toast.tone === 'error' ? 'alert' : 'status'}
      aria-live={toast.tone === 'error' ? 'assertive' : 'polite'}
    >
      <Icon size={22} aria-hidden="true" />
      <div>
        <strong>{toast.title}</strong>
        {toast.message ? <span>{toast.message}</span> : null}
      </div>
      <button type="button" onClick={onDismiss} aria-label="알림 닫기">
        <X size={18} aria-hidden="true" />
      </button>
    </div>
  );
}

function AssetListControls({
  typeFilter,
  onTypeFilterChange,
  sortMode,
  onSortModeChange,
  themeFilter,
  onThemeFilterChange,
  visibleCount,
  compact = false,
}) {
  const typeLabel = getAssetFilterLabel(assetTypeFilterOptions, typeFilter);
  const themeLabel = getAssetFilterLabel(assetThemeOptions, themeFilter);
  const sortLabel = getAssetFilterLabel(assetSortOptions, sortMode);
  return (
    <div className={compact ? 'asset-list-controls compact' : 'asset-list-controls'} aria-label="상품 조회 설정">
      <label>
        종류
        <select value={typeFilter} onChange={(event) => onTypeFilterChange(event.target.value)} aria-label="상품 종류 선택">
          {assetTypeFilterOptions.map((option) => (
            <option value={option.key} key={option.key}>{option.label}</option>
          ))}
        </select>
      </label>
      <label>
        정렬
        <select value={sortMode} onChange={(event) => onSortModeChange(event.target.value)} aria-label="상품 정렬 선택">
          {assetSortOptions.map((option) => (
            <option value={option.key} key={option.key}>{option.label}</option>
          ))}
        </select>
      </label>
      <label>
        테마
        <select value={themeFilter} onChange={(event) => onThemeFilterChange(event.target.value)} aria-label="상품 테마 선택">
          {assetThemeOptions.map((option) => (
            <option value={option.key} key={option.key}>{option.label}</option>
          ))}
        </select>
      </label>
      <p>
        {visibleCount}개 상품 · {typeLabel} · {themeLabel} · {sortLabel}
      </p>
    </div>
  );
}

function HomeView({ setView, roomPin, round, totalRounds, gameStarted, playerCount, baseRate, exchangeRate, unemploymentRate, expiresAt, roomExpired, syncStatus, studentEntryAllowed, onCreateRoom, hostAuthenticated, studentJoined }) {
  return (
    <main className="home-view">
      <section className="hero-band">
        <div className="hero-copy">
          <p className="eyebrow">{totalRounds}번의 월급날 · 시작 자본 1억 원 · 매 라운드 월급 {formatWon(ROUND_SALARY)}</p>
          <h1>통장에 1억이 찍혔다.</h1>
          <p className="hero-subtitle">화성에 갈까, 땅 밑 지하로 갈까?</p>
          <p className="intro">
            한 라운드는 한 분기입니다. 공개된 뉴스와 금리·환율·물가를 읽고 투자할지 결정하세요.
            {totalRounds}분기가 지나면 선택한 이유와 계좌의 변화를 함께 돌아봅니다.
          </p>
          <div className="hero-actions">
            {!studentJoined ? (
              <button className="command primary" type="button" onClick={() => setView(hostAuthenticated ? 'host' : 'host-login')}>
                <School size={20} aria-hidden="true" />
                교사용 대시보드
                <ChevronRight size={18} aria-hidden="true" />
              </button>
            ) : null}
            {studentEntryAllowed ? (
              <button className="command secondary" type="button" onClick={() => setView('student')}>
                <LogIn size={20} aria-hidden="true" />
                학생 입장 화면
              </button>
            ) : null}
            {hostAuthenticated ? (
              <button className="command secondary" type="button" onClick={onCreateRoom}>
                <Radio size={20} aria-hidden="true" />
                새 방 생성
              </button>
            ) : null}
          </div>
          <HeroMarketGraphic />
        </div>

        <aside className="projector-preview" aria-label="수업 현황 미리보기">
          <div className="pin-tile">
            <span>ROOM PIN</span>
            <strong>{roomPin}</strong>
          </div>
          <div className="preview-grid">
            <div>
              <Clock3 size={19} aria-hidden="true" />
              <strong>{gameStarted ? round : 0}/{totalRounds}</strong>
              <span>현재 라운드</span>
            </div>
            <div>
              <Users size={19} aria-hidden="true" />
              <strong>{playerCount}/{MAX_PLAYERS_PER_ROOM}</strong>
              <span>접속 인원</span>
            </div>
            <div>
              <Landmark size={19} aria-hidden="true" />
              <strong>{gameStarted ? `${baseRate.toFixed(1)}%` : '0.0%'}</strong>
              <span>기준금리</span>
            </div>
            <div>
              <Globe2 size={19} aria-hidden="true" />
              <strong>{gameStarted ? `${exchangeRate.toLocaleString('ko-KR')}원` : '0원'}</strong>
              <span>원/달러 환율</span>
            </div>
            <div>
              <Activity size={19} aria-hidden="true" />
              <strong>{gameStarted ? `${unemploymentRate.toFixed(1)}%` : '0.0%'}</strong>
              <span>실업률</span>
            </div>
          </div>
          <p className="sync-note">
            {syncStatus}
          </p>
          <JoinQrCard roomPin={roomPin} />
          <RoomExpiryNotice roomPin={roomPin} expiresAt={expiresAt} expired={roomExpired} canCreateRoom={hostAuthenticated} onCreateRoom={onCreateRoom} />
        </aside>
      </section>
    </main>
  );
}

const eventCategoryLabels = {
  all: '전체',
  macro: '경기/고용/물가',
  rate: '금리/환율',
  commodity: '원자재/식량',
  geopolitics: '전쟁/정치',
  bond: '채권/국가',
  tech: '기술/산업',
  property: '부동산/소비',
};

function getEventCategory(event) {
  if (['growth-boom', 'recession-risk', 'jobs-improve', 'unemployment-worse', 'inflation-cool', 'inflation-rebound', 'fx-stabilize', 'fx-volatility'].includes(event.id)) return 'macro';
  if (['rate-up', 'rate-down', 'deposit-special', 'fx-spike', 'us-yield-spike'].includes(event.id)) return 'rate';
  if (['rare', 'oil-supply-shock', 'oil-supply-relief', 'grain-shock', 'grain-relief'].includes(event.id)) return 'commodity';
  if (['war-risk', 'peace-progress', 'election-risk', 'policy-stability'].includes(event.id)) return 'geopolitics';
  if (['us-yield-cooldown', 'em-credit-stress', 'em-credit-relief', 'argentina-reform'].includes(event.id)) return 'bond';
  if (['us-rally', 'korea-export', 'green-subsidy', 'us-regulation', 'drug-breakthrough', 'drug-setback', 'korea-us-chip-tension'].includes(event.id)) return 'tech';
  if (['property-ease', 'property-tighten', 'housing'].includes(event.id)) return 'property';
  return 'all';
}

const eventPresetFilters = [
  { label: '거시경제 수업', category: 'macro' },
  { label: '고변동성', category: 'geopolitics' },
  { label: '채권/환율 수업', category: 'bond' },
  { label: '원자재 수업', category: 'commodity' },
];

const eventConflictGroups = [
  { label: '금리 방향 충돌', sides: [['rate-up'], ['rate-down']] },
  { label: '경기 방향 충돌', sides: [['growth-boom'], ['recession-risk']] },
  { label: '고용 방향 충돌', sides: [['jobs-improve'], ['unemployment-worse']] },
  { label: '물가 방향 충돌', sides: [['inflation-cool'], ['inflation-rebound']] },
  { label: '환율 안정성과 불안 충돌', sides: [['fx-stabilize'], ['fx-volatility', 'fx-spike']] },
  { label: '부동산 정책 방향 충돌', sides: [['property-ease'], ['property-tighten']] },
  { label: '원유 공급 충격과 안정 충돌', sides: [['oil-supply-shock'], ['oil-supply-relief']] },
  { label: '곡물 공급 충격과 안정 충돌', sides: [['grain-shock'], ['grain-relief']] },
  { label: '미국 채권시장 불안과 안정 충돌', sides: [['us-yield-spike'], ['us-yield-cooldown']] },
  { label: '신흥국 채권 불안과 안정 충돌', sides: [['em-credit-stress', 'argentina-reform'], ['em-credit-relief']] },
  { label: '전쟁 위험과 긴장 완화 충돌', sides: [['war-risk'], ['peace-progress']] },
  { label: '정치 불확실성과 정책 안정 충돌', sides: [['election-risk'], ['policy-stability']] },
  { label: '바이오 기대와 차질 충돌', sides: [['drug-breakthrough'], ['drug-setback']] },
  { label: '수출 호재와 공급망 갈등 충돌', sides: [['korea-export'], ['korea-us-chip-tension']] },
];

function getEventTemplateKey(event) {
  return event.templateId ?? event.id?.split('-')?.[0] ?? event.id;
}

function getConflictWeight(event) {
  const impactValues = Object.values(event.impact ?? {}).map((value) => Math.abs(Number(value) || 0));
  const averageImpact = impactValues.length ? impactValues.reduce((sum, value) => sum + value, 0) / impactValues.length : 0.06;
  // 발생 확률은 이미 앞 단계에서 판정됐다. 실제 발생한 카드끼리는 충격 강도만 비교한다.
  return Number(averageImpact.toFixed(3));
}

function getConflictOutcomeMap(events) {
  const outcome = {};
  eventConflictGroups.forEach((group) => {
    const sides = group.sides
      .map((eventIds) => events.filter((event) => eventIds.includes(getEventTemplateKey(event))))
      .filter((matched) => matched.length);
    if (sides.length < 2) return;

    const rankedSides = sides
      .map((matchedEvents, index) => ({
        index,
        matchedEvents,
        score: matchedEvents.reduce((sum, event) => sum + getConflictWeight(event), 0),
        eventCount: matchedEvents.length,
        strongestWeight: Math.max(...matchedEvents.map(getConflictWeight)),
      }))
      .sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        if (b.eventCount !== a.eventCount) return b.eventCount - a.eventCount;
        if (b.strongestWeight !== a.strongestWeight) return b.strongestWeight - a.strongestWeight;
        return a.index - b.index;
      });

    const winningSide = rankedSides[0];
    const winnerTitle = winningSide.matchedEvents.map((event) => event.title).join(', ');

    winningSide.matchedEvents.forEach((event) => {
      outcome[event.id] = {
        blocked: false,
        label: group.label,
        winnerTitle,
      };
    });

    rankedSides.slice(1).forEach((side) => {
      side.matchedEvents.forEach((event) => {
        outcome[event.id] = {
          blocked: true,
          label: group.label,
          winnerTitle,
        };
      });
    });
  });
  return outcome;
}

function pickRandomRoundIssues({ round, now, count = 3 }) {
  return [...scenarioEvents]
    .filter((event) => !event.triggerOnly)
    .sort(() => Math.random() - 0.5)
    .slice(0, count)
    .map((event, index) => {
      const issueOption = event.issueOptions[Math.floor(Math.random() * event.issueOptions.length)];
      return {
        ...buildRegisteredIssue({
          event,
          issueOption,
          issueDraft: '',
          round,
          now: now + index,
          defaultProbability: DEFAULT_EVENT_PROBABILITY,
        }),
        published: true,
      };
    });
}

function isCorporateRiskEvent(event) {
  const key = String(event?.templateId ?? event?.id ?? '');
  return Boolean(event?.corporateRisk) || key.startsWith(`${CORPORATE_RISK_PREFIX}-`);
}

function getCorporateRiskTargetAssetId(event) {
  return event?.riskTargetAssetId ?? Object.keys(event?.impact ?? {})[0] ?? '';
}

function makeCorporateRiskOption({
  id,
  title,
  detail,
  principle,
  impactValue,
  failureTitle,
  failureDetail,
  financialLinks,
  probability = DEFAULT_EVENT_PROBABILITY,
}) {
  return {
    id,
    title,
    detail,
    principle,
    impactValue,
    failureTitle,
    failureDetail,
    financialLinks,
    probability,
  };
}

function getCorporateRiskOptions(asset) {
  if (!asset) return [];
  const name = asset.name;
  const sectorText = `${asset.id} ${asset.name} ${asset.sector ?? ''}`.toLowerCase();
  const commonOptions = [
    makeCorporateRiskOption({
      id: 'buyback',
      title: `${name} 자사주 소각 발표`,
      detail: `${name}이 유통 주식 수를 줄이는 주주환원 계획을 발표했습니다. 주당 가치가 높아질 수 있다는 기대가 커집니다.`,
      principle: '자사주 소각은 같은 기업가치를 더 적은 주식 수로 나누게 하므로 주당 가치와 주주환원 기대를 높일 수 있습니다.',
      impactValue: 0.16,
      failureTitle: `${name} 자사주 소각 계획 보류`,
      failureDetail: '재무 여건과 이사회 검토가 길어지며 실제 소각은 이번 라운드에 확인되지 않았습니다.',
      financialLinks: ['주주환원', '현금보유', '주당가치', '투자심리'],
    }),
    makeCorporateRiskOption({
      id: 'governance-risk',
      title: `${name} 경영진 신뢰 논란`,
      detail: `${name} 경영진의 의사결정과 내부 통제에 대한 의문이 제기되었습니다. 기업 고유 위험이 커집니다.`,
      principle: '오너리스크와 지배구조 논란은 업종 전체보다 해당 기업의 신뢰도와 할인율에 직접 영향을 주는 경우가 많습니다.',
      impactValue: -0.18,
      failureTitle: `${name} 경영진 논란 해명`,
      failureDetail: '조사 결과 핵심 의혹이 확인되지 않아 기업가치에 직접 반영될 정도의 충격은 제한되었습니다.',
      financialLinks: ['지배구조', '평판위험', '할인율', '투자심리'],
    }),
  ];

  let sectorOptions = [
    makeCorporateRiskOption({
      id: 'rating-upgrade',
      title: `${name} 목표주가 상향 보고서`,
      detail: `${name}의 실적 추정치가 개선되며 주요 증권사의 평가가 상향되었습니다.`,
      principle: '기업 분석 보고서는 실제 실적보다 먼저 기대를 움직일 수 있지만, 한 기업에 국한된 재평가라는 점이 중요합니다.',
      impactValue: 0.15,
      failureTitle: `${name} 목표주가 상향 불발`,
      failureDetail: '추가 자료 확인 과정에서 실적 개선 근거가 부족해 평가 상향이 확정되지 않았습니다.',
      financialLinks: ['실적전망', '영업이익률', '밸류에이션', '투자심리'],
    }),
    makeCorporateRiskOption({
      id: 'accounting-question',
      title: `${name} 회계 처리 의문 제기`,
      detail: `${name}의 매출 인식과 비용 처리 방식에 대한 의문이 제기되었습니다.`,
      principle: '회계 신뢰도는 기업의 재무제표를 믿을 수 있는가의 문제이므로 해당 기업 가격에 직접 충격을 줄 수 있습니다.',
      impactValue: -0.19,
      failureTitle: `${name} 회계 의문 해소`,
      failureDetail: '외부 검토에서 중대한 회계 문제가 확인되지 않아 가격 영향은 제한되었습니다.',
      financialLinks: ['회계신뢰도', '매출인식', '현금흐름', '평판위험'],
    }),
  ];

  if (sectorText.includes('반도체') || sectorText.includes('ai') || sectorText.includes('우주')) {
    sectorOptions = [
      makeCorporateRiskOption({
        id: 'ai-chip-order',
        title: `${name} AI 칩 대형 공급 계약`,
        detail: `${name}이 대형 고객사와 AI 칩 공급 계약을 추진한다는 소식이 나왔습니다.`,
        principle: '기술주는 미래 매출 기대가 가격에 크게 반영되므로 대형 수주와 공급 계약에 민감합니다.',
        impactValue: 0.2,
        failureTitle: `${name} AI 칩 계약 지연`,
        failureDetail: '고객사 검증과 생산 일정 조율이 길어지며 계약 확정은 다음 라운드 이후로 밀렸습니다.',
        financialLinks: ['수주잔고', 'R&D 비중', '수출비중', '미래매출'],
      }),
      makeCorporateRiskOption({
        id: 'export-license-delay',
        title: `${name} 첨단 칩 수출 허가 지연`,
        detail: `${name}의 일부 첨단 제품이 수출 심사 지연을 겪고 있다는 소식이 나왔습니다.`,
        principle: '수출 비중이 높은 기술 기업은 특정 국가 규제와 허가 지연이 매출 전망을 흔들 수 있습니다.',
        impactValue: -0.19,
        failureTitle: `${name} 수출 허가 지연 우려 완화`,
        failureDetail: '규제 대상 제품이 제한적이라는 해석이 나오며 직접 충격은 약해졌습니다.',
        financialLinks: ['수출비중', '정책위험', 'R&D 비중', '공급망'],
      }),
    ];
  } else if (sectorText.includes('바이오') || sectorText.includes('신약') || sectorText.includes('헬스')) {
    sectorOptions = [
      makeCorporateRiskOption({
        id: 'clinical-success',
        title: `${name} 핵심 임상 결과 긍정`,
        detail: `${name}의 주요 파이프라인에서 긍정적인 임상 결과가 발표될 가능성이 제기되었습니다.`,
        principle: '바이오 기업은 아직 실적보다 신약 성공 가능성이 기업가치를 크게 바꿀 수 있습니다.',
        impactValue: 0.22,
        failureTitle: `${name} 임상 결과 발표 연기`,
        failureDetail: '자료 검증이 더 필요하다는 이유로 핵심 결과 발표가 미뤄졌습니다.',
        financialLinks: ['R&D 비중', '신약 파이프라인', '미래매출', '현금소진'],
      }),
      makeCorporateRiskOption({
        id: 'clinical-delay',
        title: `${name} 임상 일정 지연`,
        detail: `${name}의 핵심 신약 후보 물질 임상 일정이 지연될 수 있다는 소식이 나왔습니다.`,
        principle: '바이오 기업은 개발 일정이 늦어지면 매출 발생 시점이 뒤로 밀려 기업가치가 흔들립니다.',
        impactValue: -0.22,
        failureTitle: `${name} 임상 지연 우려 해소`,
        failureDetail: '임상 지연 보도와 달리 회사가 예정된 일정 유지 가능성을 제시했습니다.',
        financialLinks: ['개발일정', 'R&D 비중', '현금보유', '미래매출'],
      }),
    ];
  } else if (sectorText.includes('금융') || sectorText.includes('은행')) {
    sectorOptions = [
      makeCorporateRiskOption({
        id: 'delinquency-stable',
        title: `${name} 대출 연체율 안정`,
        detail: `${name}의 가계·기업 대출 연체율이 예상보다 안정적이라는 내부 지표가 공개되었습니다.`,
        principle: '은행은 금리뿐 아니라 빌려준 돈을 잘 돌려받는지가 이익과 건전성을 좌우합니다.',
        impactValue: 0.16,
        failureTitle: `${name} 연체율 안정 확인 실패`,
        failureDetail: '일부 부문에서 추가 점검이 필요해 건전성 개선 신호로 보기 어렵다는 평가가 나왔습니다.',
        financialLinks: ['대손비용', '연체율', '부동산대출', '신용위험'],
      }),
      makeCorporateRiskOption({
        id: 'loan-loss-reserve',
        title: `${name} 부실 대출 충당금 확대`,
        detail: `${name}이 부실 가능성에 대비해 대손충당금을 크게 늘릴 수 있다는 전망이 나왔습니다.`,
        principle: '은행은 부실 대출이 늘어나면 현재 이익을 충당금으로 줄여야 하므로 주가에 부담이 됩니다.',
        impactValue: -0.2,
        failureTitle: `${name} 충당금 우려 제한`,
        failureDetail: '예상보다 부실 대출 규모가 작아 추가 충당금 부담은 제한적이라는 분석이 나왔습니다.',
        financialLinks: ['대손충당금', '연체율', '자본건전성', '경기민감'],
      }),
    ];
  } else if (sectorText.includes('항공') || sectorText.includes('여행') || sectorText.includes('물류')) {
    sectorOptions = [
      makeCorporateRiskOption({
        id: 'route-booking-boom',
        title: `${name} 주요 노선 예약률 급증`,
        detail: `${name}의 주요 노선 예약률이 빠르게 회복되고 있다는 소식이 나왔습니다.`,
        principle: '항공사는 좌석 판매율이 높아지면 고정비 부담을 나눌 수 있어 수익성이 개선될 수 있습니다.',
        impactValue: 0.17,
        failureTitle: `${name} 예약률 회복 둔화`,
        failureDetail: '초기 예약 문의는 늘었지만 실제 결제 전환율은 기대보다 낮았습니다.',
        financialLinks: ['탑승률', '고정비', '유류비', '여행수요'],
      }),
      makeCorporateRiskOption({
        id: 'safety-grounding',
        title: `${name} 안전 점검 장기화`,
        detail: `${name} 일부 항공기의 안전 점검이 길어지며 운항 차질 가능성이 제기되었습니다.`,
        principle: '운항 차질은 매출 감소와 보상 비용을 동시에 만들 수 있어 항공사에 직접 부담이 됩니다.',
        impactValue: -0.19,
        failureTitle: `${name} 안전 점검 조기 완료`,
        failureDetail: '점검 결과 중대한 결함이 확인되지 않아 운항 차질 우려가 줄었습니다.',
        financialLinks: ['운항률', '정비비', '평판위험', '현금흐름'],
      }),
    ];
  } else if (sectorText.includes('식품') || sectorText.includes('농산물')) {
    sectorOptions = [
      makeCorporateRiskOption({
        id: 'supply-contract',
        title: `${name} 대형 납품 계약 체결`,
        detail: `${name}이 대형 유통사와 장기 납품 계약을 맺었다는 소식이 나왔습니다.`,
        principle: '식품 기업은 안정적인 판로가 생기면 매출 예측 가능성이 높아지고 재고 부담도 낮아질 수 있습니다.',
        impactValue: 0.16,
        failureTitle: `${name} 납품 계약 협상 지연`,
        failureDetail: '가격 조건과 원재료 부담을 두고 협상이 길어지며 계약 확정이 미뤄졌습니다.',
        financialLinks: ['매출안정성', '원재료비', '유통채널', '영업이익률'],
      }),
      makeCorporateRiskOption({
        id: 'food-safety',
        title: `${name} 식품 안전 논란`,
        detail: `${name} 일부 제품의 품질 관리와 회수 가능성이 거론되었습니다.`,
        principle: '식품 기업은 신뢰가 매출과 직결되므로 품질 논란이 해당 기업에 직접적인 충격을 줄 수 있습니다.',
        impactValue: -0.18,
        failureTitle: `${name} 품질 논란 해소`,
        failureDetail: '검사 결과 문제가 제한적이라는 발표가 나오며 회수 비용 우려가 줄었습니다.',
        financialLinks: ['브랜드신뢰', '회수비용', '영업이익률', '평판위험'],
      }),
    ];
  } else if (sectorText.includes('정유') || sectorText.includes('원자재')) {
    sectorOptions = [
      makeCorporateRiskOption({
        id: 'refining-margin-up',
        title: `${name} 정제마진 개선`,
        detail: `${name}의 정제마진이 예상보다 개선되고 있다는 업계 지표가 나왔습니다.`,
        principle: '정유사는 원유 가격 자체보다 제품 가격과 원유 가격의 차이인 정제마진이 수익성을 좌우할 때가 많습니다.',
        impactValue: 0.17,
        failureTitle: `${name} 정제마진 개선 제한`,
        failureDetail: '제품 수요가 기대보다 약해 정제마진 개선 폭이 제한적이라는 분석이 나왔습니다.',
        financialLinks: ['정제마진', '원유가격', '재고평가', '영업이익률'],
      }),
      makeCorporateRiskOption({
        id: 'environment-penalty',
        title: `${name} 환경 규제 과징금 우려`,
        detail: `${name}의 일부 사업장에서 환경 규제 위반 가능성이 제기되었습니다.`,
        principle: '규제 비용과 설비 개선 비용은 단기 현금흐름과 평판에 부담을 줄 수 있습니다.',
        impactValue: -0.18,
        failureTitle: `${name} 환경 규제 우려 완화`,
        failureDetail: '점검 결과 위반 범위가 제한적이라는 해석이 나오며 과징금 우려가 낮아졌습니다.',
        financialLinks: ['규제비용', '현금흐름', '평판위험', '정책민감'],
      }),
    ];
  } else if (sectorText.includes('건설') || sectorText.includes('인프라')) {
    sectorOptions = [
      makeCorporateRiskOption({
        id: 'public-order',
        title: `${name} 대형 공공 수주`,
        detail: `${name}이 대형 인프라 사업의 우선협상 대상자로 선정되었다는 소식이 나왔습니다.`,
        principle: '건설·인프라 기업은 수주잔고가 미래 매출의 출발점이므로 대형 계약 뉴스에 민감합니다.',
        impactValue: 0.16,
        failureTitle: `${name} 공공 수주 발표 보류`,
        failureDetail: '입찰 심사가 길어지며 우선협상 대상자 발표가 미뤄졌습니다.',
        financialLinks: ['수주잔고', '정책민감', '부채비율', '공사마진'],
      }),
      makeCorporateRiskOption({
        id: 'cost-overrun',
        title: `${name} 프로젝트 원가 초과`,
        detail: `${name}의 대형 프로젝트에서 원가 초과와 공기 지연 가능성이 제기되었습니다.`,
        principle: '공사 기간이 길어지고 비용이 늘어나면 이미 수주한 프로젝트도 이익이 줄어들 수 있습니다.',
        impactValue: -0.18,
        failureTitle: `${name} 원가 초과 우려 제한`,
        failureDetail: '발주처와 비용 분담 협의가 진행되며 손실 확대 가능성이 낮아졌습니다.',
        financialLinks: ['공사원가', '부채비율', '현금흐름', '수주마진'],
      }),
    ];
  } else if (sectorText.includes('미디어') || sectorText.includes('콘텐츠')) {
    sectorOptions = [
      makeCorporateRiskOption({
        id: 'global-ip-hit',
        title: `${name} 글로벌 IP 흥행`,
        detail: `${name}의 신규 콘텐츠가 글로벌 플랫폼에서 빠르게 흥행하고 있다는 소식이 나왔습니다.`,
        principle: '콘텐츠 기업은 하나의 IP가 광고·구독·굿즈 매출을 동시에 키울 수 있어 기대가 빠르게 반영됩니다.',
        impactValue: 0.18,
        failureTitle: `${name} 글로벌 IP 흥행 둔화`,
        failureDetail: '초기 관심은 컸지만 시청 지속률과 광고 단가가 기대에 못 미쳤습니다.',
        financialLinks: ['IP가치', '광고매출', '구독매출', '소비심리'],
      }),
      makeCorporateRiskOption({
        id: 'ip-dispute',
        title: `${name} 핵심 IP 계약 분쟁`,
        detail: `${name}의 핵심 콘텐츠 권리 계약을 둘러싼 분쟁 가능성이 제기되었습니다.`,
        principle: '핵심 IP 권리가 흔들리면 미래 매출과 브랜드 가치가 함께 흔들릴 수 있습니다.',
        impactValue: -0.17,
        failureTitle: `${name} IP 분쟁 우려 완화`,
        failureDetail: '권리 계약이 유지된다는 설명이 나오며 단기 충격은 제한되었습니다.',
        financialLinks: ['IP권리', '브랜드가치', '미래매출', '평판위험'],
      }),
    ];
  } else if (sectorText.includes('재생에너지')) {
    sectorOptions = [
      makeCorporateRiskOption({
        id: 'ess-subsidy',
        title: `${name} ESS 보조금 사업 선정`,
        detail: `${name}이 에너지 저장장치 보조금 사업의 주요 공급사로 선정될 가능성이 제기되었습니다.`,
        principle: '친환경 기업은 정책 지원이 실제 수요와 투자 여력을 동시에 바꿀 수 있습니다.',
        impactValue: 0.18,
        failureTitle: `${name} 보조금 선정 불발`,
        failureDetail: '경쟁사의 가격 조건이 우세해 주요 공급사 선정 가능성이 낮아졌습니다.',
        financialLinks: ['정책민감', '수주잔고', '원자재비', '성장성'],
      }),
      makeCorporateRiskOption({
        id: 'battery-recall',
        title: `${name} 배터리 리콜 가능성`,
        detail: `${name} 일부 에너지 저장장치 제품의 리콜 가능성이 제기되었습니다.`,
        principle: '리콜은 직접 비용뿐 아니라 다음 수주에서 신뢰도 하락을 만들 수 있습니다.',
        impactValue: -0.2,
        failureTitle: `${name} 리콜 우려 해소`,
        failureDetail: '품질 점검 결과 결함 범위가 제한적이라는 발표가 나오며 우려가 낮아졌습니다.',
        financialLinks: ['품질비용', '평판위험', '수주잔고', '현금흐름'],
      }),
    ];
  } else if (sectorText.includes('전기차') || sectorText.includes('모빌리티')) {
    sectorOptions = [
      makeCorporateRiskOption({
        id: 'autonomous-permit',
        title: `${name} 자율주행 시범 운행 승인`,
        detail: `${name}이 자율주행 셔틀 시범 운행 승인을 받을 가능성이 제기되었습니다.`,
        principle: '모빌리티 기업은 기술 승인과 실증 사업이 미래 시장 진입 가능성을 높이는 신호가 됩니다.',
        impactValue: 0.18,
        failureTitle: `${name} 자율주행 승인 지연`,
        failureDetail: '안전 기준 보완 요구로 시범 운행 승인이 다음 라운드 이후로 밀렸습니다.',
        financialLinks: ['기술승인', 'R&D 비중', '정책민감', '미래매출'],
      }),
      makeCorporateRiskOption({
        id: 'ev-battery-recall',
        title: `${name} 배터리 리콜 우려`,
        detail: `${name}의 일부 차량 배터리에서 품질 점검 이슈가 제기되었습니다.`,
        principle: '전기차 기업은 배터리 품질이 비용과 브랜드 신뢰를 동시에 흔들 수 있습니다.',
        impactValue: -0.19,
        failureTitle: `${name} 배터리 리콜 우려 완화`,
        failureDetail: '점검 결과 문제가 특정 부품에 한정된 것으로 확인되어 리콜 가능성이 낮아졌습니다.',
        financialLinks: ['품질비용', '원자재민감', '평판위험', '현금흐름'],
      }),
    ];
  }

  return [...commonOptions, ...sectorOptions];
}

function buildCorporateRiskEvent({ asset, risk, round, now }) {
  const riskId = risk?.id ?? 'custom';
  return {
    id: `${CORPORATE_RISK_PREFIX}-${asset.id}-${riskId}-${round}-${now}`,
    templateId: `${CORPORATE_RISK_PREFIX}-${asset.id}-${riskId}`,
    corporateRisk: true,
    riskTargetAssetId: asset.id,
    round,
    title: risk.title,
    detail: risk.detail,
    principle: risk.principle,
    affectedAssets: [asset.name],
    discussionPrompt: `${asset.name} 하나에 생긴 기업 고유 뉴스가 업종 전체 이슈와 어떻게 다르게 작동하는지 비교해보세요.`,
    issueOptions: [],
    impact: { [asset.id]: risk.impactValue },
    probability: risk.probability ?? DEFAULT_EVENT_PROBABILITY,
    macroImpact: { baseRateDelta: 0, propertyMove: 0, exchangeMove: 0, unemploymentDelta: 0 },
    failureTitle: risk.failureTitle,
    failureDetail: risk.failureDetail,
    financialLinks: risk.financialLinks ?? ['기업 고유 위험', '투자심리', '재무제표', '평판'],
    published: false,
  };
}

function pickRandomCorporateRisk({ assets, round, now }) {
  const stockAssets = assets.filter((asset) => asset.type === 'stock' && !asset.delisted);
  if (!stockAssets.length) return null;
  const asset = stockAssets[Math.floor(Math.random() * stockAssets.length)];
  const options = getCorporateRiskOptions(asset);
  if (!options.length) return null;
  const risk = options[Math.floor(Math.random() * options.length)];
  return {
    ...buildCorporateRiskEvent({ asset, risk, round, now }),
    published: true,
  };
}

async function downloadSavedTeacherRoom(id) {
  const [bundle, submissions] = await Promise.all([fetchRemoteRoomById(id), fetchRemoteSubmissions(id)]);
  if (!bundle || Date.parse(bundle.room.expires_at) <= Date.now()) throw new Error('방 보관 시간이 지났습니다.');
  return downloadRoomArchive(bundle, submissions);
}

function teacherRoomUrl(roomId) {
  const url = new URL('/?view=host-login', window.location.origin);
  url.searchParams.set('classroom', roomId);
  return url.href;
}

function TeacherRoomHistory({ ownerId, roomId }) {
  const [rooms, setRooms] = useState([]);
  const [message, setMessage] = useState('');
  const [downloading, setDownloading] = useState('');
  useEffect(() => {
    let active = true;
    fetchTeacherRoomHistory(ownerId, roomId)
      .then((rows) => { if (active) setRooms(rows); })
      .catch((error) => { if (active) setMessage(`이전 방 조회 실패 · ${error.message}`); });
    return () => { active = false; };
  }, [ownerId, roomId]);
  async function download(id) {
    setDownloading(id);
    try {
      await downloadSavedTeacherRoom(id);
      setMessage('수업 기록 다운로드를 요청했습니다.');
    } catch (error) { setMessage(`기록 다운로드 실패 · ${error.message}`); }
    finally { setDownloading(''); }
  }
  return <details className="teacher-room-history">
    <summary>교사용 방 링크 · 내 다른 수업 방 {rooms.length}개</summary>
    <p>다른 기기에서 같은 교사 계정으로 로그인한 뒤 방을 이어갈 수 있습니다. 각 방은 생성 후 24시간 동안 유지됩니다.</p>
    <a href={teacherRoomUrl(roomId)}>이 수업 방의 교사용 링크</a>
    {rooms.map((room) => (
      <div className="teacher-room-history-row" key={room.id}>
        <span><strong>PIN {room.pin}</strong> · {room.mode === 'team' ? '모둠전' : '개인전'} · {room.current_round}/{room.total_rounds}분기 · {phaseLabels[room.phase]}</span>
        <div className="teacher-room-history-actions">
          <a href={teacherRoomUrl(room.id)}>방 열기</a>
          {['closed', 'ended'].includes(room.phase) && room.current_round === room.total_rounds && <button type="button" onClick={() => download(room.id)} disabled={Boolean(downloading)}>{downloading === room.id ? '준비 중' : '기록 받기'}</button>}
        </div>
      </div>
    ))}
    {message && <p role="status">{message}</p>}
  </details>;
}

function HostSetupView({
  changeLesson, lessonPending,
  roomReady,
  roomPin,
  hostId,
  totalRounds,
  roomMode,
  volatilityMode,
  corporateRiskEnabled,
  economicSeed,
  players,
  expiresAt,
  roomExpired,
  syncStatus,
  marketControls,
  onCreateRoom,
  onGameStart,
  onRoomModeChange,
  onTotalRoundsChange,
  onVolatilityModeChange,
  onCorporateRiskEnabledChange,
}) {
  if (!roomReady) {
    return (
      <main className="auth-screen">
        <section className="auth-card">
          <p className="eyebrow">교사용 방 관리</p>
          <h1>{guestTeacherRoute ? '게스트 수업 방 만들기' : `${hostId} 계정의 새 수업을 준비합니다.`}</h1>
          <p className="help-text">{guestTeacherRoute
            ? '방을 만들면 교실 앞 화면을 연결하는 코드와 학생용 QR·6자리 PIN이 생깁니다. 24시간 동안 같은 브라우저에서 방을 다시 열 수 있습니다.'
            : '현재 유지 중인 방이 없습니다. 새 방을 만들면 이 계정 전용 PIN과 시장 데이터가 생성됩니다.'}</p>
          <button className="command primary wide" type="button" onClick={onCreateRoom}>
            <Radio size={19} aria-hidden="true" />
            새 수업 방 만들기
          </button>
          <p className="sync-note">{syncStatus}</p>
        </section>
      </main>
    );
  }

  return (
    <main className="host-layout setup-mode city-host">
      <section className="host-main">
        <div className="section-title">
          <div>
            <p className="eyebrow">교사용 방 세팅</p>
            <h1>수업 시작 전 설정</h1>
          </div>
          <div className="status-pill">
            <Radio size={17} aria-hidden="true" />
            대기 중
          </div>
        </div>

        {marketControls}
        <CityLessonPath phase="setup" started={false} />
        <section className="room-setup-panel" aria-label="방 설정">
          <div className="setup-header">
            <div>
              <span>교사 계정</span>
              <strong>{hostId || 'geography'}</strong>
            </div>
            <div>
              <span>ROOM PIN</span>
              <strong>{roomPin}</strong>
            </div>
          </div>

          <LessonPicker seed={economicSeed} change={changeLesson} disabled={roomExpired || lessonPending} />
          <div className="setup-options-grid">
            <article>
              <div>
                <strong>라운드 버전</strong>
                <span>수업 시간에 맞춰 1년형 또는 3년형으로 진행합니다.</span>
              </div>
              <div className="segmented-control">
                {ROUND_OPTIONS.map((option) => (
                  <button
                    className={totalRounds === option ? 'active' : ''}
                    type="button"
                    key={option}
                    onClick={() => onTotalRoundsChange(option)}
                    disabled={roomExpired || lessonPending || (option===12 && Boolean(economicSeed?.lesson))}
                  >
                    {option === 4 ? '4라운드 1년형' : '12라운드 3년형'}
                  </button>
                ))}
              </div>
            </article>

            <article>
              <div>
                <strong>투자 방식</strong>
                <span>{players.length ? '학생이 입장해 투자 방식이 확정되었습니다.' : '첫 학생이 입장하거나 게임을 시작하면 투자 방식이 확정됩니다.'}</span>
              </div>
              <div className="segmented-control">
                <button className={roomMode === 'individual' ? 'active' : ''} type="button" onClick={() => onRoomModeChange('individual')} disabled={roomExpired || players.length > 0}>
                  개인 투자
                </button>
                <button className={roomMode === 'team' ? 'active' : ''} type="button" onClick={() => onRoomModeChange('team')} disabled={roomExpired || players.length > 0}>
                  모둠 투자
                </button>
              </div>
            </article>

            <article>
              <div>
                <strong>시장 변동성</strong>
                <span>이슈가 없을 때 발생하는 패시브 노이즈 폭을 조절합니다. 변동성 학습 모드는 약 1.6배 더 출렁입니다.</span>
              </div>
              <div className="segmented-control">
                <button className={volatilityMode === 'standard' ? 'active' : ''} type="button" onClick={() => onVolatilityModeChange('standard')} disabled={roomExpired}>
                  표준 (±5%)
                </button>
                <button className={volatilityMode === 'volatility' ? 'active' : ''} type="button" onClick={() => onVolatilityModeChange('volatility')} disabled={roomExpired}>
                  변동성 학습 (±8%)
                </button>
              </div>
            </article>

            <article>
              <div>
                <strong>기업 리스크 확장팩</strong>
                <span>특정 기업 하나에만 적용되는 자사주 소각, 경영진 논란, 임상 지연 같은 기업 고유 뉴스를 사용할지 정합니다.</span>
              </div>
              <div className="segmented-control">
                <button className={!corporateRiskEnabled ? 'active' : ''} type="button" onClick={() => onCorporateRiskEnabledChange(false)} disabled={roomExpired}>
                  사용 안 함
                </button>
                <button className={corporateRiskEnabled ? 'active' : ''} type="button" onClick={() => onCorporateRiskEnabledChange(true)} disabled={roomExpired}>
                  확장팩 사용
                </button>
              </div>
            </article>
            {economicSeed ? (
              <article className="economic-seed-card">
                <div>
                  <strong>이 방의 경제 체질 시드 <code>#{economicSeed.code}</code></strong>
                  <span>방을 만들 때마다 자동으로 정해지는 4가지 난수입니다. 코드 뒤 1자리는 인플레이션 민감도(시드 D)입니다. 같은 이슈도 방마다 조금씩 다르게 작동합니다.</span>
                </div>
                <div className="seed-grid">
                  <div>
                    <span>초기 기준금리</span>
                    <strong>{economicSeed.economicConstitution.baseRate.toFixed(2)}%</strong>
                  </div>
                  <div>
                    <span>초기 실업률</span>
                    <strong>{economicSeed.economicConstitution.unemploymentRate.toFixed(2)}%</strong>
                  </div>
                  <div>
                    <span>초기 환율</span>
                    <strong>{economicSeed.economicConstitution.exchangeRate}원</strong>
                  </div>
                  <div>
                    <span>이슈 강도</span>
                    <strong>×{economicSeed.issueIntensity.toFixed(2)}</strong>
                  </div>
                  <div>
                    <span>트리거 민감도</span>
                    <strong>×{economicSeed.triggerSensitivity.toFixed(2)}</strong>
                  </div>
                  {/* Week 4 §2.2 — 시드 D · 인플레이션 민감도 */}
                  <div title="이 방의 물가는 같은 충격(경기·공급·환율·금리)에 ×N배 더 민감하게 반응합니다.">
                    <span>인플레이션 민감도</span>
                    <strong>×{(economicSeed.inflationSensitivity ?? 1.0).toFixed(2)}</strong>
                  </div>
                </div>
              </article>
            ) : null}
          </div>

          <div className="prestart-stats" aria-label="게임 시작 전 수치">
            <div>
              <span>현재 라운드</span>
              <strong>0/{totalRounds}</strong>
            </div>
            <div>
              <span>게임 시작 시 계좌당 지급</span>
              <strong>{formatWon(INITIAL_CASH)}</strong>
            </div>
            <div>
              <span>시작 기준금리</span>
              <strong>{Number(economicSeed?.economicConstitution?.baseRate ?? INITIAL_BASE_RATE).toFixed(2)}%</strong>
            </div>
            <div>
              <span>참여 학생</span>
              <strong>{players.length}/{MAX_PLAYERS_PER_ROOM}</strong>
            </div>
          </div>

          <div className="setup-actions">
            <button className="command primary" type="button" onClick={onGameStart} disabled={roomExpired || lessonPending}>
              <Play size={19} aria-hidden="true" />
              게임 시작
            </button>
            <button className="command secondary" type="button" onClick={onCreateRoom}>
              <Radio size={19} aria-hidden="true" />
              새 방 생성
            </button>
          </div>
        </section>

        <section className="student-monitor">
          <div className="panel-heading split">
            <div>
              <Users size={22} aria-hidden="true" />
              <h2>접속 학생 현황</h2>
            </div>
            <span className="limit-pill">{players.length}/{MAX_PLAYERS_PER_ROOM}</span>
          </div>
          <div className="setup-student-list">
            {players.length ? (
              players.map((player) => (
                <article key={player.id}>
                  <strong>{getStudentDisplayName(player.studentNumber, player.name)}</strong>
                  <span>
                    {roomMode === 'team' && player.teamKey ? `${teamTemplates.find((team) => team.key === player.teamKey)?.name ?? player.teamKey}` : '개인 계좌 대기'}
                    {' · '}
                    {getPlayerConnectionLabel(player)}
                  </span>
                </article>
              ))
            ) : (
              <p>아직 접속한 학생이 없습니다.</p>
            )}
          </div>
        </section>
      </section>

      <aside className="host-sidebar">
        <JoinQrCard roomPin={roomPin} />
        <RoomExpiryNotice roomPin={roomPin} expiresAt={expiresAt} expired={roomExpired} canCreateRoom onCreateRoom={onCreateRoom} />
        <section className="news-panel">
          <div className="panel-heading">
            <BellRing size={22} aria-hidden="true" />
            <h2>연결 상태</h2>
          </div>
          <p className="sync-note">{syncStatus}</p>
        </section>
      </aside>
    </main>
  );
}

function HostView({
  changeLesson, lessonPending,
  roomReady,
  roomPin,
  hostId,
  round,
  totalRounds,
  phase,
  roomMode,
  volatilityMode,
  corporateRiskEnabled,
  economicSeed,
  gameStarted,
  isPaused,
  assets,
  teamAccounts,
  players,
  studentStates,
  rankingPlayers,
  newsFeed,
  baseRate, depositRate,
  propertyIndex,
  exchangeRate,
  unemploymentRate,
  priceIndex,
  activeStudent,
  expiresAt,
  roomExpired,
  issueDraft,
  currentRoundEvents,
  triggeredEventsByRound,
  activeMacroAlerts,
  macroTimeline,
  macroAlertsByRound,
  pendingMacroAlerts,
  initialSeedSensitivity,
  latestRoundSummary,
  submissions,
  syncStatus,
  roundClosing,
  gameFinished,
  finalRoundClosed,
  finalReportsDownloaded,
  finalResultsOpen,
  finalResultRows,
  submittedCount,
  participantCount,
  allSubmissionsComplete,
  canEndGame,
  resetDialogOpen,
  resetPassword,
  resetError,
  marketControls,
  onCreateRoom,
  onGameStart,
  onRoomModeChange,
  onTotalRoundsChange,
  onVolatilityModeChange,
  onCorporateRiskEnabledChange,
  onIssueDraftChange,
  onStartRound,
  onCloseRound,
  onNextRound,
  onTogglePause,
  onEndGame,
  onRequestReset,
  onCancelReset,
  onConfirmReset,
  onResetPasswordChange,
  onRegisterIssue,
  onCancelIssue,
  onClearIssues,
  onRegisterCorporateRisk,
  onClearCorporateRisks,
  onStartWithRandomIssues,
  onStartWithRandomIssuesAndCorporateRisk,
  onCloseSubmissions,
  onDownloadSubmissions,
  onOpenFinalResults,
  onCloseFinalResults,
  salaryPaidRounds,
  tradeLogs,
}) {
  const planned = lessons[economicSeed?.lesson]?.chapters[round-1];
  const marketRoundEvents = currentRoundEvents.filter((event) => !isCorporateRiskEvent(event));
  const corporateRiskEvents = currentRoundEvents.filter(isCorporateRiskEvent);
  const eventLimitReached = marketRoundEvents.length >= MAX_EVENTS_PER_ROUND;
  const corporateRiskLimitReached = corporateRiskEvents.length >= MAX_CORPORATE_RISKS_PER_ROUND;
  const canRegisterIssue = gameStarted && phase === 'setup' && !eventLimitReached && !roomExpired;
  const canRegisterCorporateRisk = gameStarted && phase === 'setup' && !corporateRiskLimitReached && !roomExpired;
  const stockAssetsForRisk = useMemo(() => assets.filter((asset) => asset.type === 'stock' && !asset.delisted), [assets]);
  const [corporateRiskAssetId, setCorporateRiskAssetId] = useState('');
  const activeCorporateRiskAssetId = stockAssetsForRisk.some((asset) => asset.id === corporateRiskAssetId)
    ? corporateRiskAssetId
    : stockAssetsForRisk[0]?.id ?? '';

  // Week 4 §4.9 — 디버그 모드 + 회귀 자동 점검 (호스트 전용)
  const debugMode = useDebugMode();
  const [devRecheckTick, setDevRecheckTick] = useState(0);
  const devChecks = useMemo(() => {
    if (!debugMode) return [];
    return runRegressionChecks({
      round,
      phase,
      gameStarted,
      salaryPaidRounds,
      tradeLogs,
      portfolio: null,
      teamAccounts,
      roomMode,
      assets,
      macroTimeline,
      pendingMacroAlerts,
      activeMacroAlerts,
      macroAlertsByRound,
      economicSeed,
      initialSeedSensitivity,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debugMode, devRecheckTick, round, phase, gameStarted, salaryPaidRounds, tradeLogs, macroTimeline, activeMacroAlerts, macroAlertsByRound, economicSeed, initialSeedSensitivity]);
  function handleDevRecheck() { setDevRecheckTick((v) => v + 1); }
  // Week 4 §3.6 — 교사 대시보드에서도 자산 행을 클릭해 기업·자산 분석을 펼쳐 보도록 추가
  const [hostExpandedAssetId, setHostExpandedAssetId] = useState(null);
  const [hostAssetTypeFilter, setHostAssetTypeFilter] = useState('all');
  const [hostAssetSortMode, setHostAssetSortMode] = useState('default');
  const [hostAssetThemeFilter, setHostAssetThemeFilter] = useState('all');
  const [issueSearch, setIssueSearch] = useState('');
  const [eventCategory, setEventCategory] = useState('all');
  const visibleHostAssets = useMemo(
    () => getVisibleAssets(assets, {
      typeFilter: hostAssetTypeFilter,
      sortMode: hostAssetSortMode,
      themeFilter: hostAssetThemeFilter,
    }),
    [assets, hostAssetSortMode, hostAssetThemeFilter, hostAssetTypeFilter],
  );
  const query = issueSearch.trim().toLowerCase();
  const filteredScenarioEvents = scenarioEvents.filter((event) => {
    if (eventCategory !== 'all' && getEventCategory(event) !== eventCategory) return false;
    return [event.title, event.principle, ...event.issueOptions.map((issue) => issue.title)]
      .some((text) => text?.toLowerCase().includes(query));
  });
  const issueKeys = new Set(marketRoundEvents.map(getEventTemplateKey));
  const conflicts = eventConflictGroups.filter(({ sides }) => sides.filter((side) => side.some((id) => issueKeys.has(id))).length > 1);

  if (!gameStarted) {
    return (
      <HostSetupView changeLesson={changeLesson} lessonPending={lessonPending}
        roomReady={roomReady}
        roomPin={roomPin}
        hostId={hostId}
        totalRounds={totalRounds}
        roomMode={roomMode}
        volatilityMode={volatilityMode}
        corporateRiskEnabled={corporateRiskEnabled}
        economicSeed={economicSeed}
        players={players}
        expiresAt={expiresAt}
        roomExpired={roomExpired}
        syncStatus={syncStatus}
        marketControls={marketControls}
        onCreateRoom={onCreateRoom}
        onGameStart={onGameStart}
        onRoomModeChange={onRoomModeChange}
        onTotalRoundsChange={onTotalRoundsChange}
        onVolatilityModeChange={onVolatilityModeChange}
        onCorporateRiskEnabledChange={onCorporateRiskEnabledChange}
      />
    );
  }

  return (
    <main className="host-layout city-host">
      <section className="host-main">
        <div className="section-title">
          <div>
            <p className="eyebrow">교사 컨트롤</p>
            <h1>방 {roomPin}</h1>
          </div>
          <div className="status-pill">
            <Radio size={17} aria-hidden="true" />
            {phase === 'ended' ? '수업 종료' : isPaused ? '일시 정지' : phaseLabels[phase]}
          </div>
        </div>

        <RoomExpiryNotice roomPin={roomPin} expiresAt={expiresAt} expired={roomExpired} canCreateRoom={phase === 'ended' || roomExpired} onCreateRoom={onCreateRoom} />

        {marketControls}
        <CityLessonPath phase={phase} final={finalRoundClosed} />
        <LessonControl seed={economicSeed} change={changeLesson} round={round} phase={phase} participants={players.length}
          count={forecastSummary(studentStates, round, false).count} disabled={lessonPending || roomExpired}
          custom={phase==='setup' ? Boolean(currentRoundEvents.length) : marketRoundEvents[0]?.templateId!==planned?.event} />
        <section className="city-teacher-action" aria-label="현재 수업 단계 조작">
          <div className="round-meter">
            <span>현재 라운드</span><strong>{round}</strong><small>/ {totalRounds} 분기</small>
          </div>
          <div className="city-teacher-actions">
            {phase === 'setup' && (
              <button className="command primary" type="button" onClick={() => onStartRound(currentRoundEvents.length ? 'normal' : planned ? 'lesson' : 'none')} disabled={roomExpired || isPaused}>
                <Play size={19} aria-hidden="true" />{marketRoundEvents.length || corporateRiskEvents.length ? '뉴스 공개하고 라운드 시작' : planned ? '시나리오 뉴스로 시작' : '뉴스 없이 라운드 시작'}
              </button>
            )}
            {['open', 'closing'].includes(phase) && (
              <button className="command primary" type="button" onClick={onCloseRound} disabled={roomExpired || roundClosing}>
                <Activity size={19} aria-hidden="true" />{roundClosing ? '마감 처리 중' : phase === 'closing' ? '정산 다시 시도' : '장 마감'}
              </button>
            )}
            {phase === 'open' && (
              <button className="command secondary" type="button" onClick={onTogglePause} disabled={roomExpired}>
                {isPaused ? <Play size={19} aria-hidden="true" /> : <Pause size={19} aria-hidden="true" />}{isPaused ? '재개' : '일시 정지'}
              </button>
            )}
            {phase === 'closed' && !finalRoundClosed && (
              <button className="command primary" type="button" onClick={onNextRound} disabled={roomExpired}>
                <ChevronRight size={19} aria-hidden="true" />다음 라운드 준비
              </button>
            )}
            {(finalRoundClosed || phase === 'ended') && (
              <button className="command secondary" type="button" onClick={onOpenFinalResults}><Trophy size={19} aria-hidden="true" />최종 결과 보기</button>
            )}
            {finalRoundClosed && (
              <button className="command danger" type="button" onClick={onEndGame} disabled={!canEndGame}>게임 종료</button>
            )}
            {phase === 'ended' && (
              <button className="command primary" type="button" onClick={onCreateRoom}><Radio size={19} aria-hidden="true" />새 게임 시작</button>
            )}
            {phase === 'setup' && isPaused && (
              <button className="command secondary" type="button" onClick={onTogglePause}><Play size={19} aria-hidden="true" />재개</button>
            )}
            <details className="city-more-actions">
              <summary>수업 관리</summary>
              {planned && phase==='setup' && !currentRoundEvents.length && <button className="command secondary" type="button" disabled={roomExpired||isPaused} onClick={()=>onStartRound('none')}>뉴스 없이 라운드 시작</button>}
              {phase === 'setup' && !currentRoundEvents.length && <button className="command secondary" type="button" onClick={onStartWithRandomIssues} disabled={roomExpired || isPaused}><Shuffle size={18} aria-hidden="true" />랜덤 이슈 3개로 장 시작</button>}
              {phase === 'setup' && !currentRoundEvents.length && corporateRiskEnabled && <button className="command secondary" type="button" onClick={onStartWithRandomIssuesAndCorporateRisk} disabled={roomExpired || isPaused}>랜덤 이슈 3개 + 기업 리스크</button>}
              <button className="command danger" type="button" onClick={onRequestReset}><RotateCcw size={18} aria-hidden="true" />초기화</button>
            </details>
          </div>
        </section>

        <EndGameFlowPanel
          finalRoundClosed={finalRoundClosed}
          submittedCount={submittedCount}
          participantCount={participantCount}
          allSubmissionsComplete={allSubmissionsComplete}
          finalReportsDownloaded={finalReportsDownloaded}
          phase={phase}
        />

        {resetDialogOpen ? (
          <ResetRoomModal
            value={resetPassword}
            error={resetError}
            onChange={onResetPasswordChange}
            onCancel={onCancelReset}
            onConfirm={onConfirmReset}
          />
        ) : null}
        <TeacherFinalResultsModal
          open={finalResultsOpen}
          rows={finalResultRows}
          roomMode={roomMode}
          onClose={onCloseFinalResults}
        />

        <section className="mode-panel" aria-label="확정된 수업 방식">
          <strong>수업 방식 · {roomMode === 'team' ? '모둠 투자' : '개인 투자'}</strong>
          <span>수업이 시작되어 투자 방식이 확정되었습니다.</span>
        </section>

        <section className="event-panel city-issue-panel" aria-labelledby="event-heading">
          <div className="panel-heading split">
            <div>
              <Megaphone size={22} aria-hidden="true" />
              <h2 id="event-heading">라운드 이슈 등록</h2>
            </div>
            <span className={eventLimitReached ? 'limit-pill full' : 'limit-pill'}>
              {marketRoundEvents.length}/{MAX_EVENTS_PER_ROUND}
            </span>
          </div>
          <label className="issue-input">
            교사용 이슈 입력
            <input
              value={issueDraft}
              onChange={(event) => onIssueDraftChange(event.target.value)}
              placeholder="예: 미국 빅테크 실적 발표, 부동산 규제 완화 소문"
              aria-label="교사용 이슈 입력"
              disabled={phase !== 'setup' || roomExpired}
            />
          </label>
          {marketRoundEvents.length >= 2 && !eventLimitReached ? (
            <p className="teacher-hint">이벤트가 많아질수록 원인 분석이 복합적으로 변합니다. 해설 화면에서 상쇄 효과를 함께 다루면 좋습니다.</p>
          ) : null}
          {eventLimitReached ? <p className="teacher-hint warning">이번 라운드 이벤트 한도에 도달했습니다. 다음 라운드에서 다시 선택할 수 있습니다.</p> : null}
          {phase !== 'setup' ? <p className="teacher-hint">장이 진행 중이거나 마감된 뒤에는 새 이슈를 등록할 수 없습니다.</p> : null}
          {!gameStarted ? <p className="teacher-hint warning">게임 시작 전에는 이슈를 등록하지 않습니다. 먼저 학생 입장을 확인한 뒤 게임을 시작하세요.</p> : null}
          {marketRoundEvents.length ? (
            <div className="draft-issue-list" aria-label="선택된 이슈">
              <div className="panel-heading split">
                <div>
                  <Megaphone size={18} aria-hidden="true" />
                  <h3>선택된 이슈</h3>
                </div>
                <button className="command secondary" type="button" onClick={onClearIssues} disabled={phase !== 'setup'}>
                  전체 초기화
                </button>
              </div>
              {marketRoundEvents.map((event) => (
                <article key={event.id}>
                  <div>
                    <strong>{event.title}</strong>
                    <small className="friendly-term">{getSimpleExplanation(event)}</small>
                    <NewsArticleContent event={event} compact />
                  </div>
                  <button type="button" onClick={() => onCancelIssue(event.id)} disabled={phase !== 'setup'}>
                    취소
                  </button>
                </article>
              ))}
            </div>
          ) : null}
          {conflicts.length > 0 && phase === 'setup' && <p className="teacher-hint warning" role="status">상충 이슈 · {conflicts.map(({ label }) => label).join(' / ')}</p>}
          {phase === 'setup' && <label className="issue-input">이슈 검색
            <input type="search" value={issueSearch} onChange={(event) => setIssueSearch(event.target.value)} placeholder="금리, 원유, 반도체…" />
          </label>}
          {phase === 'setup' && <><div className="event-filter-bar" aria-label="이슈 카테고리 선택">
            {Object.entries(eventCategoryLabels).map(([key, label]) => (
              <button className={eventCategory === key ? 'active' : ''} type="button" key={key} onClick={() => setEventCategory(key)}>
                {label}
              </button>
            ))}
          </div>
          <div className="event-preset-bar" aria-label="추천 이슈 묶음">
            {eventPresetFilters.map((preset) => (
              <button type="button" key={preset.label} onClick={() => setEventCategory(preset.category)}>
                {preset.label}
              </button>
            ))}
          </div>
          <div className="event-grid">
            {filteredScenarioEvents.map((event) => (
              <article className="event-button city-issue-card" key={event.id}>
                <CityAssetArt art={event.id === 'green-subsidy' ? 'solar' : ({ commodity: 'oil', tech: 'chip', macro: 'gold' })[getEventCategory(event)]} />
                <strong>{event.title}</strong>
                <em className="friendly-term">{getSimpleExplanation(event)}</em>
                <NewsArticlePreview event={event} />
                <div className="issue-options">
                  {event.issueOptions.map((issue) => (
                    <button type="button" key={issue.title} onClick={() => onRegisterIssue(event, issue)} disabled={!canRegisterIssue}>
                      <strong>{issue.title}</strong>
                      <span>{issue.detail}</span>
                    </button>
                  ))}
                  <button type="button" onClick={() => onRegisterIssue(event)} disabled={!canRegisterIssue || !issueDraft.trim()}>
                    직접 입력 등록
                  </button>
                </div>
              </article>
            ))}
          </div>
          {!filteredScenarioEvents.length && <p className="empty-note">검색 조건에 맞는 이슈가 없습니다.</p>}
          </>}
        </section>

        {corporateRiskEnabled ? (
          <CorporateRiskPanel
            assets={assets}
            corporateRiskEvents={corporateRiskEvents}
            selectedAssetId={activeCorporateRiskAssetId}
            onSelectedAssetChange={setCorporateRiskAssetId}
            onRegisterCorporateRisk={onRegisterCorporateRisk}
            onCancelIssue={onCancelIssue}
            onClearCorporateRisks={onClearCorporateRisks}
            canRegisterCorporateRisk={canRegisterCorporateRisk}
            phase={phase}
            gameStarted={gameStarted}
            roomExpired={roomExpired}
          />
        ) : null}

        <section className="macro-panel" aria-label="거시 지표">
          <div>
            <Landmark size={20} aria-hidden="true" />
            <span>기준금리</span>
            <strong>{baseRate.toFixed(1)}%</strong>
          </div>
          {/* Week 4 §2.2 — 물가지수 카드 (기준금리 다음 위치) */}
          <div title="게임 시작 시점을 1.000으로 한 누적 인플레이션. 경기·공급·환율·금리에 따라 오르거나 내릴 수 있습니다.">
            <TrendingUp size={20} aria-hidden="true" />
            <span>물가지수</span>
            <strong>{priceIndex.toFixed(3)} <em style={{ fontStyle: 'normal', fontSize: '0.85em', color: '#92400e' }}>({formatPercent((priceIndex - 1) * 100)})</em></strong>
          </div>
          <div>
            <PiggyBank size={20} aria-hidden="true" />
            <span>예금 연이율</span>
            <strong>{depositRate.toFixed(2)}%</strong>
          </div>
          <div>
            <Building2 size={20} aria-hidden="true" />
            <span>부동산지수</span>
            <strong>{formatWon(propertyIndex)}</strong>
          </div>
          <div>
            <Globe2 size={20} aria-hidden="true" />
            <span>원/달러 환율</span>
            <strong>{exchangeRate.toLocaleString('ko-KR')}원</strong>
          </div>
          <div>
            <Activity size={20} aria-hidden="true" />
            <span>실업률</span>
            <strong>{unemploymentRate.toFixed(1)}%</strong>
          </div>
        </section>

        {/* Week 4 §2.4 — 거시 경보(트리거)는 이슈와 분리된 별도 배너로 노출 */}
        <MacroAlertBanner alerts={activeMacroAlerts} />
        <MacroTriggerPanel alertsByRound={macroAlertsByRound} activeAlerts={activeMacroAlerts} />
        <IssueTicker events={marketRoundEvents} phase={phase} />
        {corporateRiskEnabled ? <CorporateRiskTicker events={corporateRiskEvents} assets={assets} phase={phase} /> : null}
        {/* Week 3 H — 교사 대시보드: 라운드별 이슈 분석 탭 */}
        <TeacherRoundIssuesPanel
          triggeredEventsByRound={triggeredEventsByRound}
          totalRounds={totalRounds}
          currentRound={round}
        />
        {/* Week 4 §2.2 Phase B — 교사 체크포인트 (참여 계좌 합산) */}
        {phase === 'closed' && LEARNING_CHECKPOINT_ROUNDS.includes(round) && players?.length > 0 ? (
          (() => {
            const totals = finalResultRows.reduce((sum, account) => ({
              assets: sum.assets + account.totalAsset, principal: sum.principal + account.investedPrincipal,
              realPrincipal: sum.realPrincipal + account.realPrincipal,
            }), { assets: 0, principal: 0, realPrincipal: 0 });
            return (
              <InflationCheckpointCard
                round={round}
                scope={roomMode === 'team' ? '모둠 계좌 합계' : '개인 계좌 합계'}
                totalAsset={totals.assets}
                investedPrincipal={totals.principal}
                realPrincipal={totals.realPrincipal}
                priceIndex={priceIndex}
                aggregateReturn={latestRoundSummary?.aggregateReturn}
                totalRounds={totalRounds}
              />
            );
          })()
        ) : null}
        <RoundExplanation summary={latestRoundSummary} assets={assets} />
        <CloseDashboard phase={phase} players={rankingPlayers} />
        <TeacherStudentMonitor
          players={players}
          activeStudent={roomMode === 'team' ? buildStudentSnapshot({ id: 'team-mode', name: '모둠 계좌 (대기)', totalAsset: 0, holdings: [] }) : activeStudent}
          assets={assets}
          studentStates={studentStates}
          roomMode={roomMode}
        />
        <TeacherTeamPanel
          roomMode={roomMode}
          teamAccounts={teamAccounts}
          assets={assets}
          players={players}
          gameStarted={gameStarted}
          round={round}
          phase={phase}
        />
        <TeacherSubmissionPanel
          players={players}
          submissions={submissions}
          gameFinished={gameFinished}
          allSubmissionsComplete={allSubmissionsComplete}
          finalReportsDownloaded={finalReportsDownloaded}
          onCloseSubmissions={onCloseSubmissions}
          onDownloadSubmissions={onDownloadSubmissions}
        />

        {/* Week 4 §4.8 — 거시 시계열 라이트 차트 (호스트 전용) */}
        {macroTimeline && macroTimeline.length > 0 ? (
          <MacroTimelineSparklines timeline={macroTimeline} title="거시 시계열" />
        ) : null}

        {/* Week 4 §4.9 — 회귀 자동 점검 DEV 패널 (?debug=1 시에만 노출) */}
        {debugMode ? (
          <DevPanel checks={devChecks} onRecheck={handleDevRecheck} round={round} />
        ) : null}

        <section className="market-board" aria-labelledby="market-heading">
          <div className="panel-heading">
            <Activity size={22} aria-hidden="true" />
            <h2 id="market-heading">전체 자산 시황판</h2>
          </div>
          <AssetListControls
            typeFilter={hostAssetTypeFilter}
            onTypeFilterChange={setHostAssetTypeFilter}
            sortMode={hostAssetSortMode}
            onSortModeChange={setHostAssetSortMode}
            themeFilter={hostAssetThemeFilter}
            onThemeFilterChange={setHostAssetThemeFilter}
            visibleCount={visibleHostAssets.length}
          />
          <div className="stock-table">
            {visibleHostAssets.map((asset) => {
              const change = getChange(asset);
              const expanded = hostExpandedAssetId === asset.id;
              const assetSummary = getAssetSummaryLine(asset);
              return (
                <div key={asset.id} style={{ display: 'flex', flexDirection: 'column' }}>
                  <article
                    className="stock-row"
                    onClick={() => setHostExpandedAssetId(expanded ? null : asset.id)}
                    style={{
                      cursor: 'pointer',
                      borderBottom: expanded ? '1px solid #2563eb' : undefined,
                    }}
                    aria-expanded={expanded}
                    aria-controls={`host-asset-detail-${asset.id}`}
                  >
                    <div className="stock-name">
                      <span style={{ background: asset.color }} />
                      <div>
                        <strong>{asset.name}</strong>
                        <small>{asset.country} · {assetTypeLabels[asset.type]} · {asset.sector} · {getPrimaryThemeLabel(asset)}</small>
                        <p className="host-asset-summary">{assetSummary}</p>
                        <span className="host-asset-detail-hint">{expanded ? '설명 접기' : '설명 보기'}</span>
                      </div>
                    </div>
                    <Sparkline history={asset.history} color={asset.color} />
                    <div className="stock-price">
                      <strong>{formatAssetPrice(asset)}</strong>
                      <small className={change >= 0 ? 'up' : 'down'}>{formatPercent(change)}</small>
                    </div>
                  </article>
                  {expanded ? (
                    <div
                      id={`host-asset-detail-${asset.id}`}
                      style={{
                        padding: '12px',
                        background: '#f8fafc',
                        border: '1px solid #cbd5e1',
                        borderTop: 'none',
                        borderRadius: '0 0 8px 8px',
                        marginBottom: 8,
                      }}
                    >
                      <AssetLearningPanel asset={asset} />
                    </div>
                  ) : null}
                </div>
              );
            })}
            {!visibleHostAssets.length ? <p className="empty-note">조건에 맞는 투자 상품이 없습니다.</p> : null}
          </div>
          <p style={{ marginTop: 8, fontSize: 12, color: '#64748b' }}>
            자산 행을 클릭하면 기업·자산 분석(배당 성향·재무 신호·변동 가능성)을 펼쳐 볼 수 있습니다.
          </p>
        </section>
      </section>

      <aside className="host-sidebar">
        <JoinQrCard roomPin={roomPin} />
        <TeacherRankingPanel rows={finalResultRows} gameFinished={gameFinished} />

        <section className="news-panel">
          <div className="panel-heading">
            <BellRing size={22} aria-hidden="true" />
            <h2>송출된 속보</h2>
          </div>
          <div className="news-list">
            {newsFeed.map((news) => (
              <article key={news.id}>
                <span>R{news.round}</span>
                <strong>{news.title}</strong>
                <p>{news.detail}</p>
              </article>
            ))}
          </div>
        </section>
      </aside>
    </main>
  );
}

// Week 4 §3.5 사전 작업 — 라운드별 메모 히스토리 (정보보드 탭에서 라운드 무관 항상 열람)
function RoundNoteHistory({ round, phase, gameStarted, roundNotes, roundNoteDrafts, roundNoteSaveStates, onRoundNoteDraftChange, onRoundNoteSave }) {
  if (!gameStarted) return null;
  const canEditCurrent = phase === 'closed';
  const rounds = [];
  for (let r = 1; r <= round; r += 1) rounds.push(r);
  if (rounds.length === 0) return null;
  return (
    <section className="round-note-history" aria-label="라운드별 한 줄 메모">
      <header className="round-note-history-head">
        <strong>라운드 메모</strong>
        <span>장 마감 후 작성 · 라운드 상관없이 다시 보기</span>
      </header>
      <ol className="round-note-list">
        {rounds.slice().reverse().map((r) => {
          const note = roundNotes?.[r] ?? '';
          const hasDraft = Object.prototype.hasOwnProperty.call(roundNoteDrafts ?? {}, r);
          const draft = hasDraft ? roundNoteDrafts[r] : note;
          const saveState = roundNoteSaveStates?.[r] ?? null;
          const isCurrent = r === round;
          const isEditableNow = isCurrent && canEditCurrent;
          return (
            <li key={r} className={isCurrent ? 'note-item current' : 'note-item past'}>
              <div className="note-item-head">
                <strong>R{r}</strong>
                {isEditableNow ? (
                  <span className="round-note-meter">{getByteLength(draft)}/100바이트</span>
                ) : null}
              </div>
              {isEditableNow ? (
                <>
                  <textarea
                    className="round-note-input"
                    value={draft}
                    onChange={(event) => onRoundNoteDraftChange(r, event.target.value)}
                    placeholder="이번 라운드 결정 이유, 학습 포인트 (한글 약 33자)"
                    rows={2}
                    aria-label={`${r}라운드 메모 입력`}
                  />
                  <div className="round-note-save-row">
                    <span className={`round-note-save-status ${saveState?.status ?? ''}`}>
                      {saveState?.message ?? (hasDraft ? '저장 전' : note ? '저장됨' : '메모를 입력해주세요')}
                    </span>
                    <button
                      className="command primary"
                      type="button"
                      onClick={() => onRoundNoteSave(r)}
                      disabled={saveState?.status === 'saving' || (!hasDraft && draft === note)}
                    >
                      {saveState?.status === 'saving' ? '저장 중' : '메모 저장'}
                    </button>
                  </div>
                </>
              ) : note ? (
                <p className="note-body">{note}</p>
              ) : (
                <p className="note-body empty">{isCurrent ? '장 마감 후 입력 가능' : '메모 없음'}</p>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function StudentView({
  seed, onForecast, teamIndex,
  roomPin,
  onRoomPinChange,
  round,
  totalRounds,
  phase,
  roomMode,
  assets,
  portfolio,
  cash,
  deposit,
  depositInterestEarned,
  investedPrincipal,
  baseRate,
  propertyIndex,
  exchangeRate,
  unemploymentRate,
  priceIndex,
  demandPullCumulative,
  tradeLogs,
  roundLogs,
  reflection,
  playerCount,
  roomFull,
  currentRoundEvents,
  corporateRiskEnabled,
  corporateRiskEvents = [],
  activeMacroAlerts,
  macroAlertsByRound,
  roundResults,
  latestRoundSummary,
  gameFinished,
  gameStarted,
  isPaused,
  roundDepositRate,
  submittedReport,
  nickname,
  setNickname,
  studentNumber,
  setStudentNumber,
  studentPasscode,
  setStudentPasscode,
  studentJoinError, joining, joinWait, cancelWait,
  joined,
  onJoin,
  teamAccounts,
  selectedTeamKey,
  setSelectedTeamKey,
  activeTeam,
  teamTradeAllowed,
  onClaimTeamTrade,
  onReleaseTeamTrade,
  selectedAssetId,
  setSelectedAssetId,
  tradeAmount,
  setTradeAmount,
  depositAmount,
  setDepositAmount,
  onBuy,
  onSell,
  tradePending,
  onDeposit,
  onWithdrawDeposit,
  onSubmitReport,
  submitting,
  onReflectionChange,
  roundNotes,
  roundNoteDrafts,
  roundNoteSaveStates,
  onRoundNoteDraftChange,
  onRoundNoteSave,
  roundReflections,
  onRoundReflectionChange,
  macroTimeline,
  studentSaveStatus, studentConnectionMessage,
}) {
  // Week 4 §3.5 사전 작업 — 정보보드/거래보드 탭 분리 (localStorage에 마지막 선택 탭 저장)
  const [activeTab, setActiveTab] = useState(() => {
    try {
      if (typeof window === 'undefined') return 'trade';
      const saved = window.localStorage.getItem('studentDashboardTab');
      return saved === 'info' ? 'info' : 'trade';
    } catch {
      return 'trade';
    }
  });
  useEffect(() => {
    try {
      if (typeof window !== 'undefined') {
        window.localStorage.setItem('studentDashboardTab', activeTab);
      }
    } catch {
      /* localStorage 비활성 환경 무시 */
    }
  }, [activeTab]);

  const ticketRef = useRef(null);
  const searchRef = useRef(null);
  const [orderSide, setOrderSide] = useState('buy');
  const [assetSearch, setAssetSearch] = useState('');
  const [browseAll, setBrowseAll] = useState(false);

  function openOrder(assetId, side = 'buy') {
    setSelectedAssetId(assetId);
    setOrderSide(side);
    ticketRef.current?.scrollIntoView({ block: 'nearest' });
    ticketRef.current?.focus({ preventScroll: true });
  }

  const [studentAssetTypeFilter, setStudentAssetTypeFilter] = useState('all');
  const [studentAssetSortMode, setStudentAssetSortMode] = useState('default');
  const [studentAssetThemeFilter, setStudentAssetThemeFilter] = useState('all');
  const visibleStudentAssets = useMemo(
    () => getVisibleAssets(assets, {
      typeFilter: studentAssetTypeFilter,
      sortMode: studentAssetSortMode,
      themeFilter: studentAssetThemeFilter,
    }),
    [assets, studentAssetSortMode, studentAssetThemeFilter, studentAssetTypeFilter],
  );
  function syncSelectedAssetToVisibleList(nextFilters = {}) {
    const nextVisibleAssets = getVisibleAssets(assets, {
      typeFilter: nextFilters.typeFilter ?? studentAssetTypeFilter,
      sortMode: nextFilters.sortMode ?? studentAssetSortMode,
      themeFilter: nextFilters.themeFilter ?? studentAssetThemeFilter,
    });
    if (nextVisibleAssets.length && !nextVisibleAssets.some((asset) => asset.id === selectedAssetId)) {
      setSelectedAssetId(nextVisibleAssets[0].id);
    }
  }
  function handleStudentAssetTypeFilterChange(value) {
    setStudentAssetTypeFilter(value);
    syncSelectedAssetToVisibleList({ typeFilter: value });
  }
  function handleStudentAssetSortModeChange(value) {
    setStudentAssetSortMode(value);
    syncSelectedAssetToVisibleList({ sortMode: value });
  }
  function handleStudentAssetThemeFilterChange(value) {
    setStudentAssetThemeFilter(value);
    syncSelectedAssetToVisibleList({ themeFilter: value });
  }

  const selectedAsset = assets.find((asset) => asset.id === selectedAssetId) ?? assets[0];
  const holdingsValue = assets.reduce((sum, asset) => sum + (portfolio[asset.id] ?? 0) * asset.price, 0);
  const totalAsset = cash + deposit + holdingsValue;
  const returnRate = gameStarted ? getInvestmentReturnRate(totalAsset, investedPrincipal) : 0;
  const selectedShares = portfolio[selectedAsset.id] ?? 0;
  const selectedHoldingValue = selectedShares * selectedAsset.price;
  const orderAmount = parseWonAmount(tradeAmount);
  const orderShares = selectedAsset.price > 0
    ? orderSide === 'buy'
      ? Math.floor(Math.min(orderAmount, cash) / (selectedAsset.price * (1 + TRADE_FEE_RATE)))
      : Math.min(selectedShares, Math.floor(orderAmount / selectedAsset.price))
    : 0;
  const orderGross = orderShares * selectedAsset.price;
  const orderFee = Math.round(orderGross * TRADE_FEE_RATE);
  const orderTax = orderSide === 'sell' ? Math.round(orderGross * TRADE_TAX_RATE) : 0;
  const orderNet = orderSide === 'buy' ? orderGross + orderFee : orderGross - orderFee - orderTax;
  const searchedAssets = visibleStudentAssets.filter((asset) =>
    `${asset.name} ${asset.sector}`.toLowerCase().includes(assetSearch.trim().toLowerCase()),
  );
  const depositRate = roundDepositRate ?? getDepositRate(baseRate);
  const validDepositAmount = parseWonAmount(depositAmount);
  const notice = studentMarketNotice({ round, phase, gameStarted, gameFinished, isPaused, events: [...currentRoundEvents, ...corporateRiskEvents] });
  const recentOrders = tradeLogs.filter(isStudentOrder).slice(0, 5);
  const nextInterest = deposit * (depositRate / 100 / 4);
  const canTradeStocks = gameStarted && phase === 'open' && !gameFinished && !isPaused;
  const canMoveDeposit = gameStarted && !gameFinished && !isPaused && phase !== 'closing';
  const teamMode = roomMode === 'team';
  const teamTradeLockedByOther = teamMode && activeTeam?.tradeHolder && !teamTradeAllowed;
  const canUseAccount = !teamMode || (teamTradeAllowed && !activeTeam?.bankrupt);
  const tradeDisabledReason = activeTeam?.bankrupt ? '모둠 파산' : teamTradeLockedByOther ? `${activeTeam.tradeHolder} 거래 중` : '거래권 필요';

  const revealStep=showStage(seed,round);
  const holdingReveal=phase==='closed' && revealStep<2;
  const topic=lessonQuestion(seed?.lesson,round,currentRoundEvents,assets);
  const showShortlist=topic?.event && phase==='open' && !browseAll;
  const listedAssets=showShortlist ? assets.filter(asset=>asset.id===topic.asset.id || asset.id===selectedAssetId || portfolio[asset.id]>0) : searchedAssets;
  function inspectAsset(id){
    setActiveTab('trade');
    setStudentAssetTypeFilter('all');
    setStudentAssetThemeFilter('all');
    setAssetSearch('');
    openOrder(id);
    requestAnimationFrame(()=>ticketRef.current?.scrollIntoView({block:'center'}));
  }
  if (!joined) {
    return (
      <main className="join-screen">
        <section className="phone-frame join-card">
          <div className="mobile-notch" />
          <p className="eyebrow">학생 입장</p>
          <h1>PIN, 학급 번호, 수업용 이름을 입력하세요.</h1>
          <label>
            방 PIN
            <input disabled={joining}
              value={roomPin}
              onChange={(event) => onRoomPinChange(event.target.value.replace(/[^\d]/g, '').slice(0, 6))}
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              placeholder="숫자 6자리"
              aria-label="방 PIN"
            />
          </label>
          <div className={roomFull ? 'capacity-note full' : 'capacity-note'}>
            <strong>{playerCount}/{MAX_PLAYERS_PER_ROOM}</strong>
            <span>{roomFull ? '정원이 찼습니다.' : '현재 접속 인원'}</span>
          </div>
          <label>
            학급 번호
            <input disabled={joining} value={studentNumber} onChange={(event) => setStudentNumber(event.target.value.replace(/[^\d]/g, '').slice(0, 2))} inputMode="numeric" placeholder="1~40" aria-label="학급 번호" />
          </label>
          <label>
            수업용 이름(별칭)
            <input disabled={joining} maxLength={20} value={nickname} onChange={(event) => setNickname(event.target.value)} placeholder="예: 새싹" aria-label="수업용 이름(별칭)" />
          </label>
          <label>
            개인 비밀번호
            <input disabled={joining}
              type="password"
              value={studentPasscode}
              onChange={(event) => setStudentPasscode(event.target.value.replace(/[^\d]/g, '').slice(0, 6))}
              inputMode="numeric"
              placeholder="숫자 6자리"
              aria-label="개인 비밀번호"
            />
          </label>
          {teamMode ? (
            <div className="team-picker" aria-label="모둠 선택">
              <span>{selectedTeamKey ? `내 모둠 · ${teamAccounts.find(t=>t.key===selectedTeamKey)?.name}` : '선생님이 정한 모둠을 선택하세요'}</span>
              <div>
                {teamAccounts.map((team) => (
                  <button
                    className={selectedTeamKey === team.key ? 'active' : ''}
                    type="button"
                    key={team.key}
                    aria-pressed={selectedTeamKey === team.key}
                    onClick={() => setSelectedTeamKey(team.key)}
                    disabled={joining || team.bankrupt}
                  >
                    {team.name}
                  </button>
                ))}
              </div>
            </div>
          ) : null}
          {joinWait && <div className="mc-plan">
            <strong role="status">입장 요청을 다시 확인하고 있어요.</strong>
            <p>입력한 내용은 유지됩니다. 이 화면을 열어 두면 {new Date(joinWait).toLocaleTimeString('ko-KR')}에 다시 시도해요.</p>
            <button type="button" className="command secondary" onClick={cancelWait}>대기 취소하고 수정</button>
          </div>}
          {studentJoinError ? <p className="auth-error">{studentJoinError}</p> : null}
          <button className="command primary wide" type="button" onClick={onJoin} disabled={joining || (teamMode && !selectedTeamKey) || !/^[0-9]{6}$/.test(roomPin) || !nickname.trim() || !studentNumber || !/^[0-9]{6}$/.test(studentPasscode)}>
            <LogIn size={19} aria-hidden="true" />
            {joinWait ? '자동 재시도 대기 중' : joining ? '내 자리 확인 중…' : roomFull ? '기존 자리로 재입장' : '입장하기'}
          </button>
          <p className="help-text">별칭과 후기에는 실명, 연락처 등 학생을 알아볼 수 있는 내용을 쓰지 마세요.</p>
          <PrivacyTools studentDevice />
          <p className="help-text">다시 들어올 때는 같은 학급 번호와 개인 비밀번호를 입력하세요. 처음 등록한 별칭과 투자 기록이 이어집니다. 다른 기기에서 접속 중이면 기존 화면을 닫고 잠시 뒤 시도하세요.</p>
        </section>
      </main>
    );
  }

  return (
    <main className="student-shell city-student">
      <section className="phone-frame trading-app">
        <div className="mobile-notch" />
        <header className="mobile-header">
          <div>
            <span>Round {round} · {isPaused ? '수업 일시 정지' : phaseLabels[phase]}</span>
            <strong>{getStudentDisplayName(studentNumber, nickname)}</strong>
          </div>
          <div className="pin-badge">{roomPin}</div>
        </header>

        {studentConnectionMessage && <p className="student-save-status error" role="status">{studentConnectionMessage}</p>}
        {holdingReveal ? <section className="mc-plan mc-student">
          <small>{round}분기 · 장 마감</small>
          <h3>{revealStep===0?'우리 반은 어떻게 예상했을까요?':'사건 결과가 발표됐어요'}</h3>
          <p>{roundReflections?.[round]?.forecast ? '내 예상 '+roundReflections[round].forecast.direction+' · '+roundReflections[round].forecast.reason : '친구와 선택의 이유를 나눠 보세요.'}</p>
          {revealStep===1 && currentRoundEvents.map(e=><b key={e.id}>{outcomeStory(seed?.lesson,round,{title:e.title,result:e.didApply?'실현':'무산'}) || (e.didApply?e.title+' · 실현':e.failureTitle)}</b>)}
          <p>교실 앞 화면을 보세요. 선생님이 가격을 공개하면 내 계좌와 기록이 열립니다.</p>
        </section> : <>
        <p className={`student-save-status ${studentSaveStatus.status}`} role="status" aria-live="polite">
          {studentSaveStatus.message}
        </p>

        <section className="breaking-news" aria-label="현재 수업 상황">
          <BellRing size={18} aria-hidden="true" />
          <div>
            <strong>{notice.title}</strong>
            <span>{notice.detail}</span>
          </div>
        </section>
        {!gameStarted ? (
          <section className="waiting-panel" aria-label="게임 시작 대기">
            <strong>게임 시작 대기 중</strong>
            <p>교사가 게임 시작을 누르면 초기 자본 {formatWon(INITIAL_CASH)}이 지급되고, 라운드마다 생활 소득 {formatWon(ROUND_SALARY)}을 받습니다.</p>
          </section>
        ) : null}

        {phase==='open' && gameStarted && <StudentDecision key={round} topic={topic} round={round}
          forecast={roundReflections?.[round]?.forecast} onSave={onForecast} inspect={inspectAsset}
          teamIndex={teamMode?teamIndex:null} disabled={isPaused} />}
        {phase==='closed' && latestRoundSummary?.round===round && <StudentRecap result={latestRoundSummary?.pricing?.comparison}
          forecast={roundReflections?.[round]?.forecast} logs={roundLogs} round={round} teamMode={teamMode} answers={roundReflections} finished={gameFinished} />}
        {teamMode && !gameFinished ? (
          <section className={activeTeam?.bankrupt ? 'team-trade-panel bankrupt' : 'team-trade-panel'} aria-label="모둠 거래권">
            <div>
              <span>공유 계좌</span>
              <strong>{activeTeam?.name ?? '모둠'} · {activeTeam?.bankrupt ? '파산' : teamTradeAllowed ? '거래 가능' : '거래 대기'}</strong>
              <p>
                {activeTeam?.bankrupt
                  ? '2라운드 연속 잔고 문제가 발생해 거래가 중단되었습니다.'
                  : activeTeam?.tradeHolder
                    ? `${activeTeam.tradeHolder} 학생이 거래권을 가지고 있습니다. 거래하거나 60초가 지나면 자동으로 반납됩니다.`
                    : '거래권을 잡으면 60초 안에 한 번 거래할 수 있습니다.'}
              </p>
            </div>
            <div className="team-trade-actions">
              <button className="command primary" type="button" onClick={onClaimTeamTrade} disabled={!gameStarted || isPaused || phase === 'closing' || tradePending || gameFinished || activeTeam?.bankrupt || teamTradeAllowed || Boolean(activeTeam?.tradeHolder)}>
                거래권 잡기
              </button>
              <button className="command secondary" type="button" onClick={onReleaseTeamTrade} disabled={tradePending || !teamTradeAllowed}>
                반납
              </button>
            </div>
          </section>
        ) : null}

        {/* Week 4 §3.5 사전 작업 — 정보보드/거래보드 탭 네비게이션 */}
        {!gameFinished ? (
          <nav className="student-tabbar" role="tablist" aria-label="학생 대시보드 탭">
            <button
              role="tab"
              type="button"
              aria-selected={activeTab === 'info'}
              className={activeTab === 'info' ? 'student-tab active' : 'student-tab'}
              onClick={() => setActiveTab('info')}
            >
              뉴스·계좌
            </button>
            <button
              role="tab"
              type="button"
              aria-selected={activeTab === 'trade'}
              className={activeTab === 'trade' ? 'student-tab active' : 'student-tab'}
              onClick={() => setActiveTab('trade')}
            >
              시장·주문
            </button>
          </nav>
        ) : null}

        {gameFinished ? (
          <FinalReport
            nickname={getStudentDisplayName(studentNumber, nickname)}
            mode={roomMode}
            teamName={teamMode ? activeTeam?.name : ''}
            cash={cash}
            deposit={deposit}
            depositInterestEarned={depositInterestEarned}
            investedPrincipal={investedPrincipal}
            portfolio={portfolio}
            assets={assets}
            tradeLogs={tradeLogs}
            roundLogs={roundLogs}
            roundResults={roundResults}
            reflection={reflection}
            submission={submittedReport}
            submitting={submitting}
            finalRoundEditor={!submittedReport && phase === 'closed' ? (
              <fieldset id="final-record-editor" className="final-round-editor print-hide" disabled={submitting}>
                <legend>마지막 분기 학습 기록</legend>
                {LEARNING_CHECKPOINT_ROUNDS.includes(round) && (
                  <ReflectionPrompt round={round} reflection={roundReflections?.[round]} onReflectionChange={onRoundReflectionChange} />
                )}
                <RoundNoteHistory round={round} phase={phase} gameStarted={gameStarted}
                  roundNotes={roundNotes} roundNoteDrafts={roundNoteDrafts} roundNoteSaveStates={roundNoteSaveStates}
                  onRoundNoteDraftChange={onRoundNoteDraftChange} onRoundNoteSave={onRoundNoteSave} />
              </fieldset>
            ) : null}
            onSubmitReport={onSubmitReport}
            onReflectionChange={onReflectionChange}
            roundNotes={{ ...roundNotes, ...roundNoteDrafts }}
            roundReflections={roundReflections}
            priceIndex={priceIndex}
            demandPullCumulative={demandPullCumulative}
          />
        ) : null}

        {!gameFinished && activeTab === 'info' ? (
          <>
        {/* Week 4 §2.4 — 거시 경보 배너 */}
        <MacroAlertBanner alerts={activeMacroAlerts} compact />
        <MacroTriggerPanel alertsByRound={macroAlertsByRound} activeAlerts={activeMacroAlerts} compact />
        <p className="help-text">뉴스 공개 시 발생 가능성이 가격에 먼저 반영됩니다. 장 마감에는 실제 결과와 기대의 차이를 확인합니다.</p>
        <IssueTicker events={currentRoundEvents} phase={phase} compact />
        {corporateRiskEnabled ? <CorporateRiskTicker events={corporateRiskEvents} assets={assets} phase={phase} compact /> : null}
        {/* Week 4 §2.2 Phase B — 인플레이션 체크포인트 카드 (R4·R8·R12 종료 시) */}
        {phase === 'closed' && LEARNING_CHECKPOINT_ROUNDS.includes(round) ? (
          <InflationCheckpointCard
            round={round}
            totalAsset={totalAsset}
            investedPrincipal={investedPrincipal}
            scope={teamMode ? '우리 모둠' : '내 계좌'}
            realPrincipal={accountPurchasingPower({ totalAsset, investedPrincipal, priceIndex, tradeLogs, roundLogs, roundResults, round }).realPrincipal}
            priceIndex={priceIndex}
            aggregateReturn={latestRoundSummary?.aggregateReturn}
            totalRounds={totalRounds}
            compact
            roundReflection={roundReflections?.[round]}
            onRoundReflectionChange={onRoundReflectionChange}
            macroTimeline={macroTimeline}
          />
        ) : null}
        {phase === 'closed' ? <RoundExplanation summary={latestRoundSummary} assets={assets} compact /> : null}
        {/* Week 4 §3.5 사전 작업 — 라운드별 메모 (라운드 무관 항상 열람) */}
        {joined ? (
          <RoundNoteHistory
            round={round}
            phase={phase}
            gameFinished={gameFinished}
            gameStarted={gameStarted}
            roundNotes={roundNotes}
            roundNoteDrafts={roundNoteDrafts}
            roundNoteSaveStates={roundNoteSaveStates}
            onRoundNoteDraftChange={onRoundNoteDraftChange}
            onRoundNoteSave={onRoundNoteSave}
          />
        ) : null}
        <MacroGuide baseRate={baseRate} depositRate={depositRate} propertyIndex={propertyIndex} exchangeRate={exchangeRate} unemploymentRate={unemploymentRate} priceIndex={priceIndex} />

                <section className="deposit-ticket" aria-labelledby="deposit-heading">
          <div>
            <h2 id="deposit-heading">보통예금 (자유입출금)</h2>
            <span>연 {depositRate.toFixed(2)}% · {gameFinished || (phase === 'closed' && round === totalRounds) ? `누적 예금 이자 ${formatWon(depositInterestEarned)}` : `현재 잔액을 유지하면 ${phase === 'closed' ? '다음' : '이번'} 분기 예상 이자 ${formatWon(nextInterest)}`}</span>
          </div>
          <label>
            예금 금액
            <input value={depositAmount} onChange={(event) => setDepositAmount(event.target.value)} inputMode="numeric" aria-label="예금 금액" aria-invalid={Boolean(depositAmount) && !validDepositAmount} aria-describedby={depositAmount && !validDepositAmount ? 'deposit-amount-error' : undefined} />
          </label>
          {depositAmount && !validDepositAmount ? <small className="amount-error" id="deposit-amount-error" role="status">1원 이상의 정수를 입력하세요. 예: 10,000</small> : null}
          <div className="quick-actions">
            <button type="button" onClick={() => setDepositAmount(String(Math.floor(cash / 2)))} disabled={!canMoveDeposit}>
              현금 1/2
            </button>
            <button type="button" onClick={() => setDepositAmount(String(cash))} disabled={!canMoveDeposit}>
              현금 전액
            </button>
            <button type="button" onClick={() => setDepositAmount(String(Math.floor(deposit / 2)))} disabled={!canMoveDeposit}>
              예금 1/2
            </button>
            <button type="button" onClick={() => setDepositAmount(String(deposit))} disabled={!canMoveDeposit}>
              예금 전액
            </button>
          </div>
          <div className="trade-actions compact">
            <button className="save" type="button" onClick={onDeposit} disabled={!canMoveDeposit || !canUseAccount || tradePending || !validDepositAmount || !cash}>
              {teamMode && !canUseAccount ? tradeDisabledReason : '예금하기'}
            </button>
            <button className="withdraw" type="button" onClick={onWithdrawDeposit} disabled={!canMoveDeposit || !canUseAccount || tradePending || !validDepositAmount || !deposit}>
              {teamMode && !canUseAccount ? tradeDisabledReason : '인출하기'}
            </button>
          </div>
        </section>

                <details className="savings-learning-card collapsible-card" aria-labelledby="savings-learning-heading">
          <summary className="savings-learning-summary">
            <span className="card-toggle-icon" aria-hidden="true">▶</span>
            <span className="card-toggle-label">정기예금 vs 정기적금 — 같은 돈, 다른 이자</span>
            <span className="card-toggle-hint">눌러서 비교 보기</span>
          </summary>
          <header className="savings-learning-header">
            <h2 id="savings-learning-heading" className="sr-only">정기예금 vs 정기적금 비교</h2>
            <p>같은 총 납입금이라도 한 번에 맡기는 정기예금이 더 많은 이자를 받습니다. 직접 비교해 보세요.</p>
          </header>
          {(() => {
            try {
              const totalAmount = 6_000_000;
              const rounds = 6;
              const safeRate = Number.isFinite(baseRate) ? baseRate : 3.0;
              const sim = simulateSavingsComparison(totalAmount, rounds, getDepositRate(safeRate) + 0.6);
              const tdInterest = Number.isFinite(sim.timeDepositInterest) ? sim.timeDepositInterest : 0;
              const raInterest = Number.isFinite(sim.recurringInterest) ? sim.recurringInterest : 0;
              const maxInterest = Math.max(tdInterest, raInterest, 1);
              const tdBarWidth = (tdInterest / maxInterest) * 100;
              const raBarWidth = (raInterest / maxInterest) * 100;
            return (
              <div className="savings-compare-grid">
                <div className="compare-row">
                  <div className="compare-label">정기예금 (목돈 일시예치)</div>
                  <div className="compare-bar-track">
                    <div className="compare-bar td-bar" style={{ width: tdBarWidth + '%' }} />
                  </div>
                  <div className="compare-value">+ {formatWon(sim.timeDepositInterest)}</div>
                </div>
                <div className="compare-row">
                  <div className="compare-label">정기적금 (분기 초 납입)</div>
                  <div className="compare-bar-track">
                    <div className="compare-bar ra-bar" style={{ width: raBarWidth + '%' }} />
                  </div>
                  <div className="compare-value">+ {formatWon(sim.recurringInterest)}</div>
                </div>
                <p className="compare-explain">
                  <strong>왜 차이가 날까요?</strong> 정기적금은 매 라운드 나눠 납입하므로, 마지막 회차에 넣은 돈에는 한 분기 이자만 붙습니다.
                  반면 정기예금은 처음부터 모든 돈이 이자를 받아요. 같은 {formatWon(totalAmount)}, {rounds}라운드 기준으로
                  <strong> {formatWon(sim.diff)} </strong>만큼 정기예금이 더 받습니다.
                </p>
                <p className="compare-explain compare-extra">
                  <strong>그럼 왜 적금을 들까요?</strong> 한 번에 큰 돈이 없을 때 매달 조금씩 저축 습관을 들이는 도구입니다.
                  "이자 최대화"가 아니라 "저축 훈련"이 적금의 본래 목적이에요.
                </p>
              </div>
            );
            } catch {
              return (
                <p style={{ padding: '12px', color: '#64748b', fontSize: '13px' }}>
                  비교 학습 정보를 불러올 수 없습니다.
                </p>
              );
            }
          })()}
        </details>

                <details className="passive-move-notice collapsible-card" aria-label="시장 불확실성 안내">
          <summary className="noise-summary">
            <span className="noise-icon" aria-hidden="true">?</span>
            <span className="noise-label">이슈가 없는데 왜 가격이 움직일까?</span>
            <span className="card-toggle-hint">눌러서 설명 보기</span>
          </summary>
          <div className="noise-body">
            <p>
              <strong>공개 뉴스가 없는 분기에도 가격은 달라질 수 있습니다.</strong>
              이 수업에서는 금리·환율 같은 경제 지표와 종목별 가격 변동을 분기 마감에 반영합니다.
            </p>
            <p>
              자산마다 흔들리는 폭은 다릅니다.
              <strong> 우량주와 채권처럼 거래량이 많거나 안전한 자산</strong>은 비교적 덜 흔들리고,
              <strong> 중소형주처럼 거래량이 적은 자산</strong>은 더 크게 출렁입니다.
              원자재에도 가격 변동이 있습니다. 달러 환율 추종 상품은 원·달러 환율의 변화율을 따릅니다.
            </p>
            <p className="noise-tip">
              <strong>학습 포인트</strong> 단기 변동에 흔들리지 말고
              <em> 이슈와 함께 움직이는 큰 흐름</em>을 보세요.
              불확실성은 사라지지 않습니다. 다만 분산투자로 충격을 줄일 수 있습니다.
            </p>
          </div>
        </details>

        
          </>
        ) : null}

        {!gameFinished && activeTab === 'trade' ? (
          <>
        <section className="asset-panel">
          <div>
            <span>총 보유 자산</span>
            <strong>{formatWon(totalAsset)}</strong>
          </div>
          <em className={returnRate >= 0 ? 'up' : 'down'}>{formatPercent(returnRate)}</em>
        </section>

                <div className="wallet-grid">
          <div>
            <Wallet size={18} aria-hidden="true" />
            <span>현금</span>
            <strong>{formatWon(cash)}</strong>
          </div>
          <div>
            <BadgePercent size={18} aria-hidden="true" />
            <span>투자 평가금</span>
            <strong>{formatWon(holdingsValue)}</strong>
          </div>
          <div>
            <PiggyBank size={18} aria-hidden="true" />
            <span>예금</span>
            <strong>{formatWon(deposit)}</strong>
          </div>
          <div>
            <Landmark size={18} aria-hidden="true" />
            <span>예금 연이율</span>
            <strong>{depositRate.toFixed(2)}%</strong>
          </div>
        </div>

        <div className="city-trading-layout">
        <section className="mobile-stock-list city-stock-list" aria-label="투자 상품 목록">
          <h2>{showShortlist?'이번 질문 · 선택 · 보유 상품':'투자 상품'}</h2>
          {topic?.event && phase==='open' && <button className="command secondary" type="button" onClick={()=>setBrowseAll(!browseAll)}>
            {showShortlist?'전체 상품 '+assets.length+'개 보기':'간단히 보기'}
          </button>}
          {!showShortlist && <><label className="city-search">종목 검색
            <input type="search" ref={searchRef} value={assetSearch} onChange={(event) => setAssetSearch(event.target.value)} placeholder="종목 이름 또는 산업" />
          </label>
          <AssetListControls
            typeFilter={studentAssetTypeFilter}
            onTypeFilterChange={handleStudentAssetTypeFilterChange}
            sortMode={studentAssetSortMode}
            onSortModeChange={handleStudentAssetSortModeChange}
            themeFilter={studentAssetThemeFilter}
            onThemeFilterChange={handleStudentAssetThemeFilterChange}
            visibleCount={searchedAssets.length}
            compact
          /></>}
          {listedAssets.map((asset) => {
            const change = getChange(asset);
            return (
              <button className={selectedAssetId === asset.id ? 'selected' : ''} type="button" key={asset.id} aria-pressed={selectedAsset.id === asset.id} onClick={() => openOrder(asset.id)}>
                <CityAssetArt id={asset.id} />
                <strong>{asset.name}</strong>
                <small>{asset.country} · {getPrimaryThemeLabel(asset)}</small>
                <small>{formatAssetPrice(asset)}</small>
                <em className={change >= 0 ? 'up' : 'down'}>{formatPercent(change)}</em>
              </button>
            );
          })}
          {!listedAssets.length ? <p className="empty-note">조건에 맞는 투자 상품이 없습니다.</p> : null}
        </section>

                <section className="trade-ticket city-ticket" aria-labelledby="trade-heading" ref={ticketRef} tabIndex={-1}>
          <div className="ticket-head">
            <CityAssetArt id={selectedAsset.id} />
            <div>
              <span>바로 주문</span>
              <h2 id="trade-heading">{selectedAsset.name}</h2>
              <strong className="city-ticket-price">{formatAssetPrice(selectedAsset)}</strong>
              <span>{selectedAsset.country} · {assetTypeLabels[selectedAsset.type]} · {selectedAsset.sector} · 보유 {selectedShares.toLocaleString('ko-KR')}주</span>
              {selectedAsset.type === 'bond' && selectedAsset.couponRate ? (
                <span className="bond-coupon-note">
                  라운드당 단리 이자 {(selectedAsset.couponRate * 100).toFixed(1)}% · 액면가 {formatWon(selectedAsset.faceValue)} 기준
                  (1주 보유 시 매 라운드 +{formatWon(Math.round(selectedAsset.faceValue * selectedAsset.couponRate))})
                </span>
              ) : null}
              {selectedAsset.type === 'stock' && selectedAsset.dividendTier ? (
                <span className={`dividend-tier-badge tier-${selectedAsset.dividendTier}`} title="매 라운드 마감 보유 수량 기준 배당 지급, 주당배당금 전액 배당락">
                  배당: {DIVIDEND_TIER_LABELS[selectedAsset.dividendTier]}
                </span>
              ) : null}
              {/* Week 4 §2.1 — 배당/이자 없는 자산 침묵 방지 */}
              {selectedAsset.type !== 'stock' && selectedAsset.type !== 'bond' ? (
                <span
                  className="dividend-tier-badge tier-growth"
                  title="이 자산은 배당·이자가 없습니다. 수익은 가격 변동(자본이득)만으로 발생합니다."
                >
                  배당 없음 · 가격 변동만
                </span>
              ) : null}
            </div>
            <Sparkline history={selectedAsset.history} color={selectedAsset.color} />
          </div>

          <button className="command secondary city-order-return" type="button" onClick={() => searchRef.current?.focus()}>종목 목록으로</button>
          <div className="city-switch" aria-label="주문 유형">
            <button type="button" aria-pressed={orderSide === 'buy'} onClick={() => setOrderSide('buy')}>매수</button>
            <button type="button" aria-pressed={orderSide === 'sell'} onClick={() => setOrderSide('sell')}>매도</button>
          </div>
          <label>
            주문 금액
            <input
              value={tradeAmount}
              onChange={(event) => setTradeAmount(event.target.value)}
              inputMode="numeric"
              aria-label="주문 금액"
              aria-invalid={Boolean(tradeAmount) && !orderAmount}
              aria-describedby={tradeAmount && !orderAmount ? 'order-amount-error' : undefined}
            />
          </label>

          {tradeAmount && !orderAmount ? <small className="amount-error" id="order-amount-error" role="status">1원 이상의 정수를 입력하세요. 예: 10,000</small> : null}
          <div className="quick-actions">
            <button type="button" disabled={cash < 2} onClick={() => { setOrderSide('buy'); setTradeAmount(String(Math.floor(cash / 2))); }}>
              현금 1/2
            </button>
            <button type="button" disabled={!cash} onClick={() => { setOrderSide('buy'); setTradeAmount(String(cash)); }}>
              현금 전액
            </button>
            <button type="button" disabled={selectedShares < 2} onClick={() => { setOrderSide('sell'); setTradeAmount(String(Math.floor(selectedShares / 2) * selectedAsset.price)); }}>
              보유 1/2
            </button>
            <button type="button" disabled={!selectedShares} onClick={() => { setOrderSide('sell'); setTradeAmount(String(selectedHoldingValue)); }}>
              보유 전량
            </button>
          </div>

          <dl className="city-order-total">
            <div><dt>예상 수량</dt><dd>{orderShares.toLocaleString('ko-KR')}주</dd></div>
            <div><dt>수수료{orderSide === 'sell' ? '·게임 거래세' : ''}</dt><dd>{formatWon(orderFee + orderTax)}</dd></div>
            <div><dt>{orderSide === 'buy' ? '예상 결제액' : '예상 입금액'}</dt><dd>{formatWon(orderNet)}</dd></div>
          </dl>
          <div className="trade-actions city-submit">
            <button className={orderSide} type="button" onClick={orderSide === 'buy' ? onBuy : onSell} disabled={!canTradeStocks || selectedAsset.delisted || !canUseAccount || tradePending || !orderShares}>
              {tradePending ? '처리 중' : isPaused ? '수업 일시 정지' : phase !== 'open' ? '장 시작 대기' : selectedAsset.delisted ? '거래중단' : teamMode && !canUseAccount ? tradeDisabledReason : orderSide === 'buy' ? '매수 주문' : '매도 주문'}
            </button>
          </div>
          <details className="city-order-guide">
            <summary>배당·이자 안내</summary>
          {/* Week 4 §2.3 — 거래 티켓 헤더 직하단에 이 종목의 배당/이자/없음 안내를 큰 박스로 항상 노출
              퍼센트 수치는 학생에게 노출하지 않고 성향만 표시 */}
          {(() => {
            let line = null;
            if (selectedAsset.type === 'stock' && selectedAsset.dividendTier) {
              const tierLabel = { growth: '성장주', stable: '안정주', highYield: '고배당주' }[selectedAsset.dividendTier];
              if (selectedAsset.dividendTier === 'growth') {
                line = `이 종목은 ${tierLabel} — 배당이 없습니다. 수익은 가격 변동(자본이득)만으로 발생.`;
              } else {
                line = `이 종목은 ${tierLabel} — 연 주당배당금 ${formatWon(selectedAsset.annualDividendPerShare)}, 이번 분기 ${formatWon(quarterlyDividendPerShare(selectedAsset, round))}. 매 라운드 마감 때 보유한 수량으로 배당이 지급되며, 주가는 1주당 배당금 전액만큼 내려갑니다.`;
              }
            } else if (selectedAsset.type === 'bond' && selectedAsset.couponRate) {
              const coupon = Math.round(selectedAsset.faceValue * selectedAsset.couponRate);
              line = `이 종목은 채권 — 매 라운드 액면가 ${formatWon(selectedAsset.faceValue)} 기준 단리 ${(selectedAsset.couponRate * 100).toFixed(1)}% 이자가 자동 입금 (1주당 +${formatWon(coupon)}/라운드).`;
            } else if (selectedAsset.type !== 'stock' && selectedAsset.type !== 'bond') {
              line = '이 종목은 배당·이자 없음 — 수익은 오로지 가격 변동(자본이득)만으로 결정됩니다.';
            }
            if (!line) return null;
            return (
              <div
                role="note"
                style={{
                  margin: '8px 0 4px',
                  padding: '10px 12px',
                  borderLeft: '4px solid #2563eb',
                  background: '#eff6ff',
                  color: '#1e3a8a',
                  fontSize: 13,
                  lineHeight: 1.55,
                  borderRadius: 4,
                  fontWeight: 500,
                }}
              >
                {line}
              </div>
            );
          })()}

          {/* Week 2 E — 다음 배당 라운드 안내 배너 */}
          {(() => {
            const nextDividendRound = DIVIDEND_ROUNDS.find((r) => r >= round && r <= totalRounds);
            if (!nextDividendRound || gameFinished) return null;
            const isToday = nextDividendRound === round;
            const distance = nextDividendRound - round;
            return (
              <div className={`dividend-banner${isToday ? ' is-today' : ''}`} role="note">
                <span className="dividend-banner-icon" aria-hidden="true">{isToday ? '!' : '＄'}</span>
                <span className="dividend-banner-text">
                  {isToday ? (
                    <>
                      <strong>이번 라운드가 배당 지급일</strong>입니다. 장 마감 때 보유한 수량으로 배당이 입금되며, 1주당 배당금 전액만큼 배당락도 함께 적용됩니다.
                    </>
                  ) : (
                    <>
                      다음 배당까지 <strong>{distance}라운드</strong> 남았습니다. {nextDividendRound}라운드 마감 때 보유한 주식이 배당 대상입니다.
                    </>
                  )}
                </span>
              </div>
            );
          })()}

          </details>
        </section>
        </div>
        <section className="holdings-panel recent-orders" aria-label="최근 거래 내역">
          <div className="panel-heading"><h2>{teamMode ? '모둠' : '내'} 최근 거래</h2></div>
          {recentOrders.length ? <ul>{recentOrders.map((log) => (
            <li key={log.id}><strong>{log.round}분기 · {log.type}</strong><span>{log.detail}</span></li>
          ))}</ul> : <p className="empty-note">아직 체결된 거래가 없습니다.</p>}
        </section>
        <AssetLearningPanel asset={selectedAsset} />
                <HoldingsDashboard
          portfolio={portfolio}
          assets={assets}
          onSelectAsset={(id) => openOrder(id, 'sell')}
          onSetTradeAmount={setTradeAmount}
        />

                <PortfolioDonut cash={cash} deposit={deposit} portfolio={portfolio} assets={assets} />

          </>
        ) : null}
        <PrivacyTools studentDevice />
        </>}
      </section>
    </main>
  );
}

function resolveRoundScenario(events, outcomes, assets) {
  const occurred = events.map((event, index) => ({ ...event, didApply: outcomes[index] }));
  const conflicts = getConflictOutcomeMap(occurred.filter((event) => event.didApply));
  const resolved = occurred.map((event) => ({
    ...event, resolved: true, didApply: event.didApply && !conflicts[event.id]?.blocked,
    outcomeType: event.didApply && !conflicts[event.id]?.blocked ? 'event' : 'failed',
    conflictLabel: conflicts[event.id]?.label,
    failureTitle: conflicts[event.id]?.blocked ? `${event.title} 상충 이슈로 영향 제한` : `${event.title} 무산 · 기대 재평가`,
    failureDetail: '공개 시 가격에 포함됐던 기대를 실제 결과에 맞게 조정했습니다.',
  }));
  const counts = getAppliedEventTypeCounts(resolved);
  return resolved.map((event) => {
    const repeatedCount = counts[getEventKey(event)] ?? 0;
    const repeatedVolatility = event.didApply && repeatedCount >= 2;
    return {
      ...event, repeatedCount, repeatedVolatility,
      resolvedImpact: !event.didApply ? {} : repeatedVolatility
        ? normalizeRepeatedEventImpact(event.impact, repeatedCount, assets)
        : normalizeEventImpact(event.impact, assets),
    };
  });
}

function priceRoundScenario({ assets, events, alerts, baseline, economicSeed }) {
  const allEvents = [...events, ...alerts];
  const intensity = economicSeed?.issueIntensity ?? 1;
  const scale = (impact) => Object.fromEntries(Object.entries(impact).map(([key, value]) => [key, value * intensity]));
  const direct = clampQuarterlyImpactMap(scale(applySizeFactor(combineResolvedImpacts(allEvents), assets)), assets);
  const macroMove = createMacroMove({
    baseRate: baseline.startBaseRate, propertyIndex: baseline.startPropertyIndex,
    exchangeRate: baseline.startExchangeRate, unemploymentRate: baseline.startUnemploymentRate,
    randomMacroImpact: baseline.randomMacroImpact,
    eventMacroImpact: scale(combineEventMacroImpacts(allEvents)),
  });
  const directIds = getDirectlyAffectedAssetIds(allEvents);
  const macro = excludeDirectAssetMacroImpact(macroMove.assetImpact, directIds);
  const financial = limitFinancialImpactAgainstDirect(getFinancialImpactMap(assets, macroMove, allEvents), direct, directIds);
  const totalImpact = clampQuarterlyImpactMap(combineImpacts(direct, macro, financial), assets);
  if (assets.some((asset) => asset.id === 'usdKrw')) totalImpact.usdKrw = macroMove.nextExchangeRate / baseline.startExchangeRate - 1;
  return { totalImpact, macroMove };
}

// Change just the news outcome. Keep the same opening price, passive noise and external shocks.
function replayLesson({ topic, events, alerts, assets, context, passive, round, applied }) {
  if (!topic?.event || events.length !== 1 || !events[0].published || getEventKey(events[0]) !== topic.event) return null;
  const asset = topic.asset;
  const other = priceRoundScenario({
    assets, events: resolveRoundScenario(events, [!applied], assets), alerts,
    baseline: context, economicSeed: context.economicSeed,
  });
  const correction = expectationCorrection(other.totalImpact, context.expectedImpact)[asset.id] ?? 0;
  const impact = (1+correction)*(1+(passive[asset.id] ?? 0))-1;
  const [before] = moveAssetsLocally([asset], { [asset.id]: impact }, [], round,
    { ...other.macroMove, startExchangeRate: context.startExchangeRate }, {}, context.volatilityMode, { [asset.id]: 0 });
  const [after] = exDividendAssets([before], round);
  const paid = asset.type==='bond' ? (asset.faceValue??0)*(asset.couponRate??0) : before.price-after.price;
  const result = lessonResult(topic,asset.price,after.price,context.depositAnnualRate,paid);
  return result ? { closing:after.price, gain:result.gain, applied:!applied } : null;
}

function expectedRoundPricing({ assets, events, alerts, baseline, economicSeed }) {
  // At most 3 classroom issues + 1 corporate issue: enumerate all outcomes so
  // conflicts/nonlinear caps are included in expectations, not applied twice.
  if (events.length > 4) throw new Error('한 라운드의 시장·기업 이슈 한도를 확인하세요.');
  const expectedImpact = {};
  const expectedMacro = {};
  let sample;
  for (let mask = 0; mask < 2 ** events.length; mask += 1) {
    const outcomes = events.map((_, index) => Boolean(mask & (1 << index)));
    const probability = events.reduce((value, event, index) => {
      const p = clampNumber(event.probability ?? DEFAULT_EVENT_PROBABILITY, 0, 1);
      return value * (outcomes[index] ? p : 1 - p);
    }, 1);
    if (!probability) continue;
    sample = priceRoundScenario({ assets, events: resolveRoundScenario(events, outcomes, assets), alerts, baseline, economicSeed });
    for (const [key, value] of Object.entries(sample.totalImpact)) expectedImpact[key] = (expectedImpact[key] ?? 0) + probability * value;
    for (const [key, value] of Object.entries(sample.macroMove)) {
      if (typeof value === 'number') expectedMacro[key] = (expectedMacro[key] ?? 0) + probability * value;
    }
  }
  const previewMacroMove = { ...sample.macroMove, ...expectedMacro };
  for (const key of ['nextPropertyIndex', 'nextExchangeRate']) previewMacroMove[key] = Math.round(previewMacroMove[key]);
  for (const key of ['nextBaseRate', 'nextUnemploymentRate']) previewMacroMove[key] = Number(previewMacroMove[key].toFixed(2));
  if ('usdKrw' in expectedImpact) expectedImpact.usdKrw = previewMacroMove.nextExchangeRate / baseline.startExchangeRate - 1;
  return { expectedImpact, previewMacroMove };
}

export function App() {
  const [initialAssetBundle] = useState(createInitialAssetBundle);
  const [triggerCooldowns, setTriggerCooldowns] = useState({});
  // Week 4 §2.4 — 트리거 채널을 이슈와 분리. pendingMacroAlerts(다음 라운드 대기) / activeMacroAlerts(이번 라운드 활성)
  const [pendingMacroAlerts, setPendingMacroAlerts] = useState([]);
  const [activeMacroAlerts, setActiveMacroAlerts] = useState([]);
  const [macroAlertsByRound, setMacroAlertsByRound] = useState({});
  const [view, setView] = useState(getInitialView);
  const [studentEntryAllowed, setStudentEntryAllowed] = useState(getInitialStudentEntryAllowed);
  const [authSession, setAuthSession] = useState(null);
  const [authLoading, setAuthLoading] = useState(supabaseConfigured);
  const [authMode, setAuthMode] = useState('signin');
  const [authMessage, setAuthMessage] = useState('');
  const [authPending, setAuthPending] = useState(false);
  const [hostAuthenticated, setHostAuthenticated] = useState(false);
  const [teacherUserId, setTeacherUserId] = useState('');
  const [hostId, setHostId] = useState('');
  const [hostLogin, setHostLogin] = useState({ displayName: '', email: '', password: '', confirmPassword: '' });
  const [hostLoginError, setHostLoginError] = useState('');
  const [roomPin, setRoomPin] = useState(getInitialRoomPin);
  const [roomReady, setRoomReady] = useState(false);
  const [roomCreatedAt, setRoomCreatedAt] = useState(() => Date.now());
  const [roomExpired, setRoomExpired] = useState(false);
  const [round, setRound] = useState(1);
  const [totalRounds, setTotalRounds] = useState(DEFAULT_TOTAL_ROUNDS);
  const [phase, setPhase] = useState('setup');
  const [roomMode, setRoomMode] = useState('individual');
  // Week 1 M — 패시브 노이즈 모드: 'standard'(±5%) | 'volatility'(±8%)
  const [volatilityMode, setVolatilityMode] = useState('standard');
  const [corporateRiskEnabled, setCorporateRiskEnabled] = useState(false);
  // Week 2 K — 방 생성 시 부여되는 3가지 난수 시드 (게임마다 약간씩 다른 경제 조건)
  const [lessonPending,setLessonPending]=useState(false);
  const [economicSeed, setEconomicSeed] = useState(null);
  const [gameStarted, setGameStarted] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [baseRate, setBaseRate] = useState(INITIAL_BASE_RATE);
  const [propertyIndex, setPropertyIndex] = useState(initialAssetBundle.propertyIndex);
  const [exchangeRate, setExchangeRate] = useState(INITIAL_EXCHANGE_RATE);
  const [unemploymentRate, setUnemploymentRate] = useState(INITIAL_UNEMPLOYMENT_RATE);
  // 물가지수: 경기·공급·환율·금리 시차효과. 학생 투자수익률과 독립.
  const [priceIndex, setPriceIndex] = useState(INITIAL_PRICE_INDEX);
  // Week 4 §4.8 — 거시 시계열 차트용 라운드별 스냅샷
  const [macroTimeline, setMacroTimeline] = useState([]);
  // Week 4 §4.9 — 시드 D 일관성 검사용 초기값 보관
  const [initialSeedSensitivity, setInitialSeedSensitivity] = useState(null);
  const [, setPreviousAggregateReturn] = useState(0);
  // 이전 보고서의 저장 스키마와 호환하기 위한 필드. 개편 규칙에서는 0으로 유지한다.
  const [demandPullCumulative, setDemandPullCumulative] = useState(0);
  const [assets, setAssets] = useState(initialAssetBundle.assets);
  const [openMacroContext, setOpenMacroContext] = useState(null);
  const [triggeredEventsByRound, setTriggeredEventsByRound] = useState({});
  const [roundResults, setRoundResults] = useState([]);
  const [latestRoundSummary, setLatestRoundSummary] = useState(null);
  const [issueDraft, setIssueDraft] = useState('');
  const [newsFeed, setNewsFeed] = useState([
    { id: 'opening', round: 1, title: '수업 대기', detail: '교사가 게임 시작을 누르면 초기 자본 1억 원이 지급됩니다.' },
  ]);
  const [players, setPlayers] = useState([]);
  const [previewPlayerCount, setPreviewPlayerCount] = useState(0);
  const [nickname, setNickname] = useState(supabaseConfigured ? '' : '지민');
  const [studentNumber, setStudentNumber] = useState(supabaseConfigured ? '' : '1');
  const [studentPasscode, setStudentPasscode] = useState('');
  const [joining, setJoining] = useState(false);
  const [joinWait, setJoinWait] = useState(null);
  const joinController = useRef(null);
  useEffect(() => {
    if (view !== 'student') return undefined;
    return () => joinController.current?.abort();
  }, [view]);
  const [studentJoinError, setStudentJoinError] = useState('');
  const [studentPasscodeHash, setStudentPasscodeHash] = useState('');
  const [studentAuthUserId, setStudentAuthUserId] = useState('');
  const [studentSessionToken, setStudentSessionToken] = useState('');
  const [joined, setJoined] = useState(false);
  const [cash, setCash] = useState(0);
  const [deposit, setDeposit] = useState(0);
  const [depositPrincipal, setDepositPrincipal] = useState(0);
  const [depositInterestEarned, setDepositInterestEarned] = useState(0);
  const [initialCapitalGranted, setInitialCapitalGranted] = useState(false);
  const [portfolio, setPortfolio] = useState({});
  const [lastDividendRound, setLastDividendRound] = useState(0);
  const [teamAccounts, setTeamAccounts] = useState(createDefaultTeamAccounts);
  const [selectedTeamKey, setSelectedTeamKey] = useState('');
  const [selectedAssetId, setSelectedAssetId] = useState(initialTradableAssets[0].id);
  const [tradeAmount, setTradeAmount] = useState('10000000');
  const [depositAmount, setDepositAmount] = useState('10000000');
  const [tradeLogs, setTradeLogs] = useState([]);
  const [roundLogs, setRoundLogs] = useState([]);
  const [salaryPaidRounds, setSalaryPaidRounds] = useState([]);
  const [reflection, setReflection] = useState({ good: '', improve: '', next: '' });
  // Week 3 G — 라운드별 한 줄 메모 (UTF-8 100바이트 제한, 한글 약 33자)
  const [roundNotes, setRoundNotes] = useState({});
  const [roundNoteDrafts, setRoundNoteDrafts] = useState({});
  const [roundNoteSaveStates, setRoundNoteSaveStates] = useState({});
  // Week 4 §3.6 — 체크포인트 라운드별 학습 질문 응답 ({ 4:{selected,open}, 8:{...}, 12:{...} })
  const [roundReflections, setRoundReflections] = useState({});
  const [submissions, setSubmissions] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const submissionLock = useRef(false);
  const closeSubmissionsLock = useRef(false);
  const automaticArchives = useRef(new Set());
  const teacherSnapshot = useRef(null);
  const manualRefresh = useRef(null);
  const [studentStates, setStudentStates] = useState([]);
  const [finalReportsDownloaded, setFinalReportsDownloaded] = useState(false);
  const [finalResultsOpen, setFinalResultsOpen] = useState(false);
  const [resetDialogOpen, setResetDialogOpen] = useState(false);
  const [resetPassword, setResetPassword] = useState('');
  const [resetError, setResetError] = useState('');
  const [remoteRoomId, setRemoteRoomId] = useState(null);
  const [unavailableRoomId, setUnavailableRoomId] = useState(null);
  const [syncStatus, setSyncStatus] = useState(supabaseConfigured ? '실시간 수업 연결 준비 중' : '로컬 연습 모드');
  const [studentConnectionMessage, setStudentConnectionMessage] = useState('');
  const [studentSaveStatus, setStudentSaveStatus] = useState(() => ({
    status: supabaseConfigured ? 'idle' : 'local',
    message: supabaseConfigured ? '계좌 저장 준비 중' : '이 기기에서만 연습 기록을 유지합니다.',
  }));
  const [toast, setToast] = useState(null);
  const [tradePending, setTradePending] = useState(false);
  const [roundClosing, setRoundClosing] = useState(false);
  const remoteRefreshVersion = useRef(0);
  const studentStateSaveTimer = useRef(null);
  const lastLearningWrite = useRef(null);
  const toastTimerRef = useRef(null);
  const shownToastIdsRef = useRef(new Set());
  const [teacherRoomCheck, setTeacherRoomCheck] = useState(null);
  const [teacherRoomRetry, setTeacherRoomRetry] = useState(0);
  const creatingRoom = useRef(false);
  const remotePhaseRef = useRef({ initialized: false, roomId: '', round: 1, phase: 'setup' });
  const tradeLockRef = useRef(false);
  const closeRoundLockRef = useRef(false);
  const startRoundLockRef = useRef(false);
  const studentAccountVersionRef = useRef(-1);
  const localAccountRef = useRef({});
  const localCloseRunRef = useRef(null);
  const pendingOrderRef = useRef(null);
  const tradeUnlockTimerRef = useRef(null);

  const dismissToast = useCallback(() => {
    window.clearTimeout(toastTimerRef.current);
    setToast(null);
  }, []);

  const showToast = useCallback(({ id = '', title, message = '', tone = 'info', duration = 3600 }) => {
    if (id && shownToastIdsRef.current.has(id)) return;
    if (id) shownToastIdsRef.current.add(id);
    window.clearTimeout(toastTimerRef.current);
    setToast({ id: id || `${Date.now()}-${title}`, title, message, tone });
    toastTimerRef.current = window.setTimeout(() => setToast(null), duration);
  }, []);

  useEffect(() => () => {
    window.clearTimeout(toastTimerRef.current);
    window.clearTimeout(tradeUnlockTimerRef.current);
  }, []);

  const selectedAsset = useMemo(
    () => assets.find((asset) => asset.id === selectedAssetId) ?? assets[0],
    [selectedAssetId, assets],
  );
  const currentRoundEvents = triggeredEventsByRound[round] ?? [];
  const publicCurrentRoundEvents = currentRoundEvents.filter((event) => event.published && !isCorporateRiskEvent(event));
  const publicCorporateRiskEvents = corporateRiskEnabled
    ? currentRoundEvents.filter((event) => event.published && isCorporateRiskEvent(event))
    : [];
  const expiresAt = roomCreatedAt + ROOM_TTL_MS;
  const gameFinished = phase === 'ended' || (round === totalRounds && phase === 'closed');
  const teamMode = roomMode === 'team';
  const activeTeam = cleanTeamTradeLock(teamAccounts.find((team) => team.key === selectedTeamKey) ?? teamAccounts[0]);
  const studentNameLabel = getStudentDisplayName(studentNumber, nickname.trim());
  const teamTradeAllowed = teamMode ? isTeamTradeLockActive(activeTeam, studentNameLabel) : true;

  // Expiry alone does not change the account version. Wake up the student
  // screen even when every poll since the claim returned "unchanged".
  const tradeExpiry = joined && teamMode ? activeTeam.tradeHolderExpiresAt : null;
  useEffect(() => {
    if (!tradeExpiry) return undefined;
    const timer = window.setTimeout(() => {
      setTeamAccounts((teams) => teams.map(cleanTeamTradeLock));
    }, Math.max(0, tradeExpiry - Date.now()) + 50);
    return () => window.clearTimeout(timer);
  }, [tradeExpiry]);

  const teamParticipantRows = teamMode ? getTeamParticipantRows(teamAccounts, assets, players, gameStarted, round, phase) : [];
  const displayedPlayers = teamMode ? teamParticipantRows : players;
  const { playerCount, roomFull } = getRoomCapacityState({
    basePlayerCount: joined ? players.filter((player) => String(player.studentNumber) !== String(studentNumber)).length : (studentEntryAllowed && !remoteRoomId ? previewPlayerCount : players.length),
    joined,
    maxPlayers: MAX_PLAYERS_PER_ROOM,
  });
  const effectiveCash = gameStarted ? (teamMode ? activeTeam.cash : cash) : 0;
  const effectiveDeposit = gameStarted ? (teamMode ? activeTeam.deposit : deposit) : 0;
  const effectiveDepositInterestEarned = teamMode ? activeTeam.depositInterestEarned : depositInterestEarned;
  const effectivePortfolio = gameStarted ? (teamMode ? activeTeam.portfolio : portfolio) : EMPTY_PORTFOLIO;
  const studentDisplayName = teamMode && joined ? `${activeTeam.name} · ${studentNameLabel}` : studentNameLabel;
  const reportNickname = studentNameLabel;
  const studentHoldingsValue = getPortfolioValue(effectivePortfolio, assets);
  const studentTotalAsset = effectiveCash + effectiveDeposit + studentHoldingsValue;
  const activeTeamMemberCount = teamMode ? players.filter((player) => player.teamKey === selectedTeamKey).length : 1;
  // 개인 모드는 학생 단말이 직접 추적하는 salaryPaidRounds로 원금을 계산해
  //   급여가 실제로 cash에 들어온 시점과 원금이 늘어나는 시점을 정확히 일치시킨다.
  // 팀 모드는 교사 측이 라운드 시작 핸들러에서 팀 cash와 phase를 동시에 업데이트하므로 기존 추정값을 사용.
  const investedPrincipal = (teamMode && activeTeam.contributedPrincipal) || getInvestedPrincipal({
    gameStarted,
    round,
    phase,
    memberCount: activeTeamMemberCount,
    salaryPaidRounds: teamMode ? null : salaryPaidRounds,
  });
  const submittedReport = submissions.find((submission) => reportsMatchParticipant(submission, { studentNumber, nickname: reportNickname }));
  const activeStudent = buildStudentSnapshot({
    id: teamMode ? activeTeam.key : 'active-student',
    name: joined ? studentDisplayName : `${nickname || '학생'} (대기)`,
    totalAsset: studentTotalAsset,
    holdings: getHoldingRows(effectivePortfolio, assets).map(({ asset, shares }) => `${asset.name} ${shares.toLocaleString('ko-KR')}주`),
    returnRate: getInvestmentReturnRate(studentTotalAsset, investedPrincipal),
    cashLikeAsset: effectiveCash + effectiveDeposit,
    cash: effectiveCash,
    deposit: effectiveDeposit,
    investmentAsset: studentHoldingsValue,
    investedPrincipal,
  });
  const finalResultRows = useMemo(() => buildFinalResultRows({
    roomMode,
    players,
    teamAccounts,
    studentStates,
    assets,
    gameStarted,
    round,
    priceIndex, roundResults, phase,
  }), [assets, gameStarted, players, priceIndex, roomMode, round, roundResults, phase, studentStates, teamAccounts]);
  const submittedCount = players.length
    ? players.filter((player) => submissions.some((submission) => submissionMatchesPlayer(submission, player))).length
    : submissions.length;
  const participantCount = players.length || submissions.length;
  const sealedSeat = Boolean(joined && gameFinished && submittedReport);
  const sealedSeatRef = useRef(false);
  useEffect(() => { sealedSeatRef.current = sealedSeat; }, [sealedSeat]);
  const finalRoundClosed = round === totalRounds && phase === 'closed';
  const allSubmissionsComplete = gameFinished && submittedCount === participantCount;
  const canEndGame = finalRoundClosed && allSubmissionsComplete && finalReportsDownloaded;

  useEffect(() => {
    if (!gameFinished || !remoteRoomId || !hostAuthenticated || guestTeacherRoute || joined) return undefined;
    let cancelled = false;
    let running = false;
    const stored = (key) => {
      if (automaticArchives.current.has(key)) return true;
      try { return window.localStorage.getItem(key) === '1'; } catch { return false; }
    };
    const remember = (key) => {
      automaticArchives.current.add(key);
      try { window.localStorage.setItem(key, '1'); } catch { /* This tab still deduplicates downloads. */ }
    };
    const download = async () => {
      if (running || cancelled) return;
      running = true;
      try {
        if (stored(archiveDownloadKey(remoteRoomId, allSubmissionsComplete))) {
          if (allSubmissionsComplete && !finalReportsDownloaded) {
            await updateRemoteRoom(remoteRoomId, { final_reports_downloaded: true });
            if (!cancelled) setFinalReportsDownloaded(true);
          }
          return;
        }
        const storedReport = allSubmissionsComplete && confirmedArchive(teacherSnapshot.current, remoteRoomId);
        const { bundle, submissions: confirmed } = storedReport || await fetchArchiveRecords(remoteRoomId);
        if (cancelled) return;
        const complete = bundle.players.every((player) => confirmed.some((report) => submissionMatchesPlayer(report, player)));
        if (stored(archiveDownloadKey(remoteRoomId, complete))) return;
        downloadRoomArchive(bundle, confirmed);
        remember(archiveDownloadKey(remoteRoomId, false));
        if (complete) {
          remember(archiveDownloadKey(remoteRoomId, true));
          await updateRemoteRoom(remoteRoomId, { final_reports_downloaded: true });
          if (!cancelled) setFinalReportsDownloaded(true);
        }
        if (!cancelled) showToast({ title: (complete ? '제출마감본' : '분기마감본') + ' CSV 다운로드를 요청했습니다.', message: '파일이 보이지 않으면 최종 제출 현황에서 다시 받으세요.', tone: 'success' });
      } catch (error) {
        if (!cancelled) setSyncStatus('종합 기록 자동 다운로드 확인 필요 · ' + error.message);
      } finally { running = false; }
    };
    download();
    const timer = window.setInterval(download, 30000);
    return () => { cancelled = true; window.clearInterval(timer); };
  }, [allSubmissionsComplete, finalReportsDownloaded, gameFinished, hostAuthenticated, joined, remoteRoomId, showToast]);

  const [marketVisibility, setMarketVisibility] = useState({ ranks: false, trades: true });
  const marketSnapshot = useMemo(() => {
    if (!hostAuthenticated || !roomReady || roomExpired || remoteRoomId) return null;
    const closed = ['closed', 'ended'].includes(phase);
    const publicAssets = assets.map((asset) => ({ id: asset.id, name: asset.name, type: asset.type, price: asset.price, reference: asset.openingReferencePrice ?? asset.history.at(-2) ?? asset.price, change: getChange(asset) }));
    const accounts = teamMode
      ? teamAccounts.filter((team) => players.some((player) => player.teamKey === team.key)).map((team) => team.tradeLogs)
      : studentStates.filter((student) => !joined || Number(student.studentNumber) !== Number(studentNumber)).map((student) => student.tradeLogs);
    if (!teamMode && joined) accounts.push(tradeLogs);
    const ranks = marketVisibility.ranks && gameStarted
      ? rankByReturn(finalResultRows.filter((row) => row.investedPrincipal > 0 && (teamMode || Number(row.studentNumber) > 0))
        .map((row) => !teamMode && joined && Number(row.studentNumber) === Number(studentNumber)
          ? { ...row, nominalReturnRate: getInvestmentReturnRate(studentTotalAsset, investedPrincipal) }
          : row))
        .map((row) => ({ label: teamMode ? row.name : row.studentNumber + '번', rate: row.nominalReturnRate, rank: row.rank }))
      : [];
    const news = (triggeredEventsByRound[round] ?? []).filter((event) => event.published).map((event) => ({
      title: closed && event.didApply === false ? event.failureTitle ?? event.title : event.title,
      detail: closed && event.didApply === false ? event.failureDetail ?? event.detail : event.detail,
      relatedStockIds: closed ? [] : publicAssets.filter(({ id, type }) => type === 'stock' && Number.isFinite(event.impact?.[id]) && event.impact[id] !== 0).map(({ id }) => id),
      stockFactors: closed && (event.didApply || event.outcomeType === 'reverse')
        ? publicAssets.filter(({ id, type }) => type === 'stock' && Number.isFinite(event.resolvedImpact?.[id]) && event.resolvedImpact[id] !== 0)
          .map(({ id }) => ({ id, direction: event.resolvedImpact[id] > 0 ? 'up' : 'down' }))
        : [],
      result: closed && typeof event.didApply === 'boolean' ? (event.didApply ? '실현' : '무산') : '',
    }));
    return {
      pin: roomPin, round, totalRounds, phase, closed, teamMode, baseRate, exchangeRate, priceIndex,
      lesson:economicSeed?.lesson, step:showStage(economicSeed,round),
      comparison:latestRoundSummary?.pricing?.comparison,
      ...forecastSummary(joined?[...studentStates.filter(s=>+s.studentNumber!==+studentNumber),{roundReflections}]:studentStates,round,closed),
      status: !gameStarted ? '입장 대기' : phase === 'ended' ? '수업 종료' : finalRoundClosed ? '보고서 제출' : isPaused ? '일시 정지' : phaseLabels[phase],
      local: true, participants: players.length, assets: publicAssets, ranks, news,
      showRanks: marketVisibility.ranks, showTrades: marketVisibility.trades,
      trades: marketVisibility.trades ? summarizeMarketTrades(accounts, round, publicAssets) : [],
    };
  }, [economicSeed, latestRoundSummary, roundReflections, hostAuthenticated, roomReady, roomExpired, phase, assets, teamMode, teamAccounts, players, studentStates, remoteRoomId, joined, studentNumber, tradeLogs, marketVisibility, gameStarted, finalResultRows, triggeredEventsByRound, round, roomPin, totalRounds, baseRate, exchangeRate, priceIndex, finalRoundClosed, isPaused, studentTotalAsset, investedPrincipal]);
  const openMarket = useMarketProjection(marketSnapshot);

  const applyRemoteRoomBundle = useCallback((bundle) => {
    if (!bundle?.room) return;
    const isPreview = Boolean(bundle.preview);
    if (isPreview && remotePhaseRef.current.initialized && remotePhaseRef.current.roomId === bundle.room.id) return;
    const remoteRound = bundle.room.current_round;
    const groupedEvents = groupEventsByRound(bundle.events);
    const remoteCurrentEvents = groupedEvents[remoteRound] ?? [];
    const resolvedCurrentEvents = remoteCurrentEvents.filter((event) => event.resolved);
    const createdAt = new Date(bundle.room.created_at).getTime();
    const isExpired = new Date(bundle.room.expires_at).getTime() <= Date.now() || bundle.room.phase === 'expired';
    const nextPhase = isExpired ? 'expired' : bundle.room.phase;
    const previousRemoteState = remotePhaseRef.current;
    if (!isPreview && previousRemoteState.initialized && previousRemoteState.roomId === bundle.room.id) {
      const transitionId = `${bundle.room.id}:${remoteRound}:${nextPhase}`;
      if (nextPhase === 'open' && (previousRemoteState.phase !== 'open' || previousRemoteState.round !== remoteRound)) {
        showToast({
          id: transitionId,
          title: `${remoteRound}라운드가 시작되었습니다.`,
          message: remoteCurrentEvents.some((event) => event.published) ? '공개된 뉴스를 확인하고 투자 판단을 시작하세요.' : '공개 뉴스 없이 거래를 시작했습니다. 시장 지표와 보유 자산을 확인하세요.',
          tone: 'info',
        });
      }
      if (nextPhase === 'closed' && previousRemoteState.phase === 'open') {
        const finalRound = Number(bundle.room.total_rounds ?? DEFAULT_TOTAL_ROUNDS) === Number(remoteRound);
        showToast({
          id: transitionId,
          title: `${remoteRound}라운드가 종료되었습니다.`,
          message: finalRound ? '최종 자기평가를 작성해주세요.' : '라운드 메모를 작성해주세요.',
          tone: 'success',
          duration: 5000,
        });
      }
    }
    if (!isPreview) {
      remotePhaseRef.current = { initialized: true, roomId: bundle.room.id, round: remoteRound, phase: nextPhase };
    }

    setPreviewPlayerCount(isPreview ? Number(bundle.room.player_count ?? 0) : 0);
    setRemoteRoomId(isPreview ? null : bundle.room.id);
    setRoomReady(true);
    setRoomPin(bundle.room.pin);
    setHostId((current) => current || bundle.room.host_id || '');
    setRoomCreatedAt(createdAt);
    setRoomExpired(isExpired);
    setRound(remoteRound);
    setTotalRounds(Number(bundle.room.total_rounds ?? DEFAULT_TOTAL_ROUNDS));
    setPhase(nextPhase);
    setRoomMode(bundle.room.mode ?? 'individual');
    setGameStarted(Boolean(bundle.room.game_started));
    setFinalReportsDownloaded(Boolean(bundle.room.final_reports_downloaded));
    setIsPaused(bundle.room.is_paused);
    setBaseRate(Number(bundle.room.base_rate));
    setPropertyIndex(Number(bundle.room.property_index ?? getInitialPropertyIndexFromAssets(bundle.assets)));
    setExchangeRate(Number(bundle.room.exchange_rate ?? INITIAL_EXCHANGE_RATE));
    setUnemploymentRate(Number(bundle.room.unemployment_rate ?? INITIAL_UNEMPLOYMENT_RATE));
    setPriceIndex(Number(bundle.room.price_index ?? INITIAL_PRICE_INDEX));
    setDemandPullCumulative(Number(bundle.room.demand_pull_cumulative ?? 0));
    setTriggerCooldowns(bundle.room.trigger_cooldowns ?? {});
    setPendingMacroAlerts(bundle.room.pending_macro_alerts ?? []);
    setActiveMacroAlerts(bundle.room.active_macro_alerts ?? []);
    const remoteEconomicSeed = bundle.room.economic_seed && Object.keys(bundle.room.economic_seed).length
      ? bundle.room.economic_seed
      : null;
    if (!isPreview) setVolatilityMode(remoteEconomicSeed?.volatilityMode ?? bundle.room.open_macro_context?.volatilityMode ?? 'standard');
    if (remoteEconomicSeed) {
      setEconomicSeed(remoteEconomicSeed);
      setCorporateRiskEnabled(Boolean(remoteEconomicSeed.corporateRiskEnabled));
    } else {
      setCorporateRiskEnabled(false);
    }
    setOpenMacroContext(bundle.room.open_macro_context && Object.keys(bundle.room.open_macro_context).length ? bundle.room.open_macro_context : null);
    if (bundle.assets.length) setAssets(bundle.assets);
    if (!isPreview) setTriggeredEventsByRound(groupedEvents);
    const remoteRoundResults = bundle.roundResults ?? [];
    const latestResult = [...remoteRoundResults].sort((a, b) => b.round - a.round)[0] ?? null;
    if (!isPreview) setRoundResults(remoteRoundResults);
    if (!isPreview) setPreviousAggregateReturn(Number(latestResult?.aggregateReturn ?? 0));
    if (!isPreview) setMacroTimeline(remoteRoundResults.map((result) => ({
      round: result.round,
      baseRate: result.macroMove?.nextBaseRate,
      propertyIndex: result.macroMove?.nextPropertyIndex,
      exchangeRate: result.macroMove?.nextExchangeRate,
      unemploymentRate: result.macroMove?.nextUnemploymentRate,
      priceIndex: result.priceIndex,
      aggregateReturn: result.aggregateReturn,
      demandPullDelta: result.demandPullDelta,
      hasMacroAlert: Boolean(result.macroAlerts?.length),
    })));
    if (!isPreview) setMacroAlertsByRound(Object.fromEntries(remoteRoundResults.filter((result) => result.macroAlerts?.length).map((result) => [result.round, result.macroAlerts])));
    if (!isPreview) setLatestRoundSummary(latestResult ? {
      ...latestResult,
      round: latestResult.round,
      events: latestResult.events,
      macroAlerts: latestResult.macroAlerts,
      macroMove: latestResult.macroMove,
      delistedAssets: latestResult.delistedAssets,
      priceIndex: latestResult.priceIndex,
      aggregateReturn: latestResult.aggregateReturn,
    } : (resolvedCurrentEvents.length ? { round: remoteRound, events: resolvedCurrentEvents, macroAlerts: [], delistedAssets: [] } : null));
    if (!isPreview) {
      setPlayers(bundle.players);
      if (bundle.teams?.length) setTeamAccounts(bundle.teams);
      setStudentStates(bundle.studentStates ?? []);
    }
    setSyncStatus(isPreview ? 'PIN 확인 완료 · 이름과 개인 비밀번호를 입력하세요.' : '실시간 수업 연결 중');
  }, [showToast]);

  useEffect(() => {
    if (!supabaseConfigured) return undefined;
    let active = true;

    if (guestTeacherRoute) {
      return subscribeAuthChanges((event) => {
        if (event === 'SIGNED_OUT') window.location.replace('/');
      });
    }

    const applySession = (session) => {
      if (!active) return;
      const teacherSession = isTeacherSession(session);
      setAuthSession(session);
      setHostAuthenticated(teacherSession);
      setTeacherUserId(teacherSession ? session.user.id : '');
      setHostId(teacherSession ? getTeacherDisplayName(session.user) : '');
      setAuthLoading(false);
      if (teacherSession && new URLSearchParams(window.location.search).has('classroom')) setView('host');
    };

    getCurrentAuthSession()
      .then(applySession)
      .catch((error) => {
        if (!active) return;
        setHostLoginError(`로그인 상태 확인 실패: ${error.message}`);
        setAuthLoading(false);
      });

    const unsubscribe = subscribeAuthChanges((event, session) => {
      applySession(session);
      if (event === 'PASSWORD_RECOVERY') {
        setAuthMode('update-password');
        setView('host-login');
        setAuthMessage('새 비밀번호를 입력해주세요.');
      } else if (event === 'SIGNED_IN' && isTeacherSession(session)) {
        setStudentEntryAllowed(false);
        setView('host');
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const restoringTeacherId = isTeacherSession(authSession) ? authSession.user.id : '';
  useEffect(() => {
    if (authLoading || !restoringTeacherId) return undefined;
    const controller = new AbortController();
    const deadline = window.setTimeout(() => controller.abort(), 12_000);
    let cancelled = false;

    const preferredRoom = new URLSearchParams(window.location.search).get('classroom');
    const checked = (error = '') => setTeacherRoomCheck({ teacherId: restoringTeacherId, attempt: teacherRoomRetry, error });
    fetchRemoteActiveRoomByOwnerId(restoringTeacherId, preferredRoom, { signal: controller.signal }).then(async (bundle) => {
      const remoteSubmissions = bundle ? await fetchRemoteSubmissions(bundle.room.id, controller.signal) : [];
      if (cancelled) return;
      if (bundle) {
        applyRemoteRoomBundle(bundle);
        teacherSnapshot.current = { bundle, submissions: remoteSubmissions };
        setSubmissions(remoteSubmissions);
        setSyncStatus('이 교사 계정의 기존 수업 방을 불러왔습니다.');
        if (preferredRoom) setView('host');
        checked();
      } else if (preferredRoom) {
        setView('host');
        checked('요청한 방을 이 교사 계정에서 찾을 수 없습니다. 방의 이용 시간과 로그인 계정을 확인해 주세요.');
      } else {
        setRoomReady(false);
        setRemoteRoomId(null);
        setRoomPin('');
        setSyncStatus('이 교사 계정에 유지 중인 방이 없습니다.');
        checked();
      }
    }).catch(() => {
      if (!cancelled) checked('수업 방을 불러오지 못했습니다. 인터넷 연결을 확인한 뒤 다시 시도해 주세요.');
    }).finally(() => window.clearTimeout(deadline));

    return () => {
      cancelled = true;
      window.clearTimeout(deadline);
      controller.abort();
    };
  }, [applyRemoteRoomBundle, authLoading, restoringTeacherId, teacherRoomRetry]);

  const waitingForTeacherRoom = Boolean(restoringTeacherId && (teacherRoomCheck?.teacherId !== restoringTeacherId
    || teacherRoomCheck?.attempt !== teacherRoomRetry));
  const teacherRoomError = !waitingForTeacherRoom && restoringTeacherId ? teacherRoomCheck?.error : '';

  const openGuestDashboard = useCallback(({ userId, bundle, submissions }) => {
    setHostAuthenticated(true);
    setTeacherUserId(userId);
    setHostId('게스트 교사');
    setAuthLoading(false);
    setStudentEntryAllowed(false);
    if (bundle) {
      applyRemoteRoomBundle(bundle);
      teacherSnapshot.current = { bundle, submissions };
      setSubmissions(submissions);
      setSyncStatus('게스트 수업 방에 연결했습니다.');
    } else {
      setRoomReady(false);
      setRemoteRoomId(null);
      setRoomPin('');
      setSyncStatus('새 수업 방을 만들어 주세요.');
    }
    setView('host');
  }, [applyRemoteRoomBundle]);

  const refreshRemoteRoom = useCallback(async (roomId = remoteRoomId, signal) => {
    if (!supabaseConfigured || !roomId || (signal && manualRefresh.current === roomId)) return;
    const version = ++remoteRefreshVersion.current;
    if (isSeatRoom(roomId)) {
      const snapshot = await readSeatRoom(roomId, signal, true);
      if (snapshot?.unchanged || signal?.aborted || version !== remoteRefreshVersion.current) return;
      setUnavailableRoomId(snapshot ? null : roomId);
      if (!snapshot) return;
      applyRemoteRoomBundle(snapshot);
      setSubmissions(snapshot.submissions);
      return;
    }
    // Background checks must not supersede the teacher's explicit stage change.
    if (!signal) manualRefresh.current = roomId;
    const outdated = () => signal?.aborted || version !== remoteRefreshVersion.current;
    try {
      const status = await fetchTeacherStatus(roomId, signal);
      if (outdated()) return;
      if (!status) {
        setUnavailableRoomId(roomId);
        return;
      }
      const { submitted, ...state } = status;
      const signature = JSON.stringify(state);
      const previous = teacherSnapshot.current;
      const sameRoom = previous?.bundle?.room.id === roomId;
      // Refresh presence periodically even when no account or answer changes.
      const reuse = signal && sameRoom && signature === previous.signature
        && Date.now() - previous.loadedAt < 35000;
      if (reuse && submitted === previous.submissions.length) return;
      const market = signal && sameRoom && state.events === previous.eventCount
        && state.room === previous.bundle.room.updated_at ? previous.bundle : null;
      const [bundle, remoteSubmissions] = await Promise.all([
        reuse ? previous.bundle : fetchRemoteRoomById(roomId, signal, market),
        submitted ? fetchRemoteSubmissions(roomId, signal, true) : [],
      ]);
      if (outdated()) return;
      setUnavailableRoomId(bundle ? null : roomId);
      if (!bundle) return;
      if (!reuse) applyRemoteRoomBundle(bundle);
      teacherSnapshot.current = {
        bundle, submissions: remoteSubmissions, signature, eventCount: state.events, loadedAt: reuse ? previous.loadedAt : Date.now(),
      };
      setSubmissions(remoteSubmissions);
    } finally {
      if (!signal && manualRefresh.current === roomId) manualRefresh.current = null;
    }
  }, [applyRemoteRoomBundle, remoteRoomId]);

  useEffect(() => {
    const checkExpiry = () => {
      if (Date.now() >= expiresAt) {
        setRoomExpired(true);
        setPhase('expired');
        setIsPaused(true);
      }
    };
    checkExpiry();
    const timer = window.setInterval(checkExpiry, 60_000);
    return () => window.clearInterval(timer);
  }, [expiresAt]);

  useEffect(() => {
    if (joined || !studentEntryAllowed || !supabaseConfigured || !/^[0-9]{6}$/.test(roomPin)) return undefined;
    let cancelled = false;

    fetchRemoteRoomPreviewByPin(roomPin)
      .then((bundle) => {
        if (cancelled) return;
        if (!bundle) {
          setStudentJoinError('해당 PIN의 수업 방을 찾을 수 없습니다. 교사에게 PIN을 확인하세요.');
          return;
        }
        applyRemoteRoomBundle(bundle);
      })
      .catch((error) => {
        if (!cancelled) setSyncStatus(`수업 연결 불러오기 실패: ${error.message}`);
      });

    return () => {
      cancelled = true;
    };
  }, [applyRemoteRoomBundle, joined, roomPin, studentEntryAllowed]);

  useEffect(() => {
    if (!supabaseConfigured || !remoteRoomId) return undefined;

    // A mobile tab may miss the socket handshake or sleep through a market update.
    let active = true;
    let pending = false;
    let queued = false;
    let timer = null;
    let lastUpdate = 0;
    let retryAt = 0;
    let request;
    const seatSession = isSeatRoom(remoteRoomId);
    function disconnected() {
      if (active && seatSession) setStudentConnectionMessage('수업 연결이 끊겼어요. 이 화면을 그대로 두세요. 연결이 돌아오면 자동으로 이어집니다.');
    }
    async function sync() {
      timer = null;
      if (!active || document.hidden || !navigator.onLine) return;
      if (pending) { queued = true; return; }
      pending = true;
      request = new AbortController();
      const deadline = window.setTimeout(() => request.abort(), 12_000);
      try {
        await refreshRemoteRoom(remoteRoomId, request.signal);
        lastUpdate = Date.now();
        if (active && seatSession) setStudentConnectionMessage('');
      } catch (error) {
        if (active && seatSession && error.code === '42501') {
          // A verified re-entry in a second tab rotated this tab's key.
          setJoined(false);
          setStudentSessionToken('');
          setRemoteRoomId(null);
          setStudentConnectionMessage('');
          setStudentJoinError('다른 화면에서 같은 좌석으로 입장했습니다. 이 화면을 쓰려면 다시 입장하세요.');
          return;
        }
        lastUpdate = 0;
        retryAt = Date.now() + 1300 + Math.random() * 1500;
        disconnected();
        if (active) setSyncStatus(`수업 연결을 다시 시도합니다. ${error.message}`);
      } finally {
        window.clearTimeout(deadline);
        pending = false;
        if (queued && active) { queued = false; schedule(); }
      }
    }
    function schedule() {
      if (!active || timer !== null) return;
      // Coalesce simultaneous hints and spread a class-wide update over time.
      const delay = seatSession ? 120 + Math.random() * 1080 : 0;
      timer = window.setTimeout(sync, Math.max(delay, Math.max(lastUpdate + 750, retryAt) - Date.now()));
    }
    const link = connectClassroom(remoteRoomId, seatTeam(remoteRoomId), seatSession ? schedule : null);
    const stagger = Math.random();
    const watchdog = window.setInterval(() => {
      if (pending) return;
      const interval = !seatSession ? 900
        : sealedSeatRef.current ? 35000 + stagger * 6000
        : link.ready() ? 14000 + stagger * 6000 : 3500 + stagger * 1500;
      if (Date.now() - lastUpdate >= interval) schedule();
    }, seatSession ? 900 : 300);
    window.addEventListener('offline', disconnected);
    window.addEventListener('online', schedule);
    document.addEventListener('visibilitychange', schedule);
    schedule();
    return () => {
      active = false;
      request?.abort();
      remoteRefreshVersion.current += 1;
      window.clearTimeout(timer);
      window.clearInterval(watchdog);
      window.removeEventListener('offline', disconnected);
      window.removeEventListener('online', schedule);
      document.removeEventListener('visibilitychange', schedule);
      link.close();
    };
  }, [refreshRemoteRoom, remoteRoomId]);

  useEffect(() => {
    if (supabaseConfigured || !joined) return;
    const timer = window.setTimeout(() => setPlayers((current) => current.map((player) =>
      Number(player.studentNumber) === Number(studentNumber) ? {
        ...player, cash: effectiveCash, deposit: effectiveDeposit, totalAsset: studentTotalAsset,
        returnRate: getInvestmentReturnRate(studentTotalAsset, investedPrincipal),
      } : player)), 0);
    return () => window.clearTimeout(timer);
  }, [effectiveCash, effectiveDeposit, investedPrincipal, joined, studentNumber, studentTotalAsset]);

  useEffect(() => {
    if (!supabaseConfigured || !remoteRoomId || !joined || !nickname.trim()) return;
    const remotePlayer = {
      name: nickname.trim(),
      studentNumber,
      authUserId: studentAuthUserId,
      passcodeHash: studentPasscodeHash,
      sessionToken: studentSessionToken,
      lastSeenAt: Date.now(),
      teamKey: teamMode ? selectedTeamKey : '',
      cash: effectiveCash,
      deposit: effectiveDeposit,
      totalAsset: studentTotalAsset,
      returnRate: getInvestmentReturnRate(studentTotalAsset, investedPrincipal),
    };
    upsertRemotePlayer(remoteRoomId, remotePlayer).catch((error) => setSyncStatus(`학생 정보 저장 실패: ${error.message}`));
  }, [effectiveCash, effectiveDeposit, investedPrincipal, joined, nickname, remoteRoomId, selectedTeamKey, studentAuthUserId, studentNumber, studentPasscodeHash, studentSessionToken, studentTotalAsset, teamMode]);

  useEffect(() => {
    if (!joined || !studentSessionToken || !nickname.trim()) return undefined;

    const updateHeartbeat = () => {
      const lastSeenAt = Date.now();
      setPlayers((current) =>
        current.map((player) =>
          Number(player.studentNumber) === Number(studentNumber)
            ? { ...player, sessionToken: studentSessionToken, lastSeenAt }
            : player,
        ),
      );

      if (supabaseConfigured && remoteRoomId) {
        upsertRemotePlayer(remoteRoomId, {
          name: nickname.trim(),
          studentNumber,
          authUserId: studentAuthUserId,
          passcodeHash: studentPasscodeHash,
          sessionToken: studentSessionToken,
          lastSeenAt,
          teamKey: teamMode ? selectedTeamKey : '',
          cash: effectiveCash,
          deposit: effectiveDeposit,
          totalAsset: studentTotalAsset,
          returnRate: getInvestmentReturnRate(studentTotalAsset, investedPrincipal),
        }).catch((error) => setSyncStatus(`접속 상태 저장 실패: ${error.message}`));
      }
    };

    updateHeartbeat();
    const timer = window.setInterval(updateHeartbeat, PLAYER_HEARTBEAT_MS);
    return () => window.clearInterval(timer);
  }, [effectiveCash, effectiveDeposit, investedPrincipal, joined, nickname, remoteRoomId, selectedTeamKey, studentAuthUserId, studentNumber, studentPasscodeHash, studentSessionToken, studentTotalAsset, teamMode]);

  useEffect(() => {
    if (!supabaseConfigured || !remoteRoomId || !joined || !studentSessionToken || !nickname.trim() || submittedReport || studentConnectionMessage) return undefined;
    // Quotes and team balances refresh often. Only changed learning data needs a write.
    const key = JSON.stringify([remoteRoomId, studentNumber, roundNotes, roundReflections, reflection]);
    if (lastLearningWrite.current === key) return undefined;
    const nextState = {
      studentNumber: Number(studentNumber),
      nickname: nickname.trim(),
      authUserId: studentAuthUserId,
      passcodeHash: studentPasscodeHash,
      teamKey: teamMode ? selectedTeamKey : '',
      cash: effectiveCash,
      deposit: effectiveDeposit,
      depositPrincipal: teamMode ? 0 : depositPrincipal,
      depositInterestEarned: effectiveDepositInterestEarned,
      portfolio: effectivePortfolio,
      lastDividendRound: teamMode ? activeTeam.lastDividendRound ?? 0 : lastDividendRound,
      tradeLogs: teamMode ? activeTeam.tradeLogs ?? [] : tradeLogs,
      roundLogs: teamMode ? activeTeam.roundLogs ?? [] : roundLogs,
      reflection,
      roundNotes, // Week 3 G — 라운드별 메모 영속화
      roundReflections, // Week 4 §3.6 — 체크포인트 학습 질문 응답 영속화
      salaryPaidRounds,
      initialCapitalGranted: teamMode ? gameStarted : initialCapitalGranted,
      updatedAt: Date.now(),
    };

    const cachedPendingState = {
      ...nextState,
      _roomRound: round,
      _roomPhase: phase,
      _pendingRemoteSave: true,
    };
    cacheStudentState(remoteRoomId || roomPin, studentNumber, cachedPendingState);

    window.clearTimeout(studentStateSaveTimer.current);
    studentStateSaveTimer.current = window.setTimeout(() => {
      lastLearningWrite.current = key;
      setStudentSaveStatus({ status: 'saving', message: '학습 기록을 서버에 저장하는 중입니다.' });
      upsertRemoteStudentState(remoteRoomId, nextState)
        .then((savedState) => {
          if (lastLearningWrite.current !== key) return;
          if (savedState) {
            rememberStudentState(savedState);
            cacheStudentState(remoteRoomId || roomPin, studentNumber, {
              ...savedState,
              _roomRound: round,
              _roomPhase: phase,
              _pendingRemoteSave: false,
            });
            const savedAt = new Date().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' });
            setStudentSaveStatus({ status: 'saved', message: `서버 저장 완료 · ${savedAt}` });
          }
        })
        .catch((error) => {
          if (lastLearningWrite.current !== key) return;
          lastLearningWrite.current = null;
          setSyncStatus(`학습 기록 저장 실패: ${error.message}`);
          setStudentSaveStatus({ status: 'error', message: '학습 기록 저장 실패 · 인터넷 연결을 확인한 뒤 다시 시도하세요.' });
          showToast({
            id: 'student-account-save-error',
            title: '학습 기록이 서버에 저장되지 않았습니다.',
            message: '화면을 닫지 말고 인터넷 연결을 확인해주세요.',
            tone: 'error',
            duration: 6000,
          });
        });
    }, 450);

    return () => window.clearTimeout(studentStateSaveTimer.current);
  }, [activeTeam.lastDividendRound, activeTeam.tradeLogs, activeTeam.roundLogs, depositPrincipal, effectiveCash, effectiveDeposit, effectiveDepositInterestEarned, effectivePortfolio, gameStarted, initialCapitalGranted, joined, lastDividendRound, nickname, phase, reflection, remoteRoomId, roomPin, round, roundLogs, roundNotes, roundReflections, salaryPaidRounds, selectedTeamKey, showToast, studentAuthUserId, studentNumber, studentPasscodeHash, studentSessionToken, studentConnectionMessage, submittedReport, teamMode, tradeLogs]);

  useEffect(() => {
    if (!joined || !studentNumber) return;
    cacheRoundNoteDrafts(remoteRoomId || roomPin, studentNumber, roundNoteDrafts);
  }, [joined, remoteRoomId, roomPin, roundNoteDrafts, studentNumber]);

  useEffect(() => {
    if (!supabaseConfigured || !joined || teamMode) return;
    const state = studentStates.find((item) => Number(item.studentNumber) === Number(studentNumber));
    if (!state || state.accountVersion <= studentAccountVersionRef.current) return;
    const timer = window.setTimeout(() => {
      studentAccountVersionRef.current = state.accountVersion;
      localAccountRef.current = state;
      setCash(state.cash); setDeposit(state.deposit); setPortfolio(state.portfolio);
      setDepositPrincipal(state.depositPrincipal); setDepositInterestEarned(state.depositInterestEarned);
      setLastDividendRound(state.lastDividendRound); setSalaryPaidRounds(state.salaryPaidRounds);
      setInitialCapitalGranted(state.initialCapitalGranted);
      setTradeLogs(state.tradeLogs); setRoundLogs(state.roundLogs);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [joined, studentNumber, studentStates, teamMode]);

  useEffect(() => {
    // Week 3 H — 생활소득 신뢰성 패치
    if (supabaseConfigured || !gameStarted || !joined || teamMode || phase !== 'open') return;
    if (salaryPaidRounds.includes(round)) return;
    const timer = window.setTimeout(() => {
      setSalaryPaidRounds((current) => (current.includes(round) ? current : [...current, round]));
      setCash((current) => current + ROUND_SALARY);
      setTradeLogs((current) => {
        if (current.some((log) => log.round === round && log.type === '월급')) return current;
        return [
          { ...buildTradeLog({
            round,
            type: '월급',
            detail: `${round}라운드 생활 소득 +${formatWon(ROUND_SALARY)}`,
            sequence: current.length,
            now: Date.now(),
          }), contribution: ROUND_SALARY, priceIndex },
          ...current,
        ];
      });
    }, 0);
    return () => window.clearTimeout(timer);
  }, [gameStarted, joined, phase, round, salaryPaidRounds, teamMode, priceIndex]);

  useEffect(() => {
    if (supabaseConfigured || !gameStarted || !joined || teamMode || initialCapitalGranted) return;
    const timer = window.setTimeout(() => {
      setCash((current) => current + INITIAL_CASH);
      setInitialCapitalGranted(true);
      setTradeLogs((current) => {
        if (current.some((log) => log.type === '초기 자본')) return current;
        return [
          { ...buildTradeLog({
            round,
            type: '초기 자본',
            detail: `게임 시작 초기 자본 +${formatWon(INITIAL_CASH)}`,
            sequence: current.length,
            now: Date.now(),
          }), contribution: INITIAL_CASH, priceIndex },
          ...current,
        ];
      });
    }, 0);
    return () => window.clearTimeout(timer);
  }, [gameStarted, initialCapitalGranted, joined, round, teamMode, priceIndex]);

  function pushNews(title, detail, targetRound = round) {
    setNewsFeed((current) => [{ id: `${Date.now()}-${title}`, round: targetRound, title, detail }, ...current].slice(0, 6));
  }

  async function handleHostLogin(event) {
    event.preventDefault();
    const email = hostLogin.email.trim().toLowerCase();
    const password = hostLogin.password;
    const validPassword = password.length >= 8 && /[A-Za-z]/.test(password) && /\d/.test(password);
    const easterEggLogin = authMode === 'signin' && isEasterEggTeacherId(email);
    setHostLoginError('');
    setAuthMessage('');

    if (authMode !== 'update-password' && !easterEggLogin && !/^\S+@\S+\.\S+$/.test(email)) {
      setHostLoginError(authMode === 'signin'
        ? '교사 아이디 또는 이메일 주소를 정확히 입력하세요.'
        : '학교 또는 개인 이메일 주소를 정확히 입력하세요.');
      return;
    }
    if (authMode === 'signup' && hostLogin.displayName.trim().length < 2) {
      setHostLoginError('교사 이름은 2글자 이상 입력하세요.');
      return;
    }
    if ((authMode === 'signup' || authMode === 'update-password') && !validPassword) {
      setHostLoginError('비밀번호는 영문과 숫자를 포함해 8자리 이상으로 입력하세요.');
      return;
    }
    if (authMode === 'signin' && !password) {
      setHostLoginError('비밀번호를 입력하세요.');
      return;
    }
    if ((authMode === 'signup' || authMode === 'update-password') && password !== hostLogin.confirmPassword) {
      setHostLoginError('비밀번호 확인이 일치하지 않습니다.');
      return;
    }

    setAuthPending(true);
    try {
      if (authMode === 'signup') {
        const data = await signUpTeacher({ email, password, displayName: hostLogin.displayName });
        setHostLogin((current) => ({ ...current, password: '', confirmPassword: '' }));
        if (data.session) {
          setTeacherRoomRetry((attempt) => attempt + 1);
          setStudentEntryAllowed(false);
          setView('host');
        } else {
          setAuthMode('signin');
          setAuthMessage('확인 메일을 보냈습니다. 이메일의 가입 확인 링크를 누른 뒤 로그인하세요.');
        }
      } else if (authMode === 'forgot') {
        await requestTeacherPasswordReset(email);
        setAuthMessage('비밀번호 재설정 메일을 보냈습니다. 받은 편지함을 확인하세요.');
      } else if (authMode === 'update-password') {
        await updateTeacherPassword(password);
        setHostLogin((current) => ({ ...current, password: '', confirmPassword: '' }));
        setAuthMode('signin');
        setAuthMessage('새 비밀번호가 저장되었습니다.');
        setStudentEntryAllowed(false);
        setView('host');
      } else {
        const data = await signInTeacher({ email, password });
        setTeacherRoomRetry((attempt) => attempt + 1);
        setHostLogin((current) => ({ ...current, password: '', confirmPassword: '' }));
        setHostId(getTeacherDisplayName(data.user));
        setStudentEntryAllowed(false);
        setView('host');
      }
    } catch (error) {
      const normalizedMessage = error.message === 'Invalid login credentials'
        ? '아이디·이메일 또는 비밀번호가 맞지 않습니다.'
        : error.message === 'User already registered'
          ? '이미 가입된 이메일입니다. 로그인하거나 비밀번호를 재설정하세요.'
          : error.message;
      setHostLoginError(normalizedMessage);
    } finally {
      setAuthPending(false);
    }
  }

  function handleLocalTeacherPractice() {
    setHostAuthenticated(true);
    setTeacherUserId('local-teacher');
    setHostId('로컬 교사');
    setStudentEntryAllowed(false);
    setHostLoginError('');
    setAuthMessage('');
    setView('host');
    setRoomReady(false);
    setRemoteRoomId(null);
    setRoomPin('');
    setSyncStatus('로컬 연습 모드 · 새 수업 방을 만들어 주세요.');
  }

  async function handleTeacherSignOut() {
    if (guestTeacherRoute && roomReady && !roomExpired && !window.confirm('로그아웃한 뒤 이 방을 다시 관리하려면 교사 이어하기 코드가 필요합니다. 로그아웃할까요?')) return;
    try {
      await signOutCurrentSession();
    } catch (error) {
      showToast({ title: '로그아웃 처리에 실패했습니다.', message: error.message, tone: 'error' });
      return;
    }
    setTeacherRoomRetry((attempt) => attempt + 1);
    setAuthSession(null);
    setHostAuthenticated(false);
    setTeacherUserId('');
    setHostId('');
    setRoomReady(false);
    setRemoteRoomId(null);
    setRoomPin('');
    setView('entry');
  }

  function addTradeLog(type, detail) {
    const now = Date.now();
    const actor = { actorStudentNumber: Number(studentNumber), actorName: nickname.trim(), timestamp: new Date(now).toISOString() };
    if (teamMode && !remoteRoomId) {
      setTeamAccounts((current) => current.map((team) => team.key === selectedTeamKey ? {
        ...team,
        tradeLogs: [{ ...buildTradeLog({ round, type, detail, sequence: (team.tradeLogs ?? []).length, now }), ...actor }, ...(team.tradeLogs ?? [])],
      } : team));
      return;
    }
    setTradeLogs((current) => [{ ...buildTradeLog({ round, type, detail, sequence: current.length, now }), ...actor }, ...current]);
  }

  function rememberStudentState(nextState) {
    if (!nextState?.studentNumber) return;
    setStudentStates((current) => [
      ...current.filter((state) => Number(state.studentNumber) !== Number(nextState.studentNumber)),
      nextState,
    ].sort((a, b) => Number(a.studentNumber ?? 99) - Number(b.studentNumber ?? 99)));
  }

  function restoreStudentFinances(savedState) {
    localAccountRef.current = savedState;
    studentAccountVersionRef.current = savedState.accountVersion ?? -1;
    setCash(savedState.cash ?? 0); setDeposit(savedState.deposit ?? 0);
    setDepositPrincipal(savedState.depositPrincipal ?? 0);
    setDepositInterestEarned(lifetimeDepositInterest(savedState.depositInterestEarned, savedState.tradeLogs));
    setPortfolio(savedState.portfolio ?? {});
    setLastDividendRound(Number(savedState.lastDividendRound ?? 0));
    setTradeLogs(savedState.tradeLogs ?? []); setRoundLogs(savedState.roundLogs ?? []);
    setSalaryPaidRounds(savedState.salaryPaidRounds ?? []);
    setInitialCapitalGranted(Boolean(savedState.initialCapitalGranted));
    rememberStudentState(savedState);
  }

  function restoreStudentState(savedState) {
    if (!savedState) return false;
    restoreStudentFinances(savedState);
    setReflection({ good: '', improve: '', next: '', ...(savedState.reflection ?? {}) });
    setRoundNotes(savedState.roundNotes ?? {}); setRoundReflections(savedState.roundReflections ?? {});
    if (teamMode && savedState.teamKey) setSelectedTeamKey(savedState.teamKey);
    return true;
  }

  function syncTeamAccount(nextTeam) {
    if (!remoteRoomId) return;
    upsertRemoteTeamAccount(remoteRoomId, nextTeam).catch((error) => setSyncStatus(`모둠 계좌 저장 실패: ${error.message}`));
  }

  function updateActiveTeamAccount(updater, { sync = true } = {}) {
    setTeamAccounts((current) =>
      current.map((team) => {
        if (team.key !== selectedTeamKey) return cleanTeamTradeLock(team);
        const nextTeam = updater(cleanTeamTradeLock(team));
        if (sync) window.setTimeout(() => syncTeamAccount(nextTeam), 0);
        return nextTeam;
      }),
    );
  }

  function releaseTeamTradeLock(team) {
    return teamMode ? { ...team, tradeHolder: null, tradeHolderExpiresAt: null } : team;
  }

  function canUseTeamAccount() {
    return !teamMode || (activeTeam && !activeTeam.bankrupt && teamTradeAllowed);
  }

  async function handleClaimTeamTrade() {
    if (await processRemoteOrder('claim')) return;
    if (!teamMode || isPaused || phase === 'closing' || !gameStarted || gameFinished || !joined || !nickname.trim() || activeTeam.bankrupt) return;
    updateActiveTeamAccount((team) => ({
      ...team,
      tradeHolder: studentNameLabel,
      tradeHolderExpiresAt: Date.now() + TEAM_TRADE_LOCK_MS,
    }));
  }

  async function handleReleaseTeamTrade() {
    if (await processRemoteOrder('release')) return;
    if (!teamMode || !teamTradeAllowed) return;
    updateActiveTeamAccount((team) => ({ ...team, tradeHolder: null, tradeHolderExpiresAt: null }));
  }

  async function handleRoomModeChange(nextMode) {
    if (roomExpired || phase !== 'setup' || gameStarted || players.length || roomMode === nextMode) return;
    try {
      if (remoteRoomId) {
        await updateRemoteRoom(remoteRoomId, { mode: nextMode }, { game_started: false, phase: 'setup' });
        await refreshRemoteRoom();
      } else {
        setRoomMode(nextMode);
        if (nextMode === 'team' && !teamAccounts.length) setTeamAccounts(createDefaultTeamAccounts());
      }
    } catch (error) {
      showToast({ title: '투자 방식을 변경할 수 없습니다.', message: error.message, tone: 'error' });
      if (remoteRoomId) await refreshRemoteRoom().catch(() => {});
    }
  }

  async function changeLesson(patch) {
    const setting = 'lesson' in patch;
    if (roomExpired || lessonPending || (setting ? gameStarted || phase!=='setup' : phase!=='closed')) return;
    setLessonPending(true);
    try {
      const next = {...(economicSeed || createEconomicSeed()), ...patch};
      const values = {economic_seed:next};
      if(setting && patch.lesson)values.total_rounds=4;
      if(remoteRoomId)await updateRemoteRoom(remoteRoomId,values,{game_started:gameStarted,current_round:round,phase});
      setEconomicSeed(next);
      if(values.total_rounds)setTotalRounds(values.total_rounds);
    }catch(error){showToast({title:'수업 설정을 확인하세요.',message:error.message,tone:'error'});}
    finally{setLessonPending(false);}
  }

  async function handleForecast(forecast) {
    if(isPaused || phase!=='open')throw new Error('거래 중에만 기록할 수 있어요.');
    const answer={...(roundReflections[round] || {}),forecast};
    const answers={...roundReflections,[round]:answer};
    if(remoteRoomId){
      window.clearTimeout(studentStateSaveTimer.current);
      const saved=await upsertRemoteStudentState(remoteRoomId,{studentNumber,roundNotes,roundReflections:answers,reflection});
      if(saved?.roundReflections?.[round]?.forecast?.direction!==forecast.direction)throw new Error('기록을 확인하지 못했습니다.');
      lastLearningWrite.current = JSON.stringify([remoteRoomId, studentNumber, roundNotes, answers, reflection]);
      rememberStudentState(saved);
    } else {
      rememberStudentState({ ...captureLocalAccount(), roundReflections: answers });
    }
    setRoundReflections(answers);
  }

  async function handleTotalRoundsChange(nextTotalRounds) {
    if (roomExpired || phase !== 'setup' || gameStarted || !ROUND_OPTIONS.includes(nextTotalRounds)) return;
    try {
      if (remoteRoomId) await updateRemoteRoom(remoteRoomId, { total_rounds: nextTotalRounds }, { game_started: false, phase: 'setup' });
      setTotalRounds(nextTotalRounds);
    } catch (error) { setSyncStatus(`라운드 설정 저장 실패: ${error.message}`); }
  }

  async function saveMarketOption(key, value) {
    if (roomExpired || phase !== 'setup' || gameStarted) return;
    try {
      if (remoteRoomId) await setRemoteMarketOption(remoteRoomId, key, value);
      setEconomicSeed((current) => ({ ...(current ?? {}), [key]: value }));
      if (key === 'volatilityMode') setVolatilityMode(value);
      else setCorporateRiskEnabled(value);
    } catch (error) { setSyncStatus(`시장 설정 저장 실패: ${error.message}`); }
  }

  function handleReflectionChange(key, value) {
    setReflection((current) => ({ ...current, [key]: value }));
  }

  // Week 3 G — 입력 중에는 로컬 초안으로 유지하고 저장 버튼에서 서버에 확정한다.
  function handleRoundNoteDraftChange(roundNumber, value) {
    const clamped = clampToByteLength(value, 100);
    setRoundNoteDrafts((current) => ({ ...current, [roundNumber]: clamped }));
    setRoundNoteSaveStates((current) => ({ ...current, [roundNumber]: { status: 'editing', message: '저장 전' } }));
  }

  async function handleRoundNoteSave(roundNumber) {
    if (!joined || phase !== 'closed' || submittedReport || submitting || Number(roundNumber) !== Number(round)) return;
    const note = clampToByteLength(roundNoteDrafts[roundNumber] ?? roundNotes[roundNumber] ?? '', 100);
    const nextRoundNotes = { ...roundNotes, [roundNumber]: note };
    setRoundNoteSaveStates((current) => ({ ...current, [roundNumber]: { status: 'saving', message: '저장 중' } }));

    const nextState = {
      studentNumber: Number(studentNumber),
      nickname: nickname.trim(),
      authUserId: studentAuthUserId,
      passcodeHash: studentPasscodeHash,
      teamKey: teamMode ? selectedTeamKey : '',
      cash: effectiveCash,
      deposit: effectiveDeposit,
      depositPrincipal: teamMode ? 0 : depositPrincipal,
      depositInterestEarned: effectiveDepositInterestEarned,
      portfolio: effectivePortfolio,
      lastDividendRound: teamMode ? activeTeam.lastDividendRound ?? 0 : lastDividendRound,
      tradeLogs,
      roundLogs,
      reflection,
      roundNotes: nextRoundNotes,
      roundReflections,
      salaryPaidRounds,
      initialCapitalGranted: teamMode ? gameStarted : initialCapitalGranted,
      updatedAt: Date.now(),
    };

    try {
      if (supabaseConfigured && remoteRoomId) {
        const savedState = await upsertRemoteStudentState(remoteRoomId, nextState);
        if (savedState) rememberStudentState(savedState);
      }
      setRoundNotes(nextRoundNotes);
      setRoundNoteDrafts((current) => {
        if (current[roundNumber] !== note) return current;
        const next = { ...current };
        delete next[roundNumber];
        return next;
      });
      const savedAt = new Date().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' });
      setRoundNoteSaveStates((current) => ({ ...current, [roundNumber]: { status: 'saved', message: `${savedAt} 저장됨` } }));
      showToast({ title: `${roundNumber}라운드 메모가 저장되었습니다.`, tone: 'success' });
    } catch (error) {
      setRoundNoteSaveStates((current) => ({ ...current, [roundNumber]: { status: 'error', message: '저장 실패 · 다시 시도' } }));
      showToast({ title: '메모 저장에 실패했습니다.', message: error.message, tone: 'error', duration: 5000 });
    }
  }

  // Week 4 §3.6 — 체크포인트 학습 질문 응답 변경
  function handleRoundReflectionChange(roundNumber, payload) {
    setRoundReflections((current) => ({ ...current, [roundNumber]: { ...(current[roundNumber] || {}), ...payload } }));
  }

  async function handleStudentJoin() {
    const trimmedName = nickname.trim();
    const parsedNumber = Number(studentNumber);
    const normalizedPasscode = studentPasscode.trim();
    if (!/^[0-9]{6}$/.test(roomPin)) {
      setStudentJoinError('교사가 알려준 방 PIN 숫자 6자리를 입력하세요.');
      return;
    }
    if (!Number.isInteger(parsedNumber) || parsedNumber < 1 || parsedNumber > MAX_PLAYERS_PER_ROOM) {
      setStudentJoinError(`학번은 1부터 ${MAX_PLAYERS_PER_ROOM} 사이의 숫자로 입력하세요.`);
      return;
    }
    if (!trimmedName) {
      setStudentJoinError('이름을 입력하세요.');
      return;
    }
    if (!/^[0-9]{6}$/.test(normalizedPasscode)) {
      setStudentJoinError('개인 비밀번호는 숫자 6자리로 입력하세요.');
      return;
    }

    if (joinController.current) return;
    const controller = new AbortController();
    joinController.current = controller;
    const { signal } = controller;
    try {
      setJoining(true);
      setStudentJoinError('');
      let joinRoomId = remoteRoomId;
      let joinPlayers = players;
      let joinRoomMode = teamMode;
      let joinGameStarted = gameStarted;
      let joinRound = round;
      let joinPhase = phase;

      if (supabaseConfigured) {
        const latestBundle = await fetchRemoteRoomPreviewByPin(roomPin);
        if (!latestBundle?.room) {
          setStudentJoinError('해당 PIN의 수업 방을 찾을 수 없습니다. 교사에게 PIN을 확인하세요.');
          return;
        }
        signal.throwIfAborted();
        joinRoomId = latestBundle.room.id;
        joinPlayers = latestBundle.players ?? [];
        joinRoomMode = (latestBundle.room.mode ?? 'individual') === 'team';
        if (joinRoomMode && (!teamMode || !selectedTeamKey)) {
          applyRemoteRoomBundle(latestBundle);
          setStudentJoinError('모둠을 선택한 뒤 입장해 주세요.');
          return;
        }
        joinGameStarted = Boolean(latestBundle.room.game_started);
        joinRound = Number(latestBundle.room.current_round ?? round);
        joinPhase = latestBundle.room.phase ?? phase;
      }

      const passcodeHash = supabaseConfigured ? '' : hashStudentPasscode(roomPin, parsedNumber, normalizedPasscode);
      const storedSessionToken = getStoredStudentSessionToken(roomPin, parsedNumber);
      const nextSessionToken = storedSessionToken || createStudentSessionToken();
      const existingPlayer = joinPlayers.find((player) => Number(player.studentNumber) === parsedNumber);
      if (!supabaseConfigured && existingPlayer && existingPlayer.passcodeHash !== passcodeHash) {
        setStudentJoinError('이미 사용 중인 학번입니다. 이름과 개인 비밀번호를 확인하세요.');
        return;
      }
      if (!supabaseConfigured && existingPlayer && hasActiveDifferentSession(existingPlayer, nextSessionToken)) {
        setStudentJoinError('해당 학번은 다른 기기에서 접속 중입니다. 기존 화면을 닫고 잠시 후 다시 시도하세요.');
        return;
      }
      if (!supabaseConfigured && !existingPlayer && joinPlayers.length >= MAX_PLAYERS_PER_ROOM) {
        setStudentJoinError('정원이 찼습니다.');
        return;
      }

      const resolvedName = existingPlayer?.name || trimmedName;
      const resolvedTeamKey = joinRoomMode ? (existingPlayer?.teamKey || selectedTeamKey) : '';
      const nextPlayer = {
        id: existingPlayer?.id ?? `local-${parsedNumber}`,
        name: resolvedName,
        studentNumber: parsedNumber,
        authUserId: '',
        passcodeHash,
        sessionToken: nextSessionToken,
        lastSeenAt: Date.now(),
        teamKey: resolvedTeamKey,
        cash: joinGameStarted && !joinRoomMode ? INITIAL_CASH : effectiveCash,
        deposit: joinGameStarted ? effectiveDeposit : 0,
        totalAsset: joinGameStarted && !joinRoomMode ? INITIAL_CASH : studentTotalAsset,
        returnRate: 0,
        holdings: [],
      };

      if (joinRoomId) storeStudentSessionToken(roomPin, parsedNumber, nextSessionToken);
      const savedPlayer = joinRoomId
        ? await waitForStudentSession(() => registerRemotePlayer(roomPin, nextPlayer, normalizedPasscode, signal), signal, setJoinWait)
        : null;
      const playerToStore = savedPlayer ?? nextPlayer;
      const resolvedSessionToken = playerToStore.sessionToken || nextSessionToken;
      let remoteSavedState;
      if (joinRoomId && savedPlayer) {
        const fullBundle = await fetchRemoteRoomById(joinRoomId, signal);
        signal.throwIfAborted();
        if (!fullBundle) throw new Error('수업 방을 불러오지 못했습니다. 같은 번호로 다시 입장하세요.');
        applyRemoteRoomBundle(fullBundle);
        setSubmissions(fullBundle.submissions);
        playerToStore.teamIndex = fullBundle.players[0]?.teamIndex;
        remoteSavedState = fullBundle.studentStates.find(state => Number(state.studentNumber) === parsedNumber);
        if (!remoteSavedState) throw new Error('계좌를 불러오지 못했어요. 같은 번호로 다시 입장하세요.');
      }
      if (!joinRoomId) remoteSavedState = studentStates.find((state) => Number(state.studentNumber) === parsedNumber);
      const cachedState = loadCachedStudentState(joinRoomId || roomPin, parsedNumber);
      const validCachedState = cachedState && (!cachedState.passcodeHash || cachedState.passcodeHash === passcodeHash)
        ? cachedState
        : null;
      const canRestorePendingCache = Boolean(
        !supabaseConfigured && validCachedState?._pendingRemoteSave
          && Number(validCachedState._roomRound) === joinRound
          && joinPhase === 'open',
      );
      const savedState = canRestorePendingCache
        ? validCachedState
        : remoteSavedState ?? (!supabaseConfigured ? validCachedState : null);
      setPlayers((current) => [
        ...current.filter((player) => Number(player.studentNumber) !== parsedNumber),
        playerToStore,
      ].sort((a, b) => Number(a.studentNumber ?? 99) - Number(b.studentNumber ?? 99)));
      setStudentPasscodeHash(passcodeHash);
      setStudentAuthUserId(playerToStore.authUserId || '');
      setStudentSessionToken(resolvedSessionToken);
      storeStudentSessionToken(roomPin, parsedNumber, resolvedSessionToken);
      setStudentNumber(String(parsedNumber));
      setNickname(playerToStore.name ?? resolvedName);
      const restored = savedState ? restoreStudentState({ ...savedState, passcodeHash }) : false;
      setRoundNoteDrafts(loadRoundNoteDrafts(joinRoomId || roomPin, parsedNumber));
      setRoundNoteSaveStates({});
      if (joinRoomMode && playerToStore.teamKey) setSelectedTeamKey(playerToStore.teamKey);
      if (!restored && joinGameStarted && !joinRoomMode) {
        const funded = fundAccount({ cash: 0, tradeLogs: [] }, joinRound, priceIndex);
        setCash(funded.cash);
        setTradeLogs(funded.tradeLogs);
        setInitialCapitalGranted(true);
      }
      setStudentJoinError('');
      lastLearningWrite.current = remoteSavedState && joinRoomId
        ? JSON.stringify([joinRoomId, String(parsedNumber), remoteSavedState.roundNotes ?? {}, remoteSavedState.roundReflections ?? {},
          {good:'',improve:'',next:'',...(remoteSavedState.reflection ?? {})}]) : null;
      if (joinRoomId) {
        setStudentConnectionMessage('');
        setStudentSaveStatus({status:'saved', message:'내 좌석에 연결됐어요. 거래와 학습 기록은 서버에 저장됩니다.'});
      }
      setStudentPasscode('');
      setJoined(true);
    } catch (error) {
      if (!signal.aborted) setStudentJoinError(error.message || '입장 확인에 실패했습니다. 같은 번호로 다시 시도하세요.');
    } finally {
      joinController.current = null;
      setJoinWait(null);
      setJoining(false);
    }
  }

  async function handleGameStart() {
    if (roomExpired || gameStarted || phase !== 'setup' || startRoundLockRef.current) return;
    startRoundLockRef.current = true;
    try {
      if (remoteRoomId) {
        await startRemoteClassGame(remoteRoomId); await refreshRemoteRoom();
      } else {
        setGameStarted(true); setFinalReportsDownloaded(false); setFinalResultsOpen(false);
        setPriceIndex(INITIAL_PRICE_INDEX); setPreviousAggregateReturn(0); setDemandPullCumulative(0); setMacroTimeline([]);
        setTeamAccounts((current) => current.map((team) => fundAccount(team)));
        if (joined && !teamMode) restoreStudentState(fundAccount(captureLocalAccount()));
      }
      pushNews('게임 시작', '개인 또는 모둠 계좌에 초기 자본 1억 원이 지급되었습니다.');
    } catch (error) {
      setSyncStatus(`게임 시작 실패: ${error.message}`);
      showToast({ title: '게임 시작에 실패했습니다.', message: error.message, tone: 'error' });
    } finally { startRoundLockRef.current = false; }
  }

  async function handleCancelIssue(issueId) {
    if (phase !== 'setup') return;
    const targetIssue = currentRoundEvents.find((event) => event.id === issueId);
    setTriggeredEventsByRound((current) => ({
      ...current,
      [round]: (current[round] ?? []).filter((event) => event.id !== issueId),
    }));
    if (remoteRoomId && targetIssue) {
      try {
        await deleteRemoteIssue(remoteRoomId, targetIssue);
      } catch (error) {
        setSyncStatus(`이슈 취소 실패: ${error.message}`);
      }
    }
  }

  async function handleClearIssues() {
    if (phase !== 'setup' || !currentRoundEvents.length) return;
    const removableIssues = currentRoundEvents.filter((event) => !isCorporateRiskEvent(event) && !event.published && !event.resolved);
    if (!removableIssues.length) return;
    setTriggeredEventsByRound((current) => ({
      ...current,
      [round]: (current[round] ?? []).filter((event) => isCorporateRiskEvent(event) || event.published || event.resolved),
    }));
    if (remoteRoomId) {
      try {
        await Promise.all(removableIssues.map((event) => deleteRemoteIssue(remoteRoomId, event)));
      } catch (error) {
        setSyncStatus(`이슈 초기화 실패: ${error.message}`);
      }
    }
  }

  async function handleClearCorporateRisks() {
    if (phase !== 'setup' || !currentRoundEvents.length) return;
    const removableRisks = currentRoundEvents.filter((event) => isCorporateRiskEvent(event) && !event.published && !event.resolved);
    if (!removableRisks.length) return;
    setTriggeredEventsByRound((current) => ({
      ...current,
      [round]: (current[round] ?? []).filter((event) => !isCorporateRiskEvent(event) || event.published || event.resolved),
    }));
    if (remoteRoomId) {
      try {
        await Promise.all(removableRisks.map((event) => deleteRemoteIssue(remoteRoomId, event)));
      } catch (error) {
        setSyncStatus(`기업 리스크 초기화 실패: ${error.message}`);
      }
    }
  }

  async function applyFreshRoom({ nextPin, resetCurrentRoom = false, statusMessage = '새 수업 방 저장 중' }) {
    if (creatingRoom.current) return;
    const now = Date.now();
    const selectedTotalRounds = totalRounds;
    const selectedRoomMode = roomMode;
    const selectedCorporateRiskEnabled = corporateRiskEnabled;
    // Week 2 K — 방 생성 시점에 3가지 난수 시드 생성 (모든 방에 적용)
    const nextEconomicSeed = { ...createEconomicSeed(), corporateRiskEnabled: selectedCorporateRiskEnabled, volatilityMode };
    const nextAssets = createRandomizedAssets();
    const nextPropertyIndex = getInitialPropertyIndexFromAssets(nextAssets);
    const nextTeams = createDefaultTeamAccounts();
    const nextRoom = buildNewRoomState({
      pin: nextPin,
      now,
      // Week 2 K — 시드값으로 초기 기준금리 조정 (3.0~4.5)
      initialBaseRate: nextEconomicSeed.economicConstitution.baseRate,
      initialPropertyIndex: nextPropertyIndex,
      assets: nextAssets,
      players: [],
      initialCash: 0,
      initialAssetId: initialTradableAssets[0].id,
    });

    let bundle = null;
    if (supabaseConfigured) {
      creatingRoom.current = true;
      setSyncStatus(statusMessage);
      try {
        bundle = await createRemoteRoom({
          pin: nextPin,
          now,
          hostId: hostId || '교사',
          ownerUserId: teacherUserId,
          previousRoomId: remoteRoomId,
          resetCurrentRoom,
          totalRounds: selectedTotalRounds,
          // Week 4 §4.10 — 시드 기반 거시지표(기준금리/환율/실업률)를 supabase에도 저장해
          //   학생 단말이 join할 때 기본값이 아닌 시드값을 받도록 한다.
          baseRate: nextEconomicSeed.economicConstitution.baseRate,
          propertyIndex: nextPropertyIndex,
          exchangeRate: nextEconomicSeed.economicConstitution.exchangeRate,
          unemploymentRate: nextEconomicSeed.economicConstitution.unemploymentRate,
          economicSeed: nextEconomicSeed,
          assets: nextAssets,
          mode: selectedRoomMode,
          teams: selectedRoomMode === 'team' ? nextTeams : [],
        });
        if (!bundle) throw new Error('방 저장 상태를 확인할 수 없습니다. 새로고침해 주세요.');
      } catch (error) {
        setSyncStatus(`수업 방 생성 실패: ${error.message}`);
        showToast({ title: '방 생성 실패', message: error.message, tone: 'error' });
        return;
      } finally {
        creatingRoom.current = false;
      }
    }
    localAccountRef.current = {}; studentAccountVersionRef.current = -1;
    localCloseRunRef.current = null; pendingOrderRef.current = null;
    setRoomPin(bundle?.room.pin ?? nextRoom.roomPin);
    setRoomReady(true);
    setRoomCreatedAt(nextRoom.roomCreatedAt);
    setRoomExpired(nextRoom.roomExpired);
    setRound(nextRoom.round);
    setTotalRounds(selectedTotalRounds);
    setPhase(nextRoom.phase);
    setRoomMode(selectedRoomMode);
    setCorporateRiskEnabled(selectedCorporateRiskEnabled);
    setGameStarted(false);
    setIsPaused(nextRoom.isPaused);
    setBaseRate(nextRoom.baseRate);
    setPropertyIndex(nextRoom.propertyIndex);
    // Week 2 K — 시드 기반 초기 환율/실업률 적용
    setExchangeRate(nextEconomicSeed.economicConstitution.exchangeRate);
    setUnemploymentRate(nextEconomicSeed.economicConstitution.unemploymentRate);
    setEconomicSeed(nextEconomicSeed);
    setInitialSeedSensitivity(nextEconomicSeed?.inflationSensitivity ?? null); // Week 4 §4.9
    setAssets(nextRoom.assets);
    setOpenMacroContext(null);
    setTriggeredEventsByRound(nextRoom.triggeredEventsByRound);
    setRoundResults([]);
    // Week 4 §2.4 — 거시 경보 채널 초기화
    setPendingMacroAlerts([]);
    setActiveMacroAlerts([]);
    setMacroAlertsByRound({});
    // Week 4 §2.2 — 물가 시스템 초기화 (방 새로 시작/재초기화 시)
    setPriceIndex(INITIAL_PRICE_INDEX);
    setPreviousAggregateReturn(0);
    setDemandPullCumulative(0);
    setMacroTimeline([]); // Week 4 §4.8
    setLatestRoundSummary(nextRoom.latestRoundSummary);
    setIssueDraft(nextRoom.issueDraft);
    setNewsFeed(nextRoom.newsFeed);
    setPlayers(nextRoom.players);
    setJoined(false);
    setStudentJoinError('');
    setStudentPasscode('');
    setStudentPasscodeHash('');
    setStudentAuthUserId('');
    setStudentSessionToken('');
    setCash(nextRoom.cash);
    setDeposit(nextRoom.deposit);
    setDepositPrincipal(0);
    setDepositInterestEarned(0);
    setInitialCapitalGranted(false);
    setPortfolio(nextRoom.portfolio);
    setLastDividendRound(0);
    setTeamAccounts(nextTeams);
    setSelectedTeamKey('');
    setSelectedAssetId(nextRoom.selectedAssetId);
    setTradeAmount(nextRoom.tradeAmount);
    setDepositAmount(nextRoom.depositAmount);
    setTradeLogs(nextRoom.tradeLogs);
    setRoundLogs(nextRoom.roundLogs);
    setSalaryPaidRounds([]);
    setReflection(nextRoom.reflection);
    // Week 3 G — 라운드별 메모 초기화
    setRoundNotes({});
    setRoundNoteDrafts({});
    setRoundNoteSaveStates({});
    // Week 4 §3.6 — 체크포인트 학습 질문 응답 초기화
    setRoundReflections({});
    teacherSnapshot.current = null;
    setSubmissions([]);
    setStudentStates([]);
    setFinalReportsDownloaded(false);
    setFinalResultsOpen(false);
    setResetDialogOpen(false);
    setResetPassword('');
    setResetError('');
    setRemoteRoomId(null);
    remotePhaseRef.current = { initialized: false, roomId: '', round: 1, phase: 'setup' };
    shownToastIdsRef.current.clear();

    if (bundle) {
      applyRemoteRoomBundle(bundle);
      if (!guestTeacherRoute) {
        const url = new URL(window.location.href);
        if (url.searchParams.has('classroom')) {
          url.searchParams.set('classroom', bundle.room.id);
          window.history.replaceState(null, '', url);
        }
      }
      // Week 4 §4.10 — bundle 적용 시 supabase에서 누락된 필드(특히 dividendTier)나
      //   기본값으로 덮어쓰기된 거시지표가 있을 수 있으므로 시드 기반 로컬값으로 다시 복원.
      setBaseRate(nextEconomicSeed.economicConstitution.baseRate);
      setExchangeRate(nextEconomicSeed.economicConstitution.exchangeRate);
      setUnemploymentRate(nextEconomicSeed.economicConstitution.unemploymentRate);
      setAssets(nextAssets); // dividendTier·dividendRate 포함된 로컬 자산으로 복원
      setEconomicSeed(nextEconomicSeed);
      setCorporateRiskEnabled(selectedCorporateRiskEnabled);
    }
    return true;
  }

  async function createNewRoom() {
    if (!hostAuthenticated) {
      setView('host-login');
      return;
    }

    if (guestTeacherRoute && remoteRoomId && !roomExpired
      && !window.confirm('새 방을 만들면 현재 방의 학생 기록과 교사 이어하기 코드가 삭제됩니다. 새 방을 만들까요?')) return;
    if (!guestTeacherRoute && remoteRoomId && !roomExpired
      && !window.confirm('새 PIN으로 수업 방을 만들까요? 이 방은 생성 후 24시간 동안 ‘내 다른 수업 방’에서 다시 열 수 있습니다.')) return;
    const nextPin = String(Math.floor(100000 + Math.random() * 900000));
    await applyFreshRoom({ nextPin, statusMessage: '새 수업 방 저장 중' });
  }

  function handleRequestReset() {
    setResetPassword('');
    setResetError('');
    setResetDialogOpen(true);
  }

  function handleCancelReset() {
    setResetDialogOpen(false);
    setResetPassword('');
    setResetError('');
  }

  async function handleConfirmReset(event) {
    event.preventDefault();
    if (resetPassword.trim() !== RESET_CONFIRM_TEXT) {
      setResetError('확인 문구로 ‘초기화’를 정확히 입력하세요.');
      return;
    }
    if (!await applyFreshRoom({ nextPin: roomPin, resetCurrentRoom: true, statusMessage: '현재 방 초기화 중' })) return;
    setSyncStatus(supabaseConfigured ? '현재 방이 초기화되었습니다.' : '로컬 방이 초기화되었습니다.');
  }

  async function handleNextRound() {
    if (roomExpired || phase !== 'closed' || round >= totalRounds || lessonPending) return;
    if(showStage(economicSeed,round)<2 && !window.confirm('가격을 공개하지 않고 다음 분기로 건너뛸까요?'))return;
    const nextRound = Math.min(round + 1, totalRounds);
    if (remoteRoomId) {
      try {
        await updateRemoteRoom(remoteRoomId, { current_round: nextRound, phase: 'setup' }, { current_round: round, phase: 'closed' });
      } catch (error) {
        setSyncStatus(`라운드 이동 저장 실패: ${error.message}`);
        await refreshRemoteRoom().catch(() => {});
        return;
      }
    }
    setRound(nextRound);
    setPhase('setup');
    setIssueDraft('');
    pushNews(`${nextRound}라운드 준비`, '교사가 새 이슈를 등록할 수 있습니다.', nextRound);
  }

  async function handleRegisterIssue(event, issueOption = null) {
    const marketEventCount = currentRoundEvents.filter((item) => !isCorporateRiskEvent(item)).length;
    if (roomExpired || !gameStarted || phase !== 'setup' || marketEventCount >= MAX_EVENTS_PER_ROUND) return;

    const registeredEvent = buildRegisteredIssue({
      event,
      issueOption,
      issueDraft,
      round,
      now: Date.now(),
      defaultProbability: DEFAULT_EVENT_PROBABILITY,
    });
    registeredEvent.published = false;

    setTriggeredEventsByRound((current) => ({
      ...current,
      [round]: [...(current[round] ?? []), registeredEvent],
    }));
    setIssueDraft('');

    if (remoteRoomId) {
      try {
        const savedIssue = await insertRemoteIssue(remoteRoomId, registeredEvent, round);
        if (savedIssue) {
          setTriggeredEventsByRound((current) => ({
            ...current,
            [round]: (current[round] ?? []).map((item) => (item.id === registeredEvent.id ? savedIssue : item)),
          }));
        }
      } catch (error) {
        setSyncStatus(`이슈 저장 실패: ${error.message}`);
      }
    }
  }

  async function handleRegisterCorporateRisk(assetId, riskOption) {
    const corporateRiskCount = currentRoundEvents.filter(isCorporateRiskEvent).length;
    if (!corporateRiskEnabled || roomExpired || !gameStarted || phase !== 'setup' || corporateRiskCount >= MAX_CORPORATE_RISKS_PER_ROUND) return;
    const targetAsset = assets.find((asset) => asset.id === assetId && asset.type === 'stock' && !asset.delisted);
    if (!targetAsset || !riskOption) return;

    const registeredRisk = buildCorporateRiskEvent({
      asset: targetAsset,
      risk: riskOption,
      round,
      now: Date.now(),
    });

    setTriggeredEventsByRound((current) => ({
      ...current,
      [round]: [...(current[round] ?? []), registeredRisk],
    }));

    if (remoteRoomId) {
      try {
        const savedRisk = await insertRemoteIssue(remoteRoomId, registeredRisk, round);
        if (savedRisk) {
          setTriggeredEventsByRound((current) => ({
            ...current,
            [round]: (current[round] ?? []).map((item) => (item.id === registeredRisk.id ? savedRisk : item)),
          }));
        }
      } catch (error) {
        setSyncStatus(`기업 리스크 저장 실패: ${error.message}`);
      }
    }
  }

  function captureLocalAccount() {
    return {
      ...localAccountRef.current,
      studentNumber: Number(studentNumber), nickname: nickname.trim(),
      cash, deposit, depositPrincipal, depositInterestEarned, portfolio,
      lastDividendRound, tradeLogs, roundLogs, reflection, roundNotes, roundReflections,
      salaryPaidRounds, initialCapitalGranted,
      contributedPrincipal: getInvestedPrincipal({ gameStarted, round, phase, salaryPaidRounds }),
    };
  }

  async function handleStartRound(startMode = 'normal') {
    if (startMode !== 'normal' && currentRoundEvents.length) return;
    if (roomExpired || !gameStarted || isPaused || phase !== 'setup' || startRoundLockRef.current) return;
    startRoundLockRef.current = true;
    try {
      const now = Date.now();
      const activatedAlerts = (pendingMacroAlerts ?? []).map((alert) => ({
        ...alert, resolved: true, didApply: true, outcomeType: 'macroAlert',
        resolvedImpact: normalizeEventImpact(alert.impact ?? {}, assets),
      }));
      let publishedEvents = currentRoundEvents.map((event) => ({ ...event, published: true }));
      if(startMode==='lesson') {
        const chapter=lessons[economicSeed?.lesson]?.chapters[round-1];
        const event=scenarioEvents.find(e=>e.id===chapter?.event);
        if(!event)throw new Error('분기별 기사를 찾을 수 없습니다.');
        publishedEvents=[buildRegisteredIssue({event,issueOption:chapter,issueDraft:'',round,now,defaultProbability:DEFAULT_EVENT_PROBABILITY})];
      } else if (startMode === 'random' || startMode === 'random-with-corporate') {
        publishedEvents = pickRandomRoundIssues({ round, now, count: MAX_EVENTS_PER_ROUND });
        if (startMode === 'random-with-corporate' && corporateRiskEnabled) {
          const corporate = pickRandomCorporateRisk({ assets, round, now: now + 100 });
          if (corporate) publishedEvents.push(corporate);
        }
      } else if (startMode === 'none') publishedEvents = [];
      publishedEvents = publishedEvents.map((event) => ({ ...event, published: true }));
      const random = seededRandom(`${roomPin}:${round}:${now}:opening`);
      const baseline = {
        round, rulesVersion: RULES_VERSION,
        startBaseRate: baseRate, startPropertyIndex: propertyIndex,
        startExchangeRate: exchangeRate, startUnemploymentRate: unemploymentRate,
        randomMacroImpact: {
          baseRateDelta: Number(((random() * 2 - 1) * 0.2).toFixed(2)),
          propertyMove: Number(((random() * 2 - 1) * 0.03).toFixed(3)),
          exchangeMove: Number(((random() * 2 - 1) * 0.04).toFixed(3)),
          unemploymentDelta: Number(((random() * 2 - 1) * 0.18).toFixed(2)),
        },
        depositAnnualRate: getDepositRate(baseRate),
      };
      const pricing = expectedRoundPricing({ assets, events: publishedEvents, alerts: activatedAlerts, baseline, economicSeed });
      const focus=lessonQuestion(economicSeed?.lesson,round,publishedEvents,assets);
      const context = { ...baseline, ...pricing, volatilityMode, economicSeed, focusId:focus?.asset.id, practice: Boolean(economicSeed?.lesson && round<=2) };
      const openingAssets = repriceForExpectation(assets, pricing.expectedImpact)
        .map((asset, index) => ({ ...asset, openingReferencePrice: assets[index].price }));
      if (remoteRoomId) {
        await startRemoteClassRound(remoteRoomId, { round, context, assets: openingAssets, events: publishedEvents, alerts: activatedAlerts });
        await refreshRemoteRoom();
      } else {
        setAssets(openingAssets); setOpenMacroContext(context);
        setTriggeredEventsByRound((current) => ({ ...current, [round]: publishedEvents }));
        setActiveMacroAlerts(activatedAlerts); setPendingMacroAlerts([]);
        if (activatedAlerts.length) setMacroAlertsByRound((current) => ({ ...current, [round]: activatedAlerts }));
        setBaseRate(pricing.previewMacroMove.nextBaseRate); setPropertyIndex(pricing.previewMacroMove.nextPropertyIndex);
        setExchangeRate(pricing.previewMacroMove.nextExchangeRate); setUnemploymentRate(pricing.previewMacroMove.nextUnemploymentRate);
        setTeamAccounts((current) => current.map((team) => payRoundIncome(team, round, players.filter((player) => player.teamKey === team.key).length, priceIndex)));
        if (joined && !teamMode) restoreStudentState(payRoundIncome(captureLocalAccount(), round, 1, priceIndex));
        setPhase('open');
      }
      const openingMessage = publishedEvents.length ? '공개된 뉴스의 기대와 위험을 비교하세요.' : '공개 뉴스 없이 거래를 시작했습니다. 시장 지표와 보유 자산을 보고 투자하세요.';
      pushNews(`${round}라운드 장 시작`, `${openingMessage} 분기 소득이 지급되었습니다.`);
      showToast({ title: `${round}라운드 시작`, message: openingMessage });
    } catch (error) {
      setSyncStatus(`라운드 시작 실패: ${error.message}`);
      showToast({ title: '라운드 시작을 확인해주세요.', message: error.message, tone: 'error' });
      if (remoteRoomId) await refreshRemoteRoom().catch(() => {});
    } finally { startRoundLockRef.current = false; }
  }

  async function handleCloseRound() {
    if (roomExpired || !['open', 'closing'].includes(phase) || closeRoundLockRef.current) return;
    closeRoundLockRef.current = true; setRoundClosing(true);
    try {
      let bundle = null;
      let run = localCloseRunRef.current;
      if (remoteRoomId) {
        run = await beginRemoteClassClose(remoteRoomId, round);
        if (run.closed) { await refreshRemoteRoom(); return; }
        setPhase('closing');
        bundle = await fetchRemoteRoomById(remoteRoomId);
        if (!bundle) throw new Error('잠긴 수업 방을 불러올 수 없습니다. 다시 시도하세요.');
      } else {
        setPhase('closing');
        if (!run || run.round !== round) {
          run = { round, seed: crypto.randomUUID(), now: Date.now() };
          localCloseRunRef.current = run;
        }
      }
      const marketAssets = bundle?.assets ?? assets;
      const context = bundle?.room.open_macro_context ?? openMacroContext;
      if (context?.rulesVersion !== RULES_VERSION) throw new Error('이전 규칙으로 시작한 라운드입니다. 새 수업 방에서 개편 규칙을 시작하세요.');
      const participants = bundle?.players ?? players;
      const mode = bundle ? bundle.room.mode === 'team' : teamMode;
      const pendingEvents = [...(bundle ? (groupEventsByRound(bundle.events)[round] ?? []) : currentRoundEvents)].sort((a, b) => a.id.localeCompare(b.id));
      const alerts = bundle?.room.active_macro_alerts ?? activeMacroAlerts;
      const random = seededRandom(run.seed);
      const resolvedEvents = resolveRoundScenario(pendingEvents.filter((event) => event.published), pendingEvents.filter((event) => event.published).map((event) => random() < (event.probability ?? DEFAULT_EVENT_PROBABILITY)), marketAssets);
      const pricing = priceRoundScenario({ assets: marketAssets, events: resolvedEvents, alerts, baseline: context, economicSeed });
      const macroMove = { ...pricing.macroMove, startExchangeRate: context.startExchangeRate };
      const correction = expectationCorrection(pricing.totalImpact, context.expectedImpact);
      const passive = Object.fromEntries(marketAssets.map((asset) => [asset.id, asset.delisted ? 0 : getPassiveMarketMove(asset, context.volatilityMode ?? volatilityMode, random)*(context.practice ? 0.5 : 1)]));
      const impactBreakdown = Object.fromEntries(marketAssets.map((asset) => [asset.id, {
        direct: correction[asset.id] ?? 0, macro: 0, financial: 0,
        passive: (passive[asset.id] ?? 0) * (1 + (correction[asset.id] ?? 0)),
        total: (1 + (correction[asset.id] ?? 0)) * (1 + (passive[asset.id] ?? 0)) - 1,
      }]));
      const negativeStreaks = Object.fromEntries(marketAssets.map((asset) => {
        const adverse = resolvedEvents.filter((event) => event.didApply && (event.impact[asset.id] ?? 0) <= STRONG_NEGATIVE_IMPACT).length;
        return [asset.id, adverse >= 2 ? (asset.negativeStreak ?? 0) + 1 : 0];
      }));
      const delistedAssets = round < DELISTING_START_ROUND ? [] : marketAssets.filter((asset) => asset.type === 'stock' && !asset.delisted && negativeStreaks[asset.id] >= 2 && random() < DELISTING_PROBABILITY).map(({ id, name }) => ({ id, name }));
      const beforeDividend = moveAssetsLocally(marketAssets, Object.fromEntries(Object.entries(impactBreakdown).map(([id, row]) => [id, row.total])), delistedAssets.map((asset) => asset.id), round, macroMove, negativeStreaks, volatilityMode, Object.fromEntries(marketAssets.map((asset) => [asset.id, 0])))
        .map((asset) => ({ ...asset, openingReferencePrice: null }));
      const finalAssets = exDividendAssets(beforeDividend, round);
      const inflationBreakdown = computeQuarterInflation({
        baseRate: context.startBaseRate, exchangeMove: macroMove.exchangeMove,
        unemploymentDelta: macroMove.unemploymentDelta,
        eventKeys: resolvedEvents.filter((event) => event.didApply).map(getEventKey), sensitivity: economicSeed?.inflationSensitivity ?? 1,
      });
      const nextPriceIndex = Number(bundle?.room.price_index ?? priceIndex) * (1 + inflationBreakdown.rate);
      let states = bundle?.studentStates ?? studentStates;
      if (!remoteRoomId && joined) states = [...states.filter((state) => Number(state.studentNumber) !== Number(studentNumber)), captureLocalAccount()];
      const settle = (account) => settleAccount(account, { round, assets: beforeDividend, annualRatePercent: context.depositAnnualRate });
      const teams = (bundle?.teams ?? teamAccounts).map((team) => {
        if (!mode) return team;
        const next = settle(team);
        const total = getTotalAsset({ ...next, assets: finalAssets });
        const negativeRounds = next.cash < 0 || total < 0 ? (next.negativeRounds ?? 0) + 1 : 0;
        return negativeRounds >= 2 ? { ...next, cash: 0, deposit: 0, portfolio: {}, bankrupt: true, negativeRounds } : { ...next, negativeRounds };
      });
      states = states.map((state) => mode ? state : settle(state));
      const accountRows = mode ? teams.filter((team) => participants.some((player) => player.teamKey === team.key)) : states;
      const principal = accountRows.reduce((sum, account) => sum + (account.contributedPrincipal || INITIAL_CASH + ROUND_SALARY * (account.salaryPaidRounds ?? []).length), 0);
      const total = accountRows.reduce((sum, account) => sum + getTotalAsset({ ...account, assets: finalAssets }), 0);
      const aggregateReturn = principal > 0 ? total / principal - 1 : 0;
      const triggerResult = detectMacroTriggers(applyTriggerSensitivity({ baseRate: macroMove.nextBaseRate, propertyIndex: macroMove.nextPropertyIndex, exchangeRate: macroMove.nextExchangeRate, unemploymentRate: macroMove.nextUnemploymentRate }, economicSeed?.triggerSensitivity ?? 1), bundle?.room.trigger_cooldowns ?? triggerCooldowns);
      const pending = triggerResult.fired.map((id) => scenarioEvents.find((event) => event.id === id)).filter(Boolean).map((event) => ({
        ...event, ...event.issueOptions[Math.floor(random() * event.issueOptions.length)], uniqueId: `${event.id}:${round}:trigger`, triggered: true, outcomeType: 'macroAlert', triggerReason: event.principle,
      }));
      const focusTopic=lessonQuestion(economicSeed?.lesson,round,pendingEvents,marketAssets);
      const focus=marketAssets.find(a=>a.id===context.focusId) || focusTopic?.asset;
      const finish=finalAssets.find(a=>a.id===focus?.id);
      const prior=beforeDividend.find(a=>a.id===focus?.id);
      const income=focus?.type==='bond' ? (focus.faceValue??0)*(focus.couponRate??0) : prior && finish ? prior.price-finish.price : 0;
      const comparison=focus && finish ? lessonResult({...focusTopic,asset:focus},focus.price,finish.price,context.depositAnnualRate,income) : null;
      if (comparison && !finish.delisted && focusTopic?.asset.id === focus.id) {
        comparison.alternative = replayLesson({ topic:focusTopic, events:pendingEvents, alerts,
          assets:marketAssets, context, passive, round, applied:resolvedEvents[0]?.didApply });
      }
      const result = {
        round, events: resolvedEvents, macroAlerts: alerts, macroMove, delistedAssets, impactBreakdown,
        priceIndex: nextPriceIndex, aggregateReturn, demandPullDelta: 0, demandPullCumulative: 0, inflationBreakdown,
        pricing: { comparison, lesson:economicSeed?.lesson, expectedImpact: context.expectedImpact, actualImpact: pricing.totalImpact, correction, rulesVersion: RULES_VERSION },
      };
      const roundLog = (account) => buildRoundLog({
        round, now: run.now, ...buildAccountPerformanceSnapshot({ ...account, assets: finalAssets, roundResults: bundle?.roundResults ?? roundResults, round,
          investedPrincipal: account.contributedPrincipal || INITIAL_CASH + ROUND_SALARY * (account.salaryPaidRounds ?? []).length, priceIndex: nextPriceIndex }),
        holdings: getHoldingSummary(account.portfolio, finalAssets), events: resolvedEvents.map((event) => `${event.title}: ${getResultLabel(event, false)}`).join(' / '),
        tradeLogsThisRound: getRoundTradeLogs(account.tradeLogs, round), roundNote: account.roundNotes?.[round] ?? '',
        checkpointReflection: account.roundReflections?.[round] ?? null, eventAnalysis: resolvedEvents, macroAlerts: alerts,
        macroMove, impactBreakdown, delistedAssets, priceIndex: nextPriceIndex,
      });
      const withLog = (account) => ({ ...account, roundLogs: [roundLog(account), ...(account.roundLogs ?? []).filter((log) => log.round !== round)].sort((a, b) => a.round - b.round) });
      const finalTeams = mode ? teams.map(withLog) : teams;
      const finalStates = states.map((state) => {
        if (!mode) return withLog(state);
        const team = finalTeams.find((item) => item.key === state.teamKey);
        return team ? { ...state, roundLogs: team.roundLogs } : state;
      });
      const roomPatch = {
        base_rate: macroMove.nextBaseRate, property_index: macroMove.nextPropertyIndex, exchange_rate: macroMove.nextExchangeRate,
        unemployment_rate: macroMove.nextUnemploymentRate, trigger_cooldowns: triggerResult.nextCooldowns,
        pending_macro_alerts: pending, active_macro_alerts: alerts,
      };
      if (remoteRoomId) {
        await commitRemoteClassClose(remoteRoomId, { round, assets: finalAssets, events: resolvedEvents, states: finalStates, teams: finalTeams, result, roomPatch });
        await refreshRemoteRoom();
      } else {
        setAssets(finalAssets); setTeamAccounts(finalTeams); setStudentStates(finalStates);
        const local = finalStates.find((state) => Number(state.studentNumber) === Number(studentNumber));
        if (joined && local && !mode) restoreStudentState(local);
        setRoundResults((current) => [...current.filter((item) => item.round !== round), result].sort((a, b) => a.round - b.round));
        setLatestRoundSummary(result); setTriggeredEventsByRound((current) => ({ ...current, [round]: resolvedEvents }));
        setBaseRate(macroMove.nextBaseRate); setPropertyIndex(macroMove.nextPropertyIndex); setExchangeRate(macroMove.nextExchangeRate); setUnemploymentRate(macroMove.nextUnemploymentRate);
        setPriceIndex(nextPriceIndex); setDemandPullCumulative(0); setPreviousAggregateReturn(aggregateReturn);
        setPendingMacroAlerts(pending); setTriggerCooldowns(triggerResult.nextCooldowns); setOpenMacroContext(null);
        setMacroTimeline((current) => [...current.filter((point) => point.round !== round), { round, baseRate: macroMove.nextBaseRate, propertyIndex: macroMove.nextPropertyIndex, exchangeRate: macroMove.nextExchangeRate, unemploymentRate: macroMove.nextUnemploymentRate, priceIndex: nextPriceIndex, aggregateReturn, demandPullDelta: 0, hasMacroAlert: alerts.length > 0 }]);
        setPhase('closed'); localCloseRunRef.current = null;
      }
      pushNews(`${round}라운드 장 마감`, '실제 결과와 기대의 차이를 가격에 반영하고, 모든 계좌의 이자·배당을 정산했습니다.');
      showToast({ title: `${round}라운드 정산 완료`, message: round === totalRounds ? '최종 자기평가를 작성해주세요.' : '투자 결과와 판단 근거를 되짚어보세요.', tone: 'success' });
      if (round === totalRounds && !economicSeed?.lesson) setFinalResultsOpen(true);
    } catch (error) {
      setSyncStatus(`정산을 완료하지 못했습니다: ${error.message}`);
      showToast({ title: '정산이 완료되지 않았습니다.', message: '거래는 잠긴 상태입니다. 연결을 확인하고 장 마감을 다시 눌러주세요. ' + error.message, tone: 'error', duration: 8000 });
    } finally { closeRoundLockRef.current = false; setRoundClosing(false); }
  }

  async function handleEndGame() {
    if (!canEndGame) return;
    setIsPaused(true);
    setPhase('ended');
    pushNews('게임 종료', '최종 수익률을 확인하고 자산 배분 판단을 회고합니다.');
    if (remoteRoomId) {
      try {
        await updateRemoteRoom(remoteRoomId, { phase: 'ended', is_paused: true });
      } catch (error) {
        setSyncStatus(`게임 종료 저장 실패: ${error.message}`);
      }
    }
  }



  function localArchiveBundle() {
    return { room: { pin: roomPin, mode: roomMode, current_round: round, total_rounds: totalRounds,
      game_started: gameStarted, phase, price_index: priceIndex, demand_pull_cumulative: demandPullCumulative },
      players, assets, teams: teamAccounts, roundResults,
      studentStates: !joined ? studentStates : [
        ...studentStates.filter((state) => Number(state.studentNumber) !== Number(studentNumber)),
        { ...studentStates.find((state) => Number(state.studentNumber) === Number(studentNumber)),
          studentNumber, cash: effectiveCash, deposit: effectiveDeposit, depositInterestEarned: effectiveDepositInterestEarned,
          contributedPrincipal: investedPrincipal, portfolio: effectivePortfolio, tradeLogs, roundLogs, reflection, roundReflections,
          roundNotes: { ...roundNotes, ...roundNoteDrafts } },
      ] };
  }

  async function handleSubmitReport() {
    if (!gameFinished || !joined || submittedReport || submissionLock.current) return;
    submissionLock.current = true;
    if (['good','improve','next'].some(k=>!reflection[k]?.trim()) && !window.confirm('비어 있는 후기 항목이 있습니다. 제출 후에는 수정할 수 없습니다. 이대로 제출할까요?')) {
      submissionLock.current=false;
      return;
    }
    setSubmitting(true);
    try {
      let bundle = localArchiveBundle();
      // The seat submission RPC resolves the ledger and player itself.
      if (remoteRoomId && !isSeatRoom(remoteRoomId)) {
        bundle = await fetchRemoteRoomById(remoteRoomId);
        if (!bundle) throw new Error('수업 방에 다시 연결해주세요.');
      }
      const player = bundle.players.find((item) => Number(item.studentNumber) === Number(studentNumber));
      if (!player) throw new Error('참가자 정보를 확인할 수 없습니다.');
      const account = !remoteRoomId && !teamMode
        ? buildFinalSubmissionReport({ nickname: reportNickname, studentNumber: Number(studentNumber),
          cash: effectiveCash, deposit: effectiveDeposit, depositInterestEarned: effectiveDepositInterestEarned,
          investedPrincipal, assets, portfolio: effectivePortfolio, tradeLogs, roundLogs, roundResults, priceIndex })
        : buildParticipantRecord(bundle, player, 'student');
      const report = { ...account, authUserId: studentAuthUserId, reflection, roundReflections, roundNotes: { ...roundNotes, ...roundNoteDrafts } };
      const confirmed = remoteRoomId ? await upsertRemoteSubmission(remoteRoomId, report) : report;
      setSubmissions((current) => [confirmed, ...current.filter((item) => !reportsMatchParticipant(item, confirmed))]);
      setRoundNotes(confirmed.roundNotes ?? {});
      setRoundNoteDrafts({});
      showToast({ title: confirmed.submissionMethod === 'teacher-close' ? '교사가 먼저 마감한 기록을 불러왔습니다.' : '최종 보고서를 제출했습니다.', tone: 'success' });
    } catch (error) {
      showToast({ title: '제출을 확인하지 못했습니다. 작성한 내용으로 다시 제출해주세요.', message: error.message, tone: 'error', duration: 6500 });
    } finally {
      submissionLock.current = false;
      setSubmitting(false);
    }
  }

  async function handleCloseSubmissions() {
    if (!gameFinished || allSubmissionsComplete || closeSubmissionsLock.current) return;
    const missingCount = participantCount - submittedCount;
    if (!window.confirm('남은 ' + missingCount + '명의 후기 작성을 마감할까요? 서버에 저장된 개인 기록이 최종본에 포함됩니다.')) return;
    closeSubmissionsLock.current = true;
    try {
      const records = remoteRoomId ? await fetchArchiveRecords(remoteRoomId) : { bundle: localArchiveBundle(), submissions };
      const missing = records.bundle.players.filter((player) => !records.submissions.some((report) => submissionMatchesPlayer(report, player)));
      const fallback = missing.map((player) => buildParticipantRecord(records.bundle, player, 'teacher-close'));
      let confirmed = [...records.submissions, ...fallback];
      if (remoteRoomId) {
        await insertMissingSubmissions(remoteRoomId, fallback);
        confirmed = await fetchRemoteSubmissions(remoteRoomId);
      }
      setSubmissions(confirmed);
      const closed = confirmed.filter((report) => report.submissionMethod === 'teacher-close' && missing.some((player) => submissionMatchesPlayer(report, player)));
      if (closed.length) pushNews('제출 마감', closed.length + '명의 개인 기록을 서버에 저장된 내용으로 마감했습니다.');
    } catch (error) {
      showToast({ title: '제출 마감을 확인하지 못했습니다. 다시 시도해주세요.', message: error.message, tone: 'error' });
    } finally {
      closeSubmissionsLock.current = false;
    }
  }

  async function handleDownloadSubmissions() {
    if (!gameFinished) return;
    try {
      const snapshot = hostAuthenticated && !joined && allSubmissionsComplete
        && confirmedArchive(teacherSnapshot.current, remoteRoomId);
      const records = snapshot || (remoteRoomId ? await fetchArchiveRecords(remoteRoomId) : { bundle: localArchiveBundle(), submissions });
      const { complete } = downloadRoomArchive(records.bundle, records.submissions);
      if (complete) {
        if (remoteRoomId) await updateRemoteRoom(remoteRoomId, { final_reports_downloaded: true });
        setFinalReportsDownloaded(true);
      }
      showToast({ title: '종합 기록 CSV 다운로드를 요청했습니다.', tone: 'success' });
    } catch (error) {
      showToast({ title: '종합 기록을 다시 받아주세요.', message: error.message, tone: 'error' });
    }
  }

  function beginTradeProcessing() {
    if (tradeLockRef.current) {
      showToast({ title: '거래 처리 중입니다.', message: '잠시 후 다시 시도해주세요.', tone: 'info', duration: 1800 });
      return false;
    }
    tradeLockRef.current = true;
    setTradePending(true);
    return true;
  }

  function finishTradeProcessing() {
    window.clearTimeout(tradeUnlockTimerRef.current);
    tradeUnlockTimerRef.current = window.setTimeout(() => {
      tradeLockRef.current = false;
      setTradePending(false);
    }, 600);
  }

  async function processRemoteOrder(action) {
    if (!remoteRoomId) {
      if (!supabaseConfigured) return false;
      showToast({ title: '수업 연결 확인이 필요합니다.', message: '서버 계좌에 연결된 뒤 거래할 수 있습니다.', tone: 'error' });
      return true;
    }
    if (!beginTradeProcessing()) return true;
    const amount = ['claim', 'release'].includes(action) ? 0 : parseWonAmount(['deposit', 'withdraw'].includes(action) ? depositAmount : tradeAmount);
    const orderAsset = ['buy', 'sell'].includes(action) ? selectedAsset.id : '';
    const signature = JSON.stringify([remoteRoomId, Number(studentNumber), round, action, orderAsset, amount]);
    try {
      pendingOrderRef.current ??= { signature, args: { round, action, studentNumber, assetId: orderAsset, amount, requestId: crypto.randomUUID() } };
      const resolvingPrevious = pendingOrderRef.current.signature !== signature;
      const response = await executeRemoteClassOrder(remoteRoomId, pendingOrderRef.current.args);
      pendingOrderRef.current = null;
      if (response.state && response.state.accountVersion >= studentAccountVersionRef.current) restoreStudentFinances(response.state);
      if (response.team) setTeamAccounts((current) => current.map((team) => team.key === response.team.key && response.team.accountVersion >= (team.accountVersion ?? 0) ? response.team : team));
      showToast({ title: resolvingPrevious ? '이전 주문 결과를 확인했습니다.' : `${response.receipt.type} 완료`, message: response.receipt.detail + (resolvingPrevious ? ' 새 거래를 원하면 주문 버튼을 다시 눌러주세요.' : ''), tone: 'success' });
    } catch (error) {
      // A lost reply may be an already committed order. Keep its ID for retry.
      if (error.code && !String(error.code).startsWith('PGRST')) pendingOrderRef.current = null;
      showToast({ title: '주문 결과를 확인해주세요.', message: error.message + ' 같은 주문을 다시 누르면 중복 없이 결과를 확인합니다.', tone: 'error', duration: 8000 });
      await refreshRemoteRoom().catch(() => {});
    } finally { finishTradeProcessing(); }
    return true;
  }

  async function handleBuy() {
    if (await processRemoteOrder('buy')) return;
    if (roomExpired || isPaused || !gameStarted || !joined || gameFinished || phase !== 'open' || selectedAsset.delisted || selectedAsset.price <= 0) return;
    if (!canUseTeamAccount()) return;
    const sourceCash = teamMode ? activeTeam.cash : cash;
    const amount = Math.min(parseWonAmount(tradeAmount), sourceCash);
    // Week 1 B — 수수료를 포함한 최대 주식수 계산: shares × price × (1 + fee) ≤ amount
    const maxShares = Math.floor(amount / (selectedAsset.price * (1 + TRADE_FEE_RATE)));
    const shares = Math.max(0, maxShares);
    if (shares <= 0) {
      showToast({ title: '매수할 수 없습니다.', message: '주문 금액과 보유 현금을 확인해주세요.', tone: 'error' });
      return;
    }
    if (!beginTradeProcessing()) return;
    const principal = shares * selectedAsset.price;
    const fee = Math.round(principal * TRADE_FEE_RATE);
    const cost = principal + fee;
    try {
      if (teamMode) {
        updateActiveTeamAccount((team) =>
          releaseTeamTradeLock({
            ...team,
            cash: team.cash - cost,
            portfolio: { ...team.portfolio, [selectedAsset.id]: (team.portfolio[selectedAsset.id] ?? 0) + shares },
          }),
        );
      } else {
        setCash((current) => current - cost);
        setPortfolio((current) => ({ ...current, [selectedAsset.id]: (current[selectedAsset.id] ?? 0) + shares }));
      }
      addTradeLog('매수', `${selectedAsset.name} ${shares.toLocaleString('ko-KR')}주 · ${formatWon(principal)} (수수료 ${formatWon(fee)})`);
      showToast({
        title: `${selectedAsset.name} 매수 완료`,
        message: `${shares.toLocaleString('ko-KR')}주 · 결제 ${formatWon(cost)} (수수료 ${formatWon(fee)})`,
        tone: 'success',
      });
    } catch (error) {
      showToast({ title: '매수 처리에 실패했습니다.', message: error.message, tone: 'error' });
    } finally {
      finishTradeProcessing();
    }
  }

  async function handleSell() {
    if (await processRemoteOrder('sell')) return;
    if (roomExpired || isPaused || !gameStarted || !joined || gameFinished || phase !== 'open' || selectedAsset.delisted || selectedAsset.price <= 0) return;
    if (!canUseTeamAccount()) return;
    const amount = parseWonAmount(tradeAmount);
    const sourcePortfolio = teamMode ? activeTeam.portfolio : portfolio;
    const owned = sourcePortfolio[selectedAsset.id] ?? 0;
    const shares = Math.min(owned, Math.floor(amount / selectedAsset.price));
    if (shares <= 0) {
      showToast({ title: '매도할 수 없습니다.', message: '주문 금액과 보유 수량을 확인해주세요.', tone: 'error' });
      return;
    }
    if (!beginTradeProcessing()) return;
    // Week 1 B — 매도: 거래 수수료 + 증권거래세 차감
    const principal = shares * selectedAsset.price;
    const fee = Math.round(principal * TRADE_FEE_RATE);
    const tax = Math.round(principal * TRADE_TAX_RATE);
    const revenue = principal - fee - tax;
    try {
      if (teamMode) {
        updateActiveTeamAccount((team) =>
          releaseTeamTradeLock({
            ...team,
            cash: team.cash + revenue,
            portfolio: { ...team.portfolio, [selectedAsset.id]: owned - shares },
          }),
        );
      } else {
        setCash((current) => current + revenue);
        setPortfolio((current) => ({ ...current, [selectedAsset.id]: owned - shares }));
      }
      addTradeLog('매도', `${selectedAsset.name} ${shares.toLocaleString('ko-KR')}주 · ${formatWon(revenue)} (수수료 ${formatWon(fee)} · 거래세 ${formatWon(tax)})`);
      showToast({
        title: `${selectedAsset.name} 매도 완료`,
        message: `${shares.toLocaleString('ko-KR')}주 · 입금 ${formatWon(revenue)} (수수료·세금 ${formatWon(fee + tax)})`,
        tone: 'success',
      });
    } catch (error) {
      showToast({ title: '매도 처리에 실패했습니다.', message: error.message, tone: 'error' });
    } finally {
      finishTradeProcessing();
    }
  }

  async function handleDeposit() {
    if (await processRemoteOrder('deposit')) return;
    if (roomExpired || isPaused || phase === 'closing' || !gameStarted || !joined || gameFinished) return;
    if (!canUseTeamAccount()) return;
    const sourceCash = teamMode ? activeTeam.cash : cash;
    const amount = Math.min(parseWonAmount(depositAmount), sourceCash);
    if (amount <= 0) {
      showToast({ title: '예금할 수 없습니다.', message: '입력 금액과 보유 현금을 확인해주세요.', tone: 'error' });
      return;
    }
    if (!beginTradeProcessing()) return;
    if (teamMode) {
      updateActiveTeamAccount((team) =>
        releaseTeamTradeLock({
          ...team,
          cash: team.cash - amount,
          deposit: team.deposit + amount,
        }),
      );
    } else {
      setCash((current) => current - amount);
      setDeposit((current) => current + amount);
      setDepositPrincipal((current) => current + amount);
    }
    addTradeLog('예금', `${formatWon(amount)} 예치`);
    finishTradeProcessing();
    showToast({ title: '예금 완료', message: `${formatWon(amount)}을 예금으로 옮겼습니다.`, tone: 'success' });
  }

  async function handleWithdrawDeposit() {
    if (await processRemoteOrder('withdraw')) return;
    if (roomExpired || isPaused || phase === 'closing' || !gameStarted || !joined || gameFinished) return;
    if (!canUseTeamAccount()) return;
    const sourceDeposit = teamMode ? activeTeam.deposit : deposit;
    const amount = Math.min(parseWonAmount(depositAmount), sourceDeposit);
    if (amount <= 0) {
      showToast({ title: '예금 해지할 수 없습니다.', message: '입력 금액과 예금 잔액을 확인해주세요.', tone: 'error' });
      return;
    }
    if (!beginTradeProcessing()) return;
    if (teamMode) {
      updateActiveTeamAccount((team) =>
        releaseTeamTradeLock({
          ...team,
          cash: team.cash + amount,
          deposit: team.deposit - amount,
        }),
      );
    } else {
      const withdrawRatio = deposit > 0 ? amount / deposit : 0;
      const principalReduction = Math.min(depositPrincipal, Math.round(depositPrincipal * withdrawRatio));
      setDeposit((current) => current - amount);
      setDepositPrincipal((current) => Math.max(0, current - principalReduction));
      setCash((current) => current + amount);
    }
    addTradeLog('예금 해지', `${formatWon(amount)} 인출`);
    finishTradeProcessing();
    showToast({ title: '예금 해지 완료', message: `${formatWon(amount)}을 현금으로 옮겼습니다.`, tone: 'success' });
  }

  return (
    <div className="app-shell market-city-shell">
      <AppHeader
        setView={setView}
        joined={joined}
        hostAuthenticated={hostAuthenticated}
        hostId={hostId}
        onTeacherSignOut={handleTeacherSignOut}
      />
      {view === 'guest' && <GuestTeacherGate onReady={openGuestDashboard} />}
      {view === 'entry' && !joined ? (
        <EntryView
          roomPin={roomPin}
          onRoomPinChange={(value) => {
            setSelectedTeamKey('');
            setPreviewPlayerCount(0);
            setRoomPin(value);
            setRemoteRoomId(null);
            setStudentJoinError('');
          }}
          onStudentEntry={() => {
            setStudentEntryAllowed(true);
            setStudentJoinError('');
            setView('student');
          }}
          onTeacherEntry={() => {
            setStudentEntryAllowed(false);
            setView(hostAuthenticated ? 'host' : 'host-login');
          }}
        />
      ) : null}
      {view === 'home' ? (
        <HomeView
          setView={setView}
          roomPin={roomPin}
          round={round}
          totalRounds={totalRounds}
          gameStarted={gameStarted}
          playerCount={playerCount}
          baseRate={baseRate}
          exchangeRate={exchangeRate}
          unemploymentRate={unemploymentRate}
          expiresAt={expiresAt}
          roomExpired={roomExpired}
          syncStatus={syncStatus}
          studentEntryAllowed={studentEntryAllowed}
          onCreateRoom={createNewRoom}
          hostAuthenticated={hostAuthenticated}
          studentJoined={joined}
        />
      ) : null}
      {view === 'host-login' && !joined ? (
        <HostLoginView
          login={hostLogin}
          mode={authMode}
          error={hostLoginError}
          message={authMessage}
          pending={authPending || authLoading}
          configured={supabaseConfigured}
          onLoginChange={setHostLogin}
          onModeChange={(nextMode) => {
            setAuthMode(nextMode);
            setHostLoginError('');
            setAuthMessage('');
          }}
          onSubmit={handleHostLogin}
          onLocalPractice={handleLocalTeacherPractice}
        />
      ) : null}
      {view === 'host' && hostAuthenticated && (!joined || !supabaseConfigured) && (waitingForTeacherRoom || teacherRoomError) ? (
        <main className="auth-screen">
          <section className="auth-card">
            <h1>교사 수업 방 확인</h1>
            {waitingForTeacherRoom ? <p role="status">기존 수업 방을 확인하는 중입니다…</p> : <>
              <p role="alert" className="auth-error">{teacherRoomError}</p>
              <button className="command primary wide" type="button" onClick={() => setTeacherRoomRetry((attempt) => attempt + 1)}>다시 연결</button>
              <a href="/?view=host-login">내 최근 수업으로</a>
            </>}
          </section>
        </main>
      ) : null}
      {view === 'host' && hostAuthenticated && remoteRoomId && unavailableRoomId === remoteRoomId ? (
        <main className="auth-screen">
          <section className="auth-card">
            <h1>이 기기에서 수업 방을 열 수 없습니다.</h1>
            <p>다른 기기로 관리 권한이 이동했거나 수업 방의 이용 시간이 끝났습니다.</p>
            <a className="command primary wide" href={guestTeacherRoute ? '/?view=guest&resume=1' : '/?view=host-login'}>{guestTeacherRoute ? '교사 코드로 이어하기' : '교사 계정으로 돌아가기'}</a>
          </section>
        </main>
      ) : null}
      {view === 'host' && hostAuthenticated && (!joined || !supabaseConfigured) && !waitingForTeacherRoom && !teacherRoomError && (!remoteRoomId || unavailableRoomId !== remoteRoomId) ? (
        <HostView changeLesson={changeLesson} lessonPending={lessonPending}
          newsFeed={newsFeed}
          marketControls={<>
            {remoteRoomId ? <TeacherDisplayControl key={remoteRoomId} roomId={remoteRoomId} expired={roomExpired} /> : !supabaseConfigured && <section className="city-projector-control" aria-label="교실 앞 화면">
              <div><h2>교실 앞 화면</h2><p>연습 중에는 이 브라우저의 새 창으로 공용 시장을 볼 수 있습니다.</p></div>
              <div className="city-display-options">
                <label><input type="checkbox" checked={marketVisibility.ranks} onChange={(event) => setMarketVisibility({ ...marketVisibility, ranks: event.target.checked })} />순위 공개</label>
                <label><input type="checkbox" checked={marketVisibility.trades} onChange={(event) => setMarketVisibility({ ...marketVisibility, trades: event.target.checked })} />거래 동향 공개</label>
                <button className="command primary" type="button" disabled={roomExpired} onClick={() => {
                  if (!openMarket()) showToast({ title: '공용 시장 창을 열 수 없습니다.', message: '이 사이트의 팝업을 허용한 뒤 다시 시도해 주세요.', tone: 'error' });
                }}><Monitor size={19} aria-hidden="true" />공용 시장 창 열기</button>
              </div>
            </section>}
            <ClassroomGuide />
            {!guestTeacherRoute && teacherUserId && remoteRoomId && <TeacherRoomHistory key={remoteRoomId} ownerId={teacherUserId} roomId={remoteRoomId} />}
            {guestTeacherRoute && remoteRoomId && !roomExpired && <GuestRecoveryControl key={remoteRoomId} roomId={remoteRoomId} />}
          </>}
          roomReady={roomReady}
          roomPin={roomPin}
          hostId={hostId}
          round={round}
          totalRounds={totalRounds}
          phase={phase}
          roomMode={roomMode}
          volatilityMode={volatilityMode}
          corporateRiskEnabled={corporateRiskEnabled}
          economicSeed={economicSeed}
          gameStarted={gameStarted}
          isPaused={isPaused}
          assets={assets}
          teamAccounts={teamAccounts}
          players={players}
          studentStates={studentStates}
          rankingPlayers={displayedPlayers}
          baseRate={baseRate}
          depositRate={openMacroContext?.depositAnnualRate ?? getDepositRate(baseRate)}
          propertyIndex={propertyIndex}
          exchangeRate={exchangeRate}
          unemploymentRate={unemploymentRate}
          priceIndex={priceIndex}
          activeStudent={activeStudent}
          expiresAt={expiresAt}
          roomExpired={roomExpired}
          issueDraft={issueDraft}
          currentRoundEvents={currentRoundEvents}
          triggeredEventsByRound={triggeredEventsByRound}
          activeMacroAlerts={activeMacroAlerts}
          macroTimeline={macroTimeline}
          macroAlertsByRound={macroAlertsByRound}
          pendingMacroAlerts={pendingMacroAlerts}
          initialSeedSensitivity={initialSeedSensitivity}
          latestRoundSummary={latestRoundSummary}
          submissions={submissions}
          syncStatus={syncStatus}
          roundClosing={roundClosing}
          gameFinished={gameFinished}
          finalRoundClosed={finalRoundClosed}
          finalReportsDownloaded={finalReportsDownloaded}
          finalResultsOpen={finalResultsOpen}
          finalResultRows={finalResultRows}
          submittedCount={submittedCount}
          participantCount={participantCount}
          allSubmissionsComplete={allSubmissionsComplete}
          canEndGame={canEndGame}
          resetDialogOpen={resetDialogOpen}
          resetPassword={resetPassword}
          resetError={resetError}
          onCreateRoom={createNewRoom}
          onGameStart={handleGameStart}
          onRoomModeChange={handleRoomModeChange}
          onTotalRoundsChange={handleTotalRoundsChange}
          onVolatilityModeChange={(value) => saveMarketOption('volatilityMode', value)}
          onCorporateRiskEnabledChange={(value) => saveMarketOption('corporateRiskEnabled', value)}
          onIssueDraftChange={setIssueDraft}
          onStartRound={handleStartRound}
          onCloseRound={handleCloseRound}
          onNextRound={handleNextRound}
          onTogglePause={async () => {
            const nextPaused = !isPaused;
            if (remoteRoomId) {
              try {
                await updateRemoteRoom(remoteRoomId, { is_paused: nextPaused }, { phase, current_round: round, is_paused: isPaused });
              } catch (error) {
                setSyncStatus(`일시정지 저장 실패: ${error.message}`);
                await refreshRemoteRoom().catch(() => {});
                return;
              }
            }
            setIsPaused(nextPaused);
          }}
          onEndGame={handleEndGame}
          onRequestReset={handleRequestReset}
          onCancelReset={handleCancelReset}
          onConfirmReset={handleConfirmReset}
          onResetPasswordChange={setResetPassword}
          onRegisterIssue={handleRegisterIssue}
          onCancelIssue={handleCancelIssue}
          onClearIssues={handleClearIssues}
          onRegisterCorporateRisk={handleRegisterCorporateRisk}
          onClearCorporateRisks={handleClearCorporateRisks}
          onStartWithRandomIssues={() => handleStartRound('random')}
          onStartWithRandomIssuesAndCorporateRisk={() => handleStartRound('random-with-corporate')}
          onCloseSubmissions={handleCloseSubmissions}
          onDownloadSubmissions={handleDownloadSubmissions}
          onOpenFinalResults={() => setFinalResultsOpen(true)}
          onCloseFinalResults={() => setFinalResultsOpen(false)}
          salaryPaidRounds={salaryPaidRounds}
          tradeLogs={tradeLogs}
        />
      ) : null}
      {view === 'host' && !hostAuthenticated && !joined ? (
        <HostLoginView
          login={hostLogin}
          mode={authMode}
          error={hostLoginError}
          message={authMessage}
          pending={authPending || authLoading}
          configured={supabaseConfigured}
          onLoginChange={setHostLogin}
          onModeChange={(nextMode) => {
            setAuthMode(nextMode);
            setHostLoginError('');
            setAuthMessage('');
          }}
          onSubmit={handleHostLogin}
          onLocalPractice={handleLocalTeacherPractice}
        />
      ) : null}
      {view === 'student' ? (
        <StudentView seed={economicSeed} onForecast={handleForecast}
          teamIndex={players.find(p=>+p.studentNumber===+studentNumber)?.teamIndex ?? players.filter(p=>p.teamKey===selectedTeamKey).sort((a,b)=>a.studentNumber-b.studentNumber).findIndex(p=>+p.studentNumber===+studentNumber)}
          roomPin={roomPin}
          onRoomPinChange={(value) => {
            setSelectedTeamKey('');
            setPreviewPlayerCount(0);
            setRoomPin(value);
            setRemoteRoomId(null);
            setStudentJoinError('');
          }}
          round={round}
          totalRounds={totalRounds}
          phase={phase}
          roomMode={roomMode}
          assets={assets}
          portfolio={effectivePortfolio}
          cash={effectiveCash}
          deposit={effectiveDeposit}
          depositInterestEarned={effectiveDepositInterestEarned}
          investedPrincipal={investedPrincipal}
          baseRate={baseRate}
          propertyIndex={propertyIndex}
          exchangeRate={exchangeRate}
          unemploymentRate={unemploymentRate}
          priceIndex={priceIndex}
          demandPullCumulative={demandPullCumulative}
          tradeLogs={teamMode ? activeTeam.tradeLogs ?? [] : tradeLogs}
          roundLogs={teamMode ? activeTeam.roundLogs ?? [] : roundLogs}
          reflection={reflection}
          playerCount={playerCount}
          roomFull={roomFull}
          currentRoundEvents={publicCurrentRoundEvents}
          corporateRiskEnabled={corporateRiskEnabled}
          corporateRiskEvents={publicCorporateRiskEvents}
          activeMacroAlerts={activeMacroAlerts}
          macroAlertsByRound={macroAlertsByRound}
          roundResults={roundResults}
          macroTimeline={macroTimeline}
          latestRoundSummary={latestRoundSummary}
          gameFinished={gameFinished}
          gameStarted={gameStarted}
          isPaused={isPaused}
          roundDepositRate={openMacroContext?.depositAnnualRate}
          submittedReport={submittedReport}
          nickname={nickname}
          setNickname={setNickname}
          studentNumber={studentNumber}
          setStudentNumber={setStudentNumber}
          studentPasscode={studentPasscode}
          setStudentPasscode={setStudentPasscode}
          studentJoinError={studentJoinError} joining={joining}
          joinWait={joinWait} cancelWait={() => joinController.current?.abort()}
          joined={joined}
          onJoin={handleStudentJoin}
          teamAccounts={teamAccounts}
          selectedTeamKey={selectedTeamKey}
          setSelectedTeamKey={setSelectedTeamKey}
          activeTeam={activeTeam}
          teamTradeAllowed={teamTradeAllowed}
          onClaimTeamTrade={handleClaimTeamTrade}
          onReleaseTeamTrade={handleReleaseTeamTrade}
          selectedAssetId={selectedAssetId}
          setSelectedAssetId={setSelectedAssetId}
          tradeAmount={tradeAmount}
          setTradeAmount={setTradeAmount}
          depositAmount={depositAmount}
          setDepositAmount={setDepositAmount}
          onBuy={handleBuy}
          onSell={handleSell}
          tradePending={tradePending}
          onDeposit={handleDeposit}
          onWithdrawDeposit={handleWithdrawDeposit}
          submitting={submitting}
          onSubmitReport={handleSubmitReport}
          onReflectionChange={handleReflectionChange}
          roundNotes={roundNotes}
          roundNoteDrafts={roundNoteDrafts}
          roundNoteSaveStates={roundNoteSaveStates}
          onRoundNoteDraftChange={handleRoundNoteDraftChange}
          onRoundNoteSave={handleRoundNoteSave}
          roundReflections={roundReflections}
          onRoundReflectionChange={handleRoundReflectionChange}
          studentConnectionMessage={studentConnectionMessage}
          studentSaveStatus={studentSaveStatus}
        />
      ) : null}
      <AppToast toast={toast} onDismiss={dismissToast} />
    </div>
  );
}
