create or replace function private.enter_classroom(p_room_pin text,p_student_number integer,p_nickname text,p_passcode text,p_session_token text,p_team_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 target public.rooms%rowtype;
 current_seat public.players%rowtype;
 attempts private.student_reentry_attempts%rowtype;
 now_at timestamptz := statement_timestamp();
 verified boolean;
 verifier text;
 secret text;
 returning_team_seat boolean := false;
begin
 if auth.uid() is not null or coalesce(p_room_pin,'') !~ '^[0-9]{6}$'
    or coalesce(p_student_number,0) not between 1 and 40 or coalesce(p_passcode,'') !~ '^[0-9]{6}$'
    or length(trim(coalesce(p_nickname,''))) not between 1 and 20
    or length(trim(coalesce(p_session_token,''))) not between 16 and 128 then
    raise exception '학생 입장 정보를 확인하세요.' using errcode='22023';
 end if;
 select * into target from public.rooms where pin=p_room_pin and expires_at>now_at and phase<>'expired' for update;
 if not found then raise exception '유효한 수업 방을 찾을 수 없습니다.'; end if;
 if target.phase='closing' then raise exception '정산 중입니다. 잠시 후 입장해 주세요.'; end if;
  select * into current_seat from public.players where room_id = target.id
    and student_number = p_student_number for update;
  if current_seat.id is null then
    verifier := extensions.crypt(p_passcode, extensions.gen_salt('bf', 8));
  else
    select * into attempts from private.student_reentry_attempts where room_id = target.id
      and student_number = p_student_number;
    if attempts.reset_at > now_at and attempts.failures >= 5 then
      return jsonb_build_object('join_error','재입장 시도가 너무 많습니다. 잠시 뒤 다시 시도해 주세요.');
    end if;
    verifier := current_seat.passcode_hash;
    verified := case
      when verifier ~ '^mc-' then verifier = private.legacy_student_verifier(p_room_pin, p_student_number, p_passcode)
      when verifier ~ '^\$2[abxy]\$' then extensions.crypt(p_passcode, verifier) = verifier
      else false
    end;
    if verified is not true then
      insert into private.student_reentry_attempts as a (room_id, student_number, failures, reset_at)
      values (target.id, p_student_number, 1, now_at + interval '5 minutes')
      on conflict (room_id, student_number) do update
      set failures = case when a.reset_at > now_at then least(a.failures + 1, 5) else 1 end,
          reset_at = case when a.reset_at > now_at then a.reset_at else excluded.reset_at end;
      return jsonb_build_object('join_error','학급 번호와 개인 비밀번호를 확인해 주세요.');
    end if;
  end if;


 if current_seat.id is null then
   if target.phase='ended' or (target.phase='closed' and target.current_round=target.total_rounds) then
     raise exception '마감된 방은 기존 학생만 다시 들어갈 수 있습니다.';
   end if;
   if target.mode='team' and not exists(select 1 from public.team_accounts where room_id=target.id and team_key=p_team_key) then
     raise exception '모둠을 다시 선택하세요.';
   end if;
   insert into public.players(room_id,student_number,nickname,passcode_hash,session_token,team_key,last_seen_at,cash,deposit,total_asset,return_rate)
   values(target.id,p_student_number,trim(p_nickname),verifier,p_session_token,case when target.mode='team' then p_team_key else '' end,now_at,0,0,0,0)
   returning * into current_seat;
 else
   if current_seat.session_token<>'' and current_seat.session_token<>p_session_token and current_seat.last_seen_at>now_at-interval '90 seconds' then
     raise exception '다른 기기에서 접속 중입니다. 기존 화면을 닫고 90초 뒤 다시 시도하세요.';
   end if;
   -- A verified team seat is already funded. Reconnecting does not change
   -- the membership, prices or account, so keep the other players untouched.
   -- New, migrated and incomplete seats still need the full initialization.
   if target.mode='team' and current_seat.user_id is null then
     select exists (
       select 1 from private.student_access a
       join public.student_states s on s.room_id=target.id and s.student_number=p_student_number
       join public.team_accounts t on t.room_id=s.room_id and t.team_key=s.team_key
       where a.player_id=current_seat.id and s.user_id is null and s.team_key=current_seat.team_key
         and (not target.game_started or (s.initial_capital_granted and t.initial_capital_granted))
     ) into returning_team_seat;
   end if;
   perform set_config('app.claim_student_seat','true',true);
   update public.players set user_id=null,last_seen_at=now_at,session_token=p_session_token,
    passcode_hash=case when verifier ~ '^mc-' then extensions.crypt(p_passcode,extensions.gen_salt('bf',8)) else verifier end
    where id=current_seat.id returning * into current_seat;
   update public.student_states set user_id=null,passcode_hash='' where room_id=target.id and student_number=p_student_number
     and (user_id is not null or passcode_hash<>'');
 end if;
 delete from private.student_reentry_attempts where room_id=target.id and student_number=p_student_number;
 if not returning_team_seat then
   perform private.ensure_class_accounts(target.id);
   update public.student_states set passcode_hash='' where room_id=target.id and student_number=p_student_number and passcode_hash<>'';
   if target.phase='open' and target.game_started and target.mode='individual' then perform private.credit_class_income(target.id,target.current_round); end if;
   perform private.refresh_class_summaries(target.id);
 end if;
 secret:=encode(extensions.gen_random_bytes(32),'hex');
 insert into private.student_access(player_id,digest) values(current_seat.id,sha256(convert_to(secret,'UTF8')))
 on conflict(player_id) do update set digest=excluded.digest;
 return jsonb_build_object('ticket',secret,'player',to_jsonb(current_seat)-'passcode_hash'-'session_token');
end $$;
