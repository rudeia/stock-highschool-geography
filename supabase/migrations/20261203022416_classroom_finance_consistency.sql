-- Keep the existing function signatures, grants, and account ownership checks.
create or replace function private.ensure_class_accounts(p_room uuid) returns void language plpgsql security definer set search_path='' as $$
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
   trade_logs=jsonb_build_array(jsonb_build_object('id','rules-v2:0:capital','round',r.current_round,'contribution',100000000,'priceIndex',r.price_index,'type','초기 자본','detail','초기 자본 +100,000,000원')) || trade_logs
  where room_id=p_room and not initial_capital_granted;
  update public.team_accounts set cash=cash+100000000,initial_capital_granted=true,contributed_principal=100000000,account_version=account_version+1,
   trade_logs=jsonb_build_array(jsonb_build_object('id','rules-v2:0:capital','round',r.current_round,'contribution',100000000,'priceIndex',r.price_index,'type','초기 자본','detail','초기 자본 +100,000,000원')) || trade_logs
  where room_id=p_room and not initial_capital_granted;
 end if;
end $$;

create or replace function private.credit_class_income(p_room uuid,p_round integer) returns void language plpgsql security definer set search_path='' as $$
declare r public.rooms%rowtype;
begin
 select * into strict r from public.rooms where id=p_room;
 perform private.ensure_class_accounts(p_room);
 if r.mode='individual' then
  update public.student_states set cash=cash+3000000,contributed_principal=contributed_principal+3000000,
   salary_paid_rounds=array_append(salary_paid_rounds,p_round), account_version=account_version+1,
   trade_logs=jsonb_build_array(jsonb_build_object('id','rules-v2:'||p_round||':income','round',p_round,'contribution',3000000,'priceIndex',r.price_index,'type','월급','detail','분기 투자 가능 소득 +3,000,000원')) || trade_logs
  where room_id=p_room and not(p_round=any(salary_paid_rounds));
 else
  update public.team_accounts t set
   cash=t.cash+3000000*members.n,
   contributed_principal=t.contributed_principal+3000000*members.n,
   salary_paid_rounds=array_append(t.salary_paid_rounds,p_round),account_version=t.account_version+1,
   trade_logs=jsonb_build_array(jsonb_build_object('id','rules-v2:'||p_round||':income','round',p_round,'contribution',3000000*members.n,'priceIndex',r.price_index,'type','월급','detail','모둠 분기 투자 가능 소득 +'||(3000000*members.n)||'원')) || t.trade_logs
  from (select team_key,count(*) as n from public.players where room_id=p_room group by team_key) members
  where t.team_key=members.team_key and t.room_id=p_room and not t.bankrupt and not(p_round=any(t.salary_paid_rounds));
 end if;
end $$;

create or replace function public.execute_class_order(p_room_id uuid,p_round integer,p_request_id uuid,p_action text,p_asset_key text default '',p_amount bigint default 0,p_student_number integer default null) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 r public.rooms%rowtype; p public.players%rowtype; s public.student_states%rowtype; t public.team_accounts%rowtype;
 a public.assets%rowtype; response jsonb; log jsonb; balance bigint; savings bigint; positions jsonb; owned bigint;
 quantity bigint; amount bigint; principal bigint; fee bigint; tax bigint; cash_delta bigint:=0; deposit_delta bigint:=0;
 principal_reduction bigint:=0; label text; detail text; holder text;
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
 insert into private.account_requests(room_id,user_id,request_id,response) values(p_room_id,auth.uid(),p_request_id,response);
 return response;
end $$;

-- Older individual withdrawals reduced the interest counter. Restore only interest
-- attested by canonical settlement receipts; cash, savings, and orders stay intact.
do $$
begin
 perform set_config('app.market_financial_write','true',true);
 with earned as (
  select s.id, sum(replace(substring(log->>'detail' from '[+]([0-9,]+)원'), ',', '')::bigint) as interest
  from public.student_states s cross join lateral jsonb_array_elements(s.trade_logs) log
  where log->>'type'='예금 이자' and log->>'id' ~ '^rules-v2:[0-9]+:deposit-interest$'
  group by s.id
 )
 update public.student_states s set deposit_interest_earned=e.interest, account_version=s.account_version+1
 from earned e where s.id=e.id and e.interest>s.deposit_interest_earned;
end $$;
