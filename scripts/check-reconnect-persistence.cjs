const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const source = fs.readFileSync(path.join(__dirname, '..', 'src', 'lib', 'supabaseRoomStore.js'), 'utf8');
function functionSource(name) {
  const start = source.indexOf(`export async function ${name}`);
  const end = source.indexOf('\nexport ', start + 1);
  assert(start >= 0, `Missing ${name}`);
  return source.slice(start, end < 0 ? source.length : end);
}
const learningSave = functionSource('upsertRemoteStudentState');
assert(learningSave.includes('.update({'));
for (const field of ['cash:', 'deposit:', 'portfolio:', 'salary_paid_rounds:', 'trade_logs:', 'last_settled_round:']) {
  assert(!learningSave.includes(field), `A browser save must not overwrite server finances: ${field}`);
}
assert(functionSource('registerRemotePlayer').includes("rpc('enter_classroom'"));
assert(functionSource('executeRemoteClassOrder').includes("seatRequest(roomId, 'order'"));
assert(functionSource('commitRemoteClassClose').includes("marketRpc('commit_class_close'"));
assert(functionSource('executeRemoteClassOrder').includes('p_request_id: requestId'));
assert(!functionSource('upsertRemotePlayer').includes('total_asset:'));
console.log('재접속 저장 구조 통과: 서버 계좌 생성 · 학습 저장과 금융 상태 분리 · 주문 요청 ID · 원자 정산 RPC');

// Restore both the signed-off classroom snapshot and the older direct shape.
const adapter = source.slice(source.indexOf('function fromSubmissionRow('), source.indexOf('function toRoundResultRow('));
const restoreReport = Function('accountPurchasingPower', 'lifetimeDepositInterest', adapter + '\nreturn fromSubmissionRow;')(() => ({}), () => 0);
const pricing = { comparison: { id: 'oilFut', direction: '하락' } };
const restored = restoreReport({round_results:[{round:1,macroMove:{pricing}},{round:2,pricing},{round:3}]});
assert.deepEqual(restored.roundResults.map(r=>r.pricing), [pricing, pricing, null]);
