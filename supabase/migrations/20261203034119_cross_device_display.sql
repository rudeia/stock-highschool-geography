-- One read-only display code per classroom. Student PINs and teacher recovery links
-- are separate credentials. The pairing record disappears with the classroom.
create table private.classroom_displays (
  room_id uuid primary key references public.rooms(id) on delete cascade,
  code text not null unique,
  show_ranks boolean not null default true,
  show_trades boolean not null default true
);
alter table private.classroom_displays enable row level security;
revoke all on private.classroom_displays from public, anon, authenticated;

create function private.manage_classroom_display(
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
        values (p_room_id, next_code, coalesce(p_show_ranks, true), coalesce(p_show_trades, true))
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

-- All display fields are allowlisted here, including the result-only news text.
-- No roster, user ID, nickname, account, receipt or personal writing leaves this RPC.
create function private.read_classroom_display(p_code text)
returns jsonb language sql stable security definer set search_path = '' as $$
with room as materialized (
  select r.id, r.pin, r.current_round, r.total_rounds, r.mode, r.phase, r.is_paused, r.game_started,
    r.base_rate, r.exchange_rate, r.price_index, d.show_ranks, d.show_trades,
    r.phase in ('closed','ended') as closed,
    case when r.phase = 'setup' then greatest(r.current_round-1,0) else r.current_round end as paid_rounds
  from private.classroom_displays d join public.rooms r on r.id = d.room_id
  where length(p_code) between 10 and 32 and d.code = upper(regexp_replace(p_code,'[-[:space:]]','','g'))
    and r.expires_at > statement_timestamp() and r.phase <> 'expired'
), market as materialized (
  select a.asset_key as id, a.name, a.price,
    coalesce((a.financials->>'_openingReferencePrice')::numeric, a.history[cardinality(a.history)-1], a.price) as reference
  from public.assets a join room r on r.id = a.room_id
), seats as materialized (
  select p.student_number, p.team_key, p.total_asset
  from public.players p join room r on r.id = p.room_id
), accounts as (
  select p.student_number::text as account_key, p.student_number || '번' as label,
    p.student_number as seat_order, s.cash + s.deposit as savings, s.portfolio, p.total_asset as fallback_total,
    coalesce(nullif(s.contributed_principal,0), 100000000 + 3000000 * coalesce(cardinality(s.salary_paid_rounds),r.paid_rounds)) as principal,
    case when r.show_trades then s.trade_logs end as logs
  from room r cross join seats p left join public.student_states s on s.room_id=r.id and s.student_number=p.student_number
  where r.mode='individual' and (r.show_ranks or r.show_trades)
  union all
  select t.team_key, t.team_name, null::integer, t.cash + t.deposit, t.portfolio, null::bigint,
    coalesce(nullif(t.contributed_principal,0), 100000000 + 3000000::bigint * members.n * r.paid_rounds),
    case when r.show_trades then t.trade_logs end
  from room r join public.team_accounts t on t.room_id=r.id
  join (select team_key, count(*) as n from seats group by team_key) members on members.team_key=t.team_key
  where r.mode='team' and (r.show_ranks or r.show_trades)
), returns as (
  select a.account_key, a.seat_order, a.label,
    (coalesce(a.savings + coalesce((select sum(m.price * (a.portfolio->>m.id)::numeric) from market m),0),
              a.fallback_total,0) - a.principal) * 100::numeric / a.principal as rate
  from accounts a cross join room r where r.show_ranks and r.game_started and a.principal>0
), leaders as (
  select label, rate, rank() over (order by round(rate,1) desc) as rank, seat_order, account_key
  from returns order by round(rate,1) desc, seat_order, account_key limit 5
), account_logs as (
  select distinct on (a.account_key, coalesce(log->>'id', n::text))
    log->>'type' as kind, regexp_replace(log->>'detail','₩([0-9,]+)','\1원','g') as detail
  from accounts a cross join room r cross join lateral jsonb_array_elements(a.logs) with ordinality as records(log,n)
  where r.show_trades and log->>'round' = r.current_round::text and log->>'type' in ('매수','매도')
  order by a.account_key, coalesce(log->>'id', n::text), n
), receipts as (
  -- Trade receipts contain the net debit/credit. Remove fees and taxes from the gross volume.
  select kind, regexp_match(detail,
    '^(.+) [0-9,]+주 · (?:(결제|입금) )?([0-9,]+)원 \(수수료 ([0-9,]+)원(?: · (?:게임 )?거래세 ([0-9,]+)원)?\)$') as parts
  from account_logs
), considerations as (
  select m.id, m.name, replace(parts[3],',','')::numeric
    + case when kind='매도' then replace(parts[4],',','')::numeric + coalesce(replace(parts[5],',','')::numeric,0)
           when parts[2]='결제' then -replace(parts[4],',','')::numeric else 0 end as gross
  from receipts join market m on m.name=parts[1]
), volumes as (
  select id, name, count(*) as count, sum(gross) as amount from considerations where gross>0 group by id,name
)
select jsonb_build_object(
  'pin',r.pin,'round',r.current_round,'totalRounds',r.total_rounds,'closed',r.closed,'teamMode',r.mode='team',
  'baseRate',r.base_rate,'exchangeRate',r.exchange_rate,'priceIndex',r.price_index,'local',false,
  'participants',(select count(*) from seats),'showRanks',r.show_ranks,'showTrades',r.show_trades,
  'status',case when not r.game_started then '입장 대기' when r.phase='ended' then '수업 종료'
    when r.closed and r.current_round=r.total_rounds then '보고서 제출' when r.is_paused then '일시 정지'
    when r.phase='setup' then '라운드 준비' when r.phase='open' then '장 진행 중' when r.phase='closing' then '장 정산 중' else '장 마감' end,
  'assets',coalesce((select jsonb_agg(jsonb_build_object('id',m.id,'name',m.name,'price',m.price,
    'change',coalesce((m.price-m.reference)*100::numeric/nullif(m.reference,0),0)) order by m.id) from market m),'[]'::jsonb),
  'news',coalesce((select jsonb_agg(jsonb_build_object(
    'title',case when r.closed and e.did_apply=false then coalesce(e.failure_title,e.title) else e.title end,
    'detail',case when r.closed and e.did_apply=false then coalesce(e.failure_detail,e.detail) else e.detail end,
    'result',case when r.closed and e.did_apply is not null then case when e.did_apply then '실현' else '무산' end else '' end
  ) order by e.created_at,e.id) from public.round_events e where e.room_id=r.id and e.round=r.current_round and e.published),'[]'::jsonb),
  'ranks',coalesce((select jsonb_agg(jsonb_build_object('label',label,'rate',rate,'rank',rank) order by rank,seat_order,account_key) from leaders),'[]'::jsonb),
  'trades',coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',name,'count',count,'amount',amount) order by id) from volumes),'[]'::jsonb)
) from room r;
$$;

-- SQL-standard bodies bind the private helper OID at definition time. The viewer needs
-- EXECUTE on this specific helper, without USAGE or data access on the private schema.
create function public.read_classroom_display(p_code text)
returns jsonb language sql stable security invoker set search_path=''
return private.read_classroom_display(p_code);

create function public.manage_classroom_display(p_room_id uuid,p_renew_code boolean default false,
  p_show_ranks boolean default null,p_show_trades boolean default null)
returns jsonb language sql security invoker set search_path=''
return private.manage_classroom_display(p_room_id,p_renew_code,p_show_ranks,p_show_trades);

revoke all on function private.manage_classroom_display(uuid,boolean,boolean,boolean),
  public.manage_classroom_display(uuid,boolean,boolean,boolean),private.read_classroom_display(text),
  public.read_classroom_display(text) from public, anon, authenticated;
grant execute on function private.manage_classroom_display(uuid,boolean,boolean,boolean),
  public.manage_classroom_display(uuid,boolean,boolean,boolean) to authenticated;
grant execute on function private.read_classroom_display(text),public.read_classroom_display(text) to anon,authenticated;
