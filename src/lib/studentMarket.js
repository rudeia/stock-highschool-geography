export function parseWonAmount(value) {
  const text = String(value ?? '').trim();
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(text)) return 0;
  const amount = Number(text.replaceAll(',', ''));
  return Number.isSafeInteger(amount) && amount > 0 ? amount : 0;
}

export function studentMarketNotice({ round, phase, gameStarted, gameFinished, isPaused, events }) {
  if (gameFinished) return { title: '수업 거래가 끝났습니다', detail: '마지막 분기 기록과 내 최종 보고서를 확인하세요.' };
  if (!gameStarted) return { title: '교사가 수업을 준비하고 있습니다', detail: '수업이 시작되면 계좌에 초기 자본이 들어옵니다.' };
  if (isPaused) return { title: '수업이 잠시 멈췄습니다', detail: '교사가 수업을 재개하면 거래할 수 있습니다.' };
  if (phase === 'closed') return { title: `${round}분기 장 마감`, detail: '뉴스·계좌에서 정산 결과를 확인하고 투자 판단을 기록하세요.' };
  if (phase === 'closing') return { title: `${round}분기 정산 중`, detail: '마감 가격과 이자를 계산하고 있습니다.' };
  const latest = events.at(-1);
  if (phase === 'open') return { title: `${round}분기 거래 중`, detail: latest ? `공개 뉴스 · ${latest.title}` : '공개 뉴스가 없습니다. 현재 가격과 경제 지표를 보고 거래할 수 있습니다.' };
  return { title: `${round}분기 개장 전`, detail: latest ? `공개 뉴스 · ${latest.title}` : '장이 열리면 시장·주문에서 거래할 수 있습니다.' };
}

export function isStudentOrder(log) {
  return ['매수', '매도', '예금', '예금 해지'].includes(log.type);
}
