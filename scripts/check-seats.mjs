import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';

export async function checkSeats({db,fixture,start,close,rpc,teacherRpc,studentRpc}){
  const permissions=(await db.query(`select
    has_schema_privilege('anon','private','usage') as internal,
    has_table_privilege('anon','private.student_access','select') as tickets,
    has_function_privilege('anon','private.apply_market_order(uuid,uuid,integer,uuid,text,text,bigint,integer)','execute') as ledger,
    has_function_privilege('authenticated','public.classroom_student(uuid,text,text,jsonb)','execute') as other`)).rows[0];
  assert.deepEqual(permissions,{internal:false,tickets:false,ledger:false,other:false});
  const anon=(name,...args)=>db.transaction(async tx=>{
    await tx.exec("set local role anon");
    return rpc(tx,name,args);
  });
  for (const mode of ['individual','team']) {
    await fullClass({db,fixture,start,close,rpc,teacherRpc},mode);
    const room=await fixture(mode,4);
    const pin=(await db.query('select pin from public.rooms where id=$1',[room])).rows[0].pin;
    const enter=(i,pass='192846',device='device-000000000'+i)=>anon('enter_classroom',pin,i,'가상'+i,pass,device,'team-1');
    const use=(ticket,op='read',payload={})=>anon('classroom_student',room,ticket,op,JSON.stringify(payload));
    const sessions=await Promise.all(Array.from({length:38},(_,i)=>enter(i+3)));
    assert.equal(new Set(sessions.map(x=>x.ticket)).size,38);
    let {ticket}=sessions[0];
    assert.equal((await use(ticket)).player.student_number,3);
    assert(!JSON.stringify(await use(ticket)).includes('passcode_hash'));
    assert(!JSON.stringify(await use(ticket)).includes('session_token'));
    assert.equal((await use(ticket)).submission,null);
    assert.equal((await use(ticket)).state.student_number,3);
    const first=await use(ticket);
    assert.equal(first.room.owner_user_id,undefined);
    assert.equal((await use(ticket,'read',{revision:first.revision})).unchanged,true);
    const hints={market_rev:first.market_rev,team_rev:first.team_rev};
    const delta=await use(ticket,'read',hints);
    assert(first.market_rev && delta.reuse_market && !delta.assets && !delta.events && !delta.results);
    assert.equal(delta.reuse_team,mode==='team');
    assert.equal(delta.team,null);
    const uncached=await use(ticket,'read',{market_rev:'other',team_rev:'other'});
    assert.deepEqual(uncached.assets,first.assets);
    assert.deepEqual(uncached.team,first.team);
    await assert.rejects(use(ticket,'save',{reflection:[]}),/형식/);
    assert.equal(await anon('classroom_student',randomUUID(),ticket,'read','{}'),null);
    const former=await enter(1,'192846','session-1-legacy-000001').catch(error=>error.message);
    assert.match(former,/다른 기기/);
    await db.query("update public.players set last_seen_at=now()-interval '2 minutes' where room_id=$1 and student_number=1",[room]);
    const transfer=await enter(1);
    assert.equal((await use(transfer.ticket)).state.cash,100000000);
    await assert.rejects(studentRpc(1,'ensure_student_account',room,1),/권한/);
    await assert.rejects(enter(3,'192846',randomUUID()),/다른 기기/);
    const next=await enter(3);
    await assert.rejects(use(ticket),/접속/);
    ticket=next.ticket;
    await assert.rejects(use(ticket,'submit'),/마지막/);
    assert.equal((await use(ticket,'save',{round_notes:{1:'비공개'},cash:7})).cash,100000000);
    assert(!JSON.stringify(await use(sessions[1].ticket)).includes('비공개'));
    await use(ticket,'heartbeat');
    for(let q=1;q<=4;q++){
      if(q>1)await db.query("update public.rooms set current_round=$2,phase='setup' where id=$1",[room,q]);
      await start(room,q);
      if (q===1) {
        if(mode==='team')await use(ticket,'order',{round:q,requestId:randomUUID(),action:'claim'});
        const body={round:q,requestId:randomUUID(),action:'deposit',amount:10000000,studentNumber:4};
        const data=await use(ticket,'order',body);
        assert.equal(data.state.student_number,3);
        assert.equal((data.team||data.state).deposit,10000000);
        assert.equal(((await use(ticket,'order',body)).team||data.state).deposit,10000000);
      }
      await close(room,q,{fresh:true});
    }
    const confirmed=await use(ticket,'submit',{reflection:{good:'확인'},total_asset:7});
    assert.equal(confirmed.reflection.good,'확인');
    assert(confirmed.total_asset>100000000);
    assert.equal((await use(ticket,'submit',{reflection:{good:'변경'}})).reflection.good,'확인');
    assert.equal((await use(sessions[1].ticket)).submission,null);
    for(let i=0;i<5;i++)assert((await enter(4,'123789')).join_error);
    assert.match((await enter(4)).join_error,/너무 많/);
    await db.query("update public.rooms set expires_at=now()-interval '1 hour' where id=$1",[room]);
    assert.equal(await use(ticket),null);
    console.log(mode,'40 seats, rotation, isolation, duplicate receipts and confirmed reports passed');
  }
}

import { buildArchiveRows, encodeArchiveCsv } from '../src/lib/classroomArchive.js';
import { writeFile } from 'node:fs/promises';
async function fullClass({db,fixture,start,close,rpc,teacherRpc}, mode){
  const room=await fixture(mode,4,true);
  const {pin}=(await db.query('select pin from public.rooms where id=$1',[room])).rows[0];
  const anon=(name,...args)=>db.transaction(async tx=>{await tx.exec('set local role anon');return rpc(tx,name,args);});
  const students=Array.from({length:40},(_,n)=>({number:n+1,team:'team-'+(Math.floor(n/5)+1),answers:{}}));
  await Promise.all(students.map(async s=>{
    s.device=randomUUID();
    s.enter=async()=>{
      const {ticket}=await anon('enter_classroom',pin,s.number,'새싹'+s.number,'294731',s.device,s.team);
      assert(ticket);
      s.use=(op,data={})=>anon('classroom_student',room,ticket,op,JSON.stringify(data));
    };
    await s.enter();
  }));
  assert.equal((await db.query('select count(*)::int n from public.players where room_id=$1 and user_id is null',[room])).rows[0].n,40);
  await assert.rejects(anon('classroom_teacher_status',room));
  const status=()=>teacherRpc('classroom_teacher_status',room);
  assert.equal((await status()).players,40);
  assert.equal((await status()).submitted,0);
  const playerRows=async()=> (await db.query(
    'select team_key,ctid::text as loc from public.players where room_id=$1 order by student_number',[room])).rows;
  await teacherRpc('start_class_game',room);
  for(let q=1;q<=4;q++){
    if(q>1)await db.query("update public.rooms set current_round=$2,phase='setup' where id=$1",[room,q]);
    await start(room,q);
    await Promise.all(students.map(s=>{
      s.answers[q]={forecast:{direction:s.number%2?'상승':'하락',name:'검증주',reason:'근거'+s.number+'-'+q}};
      return s.use('save',{round_reflections:s.answers});
    }));
    if(q===1||q===3){
      for(const s of students){
        const baseline=mode==='team' && s.number===1 ? await playerRows() : null;
        if(mode==='team') await s.use('order',{action:'claim',round:q,requestId:randomUUID()});
        if(baseline)assert.deepEqual(await playerRows(),baseline);
        await s.use('order',{action:q===1?'buy':'sell',amount:q===1?1000000:500000,assetId:'stock',round:q,requestId:randomUUID()});
        if(baseline){
          const peers=rows=>rows.filter(row=>row.team_key!==s.team);
          assert.deepEqual(peers(await playerRows()),peers(baseline));
        }
      }
    }
    if(mode==='team' && q===1){
      const untouched=async()=> (await db.query(
        'select student_number, ctid::text as row_location from public.players where room_id=$1 and student_number<>1 order by student_number',[room])).rows;
      const peers=await untouched();
      const oldSeat=students[0].use;
      const before=await oldSeat('read');
      await students[0].enter();
      assert.deepEqual(await untouched(),peers);
      await assert.rejects(oldSeat('read'));
      await Promise.all(students.slice(1).map(s=>s.enter()));
      const after=await students[0].use('read');
      assert.deepEqual(after.team,before.team);
      assert.deepEqual(after.state.round_reflections,before.state.round_reflections);
      console.log('40 returning team seats: other players untouched, prior ticket revoked, portfolio and forecast preserved');
    }
    const open=await students[0].use('read');
    await close(room,q,{fresh:true});
    const settled=await students[0].use('read',{market_rev:open.market_rev,team_rev:open.team_rev});
    assert(!settled.reuse_market && !settled.reuse_team);
    assert.equal(settled.results.length,q);
    await assert.rejects(students[0].use('save',{round_reflections:{}}),/마감 후/);
  }
  const reports=await Promise.all(students.map(async s=>{
    const row=await s.use('submit',{reflection:{good:'개별후기'+s.number,improve:'비용',next:'분산'},round_reflections:s.answers});
    assert.equal(row.student_number,s.number);
    assert.equal(row.reflection.good,'개별후기'+s.number);
    return {mode,studentNumber:s.number,nickname:row.nickname,teamKey:row.team_key,teamName:row.team_name,submissionMethod:row.submission_method,
      tradeLogs:row.trade_logs,submittedAt:row.submitted_at,depositInterestEarned:row.deposit_interest_earned,portfolio:row.portfolio,investmentAsset:row.investment_asset,roundReflections:row.round_reflections,reflection:row.reflection,cash:row.cash,deposit:row.deposit,totalAsset:row.total_asset,investedPrincipal:row.invested_principal,returnRate:row.return_rate};
  }));
  assert.equal((await status()).submitted,40);
  const rows=buildArchiveRows({pin,roomMode:mode,totalRounds:4,phase:'제출마감본',reports,results:[],prompts:{}});
  const csv=encodeArchiveCsv(rows);
  for(const s of students){
    assert(csv.includes('"개별후기'+s.number+'"'));
    for(let q=1;q<=4;q++)assert(csv.includes('"근거'+s.number+'-'+q+'"'));
  }
  for(const [key,n] of [['성과',mode==='team'?8:40],['개인 후기',40],['개인 기록',160],['거래',80]])assert.equal(rows.filter(row=>row[0]===key).length,n,key);
  if(process.env.MARKET_CSV_DIR)await writeFile(process.env.MARKET_CSV_DIR+'/'+mode+'.csv',csv);
  console.log(mode,'fresh 40 · 80 student orders · 160 individual forecasts · 40 confirmed reflections · CSV checked');
}
