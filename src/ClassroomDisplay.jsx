import { useCallback, useEffect, useRef, useState } from 'react';
import { Copy, Monitor } from 'lucide-react';
import { MarketDisplay } from './MarketCity.jsx';
import { supabaseConfigured } from './lib/supabaseClient.js';
import { classroomDisplayUrl, formatDisplayCode, manageDisplay, normalizeDisplayCode, readDisplay, validDisplayCode } from './lib/classroomDisplay.js';

export function TeacherDisplayControl({ roomId, expired }) {
  const [settings, setSettings] = useState(null);
  const [pending, setPending] = useState(true);
  const [message, setMessage] = useState('');
  const request = useRef(null);
  const [failed, setFailed] = useState(false);
  const load = useCallback(async (options) => {
    if (expired || request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setPending(true);
    setFailed(false);
    setMessage('');
    try {
      const value = await manageDisplay(roomId, options, controller.signal);
      if (!controller.signal.aborted) {
        setSettings(value);
        setMessage('');
        setFailed(false);
      }
    } catch {
      if (!controller.signal.aborted) {
        setMessage('교실 화면 설정을 확인할 수 없습니다. 연결 상태를 확인하고 다시 불러오세요.');
        setFailed(true);
      }
    } finally {
      if (!controller.signal.aborted) {
        request.current = null;
        setPending(false);
      }
    }
  }, [roomId, expired]);

  useEffect(() => {
    if (expired) return undefined;
    const refetch = () => { if (!document.hidden) load(); };
    const initialFetch = window.setTimeout(refetch, 0);
    document.addEventListener('visibilitychange', refetch);
    return () => {
      window.clearTimeout(initialFetch);
      document.removeEventListener('visibilitychange', refetch);
      request.current?.abort();
      request.current = null;
    };
  }, [load, expired]);

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(classroomDisplayUrl(settings.code));
      setMessage('교실 화면 링크를 복사했습니다. 교실 컴퓨터에서 여세요.');
    } catch {
      setMessage('링크를 복사할 수 없습니다. 교실 컴퓨터에서 교실 화면 코드를 입력하세요.');
    }
  }

  return <section className="city-projector-control remote-projector" aria-label="교실 앞 화면">
    <div><h2><Monitor size={21} aria-hidden="true" />교실 앞 화면</h2>
      <p>교실 컴퓨터에서 앱 첫 화면의 ‘교실 앞 화면 연결’을 누르고 아래 코드를 입력하세요. 휴대폰은 교사용 화면으로 두세요.</p></div>
    {expired ? <p role="status">이 방의 이용 시간이 끝났습니다.</p> : <>
      {settings ? <>
        <div className="projector-pairing">
          <div><span>교실 화면 코드</span><strong aria-label="교실 화면 코드">{formatDisplayCode(settings.code)}</strong></div>
          <button className="command secondary" type="button" onClick={copyLink}><Copy size={16} aria-hidden="true" />교실 화면 링크 복사</button>
        </div>
        <div className="city-display-options">
          <label><input type="checkbox" checked={settings.showRanks} disabled={pending} onChange={e => load({ p_show_ranks: e.target.checked })} />순위 공개</label>
          <label><input type="checkbox" checked={settings.showTrades} disabled={pending} onChange={e => load({ p_show_trades: e.target.checked })} />거래 동향 공개</label>
        </div>
        <details className="projector-extras"><summary>교실 화면 관리</summary>
          <a className="command secondary" href={classroomDisplayUrl(settings.code)} target="_blank" rel="noopener noreferrer">이 기기에서 공용 화면 열기</a>
          <button className="command secondary" type="button" disabled={pending} onClick={() => {
            if (window.confirm('교실 화면 코드를 바꿀까요? 기존 화면은 연결이 끊기고 새 코드로 다시 연결해야 합니다.')) load({ p_renew_code: true });
          }}>교실 화면 코드 바꾸기</button>
        </details>
      </> : pending && <p role="status">교실 화면 코드를 불러오는 중입니다.</p>}
      {message && <p role="status">{message}</p>}
      {!pending && failed && <button className="command secondary" type="button" onClick={() => load()}>설정 다시 불러오기</button>}
    </>}
  </section>;
}

function DisplayPairing({ initialCode = '', error = '', onConnect }) {
  const [input, setInput] = useState(initialCode);
  const [validation, setValidation] = useState('');
  const disconnected = !supabaseConfigured;
  return <main className="app-shell market-city-shell"><section className="auth-screen"><div className="auth-card display-pairing-card">
    <Monitor size={32} aria-hidden="true" />
    <h1>교실 앞 화면 연결</h1>
    <p>교사 휴대폰의 ‘교실 앞 화면’에 표시된 10자리 코드를 입력하세요. 이 컴퓨터에는 공개 뉴스와 시장 현황이 표시됩니다.</p>
    <form onSubmit={event => {
      event.preventDefault();
      const code = normalizeDisplayCode(input);
      if (!validDisplayCode(code)) { setValidation('교사 화면의 영문·숫자 10자리를 확인하세요. 학생 방 PIN은 6자리입니다.'); return; }
      setValidation('');
      onConnect(code);
    }}>
      <label>교실 화면 코드
        <input type="text" value={input} placeholder="XXXXX-XXXXX" aria-label="교실 화면 코드" autoCapitalize="characters" autoComplete="off" spellCheck={false}
          onChange={event => { setInput(event.target.value.toUpperCase()); setValidation(''); }} />
      </label>
      {(validation || error) && <p className="auth-error" role="alert">{validation || error}</p>}
      {disconnected && <p role="status">다른 기기와 연결하려면 온라인 수업 앱을 여세요.</p>}
      <button type="submit" className="command primary wide" disabled={disconnected || !input.trim()}>연결하기</button>
    </form>
    <a href="/">첫 화면으로</a>
  </div></section></main>;
}

function ConnectedDisplay({ code, onConnect, onRefresh }) {
  const [snapshot, setSnapshot] = useState(null);
  const [status, setStatus] = useState('connecting');
  useEffect(() => {
    let disposed = false;
    let nextPoll;
    let request = null;
    let failures = 0;
    let staleTimer;
    let lastSuccess = 0;
    const stale = () => {
      const remaining = lastSuccess + 15000 - Date.now();
      if (remaining <= 0) {
        setSnapshot(null);
        setStatus('offline');
        return;
      }
      setStatus('stale');
      window.clearTimeout(staleTimer);
      staleTimer = window.setTimeout(() => {
        setSnapshot(null);
        setStatus('offline');
      }, remaining);
    };
    const refresh = async () => {
      window.clearTimeout(nextPoll);
      if (disposed || document.hidden || request) return;
      const controller = new AbortController();
      request = controller;
      const deadline = window.setTimeout(() => controller.abort(), 8000);
      try {
        const value = await readDisplay(code, controller.signal);
        if (disposed || document.hidden) return;
        window.clearTimeout(staleTimer);
        if (!value) {
          lastSuccess = 0;
          setSnapshot(null);
          setStatus('invalid');
          return;
        }
        failures = 0;
        lastSuccess = Date.now();
        setSnapshot(value);
        setStatus('connected');
      } catch {
        if (disposed || document.hidden) return;
        failures++;
        stale();
      } finally {
        window.clearTimeout(deadline);
        request = null;
      }
      if (!disposed && !document.hidden) nextPoll = window.setTimeout(refresh, failures ? Math.min(10000, 1400 * failures) : 3000);
    };
    const offline = () => {
      request?.abort();
      stale();
    };
    const wake = () => { if (!document.hidden) refresh(); };
    refresh();
    window.addEventListener('online', wake);
    window.addEventListener('offline', offline);
    window.addEventListener('pageshow', wake);
    document.addEventListener('visibilitychange', wake);
    return () => {
      disposed = true;
      window.clearTimeout(staleTimer);
      window.clearTimeout(nextPoll);
      request?.abort();
      window.removeEventListener('online', wake);
      window.removeEventListener('offline', offline);
      window.removeEventListener('pageshow', wake);
      document.removeEventListener('visibilitychange', wake);
    };
  }, [code]);

  if (status === 'invalid') return <DisplayPairing initialCode={formatDisplayCode(code)} error="연결할 방을 찾을 수 없습니다. 교사 휴대폰의 현재 코드를 확인하세요." onConnect={onConnect} />;
  return <MarketDisplay snapshot={snapshot} stale={status === 'stale'} onRefresh={onRefresh}
    waiting={status === 'offline' ? '서버와 연결이 끊겼습니다. 인터넷이 연결되면 다시 불러옵니다.' : '교실 앞 화면을 연결하고 있습니다.'}
    disconnectHref={classroomDisplayUrl()} />;
}

export function ClassroomDisplayWindow() {
  const readHash = () => normalizeDisplayCode(window.location.hash.slice(1));
  const [code, setCode] = useState(readHash);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const apply = () => setCode(readHash());
    window.addEventListener('hashchange', apply);
    return () => window.removeEventListener('hashchange', apply);
  }, []);
  const connect = nextCode => {
    window.history.replaceState(null, '', classroomDisplayUrl(nextCode));
    setCode(nextCode);
    setAttempt(number => number + 1);
  };
  if (!supabaseConfigured || !validDisplayCode(code)) return <DisplayPairing
    error={code ? '교실 화면 링크가 올바르지 않습니다. 교사에게 표시된 코드를 입력하세요.' : ''} onConnect={connect} />;
  return <ConnectedDisplay key={code + ':' + attempt} code={code} onConnect={connect} onRefresh={() => setAttempt(number => number + 1)} />;
}
