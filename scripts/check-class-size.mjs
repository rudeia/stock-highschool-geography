import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { buildArchiveRows, encodeArchiveCsv } from '../src/lib/classroomArchive.js';
import { writeFile } from 'node:fs/promises';
// Simulate 40 authenticated identities. Auth rate limiting and network latency are outside PGlite.
export async function checkClassSize(deps) {
  for (const mode of ['individual', 'team']) await fullClass(deps,mode);
}
async function fullClass({db,fixture,start,close,rpc,teacherRpc,asUser,teacher}, mode){
  const room=await fixture(mode,4,true);
  const {pin}=(await db.query('select pin from public.rooms where id=$1',[room])).rows[0];
  const students=Array.from({length:40},(_,n)=>({
    id:randomUUID(), number:n+1, name:'새싹'+(n+1),
    team: mode==='team' ? 'team-'+(Math.floor(n/5)+1) : '',answers:{},
  }));
  await Promise.all(students.map(async s=>{
    await db.query('insert into auth.users(id,is_anonymous) values($1,true)',[s.id]);
    s.rpc=(name,...args)=>asUser(s.id,true,tx=>rpc(tx,name,args));
    const entry=await s.rpc('claim_student_seat_verified',pin,s.number,s.name,'294731',randomUUID(),s.team);
    assert.equal(entry.student_number,s.number);
    await s.rpc('ensure_student_account',room,s.number);
    const rows=await asUser(s.id,true,tx=>tx.query('select student_number from public.student_states where room_id=$1',[room]));
    assert.deepEqual(rows.rows.map(r=>r.student_number),[s.number]);
  }));
  assert.equal((await db.query('select count(*)::int n from public.players where room_id=$1 and user_id is not null',[room])).rows[0].n,40);
  await asUser(teacher,false,tx=>tx.query("update public.rooms set economic_seed=jsonb_build_object('lesson','energy') where id=$1",[room]));
  await teacherRpc('start_class_game',room);
  for(let q=1;q<=4;q++){
    if(q>1)await db.query("update public.rooms set current_round=$2,phase='setup' where id=$1",[room,q]);
    await start(room,q);
    await Promise.all(students.map(s=>{
      s.answers[q]={forecast:{direction:s.number%2?'상승':'하락',name:'검증주',reason:'근거'+s.number+'-'+q}};
      return asUser(s.id,true,tx=>tx.query('update public.student_states set round_reflections=$1 where room_id=$2 and student_number=$3',[JSON.stringify(s.answers),room,s.number]));
    }));
    if(q===1||q===3){
      const order=async s=>{
        if (mode==='team') await s.rpc('execute_class_order',room,q,randomUUID(),'claim','',0,s.number);
        await s.rpc('execute_class_order',room,q,randomUUID(),q===1?'buy':'sell','stock',q===1?1000000:500000,s.number);
      };
      if(mode==='team') {
        // The five members of a team take turns, the eight teams can order together.
        for(let i=0;i<5;i++)await Promise.all(students.filter((_,index)=>index%5===i).map(order));
      } else await Promise.all(students.map(order));
    }
    await close(room,q,{fresh:true});
    await asUser(teacher,false,tx=>tx.query("update public.rooms set economic_seed=economic_seed||jsonb_build_object('reveal',jsonb_build_object('round',current_round,'step',2)) where id=$1 and phase='closed'",[room]));
  }
  await Promise.all(students.map(s=>asUser(s.id,true,tx=>tx.query(
    `insert into public.final_submissions (room_id,user_id,nickname,student_number,mode,team_key,submission_method,reflection,round_reflections,trade_logs)
     select s.room_id,s.user_id,$3,s.student_number,$4,$5,'student',$6,s.round_reflections,coalesce(t.trade_logs,s.trade_logs)
     from public.student_states s left join public.team_accounts t on t.room_id=s.room_id and t.team_key=$5
     where s.room_id=$1 and s.student_number=$2`,
    [room,s.number,s.number+'번 '+s.name,mode,s.team,JSON.stringify({good:'개별후기'+s.number,improve:'비용',next:'분산'})]
  ))));
  const saved=await asUser(teacher,false,tx=>tx.query('select * from public.final_submissions where room_id=$1 order by student_number',[room]));
  assert.deepEqual(saved.rows.map(r=>r.student_number),students.map(s=>s.number));
  const reports=saved.rows.map((row,i)=>{
    const s=students[i];
    assert.equal(row.student_number,s.number);
    assert.equal(row.reflection.good,'개별후기'+s.number);
    return {mode,studentNumber:s.number,nickname:row.nickname,teamKey:row.team_key,teamName:row.team_name,submissionMethod:row.submission_method,
      tradeLogs:row.trade_logs,submittedAt:row.submitted_at,depositInterestEarned:row.deposit_interest_earned,portfolio:row.portfolio,investmentAsset:row.investment_asset,roundReflections:row.round_reflections,reflection:row.reflection,cash:row.cash,deposit:row.deposit,totalAsset:row.total_asset,investedPrincipal:row.invested_principal,returnRate:row.return_rate};
  });
  const rows=buildArchiveRows({pin,roomMode:mode,totalRounds:4,phase:'제출마감본',reports,results:[],prompts:{}});
  const csv=encodeArchiveCsv(rows);
  for(const s of students){
    assert(csv.includes('"개별후기'+s.number+'"'));
    for(let q=1;q<=4;q++)assert(csv.includes('"근거'+s.number+'-'+q+'"'));
  }
  for(const [key,n] of [['성과',mode==='team'?8:40],['개인 후기',40],['개인 기록',160],['거래',80]])assert.equal(rows.filter(row=>row[0]===key).length,n,key);
  if(process.env.MARKET_CSV_DIR)await writeFile(process.env.MARKET_CSV_DIR+'/'+mode+'.csv',csv);
  console.log(mode,'40 authenticated users · 80 student orders · 160 individual forecasts · 40 confirmed reflections · CSV checked');
}
