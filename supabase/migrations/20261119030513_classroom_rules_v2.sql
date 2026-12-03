-- Apply after the four existing migrations, between classroom sessions.
alter table public.rooms drop constraint if exists rooms_phase_check;
alter table public.rooms add constraint rooms_phase_check check (phase in ('setup','open','closing','closed','ended','expired'));
alter table public.student_states add column if not exists last_settled_round integer not null default 0;
alter table public.student_states add column if not exists account_version bigint not null default 0;
alter table public.student_states add column if not exists contributed_principal bigint not null default 0;
alter table public.team_accounts add column if not exists last_settled_round integer not null default 0;
alter table public.team_accounts add column if not exists account_version bigint not null default 0;
alter table public.team_accounts add column if not exists contributed_principal bigint not null default 0;
alter table public.team_accounts add column if not exists initial_capital_granted boolean not null default false;
alter table public.team_accounts add column if not exists salary_paid_rounds integer[] not null default '{}';
alter table public.team_accounts add column if not exists trade_logs jsonb not null default '[]';
alter table public.team_accounts add column if not exists round_logs jsonb not null default '[]';
grant select (last_settled_round,account_version,contributed_principal) on public.student_states to authenticated;

-- Seeds/results are not available to students before the close has been locked.
create table private.round_execution (
 room_id uuid not null references public.rooms(id) on delete cascade,
 round integer not null, seed text not null default gen_random_uuid()::text,
 created_at timestamptz not null default now(), primary key(room_id,round)
);
create table private.account_requests (
 room_id uuid not null references public.rooms(id) on delete cascade,
 user_id uuid not null, request_id uuid not null, response jsonb not null,
 primary key(room_id,user_id,request_id)
);
alter table private.round_execution enable row level security;
alter table private.account_requests enable row level security;
revoke all on private.round_execution,private.account_requests from public,anon,authenticated;

-- RPCs are the only financial writers. Learning-only saves remain independent of settlement.
create function private.guard_account_finances() returns trigger language plpgsql set search_path='' as $$
begin
 if current_setting('app.market_financial_write',true) = 'true' then return new; end if;
 if tg_op = 'INSERT' then
  if tg_table_name = 'team_accounts' and private.owns_room(new.room_id)
     and not (select game_started from public.rooms where id=new.room_id) then return new; end if;
  raise exception '계좌 생성은 서버 계좌 함수에서만 가능합니다.' using errcode='42501';
 end if;
 if (to_jsonb(new) - array['updated_at','round_notes','round_reflections','reflection','user_id','passcode_hash'])
    is distinct from (to_jsonb(old) - array['updated_at','round_notes','round_reflections','reflection','user_id','passcode_hash']) then
  raise exception '계좌 거래와 정산은 서버 함수에서만 가능합니다.' using errcode='42501';
 end if;
 return new;
end $$;
create trigger guard_account_finances before insert or update on public.student_states for each row execute function private.guard_account_finances();
create trigger guard_team_finances before insert or update on public.team_accounts for each row execute function private.guard_account_finances();
revoke all on function private.guard_account_finances() from public,anon,authenticated;

create function private.ensure_class_accounts(p_room uuid) returns void language plpgsql security definer set search_path='' as $$
declare r public.rooms%rowtype;
begin
 select * into strict r from public.rooms where id=p_room;
 perform set_config('app.market_financial_write','true',true);
 insert into public.student_states(room_id,user_id,student_number,nickname,passcode_hash,team_key)
 select room_id,user_id,student_number,nickname,passcode_hash,team_key from public.players where room_id=p_room
 on conflict(room_id,student_number) do nothing;
 if r.game_started then
  update public.student_states set cash=cash+100000000, initial_capital_granted=true,contributed_principal=100000000,
   account_version=account_version+1,
   trade_logs=jsonb_build_array(jsonb_build_object('id','rules-v2:0:capital','round',0,'type','초기 자본','detail','초기 자본 +100,000,000원')) || trade_logs
  where room_id=p_room and not initial_capital_granted;
  update public.team_accounts set cash=cash+100000000,initial_capital_granted=true,contributed_principal=100000000,account_version=account_version+1,
   trade_logs=jsonb_build_array(jsonb_build_object('id','rules-v2:0:capital','round',0,'type','초기 자본','detail','초기 자본 +100,000,000원')) || trade_logs
  where room_id=p_room and not initial_capital_granted;
 end if;
end $$;
revoke all on function private.ensure_class_accounts(uuid) from public,anon,authenticated;

create function private.credit_class_income(p_room uuid,p_round integer) returns void language plpgsql security definer set search_path='' as $$
declare r public.rooms%rowtype;
begin
 select * into strict r from public.rooms where id=p_room;
 perform private.ensure_class_accounts(p_room);
 if r.mode='individual' then
  update public.student_states set cash=cash+3000000,contributed_principal=contributed_principal+3000000,
   salary_paid_rounds=array_append(salary_paid_rounds,p_round), account_version=account_version+1,
   trade_logs=jsonb_build_array(jsonb_build_object('id','rules-v2:'||p_round||':income','round',p_round,'type','월급','detail','분기 투자 가능 소득 +3,000,000원')) || trade_logs
  where room_id=p_room and not(p_round=any(salary_paid_rounds));
 else
  update public.team_accounts t set
   cash=t.cash+3000000*(select count(*) from public.players p where p.room_id=p_room and p.team_key=t.team_key),
   contributed_principal=t.contributed_principal+3000000*(select count(*) from public.players p where p.room_id=p_room and p.team_key=t.team_key),
   salary_paid_rounds=array_append(t.salary_paid_rounds,p_round),account_version=t.account_version+1,
   trade_logs=jsonb_build_array(jsonb_build_object('id','rules-v2:'||p_round||':income','round',p_round,'type','월급','detail','모둠원 수에 따른 분기 투자 가능 소득 지급')) || t.trade_logs
  where t.room_id=p_room and not t.bankrupt and not(p_round=any(t.salary_paid_rounds));
 end if;
end $$;
revoke all on function private.credit_class_income(uuid,integer) from public,anon,authenticated;

create function private.refresh_class_summaries(p_room uuid) returns void language plpgsql security definer set search_path='' as $$
declare r public.rooms%rowtype;
begin
 select * into strict r from public.rooms where id=p_room;
 update public.players p set cash=a.cash,deposit=a.deposit,
  total_asset=a.cash+a.deposit+coalesce((select sum(coalesce((a.portfolio->>s.asset_key)::numeric,0)*s.price) from public.assets s where s.room_id=p_room),0),
  return_rate=case when a.contributed_principal>0 then
   ((a.cash+a.deposit+coalesce((select sum(coalesce((a.portfolio->>s.asset_key)::numeric,0)*s.price) from public.assets s where s.room_id=p_room),0))/a.contributed_principal-1)*100 else 0 end
 from public.student_states a where r.mode='individual' and p.room_id=p_room and a.room_id=p_room and p.student_number=a.student_number;
 update public.players p set cash=a.cash,deposit=a.deposit,
  total_asset=a.cash+a.deposit+coalesce((select sum(coalesce((a.portfolio->>s.asset_key)::numeric,0)*s.price) from public.assets s where s.room_id=p_room),0),
  return_rate=case when a.contributed_principal>0 then
   ((a.cash+a.deposit+coalesce((select sum(coalesce((a.portfolio->>s.asset_key)::numeric,0)*s.price) from public.assets s where s.room_id=p_room),0))/a.contributed_principal-1)*100 else 0 end
 from public.team_accounts a where r.mode='team' and p.room_id=p_room and a.room_id=p_room and p.team_key=a.team_key;
end $$;
revoke all on function private.refresh_class_summaries(uuid) from public,anon,authenticated;

create function public.ensure_student_account(p_room_id uuid,p_student_number integer) returns void language plpgsql security definer set search_path='' as $$
declare r public.rooms%rowtype;
begin
 select * into strict r from public.rooms where id=p_room_id for update;
 if not exists(select 1 from public.players where room_id=p_room_id and student_number=p_student_number and user_id=auth.uid()) then raise exception '학생 계좌 권한이 없습니다.' using errcode='42501'; end if;
 if r.phase='closing' then raise exception '장 정산 중입니다. 잠시 후 재입장하세요.' using errcode='55000'; end if;
 perform private.ensure_class_accounts(p_room_id);
 if r.phase='open' and r.game_started and r.mode='individual' then perform private.credit_class_income(p_room_id,r.current_round); end if;
 perform private.refresh_class_summaries(p_room_id);
end $$;

-- Teacher market writes stay in one database transaction.
create function private.write_market(p_room uuid,p_assets jsonb,p_events jsonb) returns void language plpgsql security definer set search_path='' as $$
declare a public.assets%rowtype; e public.round_events%rowtype; item jsonb;
begin
 if jsonb_array_length(p_assets) <> (select count(*) from public.assets where room_id=p_room)
   or (select count(distinct x->>'asset_key') from jsonb_array_elements(p_assets) x) <> jsonb_array_length(p_assets) then raise exception '전체 종목 가격이 필요합니다.'; end if;
 for item in select value from jsonb_array_elements(p_assets) loop
  a:=jsonb_populate_record(null::public.assets,item);
  update public.assets set price=a.price,history=a.history,financials=a.financials,financial_profile=a.financial_profile,
   delisted=a.delisted,delisted_round=a.delisted_round,negative_streak=a.negative_streak,name=a.name where room_id=p_room and asset_key=a.asset_key;
  if not found then raise exception '종목을 찾을 수 없습니다.'; end if;
 end loop;
 for item in select value from jsonb_array_elements(p_events) loop
  e:=jsonb_populate_record(null::public.round_events,item);
  if exists(select 1 from public.round_events where id=e.id and room_id<>p_room) then raise exception '다른 방 이슈입니다.'; end if;
  insert into public.round_events(id,room_id,round,template_id,title,detail,principle,affected_assets,discussion_prompt,impact,probability,resolved,did_apply,outcome_type,resolved_impact,failure_title,failure_detail,expectation_title,expectation_detail,published)
  values(e.id,p_room,e.round,e.template_id,e.title,e.detail,e.principle,e.affected_assets,e.discussion_prompt,e.impact,e.probability,e.resolved,e.did_apply,e.outcome_type,e.resolved_impact,e.failure_title,e.failure_detail,e.expectation_title,e.expectation_detail,e.published)
  on conflict(id) do update set resolved=excluded.resolved,did_apply=excluded.did_apply,outcome_type=excluded.outcome_type,resolved_impact=excluded.resolved_impact,published=excluded.published,failure_title=excluded.failure_title,failure_detail=excluded.failure_detail,expectation_title=excluded.expectation_title,expectation_detail=excluded.expectation_detail;
 end loop;
end $$;
revoke all on function private.write_market(uuid,jsonb,jsonb) from public,anon,authenticated;

create function public.start_class_game(p_room_id uuid) returns void language plpgsql security definer set search_path='' as $$
declare r public.rooms%rowtype;
begin
 select * into strict r from public.rooms where id=p_room_id for update;
 if not private.owns_room(p_room_id) then raise exception '교사 권한이 필요합니다.' using errcode='42501'; end if;
 if r.expires_at<=now() or r.phase<>'setup' then raise exception '게임을 시작할 수 없습니다.'; end if;
 if r.game_started then return; end if;
 update public.rooms set game_started=true,price_index=1,demand_pull_cumulative=0,final_reports_downloaded=false where id=p_room_id;
 perform private.ensure_class_accounts(p_room_id);
 perform private.refresh_class_summaries(p_room_id);
end $$;

create function public.start_class_round(p_room_id uuid,p_round integer,p_context jsonb,p_assets jsonb,p_events jsonb,p_alerts jsonb) returns void language plpgsql security definer set search_path='' as $$
declare r public.rooms%rowtype;
begin
 select * into strict r from public.rooms where id=p_room_id for update;
 if not private.owns_room(p_room_id) then raise exception '교사 권한이 필요합니다.' using errcode='42501'; end if;
 if r.current_round=p_round and r.phase='open' then return; end if;
 if r.current_round<>p_round or r.phase<>'setup' or not r.game_started or r.is_paused or r.expires_at<=now() then raise exception '라운드를 시작할 수 없습니다.'; end if;
 if (p_context->>'rulesVersion')::integer<>2 or (p_context->>'round')::integer<>p_round then raise exception '가격 산식을 확인하세요.'; end if;
 if exists(select 1 from jsonb_array_elements(p_events) e where (e->>'round')::integer<>p_round) then raise exception '이슈 라운드 불일치'; end if;
 delete from public.round_events where room_id=p_room_id and round=p_round and not published;
 perform private.write_market(p_room_id,p_assets,p_events);
 perform private.credit_class_income(p_room_id,p_round);
 update public.rooms set phase='open',open_macro_context=p_context,active_macro_alerts=p_alerts,pending_macro_alerts='[]',
  base_rate=(p_context->'previewMacroMove'->>'nextBaseRate')::numeric,
  property_index=(p_context->'previewMacroMove'->>'nextPropertyIndex')::bigint,
  exchange_rate=(p_context->'previewMacroMove'->>'nextExchangeRate')::integer,
  unemployment_rate=(p_context->'previewMacroMove'->>'nextUnemploymentRate')::numeric where id=p_room_id;
 perform private.refresh_class_summaries(p_room_id);
end $$;

create function public.begin_class_close(p_room_id uuid,p_round integer) returns jsonb language plpgsql security definer set search_path='' as $$
declare r public.rooms%rowtype; run private.round_execution%rowtype;
begin
 select * into strict r from public.rooms where id=p_room_id for update;
 if not private.owns_room(p_room_id) then raise exception '교사 권한이 필요합니다.' using errcode='42501'; end if;
 if r.current_round<>p_round or r.expires_at<=now() or r.phase not in ('open','closing','closed') then raise exception '정산할 수 없는 라운드입니다.'; end if;
 if r.phase='closed' then return jsonb_build_object('closed',true); end if;
 update public.rooms set phase='closing' where id=p_room_id;
 insert into private.round_execution(room_id,round) values(p_room_id,p_round) on conflict do nothing;
 select * into strict run from private.round_execution where room_id=p_room_id and round=p_round;
 return jsonb_build_object('seed',run.seed,'now',extract(epoch from run.created_at)*1000,'closed',false);
end $$;

create function public.commit_class_close(p_room_id uuid,p_round integer,p_assets jsonb,p_events jsonb,p_states jsonb,p_teams jsonb,p_result jsonb,p_room_patch jsonb) returns void language plpgsql security definer set search_path='' as $$
declare r public.rooms%rowtype; item jsonb; state public.student_states%rowtype; team public.team_accounts%rowtype; result public.room_round_results%rowtype;
begin
 select * into strict r from public.rooms where id=p_room_id for update;
 if not private.owns_room(p_room_id) then raise exception '교사 권한이 필요합니다.' using errcode='42501'; end if;
 if r.current_round=p_round and r.phase='closed' then return; end if;
 if r.current_round<>p_round or r.phase<>'closing' then raise exception '정산 잠금 상태를 확인하세요.'; end if;
 if (select count(distinct s->>'student_number') from jsonb_array_elements(p_states) s)<>(select count(*) from public.student_states where room_id=p_room_id)
   or (select count(distinct t->>'team_key') from jsonb_array_elements(p_teams) t)<>(select count(*) from public.team_accounts where room_id=p_room_id) then raise exception '모든 계좌를 정산해야 합니다.'; end if;
 perform set_config('app.market_financial_write','true',true);
 for item in select value from jsonb_array_elements(p_states) loop
  state:=jsonb_populate_record(null::public.student_states,item);
  update public.student_states set cash=state.cash,deposit=state.deposit,deposit_interest_earned=state.deposit_interest_earned,
   portfolio=state.portfolio,last_dividend_round=state.last_dividend_round,last_settled_round=state.last_settled_round,
   trade_logs=state.trade_logs,round_logs=state.round_logs,account_version=account_version+1
  where room_id=p_room_id and student_number=state.student_number and account_version=state.account_version;
  if not found then raise exception '학생 계좌 버전이 변경되었습니다. 정산을 다시 시도하세요.' using errcode='40001'; end if;
 end loop;
 for item in select value from jsonb_array_elements(p_teams) loop
  team:=jsonb_populate_record(null::public.team_accounts,item);
  update public.team_accounts set cash=team.cash,deposit=team.deposit,deposit_interest_earned=team.deposit_interest_earned,
   portfolio=team.portfolio,last_dividend_round=team.last_dividend_round,last_settled_round=team.last_settled_round,
   trade_logs=team.trade_logs,round_logs=team.round_logs,trade_holder=null,trade_holder_expires_at=null,
   bankrupt=team.bankrupt,negative_rounds=team.negative_rounds,account_version=account_version+1
  where room_id=p_room_id and team_key=team.team_key and account_version=team.account_version;
  if not found then raise exception '모둠 계좌 버전이 변경되었습니다.' using errcode='40001'; end if;
 end loop;
 perform private.write_market(p_room_id,p_assets,p_events);
 result:=jsonb_populate_record(null::public.room_round_results,p_result);
 if result.round<>p_round then raise exception '정산 결과 라운드 불일치'; end if;
 insert into public.room_round_results(room_id,round,events,macro_alerts,macro_move,delisted_assets,price_index,aggregate_return,demand_pull_delta,demand_pull_cumulative)
 values(p_room_id,p_round,result.events,result.macro_alerts,result.macro_move,result.delisted_assets,result.price_index,result.aggregate_return,0,0);
 update public.rooms set phase='closed',open_macro_context='{}',base_rate=(p_room_patch->>'base_rate')::numeric,
  property_index=(p_room_patch->>'property_index')::bigint,exchange_rate=(p_room_patch->>'exchange_rate')::integer,
  unemployment_rate=(p_room_patch->>'unemployment_rate')::numeric,price_index=result.price_index,demand_pull_cumulative=0,
  trigger_cooldowns=p_room_patch->'trigger_cooldowns',pending_macro_alerts=p_room_patch->'pending_macro_alerts',active_macro_alerts=p_room_patch->'active_macro_alerts'
 where id=p_room_id;
 perform private.refresh_class_summaries(p_room_id);
end $$;

create function public.execute_class_order(p_room_id uuid,p_round integer,p_request_id uuid,p_action text,p_asset_key text default '',p_amount bigint default 0,p_student_number integer default null) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 r public.rooms%rowtype; p public.players%rowtype; s public.student_states%rowtype; t public.team_accounts%rowtype;
 a public.assets%rowtype; response jsonb; log jsonb; balance bigint; savings bigint; positions jsonb; owned bigint;
 quantity bigint; amount bigint; principal bigint; fee bigint; tax bigint; cash_delta bigint:=0; deposit_delta bigint:=0;
 principal_reduction bigint:=0; interest_reduction bigint:=0; label text; detail text; holder text;
begin
 if p_request_id is null or p_round is null or p_action is null or p_student_number is null then raise exception '주문 식별 정보를 확인하세요.' using errcode='22023'; end if;
 if auth.uid() is null then raise exception '학생 인증이 필요합니다.' using errcode='42501'; end if;
 select * into strict r from public.rooms where id=p_room_id for update;
 select * into p from public.players where room_id=p_room_id and student_number=p_student_number and user_id=auth.uid();
 if not found then raise exception '이 수업의 학생이 아닙니다.' using errcode='42501'; end if;
 select q.response into response from private.account_requests q where q.room_id=p_room_id and q.user_id=auth.uid() and q.request_id=p_request_id;
 if found then
  if (response->'state'->>'student_number')::integer<>p_student_number then raise exception '다른 학생의 주문 식별자입니다.' using errcode='22023'; end if;
  -- Keep the original receipt but return today's canonical balance. A retry after
  -- a later trade/settlement must not roll the browser back to the old receipt balance.
  select * into strict s from public.student_states where room_id=p_room_id and student_number=p_student_number;
  if r.mode='team' then select * into strict t from public.team_accounts where room_id=p_room_id and team_key=p.team_key; end if;
  return jsonb_build_object('state',to_jsonb(s)-'passcode_hash','team',case when r.mode='team' then to_jsonb(t) else null end,'receipt',response->'receipt');
 end if;
 if r.current_round<>p_round or not r.game_started or r.is_paused or r.expires_at<=now() or r.phase not in ('setup','open','closed') or (r.current_round=r.total_rounds and r.phase='closed') then raise exception '현재 거래할 수 없습니다. 수업 상태를 새로 확인하세요.' using errcode='55000'; end if;
 if p_action not in ('claim','release','buy','sell','deposit','withdraw') then raise exception '지원하지 않는 주문입니다.'; end if;
 perform private.ensure_class_accounts(p_room_id);
 select * into strict s from public.student_states where room_id=p_room_id and student_number=p.student_number for update;
 perform set_config('app.market_financial_write','true',true);
 holder:=p.student_number||'번 '||p.nickname;
 if r.mode='team' then
  select * into strict t from public.team_accounts where room_id=p_room_id and team_key=p.team_key for update;
  if t.bankrupt then raise exception '파산한 모둠입니다.'; end if;
  if p_action='claim' then
   if t.trade_holder is not null and t.trade_holder_expires_at>now() and t.trade_holder<>holder then raise exception '다른 학생이 거래권을 사용 중입니다.' using errcode='55000'; end if;
   update public.team_accounts set trade_holder=holder,trade_holder_expires_at=now()+interval '60 seconds',account_version=account_version+1 where id=t.id returning * into t;
  else
   if t.trade_holder is distinct from holder or t.trade_holder_expires_at<=now() or t.trade_holder_expires_at is null then raise exception '거래권을 먼저 확보하세요.' using errcode='55000'; end if;
   if p_action='release' then update public.team_accounts set trade_holder=null,trade_holder_expires_at=null,account_version=account_version+1 where id=t.id returning * into t; end if;
  end if;
  balance:=t.cash; savings:=t.deposit; positions:=t.portfolio;
 else
  if p_action in ('claim','release') then raise exception '모둠 계좌 전용 기능입니다.'; end if;
  balance:=s.cash; savings:=s.deposit; positions:=s.portfolio;
 end if;
 if p_action in ('buy','sell','deposit','withdraw') then
  if p_amount is null or p_amount<=0 or p_amount>9000000000000000 then raise exception '주문 금액을 확인하세요.'; end if;
  if p_action in ('buy','sell') then
   if r.phase<>'open' then raise exception '장이 열려 있을 때만 매매할 수 있습니다.'; end if;
   select * into a from public.assets where room_id=p_room_id and asset_key=p_asset_key;
   if not found or a.delisted or a.price<=0 then raise exception '거래할 수 없는 종목입니다.'; end if;
   owned:=coalesce((positions->>p_asset_key)::bigint,0);
   if p_action='buy' then
    amount:=least(p_amount,balance); quantity:=floor(amount::numeric/(a.price*1.0025));
    principal:=quantity*a.price; fee:=round(principal*0.0025);
    if principal+fee>amount then quantity:=quantity-1; principal:=quantity*a.price; fee:=round(principal*0.0025); end if;
    if quantity<=0 then raise exception '매수 가능한 수량이 없습니다.'; end if;
    cash_delta:=-principal-fee; positions:=jsonb_set(positions,array[p_asset_key],to_jsonb(owned+quantity));
    label:='매수'; detail:=a.name||' '||quantity||'주 · 결제 '||(-cash_delta)||'원 (수수료 '||fee||'원)';
   else
    quantity:=least(owned,p_amount/a.price);
    if quantity<=0 then raise exception '매도 가능한 수량이 없습니다.'; end if;
    principal:=quantity*a.price; fee:=round(principal*0.0025); tax:=round(principal*0.0018);
    cash_delta:=principal-fee-tax; positions:=jsonb_set(positions,array[p_asset_key],to_jsonb(owned-quantity));
    label:='매도'; detail:=a.name||' '||quantity||'주 · 입금 '||cash_delta||'원 (수수료 '||fee||'원 · 게임 거래세 '||tax||'원)';
   end if;
  elsif p_action='deposit' then
   amount:=least(p_amount,balance); if amount<=0 then raise exception '예치할 현금이 없습니다.'; end if;
   cash_delta:=-amount; deposit_delta:=amount; label:='예금'; detail:=amount||'원 예치';
  else
   amount:=least(p_amount,savings); if amount<=0 then raise exception '인출할 예금이 없습니다.'; end if;
   cash_delta:=amount;deposit_delta:=-amount;label:='예금 해지';detail:=amount||'원 인출';
  end if;
  log:=jsonb_build_object('id',p_request_id,'round',p_round,'type',label,'detail',detail);
  if r.mode='team' then
   update public.team_accounts set cash=cash+cash_delta,deposit=deposit+deposit_delta,portfolio=positions,
    trade_logs=jsonb_build_array(log)||trade_logs,trade_holder=null,trade_holder_expires_at=null,account_version=account_version+1 where id=t.id returning * into t;
  else
   if deposit_delta<0 and s.deposit>0 then
    principal_reduction:=least(s.deposit_principal,round(s.deposit_principal::numeric*amount/s.deposit));
    interest_reduction:=least(s.deposit_interest_earned,greatest(0,amount-principal_reduction));
   end if;
   update public.student_states set cash=cash+cash_delta,deposit=deposit+deposit_delta,portfolio=positions,
    deposit_principal=greatest(0,deposit_principal+case when deposit_delta>0 then deposit_delta else -principal_reduction end),
    deposit_interest_earned=greatest(0,deposit_interest_earned-interest_reduction),trade_logs=jsonb_build_array(log)||trade_logs,account_version=account_version+1 where id=s.id returning * into s;
  end if;
 end if;
 perform private.refresh_class_summaries(p_room_id);
 response:=jsonb_build_object('state',to_jsonb(s)-'passcode_hash','team',case when r.mode='team' then to_jsonb(t) else null end,'receipt',jsonb_build_object('type',coalesce(label,'거래권'),'detail',coalesce(detail,case when p_action='claim' then '거래권을 확보했습니다.' else '거래권을 반납했습니다.' end)));
 insert into private.account_requests(room_id,user_id,request_id,response) values(p_room_id,auth.uid(),p_request_id,response);
 return response;
end $$;

-- No default PUBLIC execute grants on privileged functions.
revoke all on function public.ensure_student_account(uuid,integer),public.start_class_game(uuid),
 public.start_class_round(uuid,integer,jsonb,jsonb,jsonb,jsonb),public.begin_class_close(uuid,integer),
 public.commit_class_close(uuid,integer,jsonb,jsonb,jsonb,jsonb,jsonb,jsonb),
 public.execute_class_order(uuid,integer,uuid,text,text,bigint,integer) from public,anon;
grant execute on function public.ensure_student_account(uuid,integer),public.start_class_game(uuid),
 public.start_class_round(uuid,integer,jsonb,jsonb,jsonb,jsonb),public.begin_class_close(uuid,integer),
 public.commit_class_close(uuid,integer,jsonb,jsonb,jsonb,jsonb,jsonb,jsonb),
 public.execute_class_order(uuid,integer,uuid,text,text,bigint,integer) to authenticated;

-- Joining also takes the room lock, so settlement cannot miss a newly claimed seat.
create or replace function public.claim_student_seat(
  p_room_pin text,
  p_student_number integer,
  p_nickname text,
  p_passcode_hash text,
  p_session_token text,
  p_team_key text,
  p_cash bigint,
  p_deposit bigint,
  p_total_asset bigint,
  p_return_rate numeric
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_room public.rooms%rowtype;
  existing_player public.players%rowtype;
  saved_player public.players%rowtype;
begin
  if (select auth.uid()) is null
    or coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false) is false then
    raise exception '학생 입장을 위한 익명 인증 세션이 필요합니다.' using errcode = '42501';
  end if;

  if p_student_number < 1 or p_student_number > 40
    or p_passcode_hash is null or p_passcode_hash = ''
    or char_length(trim(coalesce(p_nickname, ''))) < 1 then
    raise exception '학생 입장 정보를 확인해주세요.' using errcode = '22023';
  end if;

  select *
  into target_room
  from public.rooms
  where pin = p_room_pin
    and expires_at > now()
    and phase <> 'expired'
  limit 1 for update;

  if not found then
    raise exception '해당 PIN의 수업 방을 찾을 수 없습니다.' using errcode = 'P0002';
  end if;

  if target_room.phase = 'closing' then raise exception '정산 중입니다. 잠시 후 다시 입장하세요.' using errcode = '55000'; end if;

  select *
  into existing_player
  from public.players
  where room_id = target_room.id
    and student_number = p_student_number
  for update;

  if found then
    if existing_player.passcode_hash <> p_passcode_hash then
      raise exception '이미 사용 중인 학번입니다. 이름과 개인 비밀번호를 확인하세요.' using errcode = '42501';
    end if;
    if existing_player.session_token <> ''
      and existing_player.session_token <> coalesce(p_session_token, '')
      and existing_player.last_seen_at > now() - interval '90 seconds' then
      raise exception '해당 학번은 다른 기기에서 접속 중입니다. 잠시 후 다시 시도하세요.' using errcode = '55000';
    end if;

    perform set_config('app.claim_student_seat', 'true', true);

    update public.players
    set user_id = (select auth.uid()),
        nickname = coalesce(nullif(existing_player.nickname, ''), trim(p_nickname)),
        team_key = existing_player.team_key,
        session_token = coalesce(p_session_token, ''),
        last_seen_at = now()
    where id = existing_player.id
    returning * into saved_player;

    update public.student_states
    set user_id = (select auth.uid())
    where room_id = target_room.id
      and student_number = p_student_number
      and (passcode_hash = p_passcode_hash or passcode_hash = '');
  else
    if (select count(*) from public.players where room_id = target_room.id) >= 40 then
      raise exception '정원이 찼습니다.' using errcode = '54000';
    end if;

    if target_room.mode = 'team' and not exists (
      select 1
      from public.team_accounts
      where room_id = target_room.id
        and team_key = p_team_key
    ) then
      raise exception '선택한 모둠을 찾을 수 없습니다.' using errcode = '22023';
    end if;

    insert into public.players (
      room_id,
      user_id,
      student_number,
      nickname,
      passcode_hash,
      session_token,
      last_seen_at,
      team_key,
      cash,
      deposit,
      total_asset,
      return_rate
    ) values (
      target_room.id,
      (select auth.uid()),
      p_student_number,
      trim(p_nickname),
      p_passcode_hash,
      coalesce(p_session_token, ''),
      now(),
      coalesce(p_team_key, ''),
      coalesce(p_cash, 0),
      coalesce(p_deposit, 0),
      coalesce(p_total_asset, 0),
      coalesce(p_return_rate, 0)
    )
    returning * into saved_player;
  end if;

  return jsonb_build_object(
    'id', saved_player.id,
    'room_id', saved_player.room_id,
    'user_id', saved_player.user_id,
    'nickname', saved_player.nickname,
    'student_number', saved_player.student_number,
    'team_key', saved_player.team_key,
    'cash', saved_player.cash,
    'deposit', saved_player.deposit,
    'total_asset', saved_player.total_asset,
    'return_rate', saved_player.return_rate,
    'last_seen_at', saved_player.last_seen_at,
    'joined_at', saved_player.joined_at,
    'updated_at', saved_player.updated_at
  );
end;
$$;

revoke all on function public.claim_student_seat(text, integer, text, text, text, text, bigint, bigint, bigint, numeric) from public, anon;
grant execute on function public.claim_student_seat(text, integer, text, text, text, text, bigint, bigint, bigint, numeric) to authenticated;

-- 익명 학생이 일반 UPDATE 요청으로 학번·방·사용자 소유권을 바꾸지 못하게 고정한다.