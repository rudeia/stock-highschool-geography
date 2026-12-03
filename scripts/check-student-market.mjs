import assert from 'node:assert/strict';
import { parseWonAmount, studentMarketNotice } from '../src/lib/studentMarket.js';

for (const value of ['-10,000', '1.5', '1,00', 'abc10', '1e3', '0', '', '9007199254740992']) {
  assert.equal(parseWonAmount(value), 0, String(value));
}
for (const value of [10000, '10000', ' 10,000 ']) assert.equal(parseWonAmount(value), 10000);

const open = { round: 2, phase: 'open', gameStarted: true, events: [] };
assert.match(studentMarketNotice(open).detail, /공개 뉴스가 없/);
assert.match(studentMarketNotice({ ...open, events: [{ title: '금리 인하' }] }).detail, /금리 인하/);
assert.match(studentMarketNotice({ ...open, phase: 'closed' }).title, /2분기 장 마감/);
assert.match(studentMarketNotice({ ...open, isPaused: true }).title, /멈췄/);
assert.match(studentMarketNotice({ ...open, gameFinished: true }).detail, /마지막 분기/);
console.log('학생 금액 입력 및 수업 상태 안내 검증 통과');
