import { lessons, outcomeStory, lessonResult, lessonQuestion, forecastSummary, showStage } from '../src/lib/lessonPlan.js';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { parse } from '@babel/parser';
import generateModule from '@babel/generator';
import * as rules from '../src/lib/marketRules.js';
import { summarizeMarketTrades } from '../src/lib/marketDisplay.js';const generate = generateModule.default ?? generateModule;
const ast = parse(fs.readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8'), { sourceType: 'module', plugins: ['jsx'] });
const declarations = new Map();
for (const node of ast.program.body) {
  if (node.type === 'FunctionDeclaration') declarations.set(node.id.name, node);
  if (node.type === 'VariableDeclaration') for (const declaration of node.declarations) if (declaration.id.type === 'Identifier') declarations.set(declaration.id.name, node);
}
const roots = ['confirmedArchive','replayLesson','initialTradableAssets','scenarioEvents','resolveRoundScenario', 'priceRoundScenario', 'expectedRoundPricing', 'moveAssetsLocally', 'getPassiveMarketMove', 'buildFinalResultRows', 'buildFinalSubmissionReport'];
const selected = new Set();
function walk(value) {
  if (!value || typeof value !== 'object') return;
  if (value.type === 'Identifier' && declarations.has(value.name)) select(value.name);
  for (const child of Object.values(value)) if (Array.isArray(child)) child.forEach(walk); else if (child && typeof child === 'object') walk(child);
}
function select(name) { const node = declarations.get(name); if (!node || selected.has(node)) return; selected.add(node); walk(node); }
roots.forEach(select);
const source = ast.program.body.filter((node) => selected.has(node)).map((node) => generate(node).code).join('\n');
const engine = Function("lessonResult", ...Object.keys(rules), `${source}\nreturn {${roots.join(',')}};`)(lessonResult, ...Object.values(rules));
const near = (actual, expected, message) => assert(Math.abs(actual - expected) < 1e-8, `${message}: ${actual} != ${expected}`);

const stock = rules.normalizeAssetPolicy({ id:'test',name:'검증주',type:'stock',size:'large',price:10000,history:[10000],dividendRate:0.04,dividendTier:'stable' });
const bond = { id:'bond',name:'검증채',type:'bond',price:100000,history:[100000],faceValue:100000,couponRate:0.012 };
const baseAccount = rules.payRoundIncome(rules.fundAccount({cash:0,deposit:10000000,portfolio:{test:10,bond:2}}),1);
const account = rules.settleAccount(baseAccount,{round:1,assets:[stock,bond],annualRatePercent:5});
assert.equal(account.cash-baseAccount.cash,1000+2400);
assert.equal(account.deposit-baseAccount.deposit,125000);
assert.deepEqual(rules.settleAccount(account,{round:1,assets:[stock,bond],annualRatePercent:5}),account);
assert.deepEqual(rules.payRoundIncome(baseAccount,1),baseAccount);
const ex = rules.exDividendAssets([stock],1)[0];
assert.equal(ex.price,9900);
assert.equal(ex.price*10+rules.dividendPayout({test:10},[stock],1).totalDividend,100000);
assert.equal(rules.exDividendAssets([stock],1)[0].price,ex.price,'unheld stocks also go ex dividend');
assert.equal(rules.dividendPayout({},[stock],1).totalDividend,0);
const tiny = {...stock,annualDividendPerShare:403};
assert.equal([1,2,3,4].reduce((sum,round)=>sum+rules.quarterlyDividendPerShare(tiny,round),0),403);
const distressed = {...stock,price:10};
assert.equal(rules.exDividendAssets([distressed],1)[0].price+rules.dividendPayout({test:1},[distressed],1).totalDividend,10);
assert.equal(rules.normalizeAssetPolicy({...stock,id:'oilFut'}).name,'가상 원유 가격지수');

const baseline = { startBaseRate:3,startPropertyIndex:250000,startExchangeRate:1350,startUnemploymentRate:3.5,randomMacroImpact:{baseRateDelta:0,propertyMove:0,exchangeMove:0,unemploymentDelta:0} };
const assets=[stock,bond];
const news={id:'news',templateId:'custom',title:'신사업 승인',impact:{test:0.1},probability:0.8,published:true};
const args={assets,events:[news],alerts:[],baseline,economicSeed:{issueIntensity:1}};
const expected=engine.expectedRoundPricing(args);
const actual=engine.priceRoundScenario({...args,events:engine.resolveRoundScenario([news],[true],assets)});
const failure=engine.priceRoundScenario({...args,events:engine.resolveRoundScenario([news],[false],assets)});
const opening=rules.repriceForExpectation(assets,expected.expectedImpact);
const successCorrection=rules.expectationCorrection(actual.totalImpact,expected.expectedImpact);
near(opening[0].price*(1+successCorrection.test),stock.price*(1+actual.totalImpact.test),'no double pricing');
const failedCorrection=rules.expectationCorrection(failure.totalImpact,expected.expectedImpact);
near(opening[0].price*(1+failedCorrection.test),stock.price,'failure unwinds expectation');
near(rules.expectationCorrection(actual.totalImpact,actual.totalImpact).test,0,'expected result has no new shock');
const certain = engine.expectedRoundPricing({...args,events:[{...news,probability:1}]});
near(certain.expectedImpact.test,actual.totalImpact.test,'certain news fully priced');
const conflicting = [{...news,id:'up',templateId:'rate-up',impact:{test:0.2}},{...news,id:'down',templateId:'rate-down',impact:{test:-0.1}}];
const expectation = engine.expectedRoundPricing({...args,events:conflicting});
let explicit=0;
for(let mask=0;mask<4;mask++){
 const flags=[Boolean(mask&1),Boolean(mask&2)];
 const probability=flags.reduce((p,flag)=>p*(flag?0.8:0.2),1);
 explicit+=probability*(engine.priceRoundScenario({...args,events:engine.resolveRoundScenario(conflicting,flags,assets)}).totalImpact.test ?? 0);
}
near(expectation.expectedImpact.test,explicit,'conflicting scenarios averaged after resolution');
assert.deepEqual(Array.from({length:10},rules.seededRandom('retry')),Array.from({length:10},rules.seededRandom('retry')));
const inflationArgs={baseRate:3,exchangeMove:0.02,unemploymentDelta:0.1,eventKeys:['oil-supply-shock'],sensitivity:1};
assert.deepEqual(rules.computeQuarterInflation({...inflationArgs,aggregateReturn:0.9}),rules.computeQuarterInflation({...inflationArgs,aggregateReturn:-0.9}));
assert(rules.computeQuarterInflation({baseRate:8,exchangeMove:-0.1,unemploymentDelta:0.5,eventKeys:['inflation-cool']}).rate<0);
assert(!rules.concentrationFeedback({cash:100000000,deposit:0,holdings:[]}).label.includes('위험'));
assert.equal(rules.concentrationFeedback({cash:0,deposit:0,holdings:[{label:'한 종목',value:100}]}).status,'red');

for(const totalRounds of [4,12])for(const mode of ['individual','team']){
 let account=rules.fundAccount({cash:0,deposit:10000000,portfolio:{test:10,bond:2}});
 const members=mode==='team'?3:1;
 for(let round=1;round<=totalRounds;round++){
  account=rules.payRoundIncome(account,round,members);
  account=rules.settleAccount(account,{round,assets,annualRatePercent:5});
 }
 assert.equal(account.salaryPaidRounds.length,totalRounds);
 assert.equal(account.contributedPrincipal,100000000+3000000*members*totalRounds);
 assert.equal(account.lastSettledRound,totalRounds);
 assert.equal(account.tradeLogs.filter(log=>log.type==='채권 이자').length,totalRounds);
 assert.equal(account.tradeLogs.filter(log=>log.type==='배당 지급').length,totalRounds);
}
console.log('Classroom rules passed: shared settlement · dividend conservation · expectations/conflicts · deterministic retries · independent CPI · 4/12 individual/team');

// Exercise the same account rows used by the teacher's checkpoint, close table and CSV.
const members = Array.from({ length: 4 }, (_, index) => ({ studentNumber: index + 1, name: '학생' + index, teamKey: 'a' }));
let noTrades = rules.fundAccount({ key: 'a', name: '모둠 A', cash: 0, deposit: 0, portfolio: {} });
for (let r = 1; r <= 4; r++) noTrades = rules.payRoundIncome(noTrades, r, 4, 1 + (r - 1) / 100);
const closeRows = engine.buildFinalResultRows({ roomMode: 'team', players: members, teamAccounts: [noTrades, { key: 'empty' }], assets: [], round: 4, gameStarted: true, phase: 'closed', priceIndex: 1.04 });
assert.equal(closeRows.length, 1);
assert.equal(closeRows[0].totalAsset, 148000000);
assert.equal(closeRows[0].investedPrincipal, 148000000);
assert.equal(closeRows[0].nominalReturnRate, 0);
const realPrincipal = 100000000 + [1, 1.01, 1.02, 1.03].reduce((sum, cpi) => sum + 12000000 / cpi, 0);
near(closeRows[0].realPrincipal / realPrincipal, 1, 'salary installments converted at payment CPI');
const report = engine.buildFinalSubmissionReport({ ...noTrades, nickname: '학생', investedPrincipal: noTrades.contributedPrincipal, assets: [], roundLogs: [], priceIndex: 1.04 });
near(report.realReturnRate * 100, closeRows[0].realReturnRate, 'teacher and final report agree');
const legacy = rules.accountPurchasingPower({ totalAsset: 148000000, investedPrincipal: 148000000, priceIndex: 1.04,
  roundLogs: [1,2,3,4].map((r) => ({ round: r, investedPrincipal: 100000000 + 12000000 * r, priceIndex: 1 + r / 100 })) });
near(legacy.realPrincipal / realPrincipal, 1, 'legacy snapshots reconstruct contributions');
const late = rules.payRoundIncome({ cash: 0 }, 3, 1, 1.08);
const lateReturn = rules.accountPurchasingPower({ ...late, totalAsset: late.cash, investedPrincipal: late.contributedPrincipal, priceIndex: 1.08 });
near(lateReturn.realReturnRate, 0, 'late entrant never bears inflation prior to entry');
assert.deepEqual(rules.rankByReturn([{ returnRate: 0, totalAsset: 148e6 }, { returnRate: 1.15, totalAsset: 112e6 }, { returnRate: 1.21 }]).map(row => row.rank), [1,1,3]);

const fx = { id: 'usdKrw', type: 'forex', price: 13507, history: [13507] };
for (const drift of [-0.04, 0, 0.04]) {
  const fxNews = { ...news, impact: { usdKrw: -0.21 } };
  const fxArgs = { ...args, assets: [fx], events: [fxNews], baseline: { ...baseline, randomMacroImpact: { ...baseline.randomMacroImpact, exchangeMove: drift } } };
  const preview = engine.expectedRoundPricing(fxArgs);
  const quote = rules.repriceForExpectation([fx], preview.expectedImpact)[0];
  assert.equal(quote.price, Math.round(fx.price * preview.previewMacroMove.nextExchangeRate / baseline.startExchangeRate));
  for (const success of [false, true]) {
    const realized = engine.priceRoundScenario({ ...fxArgs, events: engine.resolveRoundScenario([fxNews], [success], [fx]) });
    near(realized.totalImpact.usdKrw, realized.macroMove.nextExchangeRate / baseline.startExchangeRate - 1, 'FX ignores independent news price shock');
    const closed = engine.moveAssetsLocally([{ ...quote, openingReferencePrice: fx.price }], realized.totalImpact, [], 1, { ...realized.macroMove, startExchangeRate: baseline.startExchangeRate })[0];
    assert.equal(closed.price, Math.round(fx.price * realized.macroMove.nextExchangeRate / baseline.startExchangeRate));
    assert.equal(closed.history.at(-1), closed.price);
    assert.equal(engine.getPassiveMarketMove(fx, 'volatility', () => 1), 0);
  }
}
assert.equal(rules.lifetimeDepositInterest(0, [...account.tradeLogs, ...account.tradeLogs]), 125000);
console.log('Finance regressions passed: cash-only team 0% · dated principal and late entry · rank ties · FX open/close · cumulative interest');

const displayAssets = [{ id: 'neo', name: '네오모빌리티' }];
const marketLogs = [
  { id: 'local-buy', round: 1, type: '매수', detail: '네오모빌리티 11주 · ₩925,089 (수수료 ₩2,313)' },
  { id: 'server-buy', round: 1, type: '매수', detail: '네오모빌리티 2주 · 결제 200500원 (수수료 500원)' },
  { id: 'local-sell', round: 1, type: '매도', detail: '네오모빌리티 1주 · ₩99,570 (수수료 ₩250 · 거래세 ₩180)' },
  { id: 'server-sell', round: 1, type: '매도', detail: '네오모빌리티 1주 · 입금 99570원 (수수료 250원 · 게임 거래세 180원)' },
  { id: 'other-round', round: 2, type: '매수', detail: '네오모빌리티 2주 · 결제 200500원 (수수료 500원)' },
];
assert.deepEqual(summarizeMarketTrades([[...marketLogs, marketLogs[0]]], 1, displayAssets), [
  { id: 'neo', name: '네오모빌리티', amount: 1325089, count: 4 },
]);
console.log('Market display passed: local and server receipts · gross volume · round filter · duplicate exclusion');

for (const [key,plan] of Object.entries(lessons)){
  assert.equal(plan.chapters.length,4);
  for(const [i,c] of plan.chapters.entries()){
    assert(engine.scenarioEvents.some(e=>e.id===c.event));
    const topic=lessonQuestion(key,i+1,[{templateId:c.event}],engine.initialTradableAssets);
    assert.equal(topic.asset.id,c.asset);
    const event={...engine.scenarioEvents.find(e=>e.id===c.event),templateId:c.event,title:c.title,published:true,probability:0.7};
    const market=engine.initialTradableAssets.map(a=>{const price=a.priceOptions?.at(-1) ?? a.price ?? 100000;return {...a,price,history:[price]};});
    const pricing=engine.expectedRoundPricing({assets:market,events:[event],alerts:[],baseline,economicSeed:{}});
    const prices=rules.repriceForExpectation(market,pricing.expectedImpact).map((asset,j)=>({...asset,openingReferencePrice:market[j].price}));
    const chosen=lessonQuestion(key,i+1,[event],prices);
    for (const applied of [true,false]) {
      const alternate=engine.replayLesson({topic:chosen,events:[event],alerts:[],assets:prices,context:{...baseline,...pricing,economicSeed:{},depositAnnualRate:4.3},passive:{},round:i+1,applied});
      assert(!!outcomeStory(key,i+1,{title:c.title,result:applied?'실현':'무산'}));
      assert.equal(alternate.applied,!applied);
      assert(Number.isInteger(alternate.closing) && Number.isInteger(alternate.gain));
      if(key==='energy' && !i) assert.equal(alternate.gain,applied?-1138725:452475);
    }
  }
}
const testTopic={asset:{id:'oilFut',name:'모의 지수'}};
assert.equal(lessonResult(testTopic,117104,122720,4.3).gain,452475);
assert.equal(lessonResult(testTopic,117104,104000,4.3).gain,-1138725);
assert.equal(lessonResult(testTopic,117104,104000,4.3).interest,107500);
assert.equal(showStage({lesson:'energy',reveal:{round:1,step:3}},2),0);
assert.equal(forecastSummary([{roundReflections:{1:{forecast:{direction:'상승'}}}}],1,true).votes,null);
console.log('16 chapters, comparison prices, fees, vote suppression and reveal reset passed');

import { waitForStudentSession, retryLearningWrite } from '../src/lib/studentAdmission.js';
{
  let calls=0;
  const retry = () => { if (++calls < 3) throw { status:429 }; return 'ok'; };
  const abort = new AbortController();
  const waits=[];
  const result=await waitForStudentSession(retry,abort.signal,t=>waits.push(t),async ms=>assert(ms>=1500 && ms<4500));
  assert.equal(result,'ok');
  assert.equal(waits.filter(Boolean).length,2);
  await assert.rejects(waitForStudentSession(()=>{throw new Error('auth disabled');},abort.signal,()=>assert.fail()),/auth disabled/);
  await assert.rejects(waitForStudentSession(()=>{throw {status:429};},abort.signal,()=>abort.abort()),{name:'AbortError'});
  const signal=new AbortController().signal;
  calls=0;
  await assert.rejects(waitForStudentSession(()=>{calls++;throw {code:'57014'};},signal,()=>{},async()=>{}),/입장 요청/);
  assert.equal(calls,4);
  console.log('Admission: throttle only, cancellation and bounded retries passed');
}

import { studentEntry, studentUrl } from '../src/lib/studentEntry.js';
{
  const home = 'https://class.example';
  const fresh = pin => new URL(studentUrl(home,pin,home + '/assets/index-test19.js'));
  const first = fresh('001234');
  assert.equal(first.pathname, '/join.html');
  assert.equal(studentUrl(home, '001234', home + '/', 'abc123'), home + '/join.html?v=abc123#pin=001234');
  assert.equal(first.search, '?v=test19');
  assert.deepEqual(studentEntry(first), { fromQr:true, pin:'001234' });
  assert.equal(first.href.split('#')[0], fresh('998877').href.split('#')[0]);
  assert.equal(studentEntry(fresh('12x')).pin,'');
  assert.equal(studentEntry(new URL(home+'/?view=student&entry=qr&pin=001234')).pin,'001234');
  assert.equal(studentEntry(new URL(home+'/?view=display#pin=001234')).fromQr,false);
  console.log('QR entry: versioned cache path, fragment PIN and original links passed');
}

import { roleFor } from '../src/lib/lessonPlan.js';
{
  const jobs = Array.from({ length: 4 }, (_, q) =>
    Array.from({ length: 5 }, (_, student) => roleFor(student, q + 1)));
  for (const round of jobs) assert.equal(new Set(round).size, 5);
  for (let seat = 0; seat < 5; seat++) assert.equal(new Set(jobs.map(row => row[seat])).size, 4);
}

{
  const room = { id:'mine', phase:'closed', mode:'team', current_round:4, total_rounds:4 };
  const players = Array.from({length:40}, (_, i) => ({studentNumber:i+1, teamKey:'t'+Math.floor(i/5)}));
  const roundResults = [1,2,3,4].map(round => ({round}));
  const teams = Array.from({length:8}, (_, i) => ({key:'t'+i, roundLogs:roundResults}));
  const submissions = players.map(p => ({studentNumber:p.studentNumber, submissionMethod:'student'}));
  const snapshot = {bundle:{room, players, teams, roundResults}, submissions};
  const cached = (fields={}, reports=submissions) =>
    engine.confirmedArchive({bundle:{...snapshot.bundle,...fields},submissions:reports},room.id);
  assert.deepEqual(cached(), snapshot);
  assert.equal(engine.confirmedArchive(snapshot, 'another-room'), null);
  assert.equal(cached({}, submissions.slice(1)), null);
  assert.equal(cached({}, [submissions[1], ...submissions.slice(1)]), null);
  assert.equal(cached({room:{...room,phase:'open'}}), null);
  assert.equal(cached({teams:teams.slice(1)}), null);
  assert.equal(cached({roundResults:[...roundResults.slice(1), roundResults[2]]}), null);
  assert.equal(cached({teams:teams.map(t=>({...t,roundLogs:roundResults.slice(1)}))}), null);
  const individual = {room:{...room,mode:'individual'},
    studentStates:players.map(p=>({...p,roundLogs:roundResults}))};
  assert(cached(individual));
  assert.equal(cached({...individual,studentStates:individual.studentStates.slice(1)}), null);
  console.log('Complete teacher archive: verified roster, account histories, all rounds and room binding passed');
}

{
  for (const op of ['save','submit']) {
    let calls=0;
    const result=await retryLearningWrite(op, async()=>{
      if (++calls<3) throw {code:'57014'};
      return 'confirmed';
    }, async ms=>assert(ms>=800 && ms<2300));
    assert.equal(result,'confirmed');
    assert.equal(calls,3);
  }
  for(const [op,code,limit] of [['order','57014',1],['submit','42501',1],['save','P0001',1],['save','57014',3]]) {
    let tries=0;
    await assert.rejects(retryLearningWrite(op,()=>{tries++;throw {code};},async()=>{}),e=>e.code===code);
    assert.equal(tries,limit);
  }
  console.log('Bounded forecast and report retries, order and permission error exclusions passed');
}
