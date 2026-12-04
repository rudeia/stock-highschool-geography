import { PrivacyTools } from './PrivacyTools.jsx';
import { useEffect, useRef, useState } from 'react';
import {
  connectGuestTeacher, formatGuestResumeCode, getGuestResumeCode, guestResumeLink,
  initialGuestConnection, normalizeGuestResumeCode, validGuestResumeCode,
} from './lib/guestTeacher.js';

import { anonymousSessionErrorMessage } from './lib/supabaseAuth.js';

function guestConnectionError(error) {
  if (!navigator.onLine || error.name === 'AbortError' || error.name === 'TimeoutError' || !error.status && /fetch|abort|timeout|network/i.test(error.message)) {
    return '수업 서버에 연결하지 못했습니다. 인터넷 연결을 확인한 뒤 다시 시도해 주세요.';
  }
  return anonymousSessionErrorMessage(error);
}

export function GuestTeacherGate({ onReady }) {
  const [initial] = useState(initialGuestConnection);
  const legacy = initial?.legacySecret !== null && initial?.legacySecret !== undefined;
  const [resumeMode, setResumeMode] = useState(Boolean(initial?.resumeRequested || initial?.resumeCode));
  const [code, setCode] = useState(initial?.resumeCode ?? '');
  const [request, setRequest] = useState(() => initial?.resumeRequested || initial?.resumeCode || legacy ? null : { code: null });
  const [error, setError] = useState('');
  useEffect(() => {
    if (!request) return undefined;
    let active = true;
    connectGuestTeacher(request.code).then((result) => {
      if (active) onReady(result);
    }).catch((error) => {
      if (active) setError(guestConnectionError(error));
    });
    return () => { active = false; };
  }, [request, onReady]);

  const busy = Boolean(request && !error);
  function start(event) {
    event.preventDefault();
    if (resumeMode && !validGuestResumeCode(code)) {
      setError('교사 이어하기 코드 20자를 확인해 주세요.');
      return;
    }
    setError('');
    setRequest({ code: resumeMode ? normalizeGuestResumeCode(code) : null });
  }

  return (
    <main className="auth-screen">
      <section className="auth-card">
        <h1>{legacy || resumeMode ? '게스트 교사 이어하기' : '게스트 교사 입장'}</h1>
        {legacy ? <p>이 브라우저로 방 관리 권한을 옮깁니다. 이 복구 링크는 한 번 사용할 수 있습니다.</p> : resumeMode
          && <p>기존 수업에서 보관한 교사용 코드를 입력하면 이 기기에서 같은 수업을 이어갑니다.</p>}
        <form onSubmit={start}>
          {resumeMode && <label>
            교사 이어하기 코드
            <input
              aria-label="교사 이어하기 코드"
              value={code}
              onChange={(event) => setCode(event.target.value.toUpperCase())}
              maxLength={39}
              placeholder="영문·숫자 20자"
              autoComplete="off"
              spellCheck={false}
              disabled={busy}
            />
          </label>}
          {error && <p role="alert" className="auth-error">{error}</p>}
          {busy ? <p role="status">수업 방 연결 중…</p> :
            <button className="command primary wide" type="submit">
              {resumeMode ? '기존 수업 이어하기' : error ? '다시 연결' : '이 브라우저에서 복구'}
            </button>}
        </form>
        {!legacy && !resumeMode && !busy && <button type="button" className="command secondary wide" onClick={() => {
          setError('');
          setRequest(null);
          setResumeMode(true);
        }}>교사 코드로 이어하기</button>}
        <a href="/">첫 화면으로</a>
        <PrivacyTools />
      </section>
    </main>
  );
}

export function GuestRecoveryControl({ roomId }) {
  const [code, setCode] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const codeInput = useRef(null);
  const linkInput = useRef(null);

  async function requestCode(rotate = false) {
    if (rotate && !window.confirm('교사 이어하기 코드를 바꿀까요? 이전 코드와 복구 링크는 만료됩니다.')) return;
    setBusy(true);
    setMessage('');
    try {
      setCode(await getGuestResumeCode(roomId, rotate));
      if (rotate) setMessage('코드를 바꿨습니다. 새 코드를 보관해 주세요.');
    } catch (error) {
      setMessage(guestConnectionError(error));
    } finally {
      setBusy(false);
    }
  }

  async function copy(value, input, success) {
    try {
      await navigator.clipboard.writeText(value);
      setMessage(success);
    } catch {
      input.current?.select();
      setMessage('선택한 내용을 직접 복사해 주세요.');
    }
  }

  return (
    <details className="guest-recovery" onToggle={(event) => {
      if (!event.currentTarget.open) {
        setCode('');
        setMessage('');
      }
    }}>
      <summary>교사 이어하기 코드</summary>
      <p>코드를 보관하면 다른 기기에서 같은 수업을 이어갈 수 있습니다. 학생들에게 보여주지 말고 교사만 보관하세요.</p>
      {code ? <div>
        <input aria-label="교사 이어하기 코드" ref={codeInput} value={formatGuestResumeCode(code)} readOnly />
        <div className="guest-recovery-actions">
          <button className="command secondary" type="button" onClick={() => copy(formatGuestResumeCode(code), codeInput, '교사 이어하기 코드를 복사했습니다.')}>코드 복사</button>
          <button className="command secondary" type="button" onClick={() => copy(guestResumeLink(code), linkInput, '교사 이어하기 링크를 복사했습니다.')}>이어하기 링크 복사</button>
          <button className="command secondary" type="button" disabled={busy} onClick={() => requestCode(true)}>코드 바꾸기</button>
        </div>
        {message === '선택한 내용을 직접 복사해 주세요.' && <input aria-label="교사 이어하기 링크" ref={linkInput} value={guestResumeLink(code)} readOnly onFocus={(event) => event.currentTarget.select()} />}
      </div> : <button className="command secondary" type="button" disabled={busy} onClick={() => requestCode()}>코드 확인</button>}
      <small>새 기기에서 이어가면 이전 기기는 관리 권한을 잃습니다. 코드는 수업 방의 이용 시간 동안 여러 번 사용할 수 있습니다.</small>
      {message && <p role="status">{message}</p>}
    </details>
  );
}
