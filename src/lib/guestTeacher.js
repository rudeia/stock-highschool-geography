import { guestTeacherRoute, supabase, supabaseConfigured } from './supabaseClient.js';
import { fetchRemoteActiveRoomByOwnerId, fetchRemoteSubmissions } from './supabaseRoomStore.js';

function readRecoveryFragment() {
  if (!guestTeacherRoute) return null;
  const fragment = new URLSearchParams(window.location.hash.slice(1));
  if (!fragment.has('recover')) return null;
  window.history.replaceState(null, '', window.location.pathname + window.location.search);
  return fragment.get('recover') ?? '';
}

let recoverySecret = readRecoveryFragment();
let connecting = null;

export function hasGuestRecoveryLink() {
  return recoverySecret !== null;
}

async function rpc(name, params) {
  const { data, error } = await supabase.rpc(name, params);
  if (error) throw error;
  return data;
}

async function connectGuest() {
  if (!guestTeacherRoute || !supabaseConfigured) throw new Error('게스트 수업 서버에 연결할 수 없습니다.');
  if (recoverySecret !== null && !/^[a-f0-9]{64}$/.test(recoverySecret)) {
    throw new Error('복구 링크가 온전한지 확인해 주세요.');
  }
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  let user = data.session?.user;
  if (!user) {
    const signed = await supabase.auth.signInAnonymously();
    if (signed.error) throw signed.error;
    user = signed.data.user;
  }
  if (!user?.is_anonymous) throw new Error('게스트 브라우저 세션을 확인할 수 없습니다.');
  if (recoverySecret !== null) {
    await rpc('recover_guest_room', { p_secret: recoverySecret });
    recoverySecret = null;
  } else if (!await rpc('is_guest_teacher')) {
    if (!await rpc('enable_guest_teacher')) throw new Error('게스트 교사 권한을 받을 수 없습니다.');
  }
  const bundle = await fetchRemoteActiveRoomByOwnerId(user.id);
  const submissions = bundle ? await fetchRemoteSubmissions(bundle.room.id) : [];
  return { userId: user.id, bundle, submissions };
}

export function connectGuestTeacher() {
  if (!connecting) {
    connecting = connectGuest().finally(() => { connecting = null; });
  }
  return connecting;
}

export async function issueGuestRecoveryLink(roomId) {
  const bytes = window.crypto.getRandomValues(new Uint8Array(32));
  const secret = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  await rpc('set_guest_room_recovery_key', { p_room_id: roomId, p_secret: secret });
  const url = new URL('/?view=guest', window.location.origin);
  url.hash = 'recover=' + secret;
  return url.href;
}
