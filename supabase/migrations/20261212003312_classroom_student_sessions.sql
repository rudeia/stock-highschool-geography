-- Student capability scoped to one player, rotated on each verified re-entry.
-- No new Auth user is needed for a classroom seat. Legacy clients retain their RLS path.
create table private.student_access (
 player_id uuid primary key references public.players(id) on delete cascade,
 digest bytea not null unique
);
alter table private.student_access enable row level security;
revoke all on private.student_access from public,anon,authenticated;

create function private.enter_classroom(p_room_pin text,p_student_number integer,p_nickname text,p_passcode text,p_session_token text,p_team_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 target public.rooms%rowtype;
 current_seat public.players%rowtype;
 attempts private.student_reentry_attempts%rowtype;
 now_at timestamptz := statement_timestamp();
 verified boolean;
 verifier text;
 secret text;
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
   perform set_config('app.claim_student_seat','true',true);
   update public.players set user_id=null,last_seen_at=now_at,session_token=p_session_token,
    passcode_hash=case when verifier ~ '^mc-' then extensions.crypt(p_passcode,extensions.gen_salt('bf',8)) else verifier end
    where id=current_seat.id returning * into current_seat;
   update public.student_states set user_id=null,passcode_hash='' where room_id=target.id and student_number=p_student_number;
 end if;
 delete from private.student_reentry_attempts where room_id=target.id and student_number=p_student_number;
 perform private.ensure_class_accounts(target.id);
 update public.student_states set passcode_hash='' where room_id=target.id and student_number=p_student_number and passcode_hash<>'';
 if target.phase='open' and target.game_started and target.mode='individual' then perform private.credit_class_income(target.id,target.current_round); end if;
 perform private.refresh_class_summaries(target.id);
 secret:=encode(extensions.gen_random_bytes(32),'hex');
 insert into private.student_access(player_id,digest) values(current_seat.id,sha256(convert_to(secret,'UTF8')))
 on conflict(player_id) do update set digest=excluded.digest;
 return jsonb_build_object('ticket',secret,'player',to_jsonb(current_seat)-'passcode_hash'-'session_token');
end $$;
create function public.enter_classroom(p_room_pin text,p_student_number integer,p_nickname text,p_passcode text,p_session_token text,p_team_key text)
 returns jsonb language sql security invoker set search_path=''
 return private.enter_classroom(p_room_pin,p_student_number,p_nickname,p_passcode,p_session_token,p_team_key);
revoke all on function private.enter_classroom(text,integer,text,text,text,text), public.enter_classroom(text,integer,text,text,text,text) from public,anon,authenticated;
-- SQL-standard RETURN binds the two routines without granting schema usage.
grant execute on function private.enter_classroom(text,integer,text,text,text,text), public.enter_classroom(text,integer,text,text,text,text) to anon;

-- One ledger routine for both identity paths. Never expose its internal seat argument.
create function private.apply_market_order(p_seat uuid,p_room_id uuid,p_round integer,p_request_id uuid,p_action text,p_asset_key text default '',p_amount bigint default 0,p_student_number integer default null) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 r public.rooms%rowtype; p public.players%rowtype; s public.student_states%rowtype; t public.team_accounts%rowtype;
 a public.assets%rowtype; response jsonb; log jsonb; balance bigint; savings bigint; positions jsonb; owned bigint;
 quantity bigint; amount bigint; principal bigint; fee bigint; tax bigint; cash_delta bigint:=0; deposit_delta bigint:=0;
 principal_reduction bigint:=0; label text; detail text; holder text;
begin
 if p_request_id is null or p_round is null or p_action is null or p_student_number is null then raise exception '주문 식별 정보를 확인하세요.' using errcode='22023'; end if;

 select * into strict r from public.rooms where id=p_room_id for update;
 select * into p from public.players where room_id=p_room_id and student_number=p_student_number and ((p_seat is null and user_id=auth.uid()) or (user_id is null and id=p_seat));
 if not found then raise exception '이 수업의 학생이 아닙니다.' using errcode='42501'; end if;
 select q.response into response from private.account_requests q where q.room_id=p_room_id and q.user_id=coalesce(p_seat,auth.uid()) and q.request_id=p_request_id;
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
  log:=jsonb_build_object('id',p_request_id,'round',p_round,'type',label,'detail',detail,'actorStudentNumber',p.student_number,'actorName',p.nickname,'timestamp',now());
  if r.mode='team' then
   update public.team_accounts set cash=cash+cash_delta,deposit=deposit+deposit_delta,portfolio=positions,
    trade_logs=jsonb_build_array(log)||trade_logs,trade_holder=null,trade_holder_expires_at=null,account_version=account_version+1 where id=t.id returning * into t;
  else
   if deposit_delta<0 and s.deposit>0 then
    principal_reduction:=least(s.deposit_principal,round(s.deposit_principal::numeric*amount/s.deposit));
   end if;
   update public.student_states set cash=cash+cash_delta,deposit=deposit+deposit_delta,portfolio=positions,
    deposit_principal=greatest(0,deposit_principal+case when deposit_delta>0 then deposit_delta else -principal_reduction end),
    trade_logs=jsonb_build_array(log)||trade_logs,account_version=account_version+1 where id=s.id returning * into s;
  end if;
 end if;
 perform private.refresh_class_summaries(p_room_id);
 response:=jsonb_build_object('state',to_jsonb(s)-'passcode_hash','team',case when r.mode='team' then to_jsonb(t) else null end,'receipt',jsonb_build_object('type',coalesce(label,'거래권'),'detail',coalesce(detail,case when p_action='claim' then '거래권을 확보했습니다.' else '거래권을 반납했습니다.' end)));
 insert into private.account_requests(room_id,user_id,request_id,response) values(p_room_id,coalesce(p_seat,auth.uid()),p_request_id,response);
 return response;
end $$;


revoke all on function private.apply_market_order(uuid,uuid,integer,uuid,text,text,bigint,integer) from public,anon,authenticated;
create or replace function public.execute_class_order(p_room_id uuid,p_round integer,p_request_id uuid,p_action text,p_asset_key text default '',p_amount bigint default 0,p_student_number integer default null)
returns jsonb language sql security definer set search_path=''
as $$select private.apply_market_order(null,p_room_id,p_round,p_request_id,p_action,p_asset_key,p_amount,p_student_number)$$;
-- A single read returns the student's own rows and their own team's ledger.
-- No room owner identity, seat secrets, other reflections or unreleased events.
create function private.classroom_student(p_room uuid,p_ticket text,p_op text,p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 r public.rooms%rowtype; p public.players%rowtype; s public.student_states%rowtype;
 t public.team_accounts%rowtype; f public.final_submissions%rowtype;
 rev text; a jsonb; report jsonb; results jsonb;
begin
 if auth.uid() is not null or coalesce(length(p_ticket),0)<>64
    or jsonb_typeof(p_data) is distinct from 'object' or octet_length(p_data::text)>65536
    or coalesce(p_op,'') not in ('read','heartbeat','save','order','submit') then
   raise exception '학생 접속 정보를 확인해 주세요.' using errcode='42501';
 end if;
 select * into r from public.rooms where id=p_room and expires_at>statement_timestamp() and phase<>'expired';
 if not found then return null; end if;
 select pl.* into p from private.student_access x join public.players pl on pl.id=x.player_id
 where pl.room_id=p_room and pl.user_id is null and x.digest=sha256(convert_to(p_ticket,'UTF8'));
 if not found then raise exception '접속이 변경되었습니다. 다시 입장하세요.' using errcode='42501'; end if;
 if p_op<>'read' then
   -- Same lock order as seat transfer, settlement and orders.
   select * into strict r from public.rooms where id=p_room and expires_at>clock_timestamp() and phase<>'expired' for update;
   if not exists(select 1 from private.student_access x join public.players pl on pl.id=x.player_id
     where pl.id=p.id and pl.user_id is null and x.digest=sha256(convert_to(p_ticket,'UTF8'))) then
     raise exception '다시 입장하세요.' using errcode='42501';
   end if;
 end if;
 if p_op in ('save','submit') and exists (
   select 1 from jsonb_each(p_data) where key in ('round_notes','round_reflections','reflection') and jsonb_typeof(value)<>'object'
 ) then raise exception '학습 기록 형식이 올바르지 않습니다.'; end if;
 if p_op='order' then
   return private.apply_market_order(p.id,p_room,(p_data->>'round')::integer,(p_data->>'requestId')::uuid,
    p_data->>'action',coalesce(p_data->>'assetId',''),coalesce((p_data->>'amount')::bigint,0),p.student_number);
 elsif p_op='heartbeat' then
   update public.players set last_seen_at=now() where id=p.id;
   return '{}'::jsonb;
 end if;
 select * into strict s from public.student_states where room_id=p_room and student_number=p.student_number;
 select * into f from public.final_submissions where room_id=p_room and student_number=p.student_number;
 if r.mode='team' then select * into strict t from public.team_accounts where room_id=p_room and team_key=p.team_key; end if;
 if p_op='read' then
   rev:=concat_ws('/',r.updated_at,r.current_round,r.phase,r.game_started,r.is_paused,r.economic_seed->'reveal',
     s.account_version,t.account_version,f.id);
   if rev=p_data->>'revision' then return jsonb_build_object('unchanged',true); end if;
   return jsonb_build_object(
    'revision',rev,'room',jsonb_build_object(
       'id',r.id,'pin',r.pin,'created_at',r.created_at,'expires_at',r.expires_at,'mode',r.mode,'game_started',r.game_started,
       'phase',r.phase,'current_round',r.current_round,'total_rounds',r.total_rounds,'is_paused',r.is_paused,
       'base_rate',r.base_rate,'exchange_rate',r.exchange_rate,'unemployment_rate',r.unemployment_rate,
       'property_index',r.property_index,'price_index',r.price_index,'demand_pull_cumulative',r.demand_pull_cumulative,
       'active_macro_alerts',r.active_macro_alerts,'economic_seed',r.economic_seed,
       'open_macro_context',jsonb_build_object('depositAnnualRate',r.open_macro_context->'depositAnnualRate')),
    'player',(to_jsonb(p)-'session_token'-'passcode_hash') || jsonb_build_object('team_index',
       (select count(*) from public.players peer where peer.room_id=p_room and peer.team_key=p.team_key and (peer.joined_at,peer.id)<(p.joined_at,p.id))),'state',to_jsonb(s)-'passcode_hash',
    'team',case when t.id is not null then to_jsonb(t) end,'submission',case when f.id is not null then to_jsonb(f)-'user_id' end,
    'assets',(select jsonb_agg(x order by x.name) from public.assets x where x.room_id=p_room),
    'events',(select jsonb_agg(x order by x.created_at) from public.round_events x where x.room_id=p_room and x.published),
    'results',(select jsonb_agg(x order by x.round) from public.room_round_results x where x.room_id=p_room));
 elsif p_op='save' then
   if f.id is null then
    if p_data ? 'round_reflections' and exists(
      select 1 from generate_series(1,r.total_rounds) q
      where (q<>r.current_round or r.phase<>'open' or r.is_paused)
        and (s.round_reflections->q::text->'forecast') is distinct from (p_data->'round_reflections'->q::text->'forecast')
    ) then raise exception '마감 후 예상 기록은 변경할 수 없습니다. 다시 연결해 주세요.'; end if;
    update public.student_states set round_notes=coalesce(p_data->'round_notes',round_notes),
      round_reflections=coalesce(p_data->'round_reflections',round_reflections), reflection=coalesce(p_data->'reflection',reflection)
      where id=s.id returning * into s;
   end if;
   return to_jsonb(s)-'passcode_hash';
 elsif p_op='submit' then
   if f.id is not null then return to_jsonb(f)-'user_id'; end if;
   if not r.game_started or r.current_round<>r.total_rounds or r.phase not in ('closed','ended') then raise exception '마지막 분기 마감 후 제출하세요.'; end if;
   if exists(select 1 from generate_series(1,r.total_rounds) q where
     (s.round_reflections->q::text->'forecast') is distinct from (coalesce(p_data->'round_reflections',s.round_reflections)->q::text->'forecast'))
     then raise exception '저장된 예상 기록을 다시 불러와 주세요.'; end if;
   a:=case when r.mode='team' then to_jsonb(t) else to_jsonb(s) end;
   select jsonb_agg(jsonb_build_object('round',x.round,'priceIndex',x.price_index,'events',x.events,'macroMove',x.macro_move,'macroAlerts',x.macro_alerts,'delistedAssets',x.delisted_assets) order by x.round)
    into results from public.room_round_results x where room_id=p_room;
   select coalesce(jsonb_agg(jsonb_build_object('name',x.name,'country',x.country,'type',case x.type
     when 'stock' then '주식' when 'etf' then 'ETF' when 'property' then '부동산 ETF' when 'futures' then '원자재 지수'
     when 'bond' then '채권' when 'forex' then '외환' else x.type end,
     'bucket',case x.type when 'futures' then '원자재 지수' when 'bond' then '채권' when 'property' then '부동산'
     when 'stock' then case when x.country='미국' then '해외 주식' else '국내 주식' end
     when 'etf' then case when x.country='미국' then '해외 ETF' else '국내 ETF' end else '외환' end,
     'shares',v.n,'value',v.n*x.price,
     'ratio',v.n*x.price::numeric/greatest(1,p.total_asset))),'[]') into report
     from public.assets x cross join lateral (select (a->'portfolio'->>x.asset_key)::bigint n) v where x.room_id=p_room and v.n>0;
   insert into public.final_submissions(room_id,nickname,student_number,mode,team_key,team_name,submission_method,
     total_asset,cash,deposit,deposit_interest_earned,invested_principal,cash_like_asset,investment_asset,return_rate,investor_type,portfolio,
     trade_logs,round_logs,round_notes,round_reflections,round_results,price_index,demand_pull_cumulative,reflection)
   values(p_room,p.student_number||'번 '||p.nickname,p.student_number,r.mode,p.team_key,coalesce(t.team_name,''),'student',
     p.total_asset,p.cash,p.deposit,(a->>'deposit_interest_earned')::bigint,(a->>'contributed_principal')::bigint,
     p.cash+p.deposit,p.total_asset-p.cash-p.deposit,
     case when (a->>'contributed_principal')::numeric>0 then (p.total_asset::numeric/(a->>'contributed_principal')::numeric-1)*100 else 0 end,left(coalesce(p_data->>'investor_type',''),60),report,
     a->'trade_logs',a->'round_logs',coalesce(p_data->'round_notes',s.round_notes),coalesce(p_data->'round_reflections',s.round_reflections),
     coalesce(results,'[]'),r.price_index,r.demand_pull_cumulative,coalesce(p_data->'reflection',s.reflection))
   on conflict(room_id,nickname) do nothing;
   select * into strict f from public.final_submissions where room_id=p_room and student_number=p.student_number;
   return to_jsonb(f)-'user_id';
 end if;
 raise exception '올바른 학생 요청이 아닙니다.';
end $$;
create function public.classroom_student(p_room uuid,p_ticket text,p_op text,p_data jsonb)
returns jsonb language sql security invoker set search_path=''
return private.classroom_student(p_room,p_ticket,p_op,p_data);
revoke all on function private.classroom_student(uuid,text,text,jsonb),public.classroom_student(uuid,text,text,jsonb) from public,anon,authenticated;
grant execute on function private.classroom_student(uuid,text,text,jsonb),public.classroom_student(uuid,text,text,jsonb) to anon;
