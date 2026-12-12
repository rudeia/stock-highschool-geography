import { checkSeats } from './check-seats.mjs';
import { checkClassSize } from './check-class-size.mjs';
process.on('uncaughtException', (error) => { console.error(error.message); process.exit(1); });
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { normalizeAssetPolicy, settleAccount, exDividendAssets } from '../src/lib/marketRules.js';
import { checkClassroomDisplay } from './check-classroom-display.mjs';
import { checkFinalRecords } from './check-class-records.mjs';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';

const db = new PGlite({ extensions: { pgcrypto } });
await db.exec(`
create role anon; create role authenticated; create role service_role;
create schema auth; create schema extensions;
create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb default '{}',is_anonymous boolean default false,created_at timestamptz default now());
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
create function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb$$;
grant usage on schema public,auth to authenticated,anon;
grant execute on all functions in schema auth to authenticated,anon;
create publication supabase_realtime;
`);
for (const name of (await readdir(new URL('../supabase/migrations/', import.meta.url))).filter((name) => name.endsWith('.sql')).sort()) {
  const sql = (await readFile(new URL(`../supabase/migrations/${name}`, import.meta.url), 'utf8'))
    .replace('create extension if not exists pg_cron with schema pg_catalog;', '-- Cron is unrelated to financial rule tests.')
    .replace('create extension if not exists pgcrypto;', 'create extension if not exists pgcrypto with schema extensions;');
  try { await db.exec(sql); } catch (error) { console.error('Migration failed:', name, error.message); throw error; }
}
assert.equal((await db.query("select count(*)::int as count from pg_proc where proname='execute_class_order'")).rows[0].count, 1);

const teacher = randomUUID();
const students = [randomUUID(), randomUUID()];
await db.query("insert into auth.users(id,email,is_anonymous) values($1,'teacher@example.test',false),($2,null,true),($3,null,true)",[teacher,...students]);
async function asUser(id, anonymous, action) {
  return db.transaction(async (tx) => {
    await tx.exec('set local role authenticated');
    await tx.query("select set_config('request.jwt.claim.sub',$1,true),set_config('request.jwt.claims',$2,true)",[id,JSON.stringify({sub:id,is_anonymous:anonymous})]);
    return action(tx);
  });
}
async function rpc(tx,name,args){ const placeholders=args.map((_,index)=>`$${index+1}`).join(','); return (await tx.query(`select public.${name}(${placeholders}) as result`,args)).rows[0]?.result; }
const teacherRpc=(name,...args)=>asUser(teacher,false,(tx)=>rpc(tx,name,args));
const studentRpc=(number,name,...args)=>asUser(students[number-1],true,(tx)=>rpc(tx,name,name==='execute_class_order'?[...args,number]:args));
const J=JSON.stringify;
let pin=120000;
async function fixture(mode,rounds,empty=false){
 const room=randomUUID();pin++;
 await db.query("insert into public.rooms(id,pin,owner_user_id,total_rounds,mode) values($1,$2,$3,$4,$5)",[room,String(pin),teacher,rounds,mode]);
 await asUser(teacher,false,tx=>tx.query("insert into public.team_accounts(room_id,team_key,team_name,cash) values($1,'team-1','1모둠',0)",[room]));
 await db.query("insert into public.assets(room_id,asset_key,type,country,name,sector,color,price,history,financials,face_value) values($1,'stock','stock','한국','검증주','기술','#2563eb',10000,array[10000],$2,null),($1,'bond','bond','미국','검증채','채권','#333333',100000,array[100000],$3,100000)",[room,J({_dividendTier:'stable',_dividendRate:0.04,_annualDividendPerShare:400,_couponRate:null}),J({_couponRate:0.012})]);
 if(empty) {
   if(mode==='team')await asUser(teacher,false,tx=>tx.query("insert into public.team_accounts(room_id,team_key,team_name,cash) select $1,'team-'||n,n||'모둠',0 from generate_series(2,8) n",[room]));
   return room;
 }
 for(let number=1;number<=2;number++){
  await studentRpc(number,'claim_student_seat_verified',String(pin),number,`검증학생${number}`,'192846',`session-${number}`,'team-1');
  await studentRpc(number,'ensure_student_account',room,number);
 }
 await teacherRpc('start_class_game',room);
 await teacherRpc('start_class_game',room); // idempotent capital
 const rows=(await db.query('select cash from public.student_states where room_id=$1',[room])).rows;
 assert(rows.every(row=>Number(row.cash)===100000000));
 return room;
}
async function assetsFor(room){return (await db.query('select * from public.assets where room_id=$1 order by asset_key',[room])).rows;}
function uiAsset(row){ return normalizeAssetPolicy({id:row.asset_key,type:row.type,name:row.name,price:Number(row.price),history:row.history.map(Number),faceValue:Number(row.face_value),couponRate:row.financials._couponRate,dividendTier:row.financials._dividendTier,dividendRate:row.financials._dividendRate,annualDividendPerShare:row.financials._annualDividendPerShare,delisted:row.delisted}); }
function account(row){return {cash:Number(row.cash),deposit:Number(row.deposit),depositInterestEarned:Number(row.deposit_interest_earned),portfolio:row.portfolio,tradeLogs:row.trade_logs,lastSettledRound:row.last_settled_round,bankrupt:row.bankrupt};}
async function start(room,round){
 const current=await assetsFor(room);
 const context={round,rulesVersion:2,depositAnnualRate:5,previewMacroMove:{nextBaseRate:3,nextPropertyIndex:250000,nextExchangeRate:1350,nextUnemploymentRate:3.5}};
 await teacherRpc('start_class_round',room,round,J(context),J(current),'[]','[]');
 await teacherRpc('start_class_round',room,round,J(context),J(current),'[]','[]');
}
async function close(room,round,{checkVersion=false,fresh=false}={}){
 const run=await teacherRpc('begin_class_close',room,round);
 assert.equal(run.closed,false);
 assert.deepEqual(await teacherRpc('begin_class_close',room,round),run,'closing retry seed');
 if (!fresh) await assert.rejects(studentRpc(1,'execute_class_order',room,round,randomUUID(),'deposit','',1),/現在|현재/);
 const rows=await assetsFor(room);const before=rows.map(uiAsset);const after=exDividendAssets(before,round);
 const prices=rows.map(row=>({...row,price:after.find(asset=>asset.id===row.asset_key).price,history:[...row.history,after.find(asset=>asset.id===row.asset_key).price]}));
 const mode=(await db.query('select mode from public.rooms where id=$1',[room])).rows[0].mode;
 const states=(await db.query('select * from public.student_states where room_id=$1 order by student_number',[room])).rows;
 const teams=(await db.query('select * from public.team_accounts where room_id=$1',[room])).rows;
 function settledRow(row,active){
  const value=active?settleAccount(account(row),{round,assets:before,annualRatePercent:5}):account(row);
  return {...row,cash:value.cash,deposit:value.deposit,deposit_interest_earned:value.depositInterestEarned,portfolio:value.portfolio,
   trade_logs:value.tradeLogs,last_settled_round:active?round:row.last_settled_round,last_dividend_round:active?round:row.last_dividend_round};
 }
 const nextStates=states.map(row=>settledRow(row,mode==='individual'));
 const nextTeams=teams.map(row=>settledRow(row,mode==='team'));
 const result={round,events:[],macro_alerts:[],macro_move:{},delisted_assets:[],price_index:1,aggregate_return:0};
 const patch={base_rate:3,property_index:250000,exchange_rate:1350,unemployment_rate:3.5,trigger_cooldowns:{},pending_macro_alerts:[],active_macro_alerts:[]};
 const args=[room,round,J(prices),'[]',J(nextStates),J(nextTeams),J(result),J(patch)];
 if(checkVersion){
  const bad=structuredClone(nextStates);bad[1].account_version--;
  await assert.rejects(teacherRpc('commit_class_close',room,round,J(prices),'[]',J(bad),J(nextTeams),J(result),J(patch)),/버전/);
  assert.equal((await db.query('select phase from public.rooms where id=$1',[room])).rows[0].phase,'closing');
  assert.deepEqual((await db.query('select cash from public.student_states where room_id=$1 order by student_number',[room])).rows,states.map(row=>({cash:row.cash})),'rollback on stale version');
 }
 await teacherRpc('commit_class_close',...args);
 await teacherRpc('commit_class_close',...args); // duplicate response/lost reply
 assert.equal((await teacherRpc('begin_class_close',room,round)).closed,true);
 const actual=(await db.query(`select cash,deposit from public.${mode==='team'?'team_accounts':'student_states'} where room_id=$1 order by ${mode==='team'?'team_key':'student_number'}`,[room])).rows;
 const expected=mode==='team'?nextTeams:nextStates;
 assert.deepEqual(actual.map(row=>[Number(row.cash),Number(row.deposit)]),expected.map(row=>[Number(row.cash),Number(row.deposit)]),'SQL persisted common settlement exactly once');
}

for(const rounds of [4,12])for(const mode of ['individual','team']){
 const room=await fixture(mode,rounds);
 let firstRequest;
 for(let round=1;round<=rounds;round++){
  if(round>1)await asUser(teacher,false,tx=>tx.query("update public.rooms set current_round=$2,phase='setup' where id=$1",[room,round]));
  await start(room,round);
  if(round===1){
   if(mode==='team'){
    await studentRpc(1,'execute_class_order',room,round,randomUUID(),'claim','',0);
    await assert.rejects(studentRpc(2,'execute_class_order',room,round,randomUUID(),'claim','',0),/거래권/);
   }
   const request=randomUUID(); firstRequest=request;
   const reply=await studentRpc(1,'execute_class_order',room,round,request,'buy','stock',1000000);
   const duplicate=await studentRpc(1,'execute_class_order',room,round,request,'buy','stock',1000000);
   assert.deepEqual(reply,duplicate,'same request never executes twice');
   const afterBuy=mode==='team'?reply.team:reply.state;
   assert.equal(Number(afterBuy.portfolio.stock),99);
   if(mode==='team')await studentRpc(1,'execute_class_order',room,round,randomUUID(),'claim','',0);
   await studentRpc(1,'execute_class_order',room,round,randomUUID(),'deposit','',10000000);
   if(mode==='team')await studentRpc(1,'execute_class_order',room,round,randomUUID(),'claim','',0);
   await studentRpc(1,'execute_class_order',room,round,randomUUID(),'buy','bond',1000000);
   await asUser(teacher,false,tx=>tx.query('update public.rooms set is_paused=true where id=$1',[room]));
   await assert.rejects(studentRpc(1,'execute_class_order',room,round,randomUUID(),'buy','stock',100000),/현재/);
   await asUser(teacher,false,tx=>tx.query('update public.rooms set is_paused=false where id=$1',[room]));
   await assert.rejects(asUser(students[0],true,tx=>tx.query('update public.student_states set cash=999999999 where room_id=$1 and student_number=1',[room])),/서버/);
   await assert.rejects(asUser(students[1],true,tx=>tx.query('update public.team_accounts set cash=999999999 where room_id=$1',[room])),/서버/);
   await assert.rejects(studentRpc(1,'begin_class_close',room,round),/교사/);
   await assert.rejects(asUser(students[0],true,tx=>tx.query('select * from private.round_execution')),/permission|권한/);
  }
  await close(room,round,{checkVersion:round===1});
  if(round===1){
   const replay=await studentRpc(1,'execute_class_order',room,1,firstRequest,'buy','stock',1000000);
   const table=mode==='team'?'team_accounts':'student_states';
   const canonical=(await db.query(`select cash,deposit from public.${table} where room_id=$1 order by ${mode==='team'?'team_key':'student_number'} limit 1`,[room])).rows[0];
   const replayAccount=mode==='team'?replay.team:replay.state;
   assert.equal(Number(replayAccount.cash),Number(canonical.cash),'late order replay returns post-settlement balance');
   assert.equal(Number(replayAccount.deposit),Number(canonical.deposit));
   const previous=(await db.query('select cash,deposit,account_version from public.student_states where room_id=$1 and student_number=1',[room])).rows[0];
   const replacement=randomUUID(); await db.query('insert into auth.users(id,is_anonymous) values($1,true)',[replacement]);
   students[0]=replacement;
   const roomPin=(await db.query('select pin from public.rooms where id=$1',[room])).rows[0].pin;
   await studentRpc(1,'claim_student_seat_verified',roomPin,1,'검증학생1','192846','session-1','team-1');
   await studentRpc(1,'ensure_student_account',room,1);
   const restored=await asUser(students[0],true,tx=>tx.query('select cash,deposit,account_version from public.student_states where room_id=$1 and student_number=1',[room]));
   assert.deepEqual(restored.rows[0],previous,'reconnect preserves canonical finances');
  }
  // Learning saves after close cannot roll back financial values.
  await asUser(students[0],true,tx=>tx.query("update public.student_states set round_notes=jsonb_build_object($2::text,'검증 메모') where room_id=$1 and student_number=1",[room,round]));
 }
 const table=mode==='team'?'team_accounts':'student_states';
 const row=(await db.query(`select contributed_principal,salary_paid_rounds,last_settled_round,trade_logs from public.${table} where room_id=$1 order by ${mode==='team'?'team_key':'student_number'} limit 1`,[room])).rows[0];
 assert.equal(Number(row.contributed_principal),100000000+3000000*(mode==='team'?2:1)*rounds);
 assert.equal(row.salary_paid_rounds.length,rounds);
 assert.equal(row.last_settled_round,rounds);
 assert.equal(row.trade_logs.filter(log=>log.type==='예금 이자').length,rounds);
 assert.equal(row.trade_logs.filter(log=>log.type==='채권 이자').length,rounds);
 assert.equal(row.trade_logs.filter(log=>log.type==='배당 지급').length,rounds);
 if (rounds === 4 && mode === 'team') await checkFinalRecords({ db, room, teacher, students, asUser, studentRpc });
 console.log(`PostgreSQL: ${mode} ${rounds} rounds passed`);
}
for (const mode of ['individual', 'team']) {
 const room = await fixture(mode, 4);
 await start(room, 1);
 async function order(action, amount) {
  if (mode === 'team') await studentRpc(1, 'execute_class_order', room, 1, randomUUID(), 'claim', '', 0);
  const receipt = await studentRpc(1, 'execute_class_order', room, 1, randomUUID(), action, '', amount);
  return mode === 'team' ? receipt.team : receipt.state;
 }
 const first = await order('deposit', 10000000);
 const income = first.trade_logs.find(log => log.type === '월급');
 assert.equal(income.contribution, mode === 'team' ? 6000000 : 3000000);
 assert.equal(income.priceIndex, 1);
 assert.equal(first.trade_logs[0].actorStudentNumber, 1);
 await close(room, 1);
 const half = await order('withdraw', 5062500);
 assert.equal(Number(half.deposit), 5062500);
 assert.equal(Number(half.deposit_interest_earned), 125000);
 const all = await order('withdraw', 5062500);
 assert.equal(Number(all.deposit), 0);
 assert.equal(Number(all.deposit_interest_earned), 125000);
 if (mode === 'individual') assert.equal(Number(all.deposit_principal), 0);
 await asUser(teacher, false, tx => tx.query("update public.rooms set current_round=2,phase='setup',price_index=1.12 where id=$1", [room]));
 await start(room, 2);
 const salaryRows = (await db.query('select trade_logs from public.' + (mode === 'team' ? 'team_accounts' : 'student_states') + ' where room_id=$1', [room])).rows;
 assert(salaryRows.every(row => row.trade_logs.find(log => log.round === 2 && log.type === '월급').priceIndex === 1.12));
 console.log('PostgreSQL: ' + mode + ' dated income, actor identity and lifetime interest after partial/full withdrawal passed');
}
// A shared browser can authenticate two class numbers with one anonymous UID.
// Bind the order to the exact displayed class number, rather than SELECTing an arbitrary seat.
{
 const room=await fixture('individual',4);
 const roomPin=(await db.query('select pin from public.rooms where id=$1',[room])).rows[0].pin;
 await asUser(students[0],true,tx=>rpc(tx,'claim_student_seat_verified',[roomPin,3,'같은브라우저학생','829561','session-3','team-1']));
 await asUser(students[0],true,tx=>rpc(tx,'ensure_student_account',[room,3]));
 await start(room,1);
 await asUser(students[0],true,tx=>rpc(tx,'execute_class_order',[room,1,randomUUID(),'buy','stock',1000000,3]));
 const rows=(await db.query("select student_number,portfolio from public.student_states where room_id=$1 order by student_number",[room])).rows;
 assert.equal(rows[0].portfolio.stock,undefined);
 assert.equal(Number(rows[2].portfolio.stock),99);
 await assert.rejects(asUser(students[1],true,tx=>rpc(tx,'execute_class_order',[room,1,randomUUID(),'buy','stock',1000000,3])),/학생/);
 console.log('PostgreSQL: exact student number binding passed');
}
const privileged=(await db.query("select proname,proacl::text as acl,proconfig from pg_proc join pg_namespace n on n.oid=pronamespace where (n.nspname='public' and proname in ('ensure_student_account','start_class_game','start_class_round','begin_class_close','commit_class_close','execute_class_order')) or (n.nspname='private' and proname in ('ensure_class_accounts','credit_class_income','refresh_class_summaries','write_market'))")).rows;
assert.equal(privileged.length,10);
assert(privileged.every(fn=>fn.acl && !/(?:^|[,{])=X\//.test(fn.acl) && fn.proconfig.includes('search_path=\"\"')), 'privileged RPCs have explicit execute grants and empty search_path');
console.log('PostgreSQL: migrations · RLS · atomic settlement rollback/retry · salaries · coupons/dividends · duplicate orders · team locks · pause/closing passed');
await checkClassroomDisplay({ db, fixture, start, close, teacherRpc, studentRpc });
await checkClassSize({db,fixture,start,close,asUser,rpc,teacherRpc,teacher}); await checkSeats({db,fixture,start,close,rpc,teacherRpc,studentRpc});
await db.close();
