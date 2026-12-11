import { isStudentOrder } from './studentMarket.js';
import { rankByReturn } from './marketRules.js';

const koreanClassTime = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
});
function formatClassTime(value) {
  if (value == null || value === '') return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : koreanClassTime.format(date);
}

function escapeCsvCell(value) {
  let text = String(value ?? '');
  if (typeof value === 'string' && /^(?:\s*[=+@-]|[\t\r\n])/.test(text)) text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
}

export function encodeArchiveCsv(rows) {
  return '\ufeff' + rows.map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');
}

const holdingsText = (assets = []) => assets.map((asset) => asset.name + ' ' + asset.shares + '주').join(', ');

// A team shares an account but each participant writes their own learning record.
export function buildArchiveRows({ pin, roomMode, totalRounds, phase, reports, results, prompts }) {
  const mode = roomMode === 'team' ? '모둠전' : '개인전';
  const students = [...reports].sort((a, b) => Number(a.studentNumber) - Number(b.studentNumber));
  const accounts = new Map();
  for (const report of students) {
    const key = report.mode === 'team' && report.teamKey ? report.teamKey : report.nickname;
    if (!accounts.has(key)) accounts.set(key, report);
  }
  const accountLabel = (report) => report.teamName || report.nickname;
  const rows = [
    ['수업 PIN', '수업 방식', '총 분기', '기록 시점', '참여 인원'],
    [pin, mode, totalRounds, phase, students.length],
    [],
    ['계좌 성과', '순위', '계좌', '투입 원금(원)', '총자산(원)', '현금(원)', '예금(원)', '누적 예금 이자(원)', '투자평가액(원)', '명목 수익률(%)', '실질 수익률(%)', '실질 순자산(원)', '보유 상품'],
  ];
  for (const report of rankByReturn([...accounts.values()], (account) => account.returnRate)) {
    rows.push(['성과', report.rank, accountLabel(report), report.investedPrincipal, report.totalAsset, report.cash, report.deposit, report.depositInterestEarned, report.investmentAsset, report.returnRate, report.realReturnRate == null ? '' : Number((report.realReturnRate * 100).toFixed(4)), report.realNetWorth == null ? '' : Math.round(report.realNetWorth), holdingsText(report.portfolio)]);
  }
  rows.push([], ['학생별 최종 후기', '학번', '이름', '계좌', '제출 상태', '제출 시각(한국시간)', '잘한 점', '부족한 점', '다음 계획', '작성 문항 수']);
  for (const report of students) {
    const status = { student: '학생 제출', 'teacher-close': '교사 마감', draft: '미제출 · 저장된 초안' }[report.submissionMethod];
    rows.push(['개인 후기', report.studentNumber, report.nickname, accountLabel(report), status, report.submissionMethod === 'draft' ? '' : formatClassTime(report.submittedAt), report.reflection?.good, report.reflection?.improve, report.reflection?.next, ['good','improve','next'].filter(k=>String(report.reflection?.[k]??'').trim()).length]);
  }
  rows.push([], ['분기별 학습 기록', '분기', '학번', '이름', '계좌', '투자 판단 메모', '체크포인트 질문', '선택한 보기', '서술 응답', '개인 역할', '예상 종목', '예상 방향', '근거', '개장 가격', '마감 가격', '실제 방향', '1천만 원 매수 가정 손익', '1천만 원 예금 가정 이자', '뉴스 전 가격', '반대 결말', '반대 결말 가정 매수 손익']);
  for (const report of students) {
    for (let r = 1; r <= totalRounds; r++) {
      const answer = report.roundReflections?.[r] ?? {};
      const objective = Number.isInteger(answer.selected) && (answer.promptVersion ?? 1) === 1
        ? (prompts[r]?.legacyObjective ?? prompts[r]?.objective)
        : prompts[r]?.objective;
      const f=answer.forecast;
      const result=results.find(item=>Number(item.round)===r)?.pricing?.comparison;
      rows.push(['개인 기록', r, report.studentNumber, report.nickname, accountLabel(report), report.roundNotes?.[r], objective?.question, objective?.options?.[answer.selected], answer.open, f?.role, f?.name ?? result?.name, f?.direction, f?.reason, result?.opening, result?.closing, result?.direction, result?.gain, result?.interest, result?.reference, result?.alternative ? (result.alternative.applied ? '실현' : '무산') : '', result?.alternative?.gain]);
    }
  }
  rows.push([], ['분기별 계좌 마감', '분기', '계좌', '투입 원금(원)', '총자산(원)', '현금(원)', '예금(원)', '명목 수익률(%)', '실질 수익률(%)', '보유 상품', '학생 주문 건수(매매·예금)', '전체 계좌 기록 건수']);
  for (const report of accounts.values()) {
    for (const log of [...(report.roundLogs ?? [])].sort((a, b) => a.round - b.round)) {
      const entries = log.tradeLogsThisRound ?? report.tradeLogs?.filter((trade) => trade.round === log.round) ?? [];
      rows.push(['마감', log.round, accountLabel(report), log.investedPrincipal, log.totalAsset, log.cash, log.deposit, log.nominalReturnRate, log.realReturnRate, log.holdings || holdingsText(log.portfolioSnapshot), entries.filter(isStudentOrder).length, entries.length]);
    }
  }
  rows.push([], ['분기별 보유 상품', '분기', '계좌', '상품', '유형', '보유 수량', '마감 단가(원)', '평가액(원)', '총자산 중 비중(%)']);
  for (const report of accounts.values()) {
    for (const log of [...(report.roundLogs ?? [])].sort((a, b) => a.round - b.round)) {
      for (const item of log.portfolioSnapshot ?? []) {
        rows.push(['분기 보유', log.round, accountLabel(report), item.name, item.type, item.shares, item.price, item.value,
          item.ratio == null ? '' : Number((item.ratio * 100).toFixed(4))]);
      }
    }
  }
  rows.push([], ['거래·자동 정산 기록', '분기', '계좌', '종류', '내용', '주문자 학번', '주문자 이름', '기록 시각(한국시간)']);
  for (const report of accounts.values()) {
    const trades = new Map();
    for (const trade of [...(report.tradeLogs ?? []), ...(report.roundLogs ?? []).flatMap((log) => log.tradeLogsThisRound ?? [])]) {
      trades.set(trade.id ?? JSON.stringify(trade), trade);
    }
    for (const trade of [...trades.values()].sort((a, b) => a.round - b.round)) {
      rows.push([
        isStudentOrder(trade) ? '거래' : '계좌 정산', trade.round, accountLabel(report),
        trade.type, trade.detail, trade.actorStudentNumber, trade.actorName, formatClassTime(trade.timestamp),
      ]);
    }
  }
  rows.push([], ['분기별 시장', '분기', '물가지수', '기준금리', '환율', '뉴스 또는 경보', '결과', '공개 확률(%)', '뉴스 내용', '토론 질문']);
  for (const result of results) {
    const prefix = ['시장', result.round, result.priceIndex, result.macroMove?.nextBaseRate, result.macroMove?.nextExchangeRate];
    const events = (result.events ?? []).map((event) => [
      event.title, event.resultLabel ?? (event.didApply === false ? '미발생' : '발생'),
      event.probability == null ? '' : Math.round(event.probability * 100), event.detail, event.discussionPrompt,
    ]);
    for (const alert of result.macroAlerts ?? []) events.push([alert.title, '거시 경보', '', alert.detail, alert.discussionPrompt]);
    for (const event of events.length ? events : [['선택한 뉴스 없음', '']]) rows.push([...prefix, ...event]);
  }
  return rows;
}
