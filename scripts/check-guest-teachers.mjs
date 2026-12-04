import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';

const db = new PGlite({ extensions: { pgcrypto } });
try {
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create schema auth; create schema extensions;
    create table auth.users(id uuid primary key, email text, raw_user_meta_data jsonb default '{}',
      is_anonymous boolean default false, created_at timestamptz default now(), last_sign_in_at timestamptz);
    create table auth.sessions(user_id uuid references auth.users(id) on delete cascade, created_at timestamptz, updated_at timestamptz, refreshed_at timestamptz);
    create function auth.uid() returns uuid language sql stable as
      $$select nullif(current_setting('test.user',true),'')::uuid$$;
    create function auth.jwt() returns jsonb language sql stable as
      $$select jsonb_build_object('is_anonymous',nullif(current_setting('test.anonymous',true),'')::boolean)$$;
    grant usage on schema public, auth to authenticated, anon;
    create publication supabase_realtime;
  `);
  const folder = new URL('../supabase/migrations/', import.meta.url);
  for (const name of (await readdir(folder)).filter(name => name.endsWith('.sql')).sort()) {
    const sql = (await readFile(new URL(name, folder), 'utf8'))
      .replace('create extension if not exists pgcrypto;', 'create extension if not exists pgcrypto with schema extensions;')
      .replace('create extension if not exists pg_cron with schema pg_catalog;', '');
    await db.exec(sql);
  }
  const [host, student, other, recoveryDevice, permanent] = Array.from({ length: 5 }, () => randomUUID());
  for (const id of [host, student, other, recoveryDevice, permanent]) {
    await db.query('insert into auth.users (id,is_anonymous) values ($1,$2)', [id, id !== permanent]);
  }
  async function run(id, sql, args = []) {
    return db.transaction(async tx => {
      await tx.exec('set local role authenticated');
      await tx.query("select set_config('test.user',$1,true),set_config('test.anonymous',$2,true)", [id, String(id !== permanent)]);
      return (await tx.query(sql, args)).rows;
    });
  }
  async function directRoom(id, pin) {
    return (await run(id, `insert into public.rooms(owner_user_id,pin) values ($1,$2)
      returning id, is_guest_room, expires_at-created_at = interval '24 hours' as day`, [id,pin]))[0];
  }
  const asset = { asset_key: 'test', type: 'stock', country: '한국', name: '검증주', sector: '기술', color: '#123', price: 1000 };
  function replace(id, pin, { previous = null, next = randomUUID(), assets = [asset], teams = [] } = {}) {
    const payload = { id: next, pin, mode: teams.length ? 'team' : 'individual', total_rounds: 4,
      base_rate: 3, property_index: 250000, exchange_rate: 1300, unemployment_rate: 4 };
    return run(id, 'select public.replace_guest_room($1,$2,$3,$4) as id',
      [JSON.stringify(payload),JSON.stringify(assets),JSON.stringify(teams),previous]);
  }
  async function createRoom(id, pin) {
    const [{id: roomId}] = await replace(id,pin);
    return (await run(id,"select id,is_guest_room,expires_at-created_at=interval '24 hours' as day from public.rooms where id=$1",[roomId]))[0];
  }
  const enable = id => run(id, 'select public.enable_guest_teacher() as ok');
  const restore = (id, key) => run(id, 'select public.recover_guest_room($1) as id', [key]);
  const registerKey = (id, room, key) => run(id, 'select public.set_guest_room_recovery_key($1,$2)', [room, key]);
  const seat = (id, pin, num) => run(id, "select public.claim_student_seat_verified($1,$2,'시험학생','192846','session','')", [pin,num]);
  const newSecret = () => randomBytes(32).toString('hex');
  assert.equal((await run(host,'select public.is_guest_teacher() as yes'))[0].yes,false);
  await assert.rejects(directRoom(host,'472901'), /row-level security/);
  assert.equal((await enable(host))[0].ok,true);
  assert.equal((await enable(host))[0].ok,true);
  const room = await createRoom(host,'472901');
  assert.equal(room.is_guest_room,true);
  assert.equal(room.day,true);
  const display = (await run(host, 'select public.manage_classroom_display($1) as settings', [room.id]))[0].settings;
  const screen = (await run(student, 'select public.read_classroom_display($1) as screen', [display.code]))[0].screen;
  assert.equal(screen.status, '입장 대기');
  assert.equal(screen.participants, 0);
  assert.deepEqual(screen.ranks, []);
  await assert.rejects(run(other, 'select public.manage_classroom_display($1,true)', [room.id]), /관리/);
  await assert.rejects(createRoom(host,'472902'), /변경되었습니다/);
  await assert.rejects(directRoom(host,'472902'), /row-level security/);
  assert.deepEqual(await replace(host,'472901',{next:room.id}), [{id:room.id}]);
  await assert.rejects(replace(host,'472902',{previous:room.id,assets:[asset,asset]}), /unique constraint/);
  assert.deepEqual(await run(host,"select asset_key from public.assets where room_id=$1",[room.id]),[{asset_key:'test'}]);
  await seat(student,'472901',1);
  await assert.rejects(enable(student), /학생과 다른/);
  await assert.rejects(seat(host,'472901',2), /학생용/);
  await run(host,'select public.start_class_game($1)',[room.id]);
  await run(student,'select public.ensure_student_account($1,1)',[room.id]);
  assert.equal((await run(student,'select cash from public.student_states where room_id=$1',[room.id]))[0].cash,100000000);
  await assert.rejects(run(student,'select public.start_class_game($1)',[room.id]), /교사/);
  await enable(other);
  const second = await createRoom(other,'472903');
  assert.deepEqual(await run(other,'select id from public.rooms where id=$1',[room.id]),[]);
  assert.deepEqual(await run(other,'update public.rooms set is_paused=true where id=$1 returning id',[room.id]),[]);
  assert.deepEqual(await run(host,'delete from public.rooms where id=$1 returning id',[second.id]),[]);
  const verifySeat = (id, pin, num, pass, session = 'session') => run(id,
    'select public.claim_student_seat_verified($1,$2,$3,$4,$5,$6) as seat',
    [pin, num, '시험학생', pass, session, '']);
  const readVerifier = async (roomId, num) => (await db.query(
    'select passcode_hash from public.players where room_id=$1 and student_number=$2', [roomId, num])).rows[0].passcode_hash;
  const modern = await readVerifier(room.id, 1);
  assert.match(modern, /^\$2/);
  assert((await verifySeat(student,'472901',1,'192846'))[0].seat.id);
  for (let i = 0; i < 5; i += 1) {
    assert.match((await verifySeat(recoveryDevice,'472901',1,'999999','other'))[0].seat.join_error, /개인 비밀번호/);
  }
  assert.match((await verifySeat(recoveryDevice,'472901',1,'192846','other'))[0].seat.join_error, /너무 많습니다/);
  assert.equal((await db.query('select failures from private.student_reentry_attempts where room_id=$1',[room.id])).rows[0].failures,5);
  await db.query("update private.student_reentry_attempts set reset_at=now()-interval '1 second' where room_id=$1",[room.id]);
  assert((await verifySeat(student,'472901',1,'192846'))[0].seat.id);
  const oldVerifier = 'mc-' + Math.abs([...'472901:1:192846'].reduce((hash,c) => ((hash << 5) - hash + c.charCodeAt(0)) | 0, 0)).toString(36);
  const legacyClaim = () => run(student,"select public.claim_student_seat('472901',1,'시험학생',$1,'session','',0,0,0,0) as seat",[oldVerifier]);
  assert.match((await legacyClaim())[0].seat.join_error,/새로고침/);
  await db.query('insert into private.legacy_student_join_rooms values ($1)',[room.id]);
  await db.query('update public.players set passcode_hash=$2 where room_id=$1 and student_number=1',[room.id,oldVerifier]);
  assert((await legacyClaim())[0].seat.id);
  assert((await verifySeat(student,'472901',1,'192846'))[0].seat.id);
  assert.match(await readVerifier(room.id,1),/^\$2/);
  assert.match((await legacyClaim())[0].seat.join_error,/새로고침/);
  console.log('Student re-entry: salted verifier, persisted failure limit, expiry and live legacy migration passed.');
  const old = newSecret();
  const current = newSecret();
  await assert.rejects(registerKey(other,room.id,current), /내 게스트 방/);
  await registerKey(host,room.id,old);
  await registerKey(host,room.id,current);
  await assert.rejects(restore(recoveryDevice,old), /복구 링크/);
  await assert.rejects(restore(other,current), /다른 방/);
  await assert.rejects(restore(student,current), /학생과 다른/);
  assert.equal((await restore(recoveryDevice,current))[0].id,room.id);
  await assert.rejects(restore(host,current), /복구 링크/);
  assert.deepEqual((await run(recoveryDevice, 'select public.manage_classroom_display($1) as settings', [room.id]))[0].settings, display);
  await assert.rejects(run(host, 'select public.manage_classroom_display($1,true)', [room.id]), /관리/);
  assert.deepEqual(await run(host,'select id from public.rooms where id=$1',[room.id]),[]);
  assert.deepEqual(await run(recoveryDevice,'select id from public.rooms where id=$1',[room.id]),[{id:room.id}]);
  await assert.rejects(run(host,'select * from private.guest_room_recovery'), /permission denied/);
  const manageResume = (id, rotate = false) => run(id, 'select public.manage_guest_teacher_resume_code($1,$2) as code', [room.id, rotate]);
  const resumeWithCode = (id, code) => run(id, 'select public.resume_guest_teacher_room($1) as id', [code]);
  const [{code}] = await manageResume(recoveryDevice);
  assert.match(code, /^[2-9A-HJ-NP-Z]{20}$/);
  await assert.rejects(resumeWithCode(host, display.code), /20자/);
  await assert.rejects(resumeWithCode(other, code), /다른 방/);
  await assert.rejects(resumeWithCode(student, code), /학생과 다른/);
  assert.deepEqual(await resumeWithCode(host, code.toLowerCase().match(/.{5}/g).join('-')), [{id: room.id}]);
  await assert.rejects(manageResume(recoveryDevice), /관리/);
  assert.deepEqual(await resumeWithCode(recoveryDevice, code), [{id: room.id}]);
  assert.deepEqual(await resumeWithCode(recoveryDevice, code), [{id: room.id}]);
  assert.deepEqual(await manageResume(recoveryDevice), [{code}]);
  assert.deepEqual((await run(recoveryDevice, 'select public.manage_classroom_display($1) as settings', [room.id]))[0].settings, display);
  assert.equal((await run(student, 'select cash from public.student_states where room_id=$1', [room.id]))[0].cash, 100000000);
  const [{code: changedCode}] = await manageResume(recoveryDevice, true);
  assert.notEqual(changedCode, code);
  await assert.rejects(resumeWithCode(host, code), /맞지 않거나/);
  console.log('Guest teacher resume codes: browser transfers, stable class data, ownership and rotation passed.');
  const oldKey = newSecret();
  await registerKey(recoveryDevice,room.id,oldKey);
  await run(recoveryDevice,'delete from public.rooms where id=$1',[room.id]);
  await assert.rejects(restore(host,oldKey), /복구 링크/);
  assert.equal((await directRoom(permanent,'472904')).is_guest_room,false);
  const teams = [{team_key:'one',team_name:'1모둠'}];
  const [{id: nextRoom}] = await replace(other,'472903',{previous:second.id,teams});
  assert.deepEqual(await run(other,"select team_key,cash from public.team_accounts where room_id=$1",[nextRoom]),[{team_key:'one',cash:0}]);
  await assert.rejects(replace(other,'472906',{previous:second.id,teams}), /변경되었습니다/);
  function teacherRoom(id, pin, { next = randomUUID(), reset = null, assets = [asset] } = {}) {
    const payload = { id: next, pin, mode: 'individual', total_rounds: 4,
      base_rate: 3, property_index: 250000, exchange_rate: 1300, unemployment_rate: 4 };
    return run(id, 'select public.create_teacher_room($1,$2,$3,$4) as id',
      [JSON.stringify(payload),JSON.stringify(assets),'[]',reset]);
  }
  const [{id: lesson}] = await teacherRoom(permanent, '472920');
  await run(permanent, "update public.rooms set mode='team' where id=$1", [lesson]);
  assert.equal((await run(permanent,'select count(*)::int as n from public.team_accounts where room_id=$1',[lesson]))[0].n,8);
  await run(permanent, "update public.rooms set mode='individual' where id=$1", [lesson]);
  await seat(student, '472920', 1);
  await assert.rejects(run(permanent,"update public.rooms set mode='team' where id=$1",[lesson]), /학생 입장/);
  const setting = (id, value) => run(id, "select public.set_classroom_market_option($1,'volatilityMode',$2)", [lesson,JSON.stringify(value)]);
  await assert.rejects(setting(student, 'volatility'), /교사만/);
  await setting(permanent, 'volatility');
  assert.equal((await run(permanent,"select economic_seed->>'volatilityMode' as v from public.rooms where id=$1",[lesson]))[0].v,'volatility');
  await run(permanent,'select public.start_class_game($1)',[lesson]);
  await assert.rejects(setting(permanent,'standard'), /게임 시작 전/);
  await assert.rejects(teacherRoom(permanent, '472920'), /unique constraint/);
  await assert.rejects(teacherRoom(permanent,'472922',{assets:[asset,asset]}), /unique constraint/);
  assert.deepEqual(await run(permanent,"select id from public.rooms where pin='472922'"),[]);
  const [{id: nextLesson}] = await teacherRoom(permanent, '472921');
  assert.deepEqual(await teacherRoom(permanent,'472921',{next:nextLesson}),[{id:nextLesson}]);
  assert.equal((await run(permanent,'select count(*)::int as n from public.players where room_id=$1',[lesson]))[0].n,1);
  await run(permanent,'select public.start_class_game($1)',[nextLesson]);
  await assert.rejects(run(permanent,"update public.rooms set mode='team' where id=$1",[nextLesson]),/게임 시작/);
  await assert.rejects(teacherRoom(student,'472923'), /교사 계정/);
  await assert.rejects(teacherRoom(permanent,'472921',{reset:lesson}), /초기화할 방/);
  await assert.rejects(teacherRoom(permanent,'472921',{reset:nextLesson,assets:[asset,asset]}), /unique constraint/);
  assert.deepEqual(await run(permanent,'select id from public.rooms where id=$1',[nextLesson]),[{id:nextLesson}]);
  await teacherRoom(permanent,'472921',{reset:nextLesson});
  assert.deepEqual(await run(permanent,'select id from public.rooms where id=$1',[lesson]),[{id:lesson}]);
  assert.deepEqual(await run(permanent,'select id from public.rooms where id=$1',[nextLesson]),[]);
  console.log('Teacher lifecycle: mode locked on join/start, persisted settings, atomic creation/reset, second room retention and collisions passed.');
  await assert.rejects(enable(permanent), /익명 세션/);
  assert.equal((await db.query("select has_function_privilege('anon','public.enable_guest_teacher()','execute') as yes")).rows[0].yes,false);
  const [idle, refreshed, unrelated] = Array.from({length: 3}, () => randomUUID());
  for (const id of [idle, refreshed, unrelated, other]) {
    await db.query("insert into auth.users(id,is_anonymous,created_at) values ($1,true,now()-interval '10 days') on conflict(id) do update set created_at=excluded.created_at", [id]);
  }
  await db.query("insert into private.classroom_guest_activity(user_id,recorded_at) values ($1,now()-interval '9 days'),($2,now()-interval '9 days')", [idle, refreshed]);
  await db.query("update private.classroom_guest_activity set recorded_at=now()-interval '9 days' where user_id=$1", [other]);
  await db.query("insert into auth.sessions(user_id,refreshed_at) values ($1,now()-interval '1 day')", [refreshed]);
  assert.equal((await db.query('select private.prune_inactive_classroom_guests() as removed')).rows[0].removed,1);
  assert.equal((await db.query('select id from auth.users where id=$1',[idle])).rows.length,0);
  assert.equal((await db.query('select count(*)::int as n from auth.users where id=any($1::uuid[])', [[refreshed, unrelated, other]])).rows[0].n,3);
  console.log('Guest retention: stale orphan removed, refreshed sessions, untracked users and room owners kept.');
  console.log('Guest teachers: isolated rooms, account types, 24h expiry, one room, QR seat, initial capital, recovery rotation/transfer/replay and permanent teacher passed.');
} finally {
  await db.close();
}
