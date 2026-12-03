import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { buildArchiveRows, encodeArchiveCsv } from '../src/lib/classroomArchive.js';

export async function checkFinalRecords({ db, room, teacher, students, asUser, studentRpc }) {
  const insert = (id, number, method, text) => asUser(id, id !== teacher, (tx) => tx.query(
    `insert into public.final_submissions(room_id,user_id,nickname,student_number,submission_method,reflection)
     values ($1,$2,$3,$4,$5,jsonb_build_object('good',$6::text))
     on conflict (room_id,nickname) do nothing`,
    [room, students[number - 1], number + '번 검증학생' + number, number, method, text],
  ));
  const read = (id) => asUser(id, id !== teacher, (tx) => tx.query('select student_number, reflection, submission_method from public.final_submissions where room_id=$1 order by student_number', [room]));

  await insert(students[0], 1, 'student', '첫 번째 학생 후기');
  await insert(students[0], 1, 'student', '응답 유실 후 재시도');
  await insert(teacher, 1, 'teacher-close', '동시에 교사 마감');
  await insert(teacher, 2, 'teacher-close', '두 번째 학생 초안');
  assert.deepEqual((await read(teacher)).rows.map((row) => row.reflection.good), ['첫 번째 학생 후기', '두 번째 학생 초안']);
  assert.deepEqual((await read(students[1])).rows.map((row) => row.submission_method), ['teacher-close']);
  const oldSession = students[0];
  students[0] = randomUUID();
  await db.query('insert into auth.users(id,is_anonymous) values($1,true)', [students[0]]);
  const pin = (await db.query('select pin from public.rooms where id=$1', [room])).rows[0].pin;
  await studentRpc(1, 'claim_student_seat', pin, 1, '검증학생1', 'test-hash', 'session-1', 'team-1', 0, 0, 0, 0);
  assert.deepEqual((await read(students[0])).rows.map((row) => row.reflection.good), ['첫 번째 학생 후기']);
  assert.equal((await read(oldSession)).rows.length, 0);
  const rows = buildArchiveRows({
    pin, roomMode: 'team', totalRounds: 4, phase: '분기마감본',
    reports: [1, 2].map((number) => ({
      studentNumber: number, nickname: number + '번 학생', mode: 'team', teamName: '우리 모둠', teamKey: 'team-1',
      returnRate: 0, realReturnRate: -0.012, totalAsset: 124000000, investedPrincipal: 124000000,
      submittedAt: Date.now(), submissionMethod: number === 1 ? 'student' : 'draft', reflection: { good: number === 1 ? '환율, "관찰"' : '=초안' },
      roundNotes: { 4: '마지막 메모' }, roundReflections: { 4: { selected: 1, open: '근거 ' + number } },
      roundLogs: [{ round: 4, totalAsset: 124000000, investedPrincipal: 124000000, nominalReturnRate: 0, realReturnRate: -1.2, portfolioSnapshot: [{ name: '채권', type: '채권', shares: 3, price: 100, value: 300, ratio: 0.01 }] }],
      tradeLogs: [{ id: 'income', round: 4, type: '월급', detail: '분기 소득' }, { timestamp: '2026-12-03T01:20:30Z', id: 'sample', round: 2, type: '예금', detail: '500만 원', actorStudentNumber: 2, actorName: '주문 학생' }],
    })),
    results: [{ round: 4, priceIndex: 1.01, events: [] }], prompts: { 4: { objective: { question: '이유?', options: ['금리', '환율'] } } },
  });
  const empty = buildArchiveRows({ pin, roomMode: 'team', totalRounds: 4, phase: '제출마감본', reports: [], results: [], prompts: {} });
  assert.deepEqual(empty[1], [pin, '모둠전', 4, '제출마감본', 0]);
  assert.equal(rows.filter(([kind]) => kind === '성과').length, 1);
  assert.equal(rows.filter(([kind]) => kind === '거래').length, 1);
  assert(rows.some((r) => r[0] === '거래' && r.includes('주문 학생')));
  assert.deepEqual(rows.find((r) => r[0] === '분기 보유'), ['분기 보유', 4, '우리 모둠', '채권', '채권', 3, 100, 300, 1]);
  assert.equal(rows.filter(([kind]) => kind === '개인 기록').length, 8);
  assert(rows.some((r) => r.includes('미제출 · 저장된 초안')));
  for (const n of [1, 2]) assert(rows.some((r) => r.includes('환율') && r.includes('근거 ' + n)));
  assert.deepEqual(rows.find(([kind]) => kind === '마감').slice(-2), [0, 1]);
  assert(rows.some((r) => r[0] === '계좌 정산' && r.includes('월급')));
  assert(rows.some((r) => r[0] === '거래' && r.at(-1) === '2026-12-03 10:20:30'));
  const csv = encodeArchiveCsv(rows);
  assert(csv.startsWith('\ufeff'));
  assert(csv.includes('"환율, ""관찰"""'));
  assert(csv.includes('"\'=초안"'));
  console.log('PostgreSQL and CSV: final reports, teacher close, fresh-session restore, personal notes and shared accounts passed');
}
