-- A reconnected seat can read its confirmed report, including a teacher-closed one.
drop policy if exists "student or owner reads submission" on public.final_submissions;
create policy "student or owner reads submission"
on public.final_submissions for select to authenticated
using (
  private.owns_room(room_id) or exists (
    select 1 from public.players p where p.room_id = final_submissions.room_id
      and p.user_id = (select auth.uid())
      and (p.student_number = final_submissions.student_number or (
        final_submissions.student_number is null and final_submissions.nickname = p.student_number::text || '번 ' || p.nickname
      ))
  )
);

-- Whichever report commits first survives simultaneous student/teacher submission.
drop policy if exists "student or owner updates submission" on public.final_submissions;
drop policy if exists "student or owner creates submission" on public.final_submissions;
create policy "student or owner creates submission"
on public.final_submissions for insert to authenticated
with check (
  exists (
    select 1 from public.rooms r where r.id = final_submissions.room_id
      and r.phase in ('closed', 'ended') and r.current_round = r.total_rounds
      and r.game_started and r.expires_at > now()
  )
  and exists (
    select 1 from public.players p where p.room_id = final_submissions.room_id
      and p.student_number = final_submissions.student_number
      and final_submissions.nickname = p.student_number::text || '번 ' || p.nickname
      and (
        (final_submissions.submission_method = 'teacher-close' and private.owns_room(final_submissions.room_id))
        or (final_submissions.submission_method = 'student' and p.user_id = (select auth.uid())
          and final_submissions.user_id = (select auth.uid()))
      )
  )
);
