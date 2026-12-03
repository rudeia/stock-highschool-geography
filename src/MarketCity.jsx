import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, ChartNoAxesCombined, ClipboardList, Flag, Maximize, Megaphone, Monitor, Send, Trophy } from 'lucide-react';
import cityImage from './assets/market-city-illustration.webp';
import { QRCodeSVG } from 'qrcode.react';
import { getJoinUrl } from './lib/classroomDisplay.js';
import { channelName } from './lib/useMarketProjection.js';

const won = (value) => Math.round(value).toLocaleString('ko-KR') + '원';
const percent = (value) => (value > 0 ? '+' : '') + value.toFixed(1) + '%';

const districts = [
  { id: 'neo', art: 'car', label: '모빌리티' },
  { id: 'core', art: 'chip', label: '반도체' },
  { id: 'eco', art: 'solar', label: '에너지' },
];
const assetArt = { neo: 'car', core: 'chip', eco: 'solar', oil: 'oil', oilFut: 'oil', goldFut: 'gold', usdKrw: 'gold', bio: 'chip', medi: 'chip', sp500: 'chip', air: 'car', oceanair: 'car', food: 'solar', purefood: 'solar' };

export function CityAssetArt({ id, art = assetArt[id] ?? 'bank' }) {
  return <span className={'city-art ' + art} aria-hidden="true" />;
}

export function CityLessonPath({ phase, final, started = true }) {
  const steps = [[ClipboardList, '준비'], [ChartNoAxesCombined, '투자'], [Flag, '마감·해설'], [Send, '제출']];
  const current = final || phase === 'ended' ? 3 : phase === 'closed' || phase === 'closing' ? 2 : started && phase === 'open' ? 1 : 0;
  return (
    <ol className="city-lesson-path" aria-label="수업 단계">
      {steps.map(([Icon, label], index) => (
        <li key={label} aria-current={index === current ? 'step' : undefined} className={index < current ? 'complete' : ''}>
          <span><Icon size={23} aria-hidden="true" /></span>{label}
        </li>
      ))}
    </ol>
  );
}

export function MarketDisplayWindow({ channelKey }) {
  const [snapshot, setSnapshot] = useState(null);
  const [received, setReceived] = useState(false);
  useEffect(() => {
    if (!/^[0-9a-f-]{36}$/i.test(channelKey) || !window.BroadcastChannel) return undefined;
    const channel = new BroadcastChannel(channelName(channelKey));
    let timeout;
    const receive = (event) => {
      if (event.data?.type !== 'market') return;
      setReceived(true);
      setSnapshot(event.data.snapshot);
      window.clearTimeout(timeout);
      timeout = window.setTimeout(() => setSnapshot(null), 9000);
    };
    channel.addEventListener('message', receive);
    channel.postMessage({ type: 'ready' });
    return () => {
      window.clearTimeout(timeout);
      channel.close();
    };
  }, [channelKey]);

  return <MarketDisplay snapshot={snapshot} waiting={received ? '교사 화면과 연결이 끊겼습니다. 수업 창을 확인해 주세요.' : '교사 화면에서 공용 시장 창을 열면 여기에 표시됩니다.'} />;
}

function PriceChange({ value }) {
  const Icon = value < 0 ? ArrowDown : ArrowUp;
  return <strong className={value < 0 ? 'city-down' : 'city-up'}>{value !== 0 && <Icon size={16} aria-hidden="true" />}{percent(value)}</strong>;
}

function CityMarketMap({ assets }) {
  const [selectedId, setSelectedId] = useState('neo');
  const selected = assets.find(({ id }) => id === selectedId);
  return (
    <section className="city-map" aria-label="산업별 시장 도시">
      <div className="city-map-scene">
        <img src={cityImage} alt="자동차 전시장, 은행, 반도체 연구소와 태양광 발전소를 그린 도시 삽화" />
        {districts.map(({ id, art, label }) => {
          const asset = assets.find((entry) => entry.id === id);
          return asset && <button key={id} className={'city-map-pin ' + art} type="button" aria-pressed={selectedId === id} onClick={() => setSelectedId(id)}><span>{label}</span><strong>{asset.name}</strong><PriceChange value={asset.change} /></button>;
        })}
      </div>
      {selected && <div className="city-map-selection" aria-live="polite"><CityAssetArt id={selected.id} /><strong>{selected.name}</strong><span>{won(selected.price)}</span><PriceChange value={selected.change} /></div>}
    </section>
  );
}

function PublicRankings({ rows, teamMode }) {
  return <section className="city-panel"><h2><Trophy size={22} aria-hidden="true" />{teamMode ? '모둠 순위' : '학생 순위'}</h2><p className="city-muted">투자수익률 기준</p>
    {rows.length ? <ol className="city-ranks">{rows.map(({ label, rate, rank }, index) => <li key={label} data-rank={rank ?? index + 1}><span>{label}</span><PriceChange value={rate} /></li>)}</ol> : <p className="city-muted">표시할 투자 결과가 없습니다.</p>}
  </section>;
}

function MarketActivity({ assets, trades, round, showTrades }) {
  const [metric, setMetric] = useState('amount');
  const rising = assets.filter(({ change }) => change > 0).sort((a, b) => b.change - a.change).slice(0, 3);
  const falling = assets.filter(({ change }) => change < 0).sort((a, b) => a.change - b.change).slice(0, 3);
  const active = [...trades].sort((a, b) => b[metric] - a[metric]).slice(0, 3);
  return <div className="city-activity">
    {[['상승 상위', rising], ['하락 상위', falling]].map(([label, rows]) => <section className="city-panel" key={label}><h2>{label}</h2>
      {rows.length ? rows.map((asset) => <div className="city-market-row" key={asset.id}><span>{asset.name}</span><PriceChange value={asset.change} /></div>) : <p className="city-muted">해당 종목 없음</p>}
    </section>)}
    {showTrades && <section className="city-panel city-volume"><h2>거래가 활발한 종목</h2><div className="city-switch" aria-label="거래 집계 기준">
      <button type="button" aria-pressed={metric === 'amount'} onClick={() => setMetric('amount')}>거래대금</button>
      <button type="button" aria-pressed={metric === 'count'} onClick={() => setMetric('count')}>거래 횟수</button>
    </div>
      {active.length ? active.map((asset) => <div className="city-volume-row" key={asset.id}><div className="city-market-row"><span>{asset.name}</span><strong>{metric === 'count' ? asset.count + '회' : won(asset.amount)}</strong></div><div className="city-volume-track"><span style={{ width: (asset[metric] / active[0][metric] * 100) + '%' }} /></div></div>) : <p className="city-muted">{round}라운드에 체결된 주문이 없습니다.</p>}
    </section>}
  </div>;
}

export function MarketDisplay({ snapshot, waiting, disconnectHref }) {
  const [fullscreenError, setFullscreenError] = useState(false);
  function toggleFullscreen() {
    const operation = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
    operation.catch(() => setFullscreenError(true));
  }
  const joining = snapshot?.status === '입장 대기';
  return (
    <main className="city-display">
      <header className="city-display-header"><div className="city-display-brand"><Monitor size={24} aria-hidden="true" /><span>마켓 시티</span><strong>공용 시장</strong></div>
        <div className="display-header-tools">{disconnectHref && <a href={disconnectHref}>다른 방 연결</a>}
        {document.fullscreenEnabled && <button className="command secondary" type="button" onClick={toggleFullscreen}><Maximize size={17} aria-hidden="true" />전체 화면 전환</button>}</div>
      </header>
      {fullscreenError && <p role="status">브라우저의 전체 화면 기능을 이용해 주세요.</p>}
      {!snapshot ? <section className="city-panel"><h1>공용 시장 연결 대기</h1><p>{waiting}</p></section> : <>
        <div className="city-display-title"><div><p className="city-muted">{snapshot.local ? '로컬 연습 · ' : ''}수업방 {snapshot.pin}</p><h1>{snapshot.round}라운드 <span>/ {snapshot.totalRounds}</span></h1></div><strong className="city-phase">{snapshot.status}</strong></div>
        <div className="city-display-grid">
          {joining ? <CityMarketMap assets={snapshot.assets} /> : <section className="city-panel city-public-news">
            <h2><Megaphone size={21} aria-hidden="true" />{snapshot.closed ? '마감 결과' : '이번 라운드 뉴스'}</h2>
            {snapshot.news.length ? <ul>{snapshot.news.map(({ title, detail, result }, index) => <li key={index}>{result && <span className="city-news-result">{result}</span>}<strong>{title}</strong><p>{detail}</p></li>)}</ul> : <p className="city-muted">공개된 뉴스가 없습니다.</p>}
          </section>}
          <aside className="city-display-side">
            {joining ? <section className="city-panel city-join">
              <h2>{snapshot.local ? '학생 참여 PIN' : '학생 참여 QR'}</h2>
              {!snapshot.local && <div className="display-student-qr"><QRCodeSVG value={getJoinUrl(snapshot.pin)} size={220} level="M" marginSize={4} title="학생 입장 QR" /></div>}
              <span>학생 방 PIN</span><strong>{snapshot.pin}</strong><p>{snapshot.participants}명 참여</p>
            </section> : <>
              {snapshot.showRanks && <PublicRankings rows={snapshot.ranks} teamMode={snapshot.teamMode} />}
              <section className="city-panel city-participants"><h2>참여 인원</h2><strong>{snapshot.participants}명</strong></section>
            </>}
          </aside>
        </div>
        {!joining && <CityMarketMap assets={snapshot.assets} />}
        <MarketActivity assets={snapshot.assets} trades={snapshot.trades} round={snapshot.round} showTrades={snapshot.showTrades} />
        <div className="city-public-macro"><span>기준금리 <strong>{snapshot.baseRate.toFixed(1)}%</strong></span><span>원/달러 <strong>{won(snapshot.exchangeRate)}</strong></span><span>물가지수 <strong>{snapshot.priceIndex.toFixed(3)}</strong></span></div>
      </>}
    </main>
  );
}
