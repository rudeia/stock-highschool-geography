import { studentUrl } from './studentEntry.js';
import { supabase } from './supabaseClient.js';

export function normalizeDisplayCode(value) {
  return String(value).replace(/[\s-]/g, '').toUpperCase();
}

export function validDisplayCode(code) {
  return /^[2-9A-HJ-NP-Z]{10}$/.test(code);
}

export function formatDisplayCode(code) {
  return code.slice(0, 5) + '-' + code.slice(5);
}

export function classroomDisplayUrl(code = '') {
  const url = new URL('/', window.location.origin);
  url.searchParams.set('view', 'display');
  url.hash = code;
  return url.href;
}

export function getJoinUrl(roomPin) {
  const origin = typeof window === 'undefined' ? '' : window.location.origin;
  const version = typeof document === 'undefined' ? '' : document.querySelector('meta[name="classroom-version"]')?.content;
  return studentUrl(origin, roomPin, import.meta.url, version);
}

export async function manageDisplay(roomId, options = {}, signal) {
  const { data, error } = await supabase.rpc('manage_classroom_display', { p_room_id: roomId, ...options }).abortSignal(signal);
  if (error) throw error;
  return data;
}

export async function readDisplay(code, signal) {
  const { data, error } = await supabase.rpc('read_classroom_display', { p_code: code }).abortSignal(signal);
  if (error) throw error;
  return data;
}
