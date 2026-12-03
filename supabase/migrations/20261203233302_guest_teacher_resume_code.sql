-- A room keeps one teacher-only resume code until the current teacher changes it.
-- Student re-entry, the classroom display, and legacy one-time recovery have separate credentials.
create table private.guest_teacher_resume_codes (
  room_id uuid primary key references public.rooms(id) on delete cascade,
  code text not null unique check (code ~ '^[2-9A-HJ-NP-Z]{20}$')
);
alter table private.guest_teacher_resume_codes enable row level security;
revoke all on private.guest_teacher_resume_codes from public, anon, authenticated;

create function private.manage_guest_teacher_resume_code(p_room_id uuid, p_rotate boolean)
returns text language plpgsql security definer set search_path = '' as $$
declare
  alphabet constant text := '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  entropy bytea;
  current_code text;
  next_code text;
begin
  perform 1 from public.rooms r where r.id = p_room_id and r.owner_user_id = auth.uid()
    and r.is_guest_room and r.phase <> 'expired' and r.expires_at > statement_timestamp()
    and public.is_guest_teacher() for update;
  if not found then raise exception '관리할 수 있는 게스트 수업 방을 확인해 주세요.' using errcode = '42501'; end if;

  select c.code into current_code from private.guest_teacher_resume_codes c where c.room_id = p_room_id;
  if current_code is not null and p_rotate is not true then return current_code; end if;

  loop
    -- Twenty base32 digits from hashed UUIDv4 entropy, omitting ambiguous characters.
    entropy := sha256(uuid_send(gen_random_uuid()));
    select string_agg(substr(alphabet, 1 + get_byte(entropy, n) % 32, 1), '' order by n)
      into next_code from generate_series(0, 19) as digits(n);
    if next_code is not distinct from current_code then continue; end if;
    begin
      insert into private.guest_teacher_resume_codes(room_id, code) values (p_room_id, next_code)
        on conflict (room_id) do update set code = excluded.code;
      -- Explicit rotation also expires any earlier one-time recovery link.
      if p_rotate is true then delete from private.guest_room_recovery where room_id = p_room_id; end if;
      return next_code;
    exception when unique_violation then
      null;
    end;
  end loop;
end;
$$;

create function private.resume_guest_teacher_room(p_code text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  normalized_code text;
  target_room uuid;
  current_owner uuid;
begin
  if p_code is null or length(p_code) < 20 or length(p_code) > 39 then
    raise exception '교사 이어하기 코드 20자를 확인해 주세요.' using errcode = '22023';
  end if;
  normalized_code := upper(regexp_replace(p_code, '[-[:space:]]', '', 'g'));
  if normalized_code !~ '^[2-9A-HJ-NP-Z]{20}$' then
    raise exception '교사 이어하기 코드 20자를 확인해 주세요.' using errcode = '22023';
  end if;

  -- Serialize against room creation for this guest and student registration.
  perform public.enable_guest_teacher();
  perform 1 from private.guest_teachers where user_id = actor for update;
  select r.id, r.owner_user_id into target_room, current_owner
    from private.guest_teacher_resume_codes c join public.rooms r on r.id = c.room_id
    where c.code = normalized_code and r.is_guest_room and r.phase <> 'expired'
      and r.expires_at > statement_timestamp() for update of r;
  -- Rotation locks the room, not the code lookup. Recheck after taking the lock.
  if not found or not exists (select 1 from private.guest_teacher_resume_codes
      where room_id = target_room and code = normalized_code) then
    raise exception '교사 이어하기 코드가 맞지 않거나 수업 이용 시간이 끝났습니다.' using errcode = '42501';
  end if;
  if current_owner = actor then return target_room; end if;

  if exists (select 1 from public.rooms where owner_user_id = actor and id <> target_room) then
    raise exception '이 브라우저에서 다른 방을 관리 중입니다. 별도 브라우저에서 다시 시도해 주세요.' using errcode = '55000';
  end if;
  -- Keep the room, participant data, display code, and reusable teacher code.
  update public.rooms set owner_user_id = actor where id = target_room;
  delete from private.guest_room_recovery where room_id = target_room;
  return target_room;
end;
$$;

create function public.manage_guest_teacher_resume_code(p_room_id uuid, p_rotate boolean default false)
returns text language sql security invoker set search_path = ''
return private.manage_guest_teacher_resume_code(p_room_id, p_rotate);

create function public.resume_guest_teacher_room(p_code text)
returns uuid language sql security invoker set search_path = ''
return private.resume_guest_teacher_room(p_code);

revoke all on function private.manage_guest_teacher_resume_code(uuid,boolean), private.resume_guest_teacher_room(text),
  public.manage_guest_teacher_resume_code(uuid,boolean), public.resume_guest_teacher_room(text) from public, anon, authenticated;
grant execute on function private.manage_guest_teacher_resume_code(uuid,boolean), private.resume_guest_teacher_room(text),
  public.manage_guest_teacher_resume_code(uuid,boolean), public.resume_guest_teacher_room(text) to authenticated;
