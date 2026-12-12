import { notifyClassroom } from './classroomSignals.js';
import { retryLearningWrite } from './studentAdmission.js';
import { accountPurchasingPower, lifetimeDepositInterest, normalizeAssetPolicy } from './marketRules.js';
import { guestTeacherRoute, supabase, seatClient, supabaseConfigured } from './supabaseClient.js';

const SAFE_PLAYER_COLUMNS = [
  'id', 'room_id', 'user_id', 'nickname', 'student_number', 'team_key', 'cash', 'deposit',
  'total_asset', 'return_rate', 'joined_at', 'updated_at', 'last_seen_at',
  'time_deposit_balance', 'time_deposit_principal', 'time_deposit_deposited_at_round',
  'time_deposit_locked_until_round', 'time_deposit_rate',
].join(',');
const SAFE_STUDENT_STATE_COLUMNS = [
  'id', 'room_id', 'user_id', 'student_number', 'nickname', 'team_key', 'cash', 'deposit',
  'deposit_principal', 'deposit_interest_earned', 'portfolio', 'trade_logs', 'round_logs',
  'round_notes', 'round_reflections', 'reflection', 'salary_paid_rounds',
  'initial_capital_granted', 'updated_at', 'time_deposit_balance', 'time_deposit_principal',
  'time_deposit_deposited_at_round', 'time_deposit_locked_until_round', 'time_deposit_rate',
  'last_dividend_round', 'last_settled_round', 'account_version', 'contributed_principal',
].join(',');

function toIso(value) {
  return new Date(value).toISOString();
}

function toAssetRow(roomId, asset) {
  return {
    room_id: roomId,
    asset_key: asset.id,
    type: asset.type,
    country: asset.country,
    name: asset.name,
    sector: asset.sector,
    color: asset.color,
    price: asset.price,
    face_value: asset.faceValue ?? null,
    history: asset.history ?? [],
    delisted: Boolean(asset.delisted),
    delisted_round: asset.delistedRound ?? null,
    financial_profile: asset.financialProfile ?? asset.financials?.profile ?? null,
    // Week 4 §4.11 — SQL 스키마 변경 없이 financials(JSONB) 컬럼에
    //   배당 티어·배당율·쿠폰율을 함께 넣어 두면 fromAssetRow에서 그대로 복원할 수 있다.
    //   기존 financials 객체와 충돌하지 않도록 prefix '_'를 붙여 메타데이터로 보관.
    financials: {
      ...(asset.financials ?? {}),
      _size: asset.size ?? null,
      _dividendTier: asset.dividendTier ?? null,
      _dividendRate: asset.dividendRate ?? null,
      _couponRate: asset.couponRate ?? null,
      _annualDividendPerShare: asset.annualDividendPerShare ?? null,
      _dividendReferencePrice: asset.dividendReferencePrice ?? null,
      _openingReferencePrice: asset.openingReferencePrice ?? null,
    },
    negative_streak: asset.negativeStreak ?? 0,
  };
}

function fromAssetRow(row) {
  return normalizeAssetPolicy({
    id: row.asset_key,
    type: row.type,
    country: row.country,
    name: row.name,
    sector: row.sector,
    color: row.color,
    price: Number(row.price),
    faceValue: row.face_value != null ? Number(row.face_value) : undefined,
    size: row.financials?._size ?? undefined,
    // Week 4 §4.11 — financials 메타에 끼워 둔 배당/쿠폰 정보를 자산 필드로 복원
    dividendTier: row.financials?._dividendTier ?? null,
    dividendRate: row.financials?._dividendRate != null ? Number(row.financials._dividendRate) : 0,
    couponRate: row.financials?._couponRate != null ? Number(row.financials._couponRate) : undefined,
    annualDividendPerShare: row.financials?._annualDividendPerShare ?? undefined,
    dividendReferencePrice: row.financials?._dividendReferencePrice ?? undefined,
    openingReferencePrice: row.financials?._openingReferencePrice ?? null,
    history: row.history?.length ? row.history.map(Number) : [Number(row.price)],
    delisted: row.delisted,
    delistedRound: row.delisted_round ?? undefined,
    financialProfile: row.financial_profile ?? row.financials?.profile ?? null,
    financials: row.financials && Object.keys(row.financials).length ? row.financials : null,
    negativeStreak: Number(row.negative_streak ?? 0),
  });
}

function toEventRow(roomId, event, round) {
  return {
    room_id: roomId,
    round,
    template_id: event.templateId ?? event.id,
    title: event.title,
    detail: event.detail,
    principle: event.principle,
    affected_assets: event.affectedAssets ?? [],
    discussion_prompt: event.discussionPrompt ?? '',
    impact: event.impact ?? {},
    probability: event.probability ?? 0.75,
    resolved: Boolean(event.resolved),
    did_apply: event.didApply ?? null,
    outcome_type: event.outcomeType ?? null,
    resolved_impact: event.resolvedImpact ?? {},
    failure_title: event.failureTitle ?? null,
    failure_detail: event.failureDetail ?? null,
    expectation_title: event.expectationTitle ?? null,
    expectation_detail: event.expectationDetail ?? null,
    published: Boolean(event.published),
  };
}

function fromEventRow(row) {
  const templateId = row.template_id;
  const impact = row.impact ?? {};
  const corporateRisk = String(templateId ?? '').startsWith('corp-risk-');
  return {
    id: row.id,
    remoteId: row.id,
    round: row.round,
    templateId,
    corporateRisk,
    riskTargetAssetId: corporateRisk ? Object.keys(impact)[0] ?? '' : undefined,
    title: row.title,
    detail: row.detail,
    principle: row.principle,
    affectedAssets: row.affected_assets ?? [],
    discussionPrompt: row.discussion_prompt ?? '',
    impact,
    probability: Number(row.probability ?? 0.75),
    resolved: row.resolved,
    didApply: row.did_apply ?? undefined,
    outcomeType: row.outcome_type ?? undefined,
    resolvedImpact: row.resolved_impact ?? {},
    failureTitle: row.failure_title ?? undefined,
    failureDetail: row.failure_detail ?? undefined,
    expectationTitle: row.expectation_title ?? undefined,
    expectationDetail: row.expectation_detail ?? undefined,
    published: Boolean(row.published),
  };
}

function fromPlayerRow(row) {
  return {
    teamIndex: row.team_index,
    id: row.id,
    authUserId: row.user_id ?? '',
    name: row.nickname,
    studentNumber: row.student_number ?? null,
    passcodeHash: row.passcode_hash ?? '',
    sessionToken: row.session_token ?? '',
    lastSeenAt: row.last_seen_at ? new Date(row.last_seen_at).getTime() : 0,
    teamKey: row.team_key ?? '',
    returnRate: Number(row.return_rate ?? 0),
    cash: Number(row.cash ?? 0),
    deposit: Number(row.deposit ?? 0),
    totalAsset: Number(row.total_asset ?? 0),
    holdings: [],
  };
}

function toStudentStateRow(roomId, state) {
  return {
    room_id: roomId,
    ...(state.authUserId ? { user_id: state.authUserId } : {}),
    student_number: Number(state.studentNumber),
    nickname: state.nickname,
    ...(state.passcodeHash ? { passcode_hash: state.passcodeHash } : {}),
    team_key: state.teamKey ?? '',
    cash: Math.round(state.cash ?? 0),
    deposit: Math.round(state.deposit ?? 0),
    deposit_principal: Math.round(state.depositPrincipal ?? 0),
    deposit_interest_earned: Math.round(state.depositInterestEarned ?? 0),
    portfolio: state.portfolio ?? {},
    last_dividend_round: Number(state.lastDividendRound ?? 0),
    last_settled_round: Number(state.lastSettledRound ?? 0),
    account_version: Number(state.accountVersion ?? 0),
    contributed_principal: Number(state.contributedPrincipal ?? 0),
    trade_logs: state.tradeLogs ?? [],
    round_logs: state.roundLogs ?? [],
    round_notes: state.roundNotes ?? {},
    round_reflections: state.roundReflections ?? {},
    reflection: state.reflection ?? {},
    salary_paid_rounds: state.salaryPaidRounds ?? [],
    initial_capital_granted: Boolean(state.initialCapitalGranted),
    updated_at: toIso(state.updatedAt ?? Date.now()),
  };
}

function fromStudentStateRow(row) {
  return {
    id: row.id,
    authUserId: row.user_id ?? '',
    studentNumber: row.student_number ?? null,
    nickname: row.nickname,
    passcodeHash: row.passcode_hash ?? '',
    teamKey: row.team_key ?? '',
    cash: Number(row.cash ?? 0),
    deposit: Number(row.deposit ?? 0),
    depositPrincipal: Number(row.deposit_principal ?? 0),
    depositInterestEarned: lifetimeDepositInterest(row.deposit_interest_earned, row.trade_logs ?? []),
    portfolio: row.portfolio ?? {},
    lastDividendRound: Number(row.last_dividend_round ?? 0),
    lastSettledRound: Number(row.last_settled_round ?? 0),
    accountVersion: Number(row.account_version ?? 0),
    contributedPrincipal: Number(row.contributed_principal ?? 0),
    tradeLogs: row.trade_logs ?? [],
    roundLogs: row.round_logs ?? [],
    roundNotes: row.round_notes ?? {},
    roundReflections: row.round_reflections ?? {},
    reflection: row.reflection ?? {},
    salaryPaidRounds: row.salary_paid_rounds ?? [],
    initialCapitalGranted: Boolean(row.initial_capital_granted),
    updatedAt: row.updated_at ? new Date(row.updated_at).getTime() : 0,
  };
}

function toTeamRow(roomId, team) {
  return {
    room_id: roomId,
    team_key: team.key,
    team_name: team.name,
    cash: Math.round(team.cash ?? 0),
    deposit: Math.round(team.deposit ?? 0),
    deposit_interest_earned: Math.round(team.depositInterestEarned ?? 0),
    portfolio: team.portfolio ?? {},
    last_dividend_round: Number(team.lastDividendRound ?? 0),
    last_settled_round: Number(team.lastSettledRound ?? 0),
    account_version: Number(team.accountVersion ?? 0),
    contributed_principal: Number(team.contributedPrincipal ?? 0),
    initial_capital_granted: Boolean(team.initialCapitalGranted),
    salary_paid_rounds: team.salaryPaidRounds ?? [],
    trade_logs: team.tradeLogs ?? [],
    round_logs: team.roundLogs ?? [],
    trade_holder: team.tradeHolder ?? null,
    trade_holder_expires_at: team.tradeHolderExpiresAt ? toIso(team.tradeHolderExpiresAt) : null,
    negative_rounds: team.negativeRounds ?? 0,
    bankrupt: Boolean(team.bankrupt),
  };
}

function fromTeamRow(row) {
  return {
    key: row.team_key,
    name: row.team_name,
    cash: Number(row.cash ?? 0),
    deposit: Number(row.deposit ?? 0),
    depositInterestEarned: lifetimeDepositInterest(row.deposit_interest_earned, row.trade_logs ?? []),
    portfolio: row.portfolio ?? {},
    lastDividendRound: Number(row.last_dividend_round ?? 0),
    lastSettledRound: Number(row.last_settled_round ?? 0),
    accountVersion: Number(row.account_version ?? 0),
    contributedPrincipal: Number(row.contributed_principal ?? 0),
    initialCapitalGranted: Boolean(row.initial_capital_granted),
    salaryPaidRounds: row.salary_paid_rounds ?? [],
    tradeLogs: row.trade_logs ?? [],
    roundLogs: row.round_logs ?? [],
    tradeHolder: row.trade_holder ?? null,
    tradeHolderExpiresAt: row.trade_holder_expires_at ? new Date(row.trade_holder_expires_at).getTime() : null,
    negativeRounds: Number(row.negative_rounds ?? 0),
    bankrupt: Boolean(row.bankrupt),
  };
}

function fromSubmissionRow(row) {
  const totalAsset = Number(row.total_asset ?? 0);
  const investedPrincipal = Number(row.invested_principal ?? 100000000);
  const priceIndex = Number(row.price_index ?? 1);
  return {
    ...accountPurchasingPower({ totalAsset, investedPrincipal, priceIndex, tradeLogs: row.trade_logs ?? [], roundLogs: row.round_logs ?? [], roundResults: row.round_results ?? [] }),
    nominalGain: totalAsset - investedPrincipal,
    id: row.id,
    authUserId: row.user_id ?? '',
    nickname: row.nickname,
    studentNumber: row.student_number ?? null,
    mode: row.mode ?? 'individual',
    teamKey: row.team_key ?? '',
    teamName: row.team_name ?? '',
    submissionMethod: row.submission_method ?? 'student',
    totalAsset: Number(row.total_asset ?? 0),
    cash: Number(row.cash ?? 0),
    deposit: Number(row.deposit ?? 0),
    depositInterestEarned: lifetimeDepositInterest(row.deposit_interest_earned, row.trade_logs ?? []),
    investedPrincipal: Number(row.invested_principal ?? 100000000),
    cashLikeAsset: Number(row.cash_like_asset ?? 0),
    investmentAsset: Number(row.investment_asset ?? 0),
    returnRate: Number(row.return_rate ?? 0),
    investorType: row.investor_type ?? '',
    portfolio: row.portfolio ?? [],
    tradeLogs: row.trade_logs ?? [],
    roundLogs: row.round_logs ?? [],
    roundNotes: row.round_notes ?? {},
    roundReflections: row.round_reflections ?? {},
    // The server confirmation keeps the pricing snapshot in macroMove. Older
    // reports and teacher-created archives already place it at the top level.
    roundResults: (row.round_results ?? []).map(result => ({
      ...result,
      pricing: result.pricing ?? result.macroMove?.pricing ?? null,
      impactBreakdown: result.impactBreakdown ?? result.macroMove?.impactBreakdown ?? null,
      inflationBreakdown: result.inflationBreakdown ?? result.macroMove?.inflationBreakdown ?? null,
    })),
    priceIndex: Number(row.price_index ?? 1),
    demandPullCumulative: Number(row.demand_pull_cumulative ?? 0),
    reflection: row.reflection ?? {},
    submittedAt: row.submitted_at,
  };
}

function toRoundResultRow(roomId, result) {
  return {
    room_id: roomId,
    round: Number(result.round),
    events: result.events ?? [],
    macro_alerts: result.macroAlerts ?? [],
    // 기존 JSONB 컬럼을 확장해 스키마 변경 없이 종목별 가격 기여도를 함께 보관한다.
    macro_move: {
      ...(result.macroMove ?? {}),
      impactBreakdown: result.impactBreakdown ?? result.macroMove?.impactBreakdown ?? null,
      inflationBreakdown: result.inflationBreakdown ?? null,
      pricing: result.pricing ?? null,
    },
    delisted_assets: result.delistedAssets ?? [],
    price_index: Number(result.priceIndex ?? 1),
    aggregate_return: Number(result.aggregateReturn ?? 0),
    demand_pull_delta: Number(result.demandPullDelta ?? 0),
    demand_pull_cumulative: Number(result.demandPullCumulative ?? 0),
  };
}

function fromRoundResultRow(row) {
  return {
    id: row.id,
    round: Number(row.round),
    events: row.events ?? [],
    macroAlerts: row.macro_alerts ?? [],
    macroMove: row.macro_move ?? {},
    impactBreakdown: row.macro_move?.impactBreakdown ?? null,
    inflationBreakdown: row.macro_move?.inflationBreakdown ?? null,
    pricing: row.macro_move?.pricing ?? null,
    delistedAssets: row.delisted_assets ?? [],
    priceIndex: Number(row.price_index ?? 1),
    aggregateReturn: Number(row.aggregate_return ?? 0),
    demandPullDelta: Number(row.demand_pull_delta ?? 0),
    demandPullCumulative: Number(row.demand_pull_cumulative ?? 0),
    createdAt: row.created_at,
  };
}

function withSignal(query, signal) {
  return signal ? query.abortSignal(signal) : query;
}

async function fetchRoomBundle(query, signal, existing) {
  const { data: room, error: roomError } = await withSignal(query.maybeSingle(), signal);
  if (roomError) throw roomError;
  if (!room) return null;
  if (existing?.room.id !== room.id || existing?.room.updated_at !== room.updated_at) existing = null;

  const [assetsResult, eventsResult, playersResult, teamsResult, statesResult, roundResultsResult] = await Promise.all([
    existing ? { data: [] } : withSignal(supabase.from('assets').select('*').eq('room_id', room.id).order('name', { ascending: true }), signal),
    existing ? { data: [] } : withSignal(supabase.from('round_events').select('*').eq('room_id', room.id).order('created_at', { ascending: true }), signal),
    withSignal(supabase.from('players').select(SAFE_PLAYER_COLUMNS).eq('room_id', room.id).order('joined_at', { ascending: true }), signal),
    withSignal(supabase.from('team_accounts').select('*').eq('room_id', room.id).order('team_key', { ascending: true }), signal),
    withSignal(supabase.from('student_states').select(SAFE_STUDENT_STATE_COLUMNS).eq('room_id', room.id).order('updated_at', { ascending: true }), signal),
    existing ? { data: [] } : withSignal(supabase.from('room_round_results').select('*').eq('room_id', room.id).order('round', { ascending: true }), signal),
  ]);

  if (assetsResult.error) throw assetsResult.error;
  if (eventsResult.error) throw eventsResult.error;
  if (playersResult.error) throw playersResult.error;
  if (teamsResult.error && teamsResult.error.code !== '42P01') throw teamsResult.error;
  if (statesResult.error && statesResult.error.code !== '42P01') throw statesResult.error;
  if (roundResultsResult.error && roundResultsResult.error.code !== '42P01') throw roundResultsResult.error;

  return {
    room,
    assets: existing?.assets ?? assetsResult.data.map(fromAssetRow),
    events: existing?.events ?? eventsResult.data.map(fromEventRow),
    players: playersResult.data.map(fromPlayerRow),
    teams: teamsResult.error ? [] : teamsResult.data.map(fromTeamRow),
    studentStates: statesResult.error ? [] : statesResult.data.map(fromStudentStateRow),
    roundResults: existing?.roundResults ?? (roundResultsResult.error ? [] : roundResultsResult.data.map(fromRoundResultRow)),
    submissions: [],
  };
}

export async function createRemoteRoom({ pin, now, hostId = '교사', ownerUserId, previousRoomId = null, resetCurrentRoom = false, totalRounds = 12, baseRate, propertyIndex = 250000, exchangeRate = 1350, unemploymentRate = 3.5, economicSeed = {}, assets, mode = 'individual', teams = [] }) {
  if (!supabaseConfigured) return null;

  if (!ownerUserId) throw new Error('교사 로그인 세션을 확인할 수 없습니다. 다시 로그인해주세요.');
  const roomRow = {
    pin,
    host_id: hostId,
    owner_user_id: ownerUserId,
    current_round: 1,
    total_rounds: totalRounds,
    phase: 'setup',
    mode,
    game_started: false,
    final_reports_downloaded: false,
    base_rate: baseRate,
    property_index: propertyIndex,
    exchange_rate: exchangeRate,
    unemployment_rate: unemploymentRate,
    price_index: 1,
    demand_pull_cumulative: 0,
    open_macro_context: {},
    trigger_cooldowns: {},
    pending_macro_alerts: [],
    active_macro_alerts: [],
    economic_seed: economicSeed,
    is_paused: false,
    created_at: toIso(now),
    expires_at: toIso(now + 24 * 60 * 60 * 1000),
  };
  const id = crypto.randomUUID();
  const args = {
    p_room: { ...roomRow, id },
    p_assets: assets.map((asset) => toAssetRow(id, asset)),
    p_teams: teams.map((team) => toTeamRow(id, team)),
    ...(guestTeacherRoute ? { p_previous_room_id: previousRoomId } : { p_reset_room_id: resetCurrentRoom ? previousRoomId : null }),
  };
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const { error } = await supabase.rpc(guestTeacherRoute ? 'replace_guest_room' : 'create_teacher_room', args);
    if (!error) return fetchRemoteRoomById(id);
    // A response can be lost after the transaction committed.
    const saved = await fetchRemoteRoomById(id).catch(() => null);
    if (saved) return saved;
    if (resetCurrentRoom || error.code !== '23505' || !error.message.includes('rooms_pin_key')) throw error;
    args.p_room.pin = String(Math.floor(100000 + Math.random() * 900000));
  }
  throw new Error('사용 가능한 방 PIN을 만들지 못했습니다. 다시 시도해 주세요.');
}

export async function fetchRemoteRoomPreviewByPin(pin) {
  if (!supabaseConfigured || !/^[0-9]{6}$/.test(pin)) return null;
  const { data, error } = await seatClient.rpc('lookup_classroom_by_pin', { p_pin: pin });
  if (error) throw error;
  if (!data) return null;
  return {
    room: data,
    assets: [],
    events: [],
    players: [],
    teams: [],
    studentStates: [],
    roundResults: [],
    submissions: [],
    preview: true,
  };
}

export async function fetchRemoteActiveRoomByOwnerId(ownerUserId, preferredId, { signal } = {}) {
  if (!supabaseConfigured || !ownerUserId) return null;
  const ownedRooms = supabase.from('rooms').select('*').eq('owner_user_id', ownerUserId)
    .gt('expires_at', new Date().toISOString()).neq('phase', 'expired');
  if (preferredId) {
    if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(preferredId)) return null;
    return fetchRoomBundle(ownedRooms.eq('id', preferredId), signal);
  }
  return fetchRoomBundle(ownedRooms.order('created_at', { ascending: false }).order('id', { ascending: false }).limit(1), signal);
}

export async function fetchTeacherRoomHistory(ownerId, currentRoomId) {
  const { data, error } = await supabase.from('rooms').select('id,pin,mode,current_round,total_rounds,phase,expires_at')
    .eq('owner_user_id', ownerId).neq('id', currentRoomId).neq('phase', 'expired')
    .gt('expires_at', new Date().toISOString()).order('created_at', { ascending: false });
  if (error) throw error;
  return data;
}

export async function setRemoteMarketOption(roomId, key, value) {
  const { error } = await supabase.rpc('set_classroom_market_option', { p_room_id: roomId, p_key: key, p_value: value });
  if (error) throw error;
  notifyClassroom(roomId);
}

export async function fetchRemoteRoomById(roomId, signal, existing) {
  if (isSeatRoom(roomId)) return readSeatRoom(roomId, signal);
  if (!supabaseConfigured || !roomId) return null;
  return fetchRoomBundle(supabase.from('rooms').select('*').eq('id', roomId), signal, existing);
}

export async function updateRemoteRoom(roomId, patch, expected = {}) {
  if (!supabaseConfigured || !roomId) return null;
  const { data, error } = await supabase.from('rooms').update(patch).eq('id', roomId).match(expected).select('id').maybeSingle();
  if (error) throw error;
  if (!data) throw new Error('방 상태가 변경되었습니다. 현재 수업 단계를 확인해주세요.');
  if (Object.keys(patch).some(key => key !== 'final_reports_downloaded')) notifyClassroom(roomId);
  return true;
}

export async function upsertRemoteAssets(roomId, assets) {
  if (!supabaseConfigured || !roomId) return null;
  const { error } = await supabase
    .from('assets')
    .upsert(assets.map((asset) => toAssetRow(roomId, asset)), { onConflict: 'room_id,asset_key' });
  if (error) throw error;
  return true;
}

export async function insertRemoteIssue(roomId, event, round) {
  if (!supabaseConfigured || !roomId) return null;
  const { data, error } = await supabase.from('round_events').insert(toEventRow(roomId, event, round)).select().single();
  if (error) throw error;
  return fromEventRow(data);
}

export async function updateRemoteIssues(roomId, events, round) {
  if (!supabaseConfigured || !roomId) return null;
  const results = await Promise.all(
    events.map((event) => {
      if (event.remoteId) {
        return supabase.from('round_events').update(toEventRow(roomId, event, round)).eq('id', event.remoteId);
      }
      return supabase.from('round_events').insert(toEventRow(roomId, event, round));
    }),
  );
  const failed = results.find((result) => result.error);
  if (failed?.error) throw failed.error;
  return true;
}

export async function upsertRemoteRoundResult(roomId, result) {
  if (!supabaseConfigured || !roomId || !result?.round) return null;
  const { data, error } = await supabase
    .from('room_round_results')
    .upsert(toRoundResultRow(roomId, result), { onConflict: 'room_id,round' })
    .select()
    .single();
  if (error) throw error;
  return fromRoundResultRow(data);
}

export async function deleteRemoteIssue(roomId, event) {
  if (!supabaseConfigured || !roomId || !event?.remoteId) return null;
  const { error } = await supabase.from('round_events').delete().eq('room_id', roomId).eq('id', event.remoteId);
  if (error) throw error;
  return true;
}

export async function deleteRemoteRoundDraftIssues(roomId, round) {
  if (!supabaseConfigured || !roomId) return null;
  const { error } = await supabase
    .from('round_events')
    .delete()
    .eq('room_id', roomId)
    .eq('round', round)
    .eq('published', false)
    .eq('resolved', false);
  if (error) throw error;
  return true;
}

// Keep the bearer capability in this tab's memory only. The device token
// stored by the UI is only for reconnect detection, never for authorisation.
let seat = null;
export function isSeatRoom(id) { return Boolean(seat && seat.id === id); }

async function seatRequest(room, op, data = {}, signal) {
  if (!isSeatRoom(room)) throw new Error('수업 방에 다시 입장하세요.');
  const current = seat;
  return retryLearningWrite(op, async () => {
    if (seat !== current) throw new Error('접속 기기가 변경되었습니다.');
    const { data: value, error } = await withSignal(seatClient.rpc('classroom_student', {
      p_room: room, p_ticket: current.ticket, p_op: op, p_data: data,
    }), signal);
    if (error) throw error;
    if (seat !== current) throw new Error('접속 기기가 변경되었습니다.');
    if (!value && op !== 'read') throw new Error('만료된 수업 방입니다.');
    return value;
  });
}

export async function readSeatRoom(id, signal, checkRevision = false) {
  // Only the current ticket's in-memory snapshot may satisfy a delta.
  const cached = checkRevision && seat?.snapshot;
  const raw = await seatRequest(id, 'read', cached ? {
    revision: cached.revision, market_rev: cached.market, team_rev: cached.team,
  } : {}, signal);
  if (!raw || raw.unchanged) return raw;
  const snapshot = {
    room: raw.room, players: [fromPlayerRow(raw.player)], studentStates: [fromStudentStateRow(raw.state)],
    teams: raw.reuse_team ? cached.teams : raw.team ? [fromTeamRow(raw.team)] : [],
    assets: raw.reuse_market ? cached.assets : (raw.assets || []).map(fromAssetRow),
    events: raw.reuse_market ? cached.events : (raw.events || []).map(fromEventRow),
    roundResults: raw.reuse_market ? cached.roundResults : (raw.results || []).map(fromRoundResultRow),
    submissions: raw.submission ? [fromSubmissionRow(raw.submission)] : [],
  };
  if (!signal?.aborted) seat.snapshot = {
    revision: raw.revision, market: raw.market_rev, team: raw.team_rev,
    teams: snapshot.teams, assets: snapshot.assets, events: snapshot.events, roundResults: snapshot.roundResults,
  };
  return snapshot;
}

export async function registerRemotePlayer(roomPin, player, passcode, signal) {
  if (!supabaseConfigured || !roomPin || !player?.studentNumber || !player?.name) return null;
  const { data, error, status } = await withSignal(seatClient.rpc('enter_classroom', {
    p_room_pin: roomPin, p_student_number: Number(player.studentNumber), p_nickname: player.name,
    p_passcode: passcode, p_session_token: player.sessionToken, p_team_key: player.teamKey ?? '',
  }), signal);
  if (error) throw Object.assign(error, { status });
  signal?.throwIfAborted();
  if (data?.join_error) throw new Error(data.join_error);
  if (!data?.ticket || !data.player?.room_id) throw new Error('입장 확인에 실패했습니다. 다시 시도하세요.');
  seat = { id: data.player.room_id, ticket: data.ticket, teamKey: data.player.team_key || '', heartbeat: Date.now(), snapshot: null };
  return fromPlayerRow(data.player);
}

export async function upsertRemotePlayer(roomId, player) {
  if (isSeatRoom(roomId)) {
    if (Date.now() - (seat.heartbeat ?? 0) < 25000) return player;
    const current = seat;
    current.heartbeat = Date.now();
    try { await seatRequest(roomId, 'heartbeat'); }
    catch (error) { current.heartbeat = 0; throw error; }
    return player;
  }
  if (!supabaseConfigured || !roomId || !player?.studentNumber) return null;
  const { data, error } = await supabase
    .from('players')
    .update({
      ...(player.sessionToken ? { session_token: player.sessionToken } : {}),
      last_seen_at: toIso(player.lastSeenAt ?? Date.now()),
    })
    .eq('room_id', roomId)
    .eq('student_number', Number(player.studentNumber))
    .select(SAFE_PLAYER_COLUMNS)
    .maybeSingle();
  if (error) throw error;
  return data ? fromPlayerRow(data) : null;
}

export async function upsertRemoteTeamAccount(roomId, team) {
  if (!supabaseConfigured || !roomId || !team?.key) return null;
  const { data, error } = await supabase
    .from('team_accounts')
    .upsert(toTeamRow(roomId, team), { onConflict: 'room_id,team_key' })
    .select()
    .single();
  if (error) throw error;
  return fromTeamRow(data);
}

export async function upsertRemoteTeamAccounts(roomId, teams) {
  if (!supabaseConfigured || !roomId || !teams?.length) return null;
  const { error } = await supabase
    .from('team_accounts')
    .upsert(teams.map((team) => toTeamRow(roomId, team)), { onConflict: 'room_id,team_key' });
  if (error) throw error;
  return true;
}

export async function fetchRemoteStudentStates(roomId) {
  if (!supabaseConfigured || !roomId) return [];
  const { data, error } = await supabase
    .from('student_states')
    .select(SAFE_STUDENT_STATE_COLUMNS)
    .eq('room_id', roomId)
    .order('updated_at', { ascending: true });
  if (error) {
    if (error.code === '42P01') return [];
    throw error;
  }
  return data.map(fromStudentStateRow);
}

export async function fetchRemoteStudentState(roomId, studentNumber) {
  if (!supabaseConfigured || !roomId || !studentNumber) return null;
  const { data, error } = await supabase
    .from('student_states')
    .select(SAFE_STUDENT_STATE_COLUMNS)
    .eq('room_id', roomId)
    .eq('student_number', Number(studentNumber))
    .maybeSingle();
  if (error) {
    if (error.code === '42P01') return null;
    throw error;
  }
  return data ? fromStudentStateRow(data) : null;
}

export async function upsertRemoteStudentState(roomId, state) {
  if (isSeatRoom(roomId)) {
    const payload = { round_notes: state.roundNotes ?? {}, round_reflections: state.roundReflections ?? {}, reflection: state.reflection ?? {} };
    const current = seat;
    const save = () => {
      if (seat !== current) throw new Error('다시 입장하세요.');
      return seatRequest(roomId, 'save', payload).then(fromStudentStateRow);
    };
    current.pending = (current.pending || Promise.resolve()).then(save, save);
    return current.pending;
  }
  if (!supabaseConfigured || !roomId || !state?.studentNumber) return null;
  // Financial fields are written only by order/settlement RPCs. An old browser
  // snapshot must never overwrite a coupon, dividend, salary or completed trade.
  const { data, error } = await supabase.from('student_states').update({
    round_notes: state.roundNotes ?? {},
    round_reflections: state.roundReflections ?? {},
    reflection: state.reflection ?? {},
  }).eq('room_id', roomId).eq('student_number', Number(state.studentNumber))
    .select(SAFE_STUDENT_STATE_COLUMNS).single();
  if (error) throw error;
  return fromStudentStateRow(data);
}

// The settled bundle already contains all trades, holdings and round results.
// During live counting only fetch the immutable student answers and identity.
const REPORT_COLUMNS = 'id,room_id,user_id,student_number,nickname,mode,team_key,team_name,submission_method,total_asset,cash,deposit,invested_principal,return_rate,investor_type,round_notes,round_reflections,reflection,submitted_at';
export async function fetchRemoteSubmissions(roomId, signal, answersOnly = false) {
  if (!supabaseConfigured || !roomId) return [];
  const { data, error } = await withSignal(supabase
    .from('final_submissions')
    .select(answersOnly ? REPORT_COLUMNS : '*')
    .eq('room_id', roomId)
    .order('submitted_at', { ascending: true }), signal);
  if (error) throw error;
  return data.map(fromSubmissionRow);
}

function toSubmissionRow(roomId, report) {
  return {
    room_id: roomId,
    ...(report.authUserId ? { user_id: report.authUserId } : {}),
    nickname: report.nickname,
    student_number: report.studentNumber == null ? null : Number(report.studentNumber),
    mode: report.mode ?? 'individual',
    team_key: report.teamKey ?? '',
    team_name: report.teamName ?? '',
    submission_method: report.submissionMethod ?? 'student',
    total_asset: Math.round(report.totalAsset ?? 0),
    cash: Math.round(report.cash ?? 0),
    deposit: Math.round(report.deposit ?? 0),
    deposit_interest_earned: Math.round(report.depositInterestEarned ?? 0),
    invested_principal: Math.round(report.investedPrincipal ?? 100000000),
    cash_like_asset: Math.round(report.cashLikeAsset ?? 0),
    investment_asset: Math.round(report.investmentAsset ?? 0),
    return_rate: Number(report.returnRate ?? 0),
    investor_type: report.investorType ?? '',
    portfolio: report.portfolio ?? [],
    trade_logs: report.tradeLogs ?? [],
    round_logs: report.roundLogs ?? [],
    round_notes: report.roundNotes ?? {},
    round_reflections: report.roundReflections ?? {},
    round_results: report.roundResults ?? [],
    price_index: Number(report.priceIndex ?? 1),
    demand_pull_cumulative: Number(report.demandPullCumulative ?? 0),
    reflection: report.reflection ?? {},
    submitted_at: toIso(report.submittedAt ?? Date.now()),
  };
}

export async function insertMissingSubmissions(roomId, reports) {
  if (!supabaseConfigured || !roomId) throw new Error('수업 서버에 연결해주세요.');
  if (!reports.length) return;
  const { error } = await supabase.from('final_submissions')
    .upsert(reports.map((report) => toSubmissionRow(roomId, report)), {
      onConflict: 'room_id,nickname', ignoreDuplicates: true,
    });
  if (error) throw error;
  notifyClassroom(roomId);
}

export async function upsertRemoteSubmission(roomId, report) {
  if (isSeatRoom(roomId)) {
    const { round_notes, round_reflections, reflection, investor_type } = toSubmissionRow(roomId, report);
    return fromSubmissionRow(await seatRequest(roomId, 'submit', { round_notes, round_reflections, reflection, investor_type }));
  }
  await insertMissingSubmissions(roomId, [report]);
  const { data, error } = await supabase.from('final_submissions').select('*')
    .eq('room_id', roomId).eq('nickname', report.nickname).single();
  if (error) throw error;
  return fromSubmissionRow(data);
}

export function groupEventsByRound(events) {
  return events.reduce((acc, event) => {
    const round = event.round ?? 1;
    acc[round] = [...(acc[round] ?? []), event];
    return acc;
  }, {});
}

export function seatTeam(roomId) {
  return isSeatRoom(roomId) ? seat.teamKey : '';
}

export async function fetchTeacherStatus(roomId, signal) {
  const { data, error } = await withSignal(supabase.rpc('classroom_teacher_status', { p_room: roomId }), signal);
  if (error) throw error;
  return data;
}

async function marketRpc(name, args) {
  const { data, error } = await supabase.rpc(name, args);
  if (error) {
    if (error.code === 'PGRST202' || error.code === '42883') {
      throw new Error('서버 정산 업데이트가 필요합니다. classroom_rules_v2 마이그레이션 적용 후 다시 시도하세요.');
    }
    throw error;
  }
  return data;
}

export async function startRemoteClassGame(roomId) {
  await marketRpc('start_class_game', { p_room_id: roomId });
  notifyClassroom(roomId);
}

function marketEventRows(roomId, events, round) {
  return events.map((event) => ({ ...toEventRow(roomId, event, round), id: event.remoteId ?? crypto.randomUUID() }));
}

export async function startRemoteClassRound(roomId, { round, context, assets, events, alerts }) {
  await marketRpc('start_class_round', {
    p_room_id: roomId, p_round: round, p_context: context,
    p_assets: assets.map((asset) => toAssetRow(roomId, asset)),
    p_events: marketEventRows(roomId, events, round), p_alerts: alerts,
  });
  notifyClassroom(roomId);
}

export async function beginRemoteClassClose(roomId, round) {
  return marketRpc('begin_class_close', { p_room_id: roomId, p_round: round });
}

export async function commitRemoteClassClose(roomId, { round, assets, events, states, teams, result, roomPatch }) {
  await marketRpc('commit_class_close', {
    p_room_id: roomId, p_round: round,
    p_assets: assets.map((asset) => toAssetRow(roomId, asset)),
    p_events: marketEventRows(roomId, events, round),
    p_states: states.map((state) => toStudentStateRow(roomId, state)),
    p_teams: teams.map((team) => toTeamRow(roomId, team)),
    p_result: toRoundResultRow(roomId, result), p_room_patch: roomPatch,
  });
  notifyClassroom(roomId);
}

export async function executeRemoteClassOrder(roomId, { round, action, assetId = '', amount = 0, requestId, studentNumber }) {
  const response = isSeatRoom(roomId)
    ? await seatRequest(roomId, 'order', { round, action, assetId, amount: Math.floor(amount), requestId })
    : await marketRpc('execute_class_order', {
    p_room_id: roomId, p_round: round, p_request_id: requestId,
    p_action: action, p_asset_key: assetId, p_amount: Math.floor(amount), p_student_number: Number(studentNumber),
  });
  if (response.team?.team_key) notifyClassroom(roomId, response.team.team_key);
  return {
    state: response.state ? fromStudentStateRow(response.state) : null,
    team: response.team ? fromTeamRow(response.team) : null,
    receipt: response.receipt,
  };
}
