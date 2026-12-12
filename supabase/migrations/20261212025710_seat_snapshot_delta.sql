-- Backwards compatible: previous clients and new sign-ins always receive
-- full data. Versions only suppress repeated fields after seat validation.
create or replace function private.classroom_student(p_room uuid,p_ticket text,p_op text,p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 r public.rooms%rowtype; p public.players%rowtype; s public.student_states%rowtype;
 t public.team_accounts%rowtype; f public.final_submissions%rowtype;
 market_rev text; team_rev text; reuse_market boolean; reuse_team boolean;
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
   -- Different students can save at the same time. The room share lock
   -- still excludes a concurrent settlement, trade or seat transfer.
   if p_op='order' then
     select * into strict r from public.rooms where id=p_room and expires_at>clock_timestamp() and phase<>'expired' for update;
   else
     select * into strict r from public.rooms where id=p_room and expires_at>clock_timestamp() and phase<>'expired' for share;
   end if;
   select pl.* into p from private.student_access x join public.players pl on pl.id=x.player_id
     where pl.room_id=p_room and pl.user_id is null and x.digest=sha256(convert_to(p_ticket,'UTF8'));
   if not found then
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
 if p_op='read' then
   select * into strict s from public.student_states where room_id=p_room and student_number=p.student_number;
 else
   -- Serialize changes to this seat only. Read the sealed copy after locking.
   select * into strict s from public.student_states where room_id=p_room and student_number=p.student_number for update;
 end if;
 select * into f from public.final_submissions where room_id=p_room and student_number=p.student_number;
 if r.mode='team' then select * into strict t from public.team_accounts where room_id=p_room and team_key=p.team_key; end if;
 if p_op='read' then
   rev:=concat_ws('/',r.updated_at,r.current_round,r.phase,r.game_started,r.is_paused,r.economic_seed->'reveal',
     s.account_version,t.account_version,f.id);
   if rev=p_data->>'revision' then return jsonb_build_object('unchanged',true); end if;
   -- A settled round is immutable across reveal steps. While trading,
   -- any room update invalidates the prices, news and round history.
   market_rev:=concat_ws('/',r.id,r.current_round,r.phase,r.game_started,
     case when r.phase<>'closed' then r.updated_at end);
   team_rev:=case when t.id is not null then concat_ws('/',t.id,t.account_version) end;
   reuse_market:=coalesce(market_rev=p_data->>'market_rev',false);
   reuse_team:=coalesce(team_rev=p_data->>'team_rev',false);
   return jsonb_build_object(
    'revision',rev,'market_rev',market_rev,'team_rev',team_rev,
    'reuse_market',reuse_market,'reuse_team',reuse_team,
    'room',jsonb_build_object(
       'id',r.id,'pin',r.pin,'created_at',r.created_at,'expires_at',r.expires_at,'mode',r.mode,'game_started',r.game_started,
       'phase',r.phase,'current_round',r.current_round,'total_rounds',r.total_rounds,'is_paused',r.is_paused,
       'base_rate',r.base_rate,'exchange_rate',r.exchange_rate,'unemployment_rate',r.unemployment_rate,
       'property_index',r.property_index,'price_index',r.price_index,'demand_pull_cumulative',r.demand_pull_cumulative,
       'active_macro_alerts',r.active_macro_alerts,'economic_seed',r.economic_seed,
       'open_macro_context',jsonb_build_object('depositAnnualRate',r.open_macro_context->'depositAnnualRate')),
    'player',(to_jsonb(p)-'session_token'-'passcode_hash') || jsonb_build_object('team_index',
       (select count(*) from public.players peer where peer.room_id=p_room and peer.team_key=p.team_key and (peer.joined_at,peer.id)<(p.joined_at,p.id))),'state',to_jsonb(s)-'passcode_hash',
    'team',case when not reuse_team and t.id is not null then to_jsonb(t) end,'submission',case when f.id is not null then to_jsonb(f)-'user_id' end,
    'assets',case when not reuse_market then (select jsonb_agg(x order by x.name) from public.assets x where x.room_id=p_room) end,
    'events',case when not reuse_market then (select jsonb_agg(x order by x.created_at) from public.round_events x where x.room_id=p_room and x.published) end,
    'results',case when not reuse_market then (select jsonb_agg(x order by x.round) from public.room_round_results x where x.room_id=p_room) end);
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
