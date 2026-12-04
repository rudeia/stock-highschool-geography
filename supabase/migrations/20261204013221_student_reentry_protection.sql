-- Keep the former claim implementation as a private seat-transfer primitive.
alter function public.claim_student_seat(text, integer, text, text, text, text, bigint, bigint, bigint, numeric) set schema private;
revoke all on function private.claim_student_seat(text, integer, text, text, text, text, bigint, bigint, bigint, numeric)
  from public, anon, authenticated;

create table private.legacy_student_join_rooms (
  room_id uuid primary key references public.rooms(id) on delete cascade
);
alter table private.legacy_student_join_rooms enable row level security;
revoke all on private.legacy_student_join_rooms from public, anon, authenticated;
insert into private.legacy_student_join_rooms
select id from public.rooms where expires_at > statement_timestamp() and phase not in ('ended','expired');

create table private.student_reentry_attempts (
  room_id uuid not null references public.rooms(id) on delete cascade,
  student_number integer not null,
  failures integer not null,
  reset_at timestamptz not null,
  primary key (room_id, student_number)
);
alter table private.student_reentry_attempts enable row level security;
revoke all on private.student_reentry_attempts from public, anon, authenticated;

-- Preserve re-entry for seats made with the previous browser verifier.
create function private.legacy_student_verifier(p_pin text, p_number integer, p_passcode text)
returns text language plpgsql immutable strict set search_path = '' as $$
declare
  source text := p_pin || ':' || p_number || ':' || p_passcode;
  code bigint := 0;
  digit bigint;
  encoded text := '';
  symbols constant text := '0123456789abcdefghijklmnopqrstuvwxyz';
begin
  for i in 1..length(source) loop
    code := (code * 31 + ascii(substr(source, i, 1))) % 4294967296;
  end loop;
  if code >= 2147483648 then code := 4294967296 - code; end if;
  loop
    digit := code % 36;
    encoded := substr(symbols, digit::integer + 1, 1) || encoded;
    code := code / 36;
    exit when code = 0;
  end loop;
  return 'mc-' || encoded;
end;
$$;
revoke all on function private.legacy_student_verifier(text,integer,text) from public, anon, authenticated;

create function private.verify_and_claim_student_seat(
  p_room_pin text, p_student_number integer, p_nickname text, p_passcode text,
  p_session_token text, p_team_key text, p_legacy boolean,
  p_cash bigint, p_deposit bigint, p_total_asset bigint, p_return_rate numeric
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  target public.rooms%rowtype;
  current_seat public.players%rowtype;
  attempts private.student_reentry_attempts%rowtype;
  now_at timestamptz := statement_timestamp();
  verified boolean;
  verifier text;
  saved jsonb;
begin
  if auth.uid() is null or coalesce((auth.jwt()->>'is_anonymous')::boolean, false) is false
      or public.is_guest_teacher() then
    raise exception '학생용 익명 인증 세션이 필요합니다.' using errcode = '42501';
  end if;
  if p_student_number is null or p_student_number not between 1 and 40
      or p_passcode is null or (p_legacy and p_passcode !~ '^mc-[0-9a-z]{1,6}$')
      or (not p_legacy and p_passcode !~ '^[0-9]{6}$') then
    raise exception '학급 번호와 개인 비밀번호를 확인해 주세요.' using errcode = '22023';
  end if;

  -- Align with the former seat claim and settlement locking order.
  select * into target from public.rooms where pin = p_room_pin and expires_at > now_at
    and phase <> 'expired' for update;
  if not found then raise exception '해당 PIN의 수업 방을 찾을 수 없습니다.' using errcode = 'P0002'; end if;
  if target.phase = 'closing' then raise exception '정산 중입니다. 잠시 후 다시 입장하세요.' using errcode = '55000'; end if;
  if p_legacy and not exists (select 1 from private.legacy_student_join_rooms where room_id = target.id) then
    return jsonb_build_object('join_error','앱을 새로고침한 뒤 다시 입장해 주세요.');
  end if;

  select * into current_seat from public.players where room_id = target.id
    and student_number = p_student_number for update;
  if current_seat.id is null then
    verifier := case when p_legacy then p_passcode else extensions.crypt(p_passcode, extensions.gen_salt('bf', 8)) end;
  else
    if p_legacy and current_seat.passcode_hash !~ '^mc-' then
      return jsonb_build_object('join_error','앱을 새로고침한 뒤 다시 입장해 주세요.');
    end if;
    select * into attempts from private.student_reentry_attempts where room_id = target.id
      and student_number = p_student_number;
    if attempts.reset_at > now_at and attempts.failures >= 5 then
      return jsonb_build_object('join_error','재입장 시도가 너무 많습니다. 잠시 뒤 다시 시도해 주세요.');
    end if;
    verifier := current_seat.passcode_hash;
    verified := case
      when p_legacy then verifier = p_passcode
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

  saved := private.claim_student_seat(p_room_pin, p_student_number, p_nickname, verifier,
    p_session_token, p_team_key, p_cash, p_deposit, p_total_asset, p_return_rate);
  if not p_legacy and current_seat.id is not null and verifier ~ '^mc-' then
    update public.players set passcode_hash = extensions.crypt(p_passcode, extensions.gen_salt('bf', 8))
      where id = current_seat.id;
    update public.student_states set passcode_hash = ''
      where room_id = target.id and student_number = p_student_number;
  end if;
  delete from private.student_reentry_attempts where room_id = target.id and student_number = p_student_number;
  return saved;
end;
$$;

create function public.claim_student_seat_verified(
  p_room_pin text, p_student_number integer, p_nickname text, p_passcode text,
  p_session_token text, p_team_key text
) returns jsonb language sql security invoker set search_path = ''
return private.verify_and_claim_student_seat(p_room_pin, p_student_number, p_nickname,
  p_passcode, p_session_token, p_team_key, false, 0, 0, 0, 0);

-- Older open tabs can finish a pre-existing room up to its original expiration.
create function public.claim_student_seat(
  p_room_pin text, p_student_number integer, p_nickname text, p_passcode_hash text,
  p_session_token text, p_team_key text, p_cash bigint, p_deposit bigint,
  p_total_asset bigint, p_return_rate numeric
) returns jsonb language sql security invoker set search_path = ''
return private.verify_and_claim_student_seat(p_room_pin, p_student_number, p_nickname,
  p_passcode_hash, p_session_token, p_team_key, true, p_cash, p_deposit, p_total_asset, p_return_rate);

revoke all on function private.verify_and_claim_student_seat(text,integer,text,text,text,text,boolean,bigint,bigint,bigint,numeric),
  public.claim_student_seat_verified(text,integer,text,text,text,text),
  public.claim_student_seat(text,integer,text,text,text,text,bigint,bigint,bigint,numeric) from public, anon, authenticated;
grant execute on function private.verify_and_claim_student_seat(text,integer,text,text,text,text,boolean,bigint,bigint,bigint,numeric),
  public.claim_student_seat_verified(text,integer,text,text,text,text),
  public.claim_student_seat(text,integer,text,text,text,text,bigint,bigint,bigint,numeric) to authenticated;

-- Newly connected projectors hide rankings until the teacher enables them.
alter table private.classroom_displays alter column show_ranks set default false;
create or replace function private.manage_classroom_display(
  p_room_id uuid, p_renew_code boolean, p_show_ranks boolean, p_show_trades boolean
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  display private.classroom_displays%rowtype;
  alphabet constant text := '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  entropy bytea;
  next_code text;
begin
  perform 1 from public.rooms r where r.id = p_room_id
    and r.owner_user_id = (select auth.uid()) and private.owns_room(r.id)
    and r.phase <> 'expired' and r.expires_at > statement_timestamp() for update;
  if not found then raise exception '관리할 수 있는 수업 방을 확인해 주세요.'; end if;
  select * into display from private.classroom_displays where room_id = p_room_id;
  if display.room_id is null or p_renew_code is true then
    -- 10 unbiased base32 digits (50 bits), no ambiguous I/O/0/1.
    loop
      entropy := sha256(uuid_send(gen_random_uuid()));
      select string_agg(substr(alphabet, 1 + get_byte(entropy, n) % 32, 1), '' order by n)
        into next_code from generate_series(0,9) as digits(n);
      if next_code is not distinct from display.code then continue; end if;
      begin
        insert into private.classroom_displays as d (room_id, code, show_ranks, show_trades)
        values (p_room_id, next_code, coalesce(p_show_ranks, false), coalesce(p_show_trades, true))
        on conflict (room_id) do update set code = excluded.code,
          show_ranks = coalesce(p_show_ranks,d.show_ranks), show_trades = coalesce(p_show_trades,d.show_trades)
        returning * into display;
        exit;
      exception when unique_violation then
        -- A code is already in use by another room. Choose a fresh one.
        null;
      end;
    end loop;
  elsif p_show_ranks is not null or p_show_trades is not null then
    update private.classroom_displays set
      show_ranks = coalesce(p_show_ranks, show_ranks), show_trades = coalesce(p_show_trades, show_trades)
    where room_id = p_room_id returning * into display;
  end if;
  return jsonb_build_object('code',display.code,'showRanks',display.show_ranks,'showTrades',display.show_trades);
end;
$$;
