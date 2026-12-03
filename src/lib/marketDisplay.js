// Current receipts store the consideration and charges in their display text.
function readStockReceipt(log, assets) {
  if (!['매수', '매도'].includes(log.type)) return null;
  const detail = (log.detail ?? '').replace(/₩([\d,]+)/g, '$1원');
  const asset = assets.find(({ name }) => detail.startsWith(name + ' '));
  if (!asset) return null;
  const receipt = detail.slice(asset.name.length).match(/^ [\d,]+주 · (?:(결제|입금) )?([\d,]+)원 \(수수료 ([\d,]+)원(?: · (?:게임 )?거래세 ([\d,]+)원)?\)$/);
  if (!receipt) return null;
  const [, kind, consideration, fee, tax = '0'] = receipt;
  const number = (value) => Number(value.replaceAll(',', ''));
  let amount = number(consideration);
  if (kind === '결제') amount -= number(fee);
  if (log.type === '매도') amount += number(fee) + number(tax);
  return Number.isSafeInteger(amount) && amount > 0 ? { id: asset.id, name: asset.name, amount } : null;
}

export function summarizeMarketTrades(accounts, round, assets) {
  const totals = new Map();
  for (const logs of accounts) {
    const seen = new Set();
    for (const log of logs ?? []) {
      if (Number(log.round) !== round || (log.id && seen.has(log.id))) continue;
      if (log.id) seen.add(log.id);
      const trade = readStockReceipt(log, assets);
      if (!trade) continue;
      const total = totals.get(trade.id) ?? { id: trade.id, name: trade.name, amount: 0, count: 0 };
      total.amount += trade.amount;
      total.count += 1;
      totals.set(trade.id, total);
    }
  }
  return [...totals.values()];
}
