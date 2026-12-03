import { guestTeacherRoute, supabase, supabaseConfigured } from './supabaseClient.js';
import { fetchRemoteActiveRoomByOwnerId, fetchRemoteRoomById, fetchRemoteSubmissions } from './supabaseRoomStore.js';

function getGuestLocation() {
  if (!guestTeacherRoute) return null;
  const url = new URL(window.location.href);
  const fragment = new URLSearchParams(url.hash.slice(1));
  return {
    legacySecret: fragment.get('recover'),
    resumeCode: fragment.get('resume'),
    resumeRequested: url.searchParams.get('resume') === '1',
  };
}

let guestLocation = getGuestLocation();
let connecting = null;
let restoredRoomId = null;

export function initialGuestConnection() {
  return guestLocation;
}

export function normalizeGuestResumeCode(value) {
  return String(value).replace(/[\s-]/g, '').toUpperCase();
}

export function validGuestResumeCode(value) {
  return /^[2-9A-HJ-NP-Z]{20}$/.test(normalizeGuestResumeCode(value));
}

export function formatGuestResumeCode(value) {
  return value.match(/.{1,5}/g)?.join('-') ?? '';
}

export function guestResumeLink(code) {
  const url = new URL('/?view=guest&resume=1', window.location.origin);
  url.hash = 'resume=' + code;
  return url.href;
}

function finishGuestRecovery() {
  if (!guestLocation) return;
  const url = new URL(window.location.href);
  url.hash = '';
  url.searchParams.delete('resume');
  window.history.replaceState(null, '', url.pathname + url.search);
  guestLocation = null;
  restoredRoomId = null;
}

async function withGuestDeadline(run) {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 12_000);
  try {
    return await run(controller.signal);
  } finally {
    window.clearTimeout(timer);
  }
}

function rpc(name, params) {
  return withGuestDeadline(async (signal) => {
    const { data, error } = await supabase.rpc(name, params).abortSignal(signal);
    if (error) throw error;
    return data;
  });
}

async function connectGuest(resumeInput) {
  if (!guestTeacherRoute || !supabaseConfigured) throw new Error('게스트 수업 서버에 연결할 수 없습니다.');
  const legacySecret = guestLocation?.legacySecret ?? null;
  const resumeCode = resumeInput == null ? null : normalizeGuestResumeCode(resumeInput);
  if (legacySecret !== null && !/^[a-f0-9]{64}$/.test(legacySecret)) throw new Error('복구 링크가 온전한지 확인해 주세요.');
  if (resumeCode !== null && !validGuestResumeCode(resumeCode)) throw new Error('교사 이어하기 코드 20자를 확인해 주세요.');

  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  let user = data.session?.user;
  if (!user) {
    const signed = await supabase.auth.signInAnonymously();
    if (signed.error) throw signed.error;
    user = signed.data.user;
  }
  if (!user?.is_anonymous) throw new Error('게스트 브라우저 세션을 확인할 수 없습니다.');

  if (resumeCode !== null) {
    restoredRoomId = await rpc('resume_guest_teacher_room', { p_code: resumeCode });
  } else if (legacySecret !== null && !restoredRoomId) {
    restoredRoomId = await rpc('recover_guest_room', { p_secret: legacySecret });
  } else if (!restoredRoomId && !await rpc('is_guest_teacher')) {
    if (!await rpc('enable_guest_teacher')) throw new Error('게스트 교사 권한을 받을 수 없습니다.');
  }

  const { bundle, submissions } = await withGuestDeadline(async (signal) => {
    const bundle = restoredRoomId
      ? await fetchRemoteRoomById(restoredRoomId, signal)
      : await fetchRemoteActiveRoomByOwnerId(user.id, null, { signal });
    if (restoredRoomId && (!bundle || bundle.room.owner_user_id !== user.id)) {
      throw new Error('이 기기에서 수업 방을 확인할 수 없습니다. 교사 이어하기 코드로 다시 연결해 주세요.');
    }
    return { bundle, submissions: bundle ? await fetchRemoteSubmissions(bundle.room.id, signal) : [] };
  });
  if (restoredRoomId) finishGuestRecovery();
  return { userId: user.id, bundle, submissions };
}

export function connectGuestTeacher(resumeInput = null) {
  if (!connecting) {
    connecting = connectGuest(resumeInput).finally(() => { connecting = null; });
  }
  return connecting;
}

export function getGuestResumeCode(roomId, rotate) {
  return rpc('manage_guest_teacher_resume_code', { p_room_id: roomId, p_rotate: rotate });
}
