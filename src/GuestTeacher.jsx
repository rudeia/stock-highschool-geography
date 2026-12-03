import { useEffect, useRef, useState } from 'react';
import { connectGuestTeacher, hasGuestRecoveryLink, issueGuestRecoveryLink } from './lib/guestTeacher.js';

import { anonymousSessionErrorMessage } from './lib/supabaseAuth.js';

export function GuestTeacherGate({ onReady }) {
  const [recovering] = useState(hasGuestRecoveryLink);
  const [attempt, setAttempt] = useState(recovering ? 0 : 1);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!attempt) return undefined;
    let active = true;
    connectGuestTeacher().then((result) => {
      if (active) onReady(result);
    }).catch((error) => {
      if (active) setError(anonymousSessionErrorMessage(error));
    });
    return () => { active = false; };
  }, [attempt, onReady]);
  const busy = attempt > 0 && !error;
  return (
    <main className="auth-screen">
      <section className="auth-card">
        <h1>{recovering ? '게스트 수업 방 복구' : '게스트 교사 입장'}</h1>
        {recovering && <p>이 브라우저로 방 관리 권한을 옮깁니다. 복구 링크는 한 번 사용할 수 있습니다.</p>}
        {error && <p role="alert" className="auth-error">{error}</p>}
        {busy ? <p role="status">수업 방 연결 중…</p> :
          <button className="command primary wide" type="button" onClick={() => { setError(''); setAttempt((n) => n + 1); }}>
            {error ? '다시 연결' : '이 브라우저에서 복구'}
          </button>}
        <a href="/">첫 화면으로</a>
      </section>
    </main>
  );
}

export function GuestRecoveryControl({ roomId }) {
  const [link, setLink] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const input = useRef(null);
  async function issue() {
    setBusy(true);
    setMessage('');
    try {
      setLink(await issueGuestRecoveryLink(roomId));
    } catch (error) {
      setMessage(anonymousSessionErrorMessage(error));
    } finally {
      setBusy(false);
    }
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setMessage('복구 링크를 복사했습니다.');
    } catch {
      input.current?.select();
      setMessage('선택한 링크를 복사해 주세요.');
    }
  }
  return (
    <details className="guest-recovery">
      <summary>교사용 방 복구 링크</summary>
      <p>기기를 바꾸거나 브라우저 데이터를 지울 때 필요합니다. 링크를 가진 사람이 방을 관리할 수 있으므로 교사만 보관하세요.</p>
      {link ? <div>
        <input aria-label="교사용 일회용 복구 링크" ref={input} value={link} readOnly />
        <button className="command secondary" type="button" onClick={copy}>복구 링크 복사</button>
      </div> : <button className="command secondary" type="button" disabled={busy} onClick={issue}>새 복구 링크 발급</button>}
      <small>새로 발급하면 이전 링크는 만료됩니다.</small>
      {message && <p role="status">{message}</p>}
    </details>
  );
}
