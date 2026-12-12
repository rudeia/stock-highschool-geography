// Every chapter points to an existing event. Outcomes are settled by the market,
// never by the story. The focus is a price direction, not a suggested purchase.
const chapter = (event, asset, title, detail, question, reasons, talk) =>
  ({ event, asset, title, detail, question, reasons: [...reasons, '이미 가격에 반영'], talk });

export const lessons = {
  energy: {
    title: '세계 에너지 위기', subject: '세계시민과 지리', lead: '서울행 항공권 가격은 산유국 회의에서 결정될까?',
    chapters: [
      chapter('oil-supply-shock','oilFut','산유국, 감산 연장 논의','다음 달 한국에 들어올 원유 물량이 줄 수 있습니다. 정유사가 확보한 물량은 두 달치입니다. 아직 합의 소식은 없습니다.','이미 움직인 원유 가격, 지금보다 더 오를까?',['공급 감소','합의 불확실성'],'산유국이 합의하기 전에도 유가가 움직인 이유는?'),
      chapter('war-risk','air','해상 운송로에 긴장 고조','주요 항로를 지나는 유조선의 보험료가 오를 수 있습니다. 스카이항공은 여름 항공권을 이미 팔았고 연료 계약은 다음 달입니다.','항공사가 연료비 부담을 손님에게 넘길 수 있을까?',['운송 비용','기존 운임 계약'],'기름값에 변화가 없어도 항공사의 비용이 오르는 경로는?'),
      chapter('fx-spike','usdKrw','수입업체, 달러 확보 경쟁','연료 대금 결제일을 앞두고 달러를 사려는 수입업체가 늘었습니다. 반대로 수출기업은 달러를 언제 원화로 바꿀지 고민하고 있습니다.','원유값이 같아도 원화로 내는 돈은 달라질까?',['달러 수요','수출 대금 환전'],'같은 환율 변화가 수입 업체와 수출 업체에 어떤 차이를 만들까?'),
      chapter('oil-supply-relief','oilFut','새 공급처에서 유조선 출항 준비','대체 공급처를 찾은 정유사가 새 항로를 검토합니다. 선적이 예정대로 이뤄질지는 아직 모릅니다.','추가 공급 소식에 유가는 어디로 움직일까?',['공급처 다변화','운송 지연'],'한국이 여러 지역에서 원유를 들여오는 이유를 네 분기의 선택과 연결해 보자.'),
    ],
  },
  ai: {
    title: 'AI 열풍과 반도체', subject: '통합사회2', lead: 'AI가 뜨면 관련 기업의 주가는 모두 오를까?',
    chapters: [
      chapter('us-rally','core','미국 기술주에 쏠리는 자금','데이터센터 운영사들이 서버 증설 계획을 내놓았습니다. 코어실리콘의 칩 주문으로 이어질지는 아직 불확실합니다.','새 주문 기대와 비싸진 가격 중 무엇이 더 클까?',['서버 수요','과열 우려'],'시장이 기대한 주문량과 실제 주문량이 다르면 어떤 일이 생길까?'),
      chapter('korea-export','kospi','한국 수출기업, 주문 확대 기대','해외 바이어들이 부품 견적을 요청했습니다. 일부 기업은 공장 가동 시간을 늘릴지 고민합니다.','일부 기업의 호재가 시장 전체로 번질까?',['수출 확대','업종별 차이'],'개별 기업과 여러 기업을 묶은 상품의 반응을 비교해 보자.'),
      chapter('rare','core','핵심 광물 수출 심사 강화 논의','반도체 부품 업체가 납기를 다시 따지고 있습니다. 대체 조달처를 찾는 동안 쓸 재고가 관건입니다.','칩 수요가 많아도 공급이 막히면 어떻게 될까?',['원료 부족','대체 공급처'],'광물 생산지의 정책이 먼 나라의 기술기업에 영향을 주는 경로는?'),
      chapter('us-regulation','sp500','기술기업 규제안 심의','신기술을 둘러싼 규제안이 심의에 올랐습니다. 기업마다 대응 비용이 다를 수 있습니다.','기술주와 미국 시장 전체의 반응은 같을까?',['규제 비용','분산 효과'],'한 종목을 고른 사람과 지수를 고른 사람의 위험은 어떻게 달랐나?'),
    ],
  },
  inflation: {
    title: '물가가 뛰는 도시', subject: '통합사회2', lead: '잔액이 늘었는데 살 수 있는 물건은 줄었다면?',
    chapters: [
      chapter('growth-boom','kospi','주말 상권에 손님이 돌아왔다','식당과 공연장 예약이 늘었습니다. 기업들은 인력을 늘리기 전에 소비 회복이 오래갈지 지켜봅니다.','소비가 늘면 기업 이익도 늘어날까?',['소비 회복','인건비 부담'],'매출과 이익이 다르게 움직이는 상황을 찾아보자.'),
      chapter('grain-shock','grainFut','곡창 지대, 가뭄 경보','곡물 수확량 전망이 흔들리자 제빵업체들이 다음 계약을 서두릅니다. 비축량은 지역마다 다릅니다.','오늘의 가뭄이 내일 빵값에 반영될까?',['수확량 감소','비축 물량'],'제빵업체가 가격을 올리지 않으면 누가 비용을 부담할까?'),
      chapter('rate-up','realty','중앙은행, 금리 인상 검토','물가를 잡기 위해 기준금리를 올릴 수 있다는 관측이 나왔습니다. 대출로 집을 사려던 가구들은 월 상환액을 다시 계산합니다.','대출비용이 바뀌면 부동산 수요는?',['이자 부담','주택 수요'],'예금자와 대출자의 입장을 바꿔 생각해 보자.'),
      chapter('recession-risk','kospi','도시 곳곳에서 소비 둔화 신호','상점들이 할인 행사에 들어갑니다. 물가 부담은 줄어도 기업의 매출이 줄 수 있습니다.','지갑을 닫는 사람이 늘면 기업은 어떻게 될까?',['소비 위축','할인 효과'],'내 자산의 명목수익률과 실제 구매력은 왜 달랐을까?'),
    ],
  },
  defense: {
    title: '위기 속 자산 지키기', subject: '통합사회2', lead: '한 번의 큰 수익과 네 번의 꾸준한 방어, 무엇을 택할까?',
    chapters: [
      chapter('deposit-special','bank','은행권, 예금 유치 경쟁','은행들이 자금 확보 경쟁에 나섭니다. 자금이 늘어도 예금 이자 부담이 커질 수 있습니다. 이번 소식은 모의 계좌의 별도 특판을 뜻하지 않습니다.','은행은 예금이 많이 들어오면 무조건 좋을까?',['자금 확보','이자 비용'],'현금과 예금의 차이를 이번 분기 이자로 설명해 보자.'),
      chapter('us-yield-spike','usBond','미국 국채 금리 상승 전망','새로 발행되는 채권에서 더 많은 이자를 받을 수 있다는 전망이 나옵니다. 이전에 발행한 채권의 약정 이자는 같습니다.','기존 채권의 매력은 어떻게 달라질까?',['새 채권 금리','안전자산 수요'],'약정 이자를 받았는데도 채권 평가액이 줄 수 있을까?'),
      chapter('em-credit-stress','argBond','신흥국 외채 상환 우려','달러 부채를 갚아야 하는 국가들이 자금을 마련하고 있습니다. 투자자들은 높은 이자와 상환 가능성을 함께 따집니다.','높은 이자만으로 신용 위험을 감수할까?',['신용 위험','높은 이자'],'두 나라의 국채가 다른 방향으로 움직일 수 있는 이유는?'),
      chapter('peace-progress','goldFut','평화 회담 재개 소식','오랫동안 이어진 갈등의 당사국이 협상에 나섭니다. 회담 결과가 발표되기 전까지 투자자들의 판단은 엇갈립니다.','불안이 줄면 금을 찾는 사람은 어떻게 될까?',['위험 완화','협상 결렬 가능성'],'가장 큰 손실을 줄이는 데 도움이 된 선택은 무엇이었나?'),
    ],
  },
};

export const directions = ['상승', '하락', '보합', '판단 보류'];
export const roles = ['경제 지표 확인', '산업 영향 분석', '손실 위험 점검', '모둠 주문 정리'];
// Preserve the four core roles in smaller groups. Extra members rotate
// discussion tasks without taking the same job as the first four.
const discussionRoles = ['뉴스 근거 발표', '다른 투자안 비교', '모둠 의견 종합', '다음 분기 질문 정리'];
export function roleFor(index, round) {
  const seat = Math.max(0, Number(index) || 0);
  const jobs = seat < roles.length ? roles : discussionRoles;
  return jobs[(seat + Number(round) - 1) % jobs.length];
}
export const stages = ['우리 반 예상', '사건 결과', '가격 공개', '시장 전체'];
export function showStage(seed, round) {
  const reveal = seed?.reveal;
  if (reveal?.round === round && stages[reveal.step]) return reveal.step;
  return lessons[seed?.lesson] ? 0 : 3;
}
export function lessonQuestion(key, round, events, assets) {
  const chapter = lessons[key]?.chapters[round-1];
  const active = events.find(e=>e.published !== false);
  const matches = chapter && (active?.templateId ?? active?.id) === chapter.event && (!active.title || active.title === chapter.title);
  const focus = matches ? chapter.asset : Object.keys(active?.impact || {}).find(id=>assets.some(a=>a.id===id && !a.delisted));
  const asset = assets.find(a=>a.id===focus && !a.delisted) || assets.find(a=>a.id==='kospi') || assets.find(a=>!a.delisted);
  if (!asset) return null;
  return {
    ...(matches ? chapter : {
      title:active?.title || '뉴스 없는 시장', detail:active?.detail || '추가 뉴스가 없는 날에도 가격은 움직입니다. 예금과 비교해 보세요.',
      question:active ? '이 소식은 지금 가격에 얼마나 반영됐을까?' : '시장이 조용한 분기, 현금으로 기다릴까?',
      reasons:active ? ['기업 실적','비용 변화','기대 반영','경제 지표'] : ['시장 변동','금리 수준','위험 분산'],
      talk:active?.discussionPrompt || '이번 분기의 선택을 예금이나 현금 보유와 비교해 보자.',
    }), asset,
  };
}

export function lessonResult(topic, opening, closing, rate, perUnit=0) {
  if (!topic || !(opening>0) || !(closing>=0)) return null;
  const units=Math.floor(10000000/(opening*1.0025));
  const movement=(closing/opening-1)*100;
  return {name:topic.asset.name, id:topic.asset.id, opening, closing, movement,
    direction:directions[closing>opening?0:closing<opening?1:2], units,
    reference:topic.asset.openingReferencePrice ?? opening,
    gain:(closing-opening)*units+Math.round(perUnit*units)-Math.round(opening*units*.0025),
    interest:Math.round(10000000*rate/400), rate, perUnit, talk:topic.talk};
}

export function forecastSummary(records,round,closed){
  const rows=records.map(s=>s.roundReflections?.[round]?.forecast).filter(f=>directions.includes(f?.direction));
  const counts=directions.map(d=>rows.filter(f=>f.direction===d).length);
  return {count:rows.length, votes: closed && rows.length>=5 && counts.every(n=>!n || n>=3) ? counts : null};
}

// Result headlines are only used for the built-in article. A teacher's own story keeps its text.
const outcomes = {
  'oil-supply-shock':['산유국, 감산 연장에 합의','감산 합의 결렬, 다음 달에도 현재 물량 유지'],
  'war-risk':['해상 운송 위험 커져, 유조선 보험료 인상','항로 안전 협상 타결, 보험료 인상 보류'],
  'fx-spike':['달러 수요 급증, 수입 대금 부담 커져','수출기업의 달러 매도로 수급 불안 완화'],
  'oil-supply-relief':['추가 원유 선적 완료, 공급 부족 완화','선적 일정 연기, 추가 공급은 다음 분기로'],
  'us-rally':['미국 기술주에 매수세, 서버 투자 기대 확산','투자 계획 재검토, 기술주 매수세 주춤'],
  'korea-export':['견적 요청이 실제 주문으로, 한국 수출 호조','바이어의 계약 연기, 수출 기대 후퇴'],
  rare:['핵심 광물 통관 지연, 부품 업체 납기 비상','핵심 광물 예외 승인, 예정대로 공급'],
  'us-regulation':['기술기업 규제안 통과, 대응 비용 증가','규제안 표결 연기, 현행 제도 유지'],
  'growth-boom':['소비 회복이 고용과 신규 투자로 확산','주말 특수 끝나자 매장 방문객 다시 감소'],
  'grain-shock':['가뭄 피해 확인, 곡물 수확량 전망 하향','뒤늦은 비로 작황 회복, 수확 전망 유지'],
  'rate-up':['기준금리 인상, 변동금리 대출 부담 증가','중앙은행, 이번 분기 인상 보류'],
  'recession-risk':['소비 부진 장기화, 기업 매출 전망 하향','할인 행사 뒤 소비 회복, 침체 우려 완화'],
  'deposit-special':['은행권 특판 경쟁 본격화, 자금 조달 비용 상승','특판 경쟁 조기 종료, 추가 인상 보류'],
  'us-yield-spike':['미국 신규 국채 금리 상승, 기존 채권 매력 하락','국채 매수 수요 회복, 금리 급등 우려 완화'],
  'em-credit-stress':['외채 상환 부담 증가, 신흥국 신용 위험 확대','외화 자금 확보, 이번 분기 상환 우려 완화'],
  'peace-progress':['평화 협상 진전, 불확실성 완화','공동 성명 무산, 긴장 해소는 다음 회담으로'],
};
export function outcomeStory(lesson, round, item) {
  const chapter = lessons[lesson]?.chapters[round-1];
  if (!chapter || !item || !['실현','무산'].includes(item.result)) return null;
  if (item.title !== chapter.title && item.title !== chapter.title+' 무산 · 기대 재평가') return null;
  return outcomes[chapter.event]?.[item.result==='실현' ? 0 : 1] ?? null;
}
