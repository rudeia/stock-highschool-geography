import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

export async function checkClassroomDisplay({ db, fixture, start, close, teacherRpc, studentRpc }) {
  const anonymous = (sql, args = []) => db.transaction(async (tx) => {
    await tx.exec('set local role anon');
    return (await tx.query(sql, args)).rows;
  });
  const read = async (code) => (await anonymous('select public.read_classroom_display($1) as screen', [code]))[0].screen;
  const manage = (room, ...options) => teacherRpc('manage_classroom_display', room, ...options);

  assert.equal(await read('NOT-A-CODE'), null);
  await assert.rejects(anonymous('select * from private.classroom_displays'), /permission denied/);
  await assert.rejects(anonymous('select public.manage_classroom_display($1)', [randomUUID()]), /permission denied/);

  for (const mode of ['individual', 'team']) {
    const room = await fixture(mode, 4);
    const pairing = await manage(room);
    assert.match(pairing.code, /^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{10}$/);
    assert.deepEqual(pairing, { code: pairing.code, showRanks: false, showTrades: true });
    assert.deepEqual(await manage(room), pairing);
    await assert.rejects(studentRpc(1, 'manage_classroom_display', room, true, false, false), /관리/);
    assert.deepEqual(await manage(room), pairing);

    const { code } = pairing;
    const formatted = code.toLowerCase().slice(0, 5) + '-' + code.toLowerCase().slice(5);
    assert.deepEqual((await read(formatted)).ranks, []);
    assert.equal((await manage(room, false, true)).showRanks, true);
    const before = await read(formatted);
    assert.equal(before.teamMode, mode === 'team');
    assert.equal(before.participants, 2);
    assert.equal(await read(before.pin), null);
    assert.deepEqual(Object.keys(before).sort(),
      ['pin','round','totalRounds','phase','closed','teamMode','baseRate','exchangeRate','priceIndex','local',
       'participants','showRanks','showTrades','status','assets','ranks','news','trades','lesson','step','count','votes','comparison'].sort());
    for (const asset of before.assets) assert.deepEqual(Object.keys(asset).sort(), ['change','id','name','price','reference','type']);
    const expectedLabels = mode === 'individual' ? ['1번','2번'] : ['1모둠'];
    const zeroReturns = expectedLabels.map((label) => ({ label, rank: 1, rate: 0 }));
    assert.deepEqual(before.ranks, zeroReturns);
    assert(!JSON.stringify(before).includes('검증학생'));
    assert(!JSON.stringify(before).includes(room));

    await start(room, 1);
    const firstQuarter = await read(code);
    assert.equal(firstQuarter.status, '장 진행 중');
    assert.deepEqual(firstQuarter.news, []);
    assert.deepEqual(firstQuarter.trades, []);
    assert.deepEqual(firstQuarter.ranks, zeroReturns, 'salary is contributed principal');

    await db.query(`insert into public.round_events
      (room_id, round, template_id, title, detail, principle, published, did_apply, failure_title, failure_detail, impact, resolved_impact, created_at)
      values ($1,1,'a','발표 뉴스','공개 본문','교사용 수업 해설',true,false,'마감 후 제목','마감 후 본문','{"stock":0.25,"bond":0.1}','{"stock":0.25}',now() - interval '10 seconds'),
        ($1,1,'b','비공개 제목','비공개 본문','교사용 수업 해설',false,true,null,null,'{"stock":0.5}','{"stock":0.5}',now()),
        ($1,2,'c','다음 분기','다음 분기 본문','교사용 수업 해설',true,true,null,null,'{"stock":0.7}','{"stock":0.7}',now()),
        ($1,1,'d','실현 뉴스','공개 결과 본문','교사용 수업 해설',true,true,null,null,'{"stock":-0.01}','{"stock":-0.01}',now())`, [room]);
    assert.deepEqual((await read(code)).news, [
      { title:'발표 뉴스', detail:'공개 본문', result:'', relatedStockIds:['stock'], stockFactors:[] },
      { title:'실현 뉴스', detail:'공개 결과 본문', result:'', relatedStockIds:['stock'], stockFactors:[] }
    ]);

    const order = (id, action, asset, amount) => studentRpc(1, 'execute_class_order', room, 1, id, action, asset, amount);
    const claim = async () => { if (mode === 'team') await order(randomUUID(), 'claim', '', 0); };
    const purchase = randomUUID();
    await claim();
    await order(purchase, 'buy', 'stock', 30000);
    await order(purchase, 'buy', 'stock', 30000);
    await claim();
    await order(randomUUID(), 'sell', 'stock', 10000);
    await db.query(`update public.assets set price=1100000, financials=financials || '{"_openingReferencePrice":10000}'::jsonb
      where room_id=$1 and asset_key='stock'`, [room]);
    const trading = await read(code);
    assert.deepEqual(trading.trades, [{ id:'stock', name:'검증주', count:2, amount:30000 }]);
    assert.equal(trading.assets.find((item) => item.id === 'stock').change, 10900);
    const principal = 100000000 + 3000000 * (mode === 'team' ? 2 : 1);
    const gain = 1100000 - 10000 - 50 - 25 - 18;
    assert(Math.abs(trading.ranks[0].rate - gain / principal * 100) < 1e-10, 'marked-to-market rank deducts fees and tax');
    if (mode === 'individual') assert.deepEqual(trading.ranks[1], { label:'2번', rate:0, rank:2 });

    await manage(room, false, false, null);
    const hidden = await read(code);
    assert.equal(hidden.showRanks, false);
    assert.deepEqual(hidden.ranks, []);
    assert.deepEqual(hidden.trades, trading.trades);
    await manage(room, false, null, false);
    const renewed = await manage(room, true);
    assert.notEqual(renewed.code, code);
    assert.deepEqual(await manage(room), { code:renewed.code, showRanks:false, showTrades:false });
    assert.equal(await read(code), null);
    assert.deepEqual((await read(renewed.code)).trades, []);

    await close(room, 1);
    assert.deepEqual((await read(renewed.code)).news, [
      { title:'마감 후 제목', detail:'마감 후 본문', result:'무산', relatedStockIds:[], stockFactors:[] },
      { title:'실현 뉴스', detail:'공개 결과 본문', result:'실현', relatedStockIds:[], stockFactors:[{id:'stock',direction:'down'}] }
    ]);
    await db.query("update public.rooms set phase='ended' where id=$1", [room]);
    assert.equal((await read(renewed.code)).status, '수업 종료');
    await db.query("update public.rooms set expires_at = now() - interval '1 second' where id=$1", [room]);
    assert.equal(await read(renewed.code), null);
    await assert.rejects(manage(room), /관리/);
  }
  const fullRoom = await fixture('individual', 4);
  const { code: fullCode } = await manage(fullRoom);
  await db.query(`insert into public.players(room_id,student_number,nickname,passcode_hash,session_token)
    select $1,n,'가상 참가자' || n,'비공개 테스트 해시','비공개 테스트 토큰'
    from generate_series(3,40) n`,[fullRoom]);
  assert.deepEqual((await read(fullCode)).ranks, [], 'teacher opt-in required even with a full class');
  await manage(fullRoom, false, true, false);
  const fullScreen = await read(fullCode);
  assert.equal(fullScreen.participants,40);
  assert.equal(fullScreen.ranks.length,40,'all enrolled players rank');
  assert.equal(fullScreen.ranks.at(-1).label,'40번');
  assert(fullScreen.ranks.every(row => row.rank === 1), 'tied returns retain shared ranks');
  assert(!JSON.stringify(fullScreen).includes('비공개 테스트'));
  assert(!JSON.stringify(fullScreen).includes('가상 참가자'));
  await db.query(`update public.rooms set economic_seed='{"lesson":"energy"}' where id=$1`,[fullRoom]);
  await start(fullRoom,1);
  await db.query(`update public.student_states set round_reflections=jsonb_build_object('1',jsonb_build_object('forecast',
    jsonb_build_object('direction',case when student_number<=23 then '상승' else '하락' end,'reason','개인 단서'))) where room_id=$1`,[fullRoom]);
  const opening=await read(fullCode);
  assert.equal(opening.count,40);
  assert.equal(opening.votes,null);
  await close(fullRoom,1);
  await db.query(`update public.room_round_results set macro_move='{"pricing":{"comparison":{"name":"가상지수","closing":300}}}' where room_id=$1 and round=1`,[fullRoom]);
  const stage0=await read(fullCode);
  assert.equal(stage0.comparison,null);
  assert.equal(stage0.step,0);
  assert.deepEqual(stage0.votes,[23,17,0,0]);
  assert(!JSON.stringify(stage0).includes('개인 단서'));
  await db.query(`update public.student_states set round_reflections='{"1":{"forecast":{"direction":"보합"}}}' where room_id=$1 and student_number=1`,[fullRoom]);
  assert.equal((await read(fullCode)).votes,null);
  await db.query(`update public.rooms set economic_seed='{"lesson":"energy","reveal":{"round":1,"step":2}}' where id=$1`,[fullRoom]);
  assert.equal((await read(fullCode)).step,2);
  assert.equal((await read(fullCode)).comparison.closing,300);
  console.log('PostgreSQL: independent anonymous classroom display, turnover, rankings, news, ownership, visibility, rotation and expiry passed');
}
