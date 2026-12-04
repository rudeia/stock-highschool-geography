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
      ['pin','round','totalRounds','closed','teamMode','baseRate','exchangeRate','priceIndex','local',
       'participants','showRanks','showTrades','status','assets','ranks','news','trades'].sort());
    for (const asset of before.assets) assert.deepEqual(Object.keys(asset).sort(), ['change','id','name','price']);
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
      (room_id, round, template_id, title, detail, principle, published, did_apply, failure_title, failure_detail)
      values ($1,1,'a','발표 뉴스','공개 본문','교사용 수업 해설',true,false,'마감 후 제목','마감 후 본문'),
        ($1,1,'b','비공개 제목','비공개 본문','교사용 수업 해설',false,true,null,null),
        ($1,2,'c','다음 분기','다음 분기 본문','교사용 수업 해설',true,true,null,null)`, [room]);
    assert.deepEqual((await read(code)).news, [{ title:'발표 뉴스', detail:'공개 본문', result:'' }]);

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
    assert.deepEqual((await read(renewed.code)).news, [{ title:'마감 후 제목', detail:'마감 후 본문', result:'무산' }]);
    await db.query("update public.rooms set phase='ended' where id=$1", [room]);
    assert.equal((await read(renewed.code)).status, '수업 종료');
    await db.query("update public.rooms set expires_at = now() - interval '1 second' where id=$1", [room]);
    assert.equal(await read(renewed.code), null);
    await assert.rejects(manage(room), /관리/);
  }
  console.log('PostgreSQL: independent anonymous classroom display, turnover, rankings, news, ownership, visibility, rotation and expiry passed');
}
