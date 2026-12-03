// Educational rules shared by local practice, teacher settlement and regression tests.
// Currency is integer KRW; rates here are decimal fractions unless named annualRatePercent.
export const RULES_VERSION = 2;
export const INITIAL_CAPITAL = 100_000_000;
export const QUARTER_INCOME = 3_000_000;
export const COMMODITY_NAMES = {
  oilFut: '가상 원유 가격지수',
  grainFut: '가상 곡물 가격지수',
  goldFut: '가상 금 가격지수',
};

export function seededRandom(seed) {
  let state = 2166136261;
  for (const char of String(seed)) state = Math.imul(state ^ char.charCodeAt(0), 16777619);
  return () => {
    state += 0x6D2B79F5;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value ^= value + Math.imul(value ^ (value >>> 7), 61 | value);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

export function normalizeAssetPolicy(asset) {
  const referencePrice = asset.dividendReferencePrice ?? asset.history?.[0] ?? asset.price;
  return {
    ...asset,
    name: COMMODITY_NAMES[asset.id] ?? asset.name,
    dividendReferencePrice: referencePrice,
    annualDividendPerShare: asset.annualDividendPerShare ?? (asset.type === 'stock'
      ? Math.round(referencePrice * (asset.dividendRate ?? 0)) : 0),
  };
}

export function quarterlyDividendPerShare(asset, round) {
  if (asset.type !== 'stock' || asset.delisted || round < 1) return 0;
  const annual = normalizeAssetPolicy(asset).annualDividendPerShare;
  const quarter = ((round - 1) % 4) + 1;
  const declared = Math.floor(annual * quarter / 4) - Math.floor(annual * (quarter - 1) / 4);
  // A distressed company cannot distribute more than its remaining modeled value.
  return Math.max(0, Math.min(declared, Math.floor(asset.price) - 1));
}

export function dividendPayout(portfolio, assets, round) {
  const breakdown = assets.flatMap((asset) => {
    const shares = Number(portfolio?.[asset.id] ?? 0);
    const dividendPerShare = quarterlyDividendPerShare(asset, round);
    return shares > 0 && dividendPerShare > 0 ? [{
      id: asset.id, name: asset.name, shares, tier: asset.dividendTier,
      rate: asset.dividendRate, dividendPerShare,
      totalDividend: shares * dividendPerShare, exDividendDrop: dividendPerShare,
    }] : [];
  });
  return {
    totalDividend: breakdown.reduce((sum, row) => sum + row.totalDividend, 0),
    exDividendByAsset: Object.fromEntries(assets.map((asset) => [asset.id, quarterlyDividendPerShare(asset, round)])),
    breakdown,
  };
}

export function exDividendAssets(assets, round) {
  return assets.map((asset) => {
    const drop = quarterlyDividendPerShare(asset, round);
    const price = asset.price - drop;
    return { ...asset, price, history: [...asset.history.slice(0, -1), price] };
  });
}

function accountLog(round, type, detail, suffix) {
  return { id: `rules-v2:${round}:${suffix}`, round, type, detail };
}

export function fundAccount(account, round = 1, priceIndex = 1) {
  if (account.initialCapitalGranted) return account;
  return {
    ...account,
    cash: Number(account.cash ?? 0) + INITIAL_CAPITAL,
    initialCapitalGranted: true,
    contributedPrincipal: INITIAL_CAPITAL,
    tradeLogs: [{ ...accountLog(round, '초기 자본', '초기 자본 +100,000,000원', 'capital'), contribution: INITIAL_CAPITAL, priceIndex }, ...(account.tradeLogs ?? [])],
  };
}

export function payRoundIncome(account, round, memberCount = 1, priceIndex = 1) {
  const funded = fundAccount(account, round, priceIndex);
  if (funded.bankrupt || (funded.salaryPaidRounds ?? []).includes(round)) return funded;
  const amount = QUARTER_INCOME * memberCount;
  return {
    ...funded,
    cash: funded.cash + amount,
    contributedPrincipal: (funded.contributedPrincipal ?? INITIAL_CAPITAL) + amount,
    salaryPaidRounds: [...(funded.salaryPaidRounds ?? []), round],
    tradeLogs: [{ ...accountLog(round, '월급', `분기 투자 가능 소득 +${amount.toLocaleString('ko-KR')}원`, 'income'), contribution: amount, priceIndex }, ...(funded.tradeLogs ?? [])],
  };
}

export function lifetimeDepositInterest(reported, tradeLogs = []) {
  const byRound = new Map();
  for (const log of tradeLogs) {
    if (log.type !== '예금 이자' || !/^rules-v2:\d+:deposit-interest$/.test(log.id)) continue;
    const match = String(log.detail).match(/\+([\d,]+)원/);
    if (match) byRound.set(log.id, Number(match[1].replaceAll(',', '')));
  }
  return Math.max(Number(reported ?? 0), [...byRound.values()].reduce((total, amount) => total + amount, 0));
}

export function settleAccount(account, { round, assets, annualRatePercent }) {
  if (Number(account.lastSettledRound ?? 0) >= round || account.bankrupt) return account;
  const payout = dividendPayout(account.portfolio, assets, round);
  const depositInterest = Math.round(Number(account.deposit ?? 0) * annualRatePercent / 400);
  const bondRows = assets.flatMap((asset) => {
    const shares = Number(account.portfolio?.[asset.id] ?? 0);
    if (asset.type !== 'bond' || asset.delisted || shares <= 0) return [];
    const amount = Math.round(shares * (asset.faceValue ?? 0) * (asset.couponRate ?? 0));
    return amount > 0 ? [{ ...asset, amount, shares }] : [];
  });
  const logs = [
    ...(depositInterest ? [accountLog(round, '예금 이자', `분기 복리 이자 +${depositInterest.toLocaleString('ko-KR')}원`, 'deposit-interest')] : []),
    ...bondRows.map((row) => accountLog(round, '채권 이자', `${row.name} ${row.shares}주 · +${row.amount.toLocaleString('ko-KR')}원`, `coupon:${row.id}`)),
    ...payout.breakdown.map((row) => accountLog(round, '배당 지급', `${row.name} ${row.shares}주 · 배당 +${row.totalDividend.toLocaleString('ko-KR')}원 · 배당락 ${row.exDividendDrop}원/주`, `dividend:${row.id}`)),
  ];
  return {
    ...account,
    cash: Number(account.cash ?? 0) + payout.totalDividend + bondRows.reduce((sum, row) => sum + row.amount, 0),
    deposit: Number(account.deposit ?? 0) + depositInterest,
    depositInterestEarned: lifetimeDepositInterest(account.depositInterestEarned, account.tradeLogs) + depositInterest,
    lastDividendRound: round,
    lastSettledRound: round,
    tradeHolder: null,
    tradeHolderExpiresAt: null,
    tradeLogs: [...logs, ...(account.tradeLogs ?? [])],
  };
}

// Each new capital/income entry stores the purchasing power at the time it was paid.
// Older rooms can reconstruct quarterly contributions from their closing balance sheets.
export function accountPurchasingPower({ totalAsset, investedPrincipal, priceIndex = 1, tradeLogs = [], roundLogs = [], roundResults = [], round }) {
  const principal = Number(investedPrincipal) || 0;
  const contributions = tradeLogs.filter((log) => log.contribution > 0 && log.priceIndex > 0);
  let realPrincipal = contributions.reduce((sum, log) => sum + log.contribution / log.priceIndex, 0);
  const recorded = contributions.reduce((sum, log) => sum + Number(log.contribution), 0);
  if (recorded !== principal) {
    const indices = new Map([...roundResults, ...roundLogs].filter((log) => log.priceIndex > 0)
      .map((log) => [Number(log.round), Number(log.priceIndex)]));
    const snapshots = new Map(roundLogs.filter((log) => Number.isFinite(log.investedPrincipal))
      .map((log) => [Number(log.round), log.investedPrincipal]));
    const lastRound = round ?? Math.max(1, ...indices.keys(), ...snapshots.keys());
    snapshots.set(lastRound, principal);
    let previous = 0;
    realPrincipal = 0;
    for (const [quarter, cumulative] of [...snapshots].sort(([a], [b]) => a - b)) {
      if (quarter > lastRound) continue;
      // An unrecorded closing CPI in older rooms falls back to the last available one.
      const priorRound = Math.max(0, ...[...indices.keys()].filter((key) => key < quarter));
      realPrincipal += (cumulative - previous) / (indices.get(priorRound) || 1);
      previous = cumulative;
    }
  }
  const realNetWorth = totalAsset / (priceIndex > 0 ? priceIndex : 1);
  const realGain = realNetWorth - realPrincipal;
  return { realPrincipal, realNetWorth, realGain, realReturnRate: realPrincipal > 0 ? realGain / realPrincipal : 0 };
}

// Rank by the percentage displayed to the class, with competition ranking for ties.
const rankRateFormat = new Intl.NumberFormat('en-US', { useGrouping: false, maximumFractionDigits: 1 });
export function rankByReturn(rows, getRate = (row) => row.nominalReturnRate ?? row.returnRate ?? 0) {
  const sorted = rows.map((row) => ({ row, rate: Number(rankRateFormat.format(getRate(row))) }))
    .sort((a, b) => b.rate - a.rate);
  let rank = 0;
  return sorted.map(({ row, rate }, index) => {
    if (index === 0 || rate !== sorted[index - 1].rate) rank = index + 1;
    return { ...row, rank };
  });
}

export function expectationCorrection(actual = {}, expected = {}) {
  return Object.fromEntries([...new Set([...Object.keys(actual), ...Object.keys(expected)])].map((key) => [
    key, (1 + (actual[key] ?? 0)) / (1 + (expected[key] ?? 0)) - 1,
  ]));
}

export function repriceForExpectation(assets, impact) {
  return assets.map((asset) => asset.delisted ? asset : {
    ...asset,
    price: Math.max(1, Math.round(asset.price * (1 + (impact[asset.id] ?? 0)))),
  });
}

export function computeQuarterInflation({ baseRate, exchangeMove, unemploymentDelta, eventKeys = [], sensitivity = 1 }) {
  // Economic scenarios drive CPI. Student wealth/returns are deliberately not inputs.
  const baseline = Math.pow(1.02, 1 / 4) - 1;
  const demand = -unemploymentDelta * 0.004;
  const supply = (eventKeys.includes('oil-supply-shock') ? 0.004 : 0)
    + (eventKeys.includes('grain-shock') ? 0.003 : 0)
    + (eventKeys.includes('inflation-rebound') ? 0.004 : 0)
    - (eventKeys.includes('inflation-cool') ? 0.006 : 0);
  const currency = exchangeMove * 0.04;
  const policy = -(baseRate - 3) * 0.0008; // Previous/start-of-quarter rate, not the announcement's new rate.
  const rate = Math.min(0.04, Math.max(-0.02, (baseline + demand + supply + currency + policy) * sensitivity));
  return { rate, baseline, demand, supply, currency, policy, sensitivity };
}

export function concentrationFeedback({ cash, deposit, holdings }) {
  const investments = holdings.reduce((sum, row) => sum + row.value, 0);
  const total = cash + deposit + investments;
  const top = holdings.reduce((largest, row) => row.value > largest.value ? row : largest, { value: 0, label: '' });
  const ratio = total > 0 ? top.value / total : 0;
  const score = investments === 0 ? null : Math.max(0, Math.min(100, Math.round(100 * (1 - holdings.reduce((sum, row) => sum + (row.value / investments) ** 2, 0)))));
  return {
    status: ratio > 0.6 ? 'red' : ratio > 0.4 ? 'amber' : 'green',
    label: investments === 0 ? '투자 상품 미보유 · 현금·예금으로 대기 중'
      : ratio > 0.6 ? `${top.label} 비중 ${Math.round(ratio * 100)}% · 단일종목 집중 위험`
        : ratio > 0.4 ? `${top.label} 비중 ${Math.round(ratio * 100)}% · 비중을 점검하세요`
          : '단일종목 집중도가 높지 않습니다',
    score,
    note: '현금은 가격 변동이 작지만 물가 상승 시 구매력이 줄 수 있습니다. 업종·자산군 위험도 함께 확인하세요.',
  };
}
