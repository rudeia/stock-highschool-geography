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
const roots = ['resolveRoundScenario', 'priceRoundScenario', 'expectedRoundPricing', 'moveAssetsLocally'];
const selected = new Set();
function walk(value) {
  if (!value || typeof value !== 'object') return;
  if (value.type === 'Identifier' && declarations.has(value.name)) select(value.name);
  for (const child of Object.values(value)) if (Array.isArray(child)) child.forEach(walk); else if (child && typeof child === 'object') walk(child);
}
function select(name) { const node = declarations.get(name); if (!node || selected.has(node)) return; selected.add(node); walk(node); }
roots.forEach(select);
const source = ast.program.body.filter((node) => selected.has(node)).map((node) => generate(node).code).join('\n');
const engine = Function(...Object.keys(rules), `${source}\nreturn {${roots.join(',')}};`)(...Object.values(rules));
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
