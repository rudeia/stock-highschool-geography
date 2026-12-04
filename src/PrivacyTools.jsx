import { useState } from 'react';
import { clearAnonymousSession } from './lib/supabaseAuth.js';
import './privacyTools.css';

const studentRecordPrefixes = ['market-class-session:', 'market-class-state:', 'market-class-note-drafts:'];

export function PrivacyTools({ studentDevice = false }) {
  const [message, setMessage] = useState('');
  const [pending, setPending] = useState(false);

  async function clearDevice() {
    if (!window.confirm('이 기기의 학생 접속 정보와 저장되지 않은 분기 메모를 지웁니다. 서버에 저장한 기록이나 내려받은 파일은 직접 관리해야 합니다. 계속할까요?')) return;
    setPending(true);
    try {
      await clearAnonymousSession();
      const storage = window.localStorage;
      Object.keys(storage).filter(key => studentRecordPrefixes.some(prefix => key.startsWith(prefix)))
        .forEach(key => storage.removeItem(key));
      storage.removeItem('studentDashboardTab');
      window.location.assign('/');
    } catch {
      setMessage('기록을 지우지 못했습니다. 인터넷 연결을 확인해 다시 시도하거나 브라우저 설정에서 이 사이트의 데이터를 지워 주세요.');
      setPending(false);
    }
  }

  return <div className="privacy-tools">
    <a href="/privacy.html" target="_blank" rel="noopener noreferrer">개인정보처리방침</a>
    {studentDevice && <button type="button" disabled={pending} onClick={clearDevice}>이 기기의 학생 기록 지우기</button>}
    {message && <p role="status">{message}</p>}
  </div>;
}
