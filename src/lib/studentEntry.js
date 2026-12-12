// All rooms in the same release use one cacheable document. The room PIN
// remains in the fragment, outside the HTTP request to the static host.
export function studentUrl(origin, pin, moduleUrl, release) {
  const version = release || new URL(moduleUrl).pathname.match(/\/assets\/index-([\w-]+)\.js$/)?.[1];
  const path = version ? '/join.html?v=' + version : '/join.html';
  return origin + path + '#pin=' + encodeURIComponent(pin);
}

export function studentEntry(location) {
  const query = new URLSearchParams(location.search);
  const dedicated = location.pathname === '/join.html';
  const pin = dedicated ? new URLSearchParams(location.hash.slice(1)).get('pin') : query.get('pin');
  return {
    fromQr: dedicated || (query.get('view') === 'student' && query.get('entry') === 'qr'),
    pin: /^[0-9]{6}$/.test(pin ?? '') ? pin : '',
  };
}
