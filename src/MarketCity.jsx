import { RevealBoard } from './Lesson.jsx';
import { useEffect, useId, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, ChartNoAxesCombined, ClipboardList, Flag, Maximize, Megaphone, Monitor, Send, Trophy } from 'lucide-react';
import cityImage from './assets/market-city-illustration.webp';
import { QRCodeSVG } from 'qrcode.react';
import { getJoinUrl } from './lib/classroomDisplay.js';
import { channelName } from './lib/useMarketProjection.js';

import { assetLearningProfiles } from './lib/assetLearningProfiles.js';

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
  const [page, setPage] = useState(0);
  const pageSize = 20;
  const pageCount = Math.max(1, Math.ceil(rows.length / pageSize));
  const current = Math.min(page, pageCount - 1);
  const start = current * pageSize;
  return <section className="city-panel"><h2><Trophy size={22} aria-hidden="true" />{teamMode ? '모둠 순위' : '학생 순위'}</h2>
    <p className="city-muted">투자수익률 기준 · {teamMode ? '전체 모둠' : '전체 학생'} {rows.length}{teamMode ? '개' : '명'}</p>
    {rows.length ? <ol className="city-ranks" start={start + 1}>{rows.slice(start, start + pageSize).map(({ label, rate, rank }, i) => <li key={label}><span className="city-rank-number" aria-label={`${rank ?? start + i + 1}위`}>{rank ?? start + i + 1}</span><span>{label}</span><PriceChange value={rate} /></li>)}</ol> : <p className="city-muted">표시할 투자 결과가 없습니다.</p>}
    {pageCount > 1 && <div className="city-pager" aria-label="순위 페이지">
      <button type="button" className="command secondary" disabled={current === 0} onClick={() => setPage(current - 1)}>이전</button>
      <span aria-live="polite">{current + 1} / {pageCount}</span>
      <button type="button" className="command secondary" disabled={current === pageCount - 1} onClick={() => setPage(current + 1)}>다음</button>
    </div>}
  </section>;
}

function stockIntro(asset) {
  return assetLearningProfiles[asset.id]?.story?.split(/(?<=\.)\s+/)[0];
}

function stockFactors(asset, news, closed) {
  return news.flatMap(item => {
    if (!closed) return item.relatedStockIds?.includes(asset.id) ? [item] : [];
    const factor = item.stockFactors?.find(({ id }) => id === asset.id);
    return factor ? [{ ...item, direction: factor.direction }] : [];
  });
}

function StockContext({ asset, news, closed }) {
  const intro = stockIntro(asset);
  const factors = stockFactors(asset, news, closed);
  return <div className="city-stock-context">
    <p><strong>어떤 기업?</strong> {intro ?? '기업 소개가 등록되지 않았어요.'}</p>
    <strong>{closed ? '이번 라운드에 반영된 직접 요인' : '관련 공개 뉴스'}</strong>
    {factors.length ? <ul>{factors.map((item, i) => <li key={i}>
      <strong>{item.title}{item.direction ? ` · ${item.direction === 'up' ? '상승 요인' : '하락 요인'}` : ''}</strong>
      <p>{item.detail}</p>
    </li>)}</ul> : <p>{closed ? '이 종목에 직접 반영된 공개 뉴스가 확인되지 않아요.' : '이 종목과 연결된 공개 뉴스가 없어요.'}</p>}
    <p className="city-muted">{closed ? '최종 등락에는 시장 흐름 등 다른 요인도 반영돼요.' : '장중에는 관련 뉴스만 보여줘요. 실제 반영 여부는 마감 뒤 확인할 수 있어요.'}</p>
  </div>;
}

const moverTabs = [{ key: 'up', label: '상승주' }, { key: 'down', label: '하락주' }];

function StockMovers({ assets, news, closed, preparing }) {
  const [tab, setTab] = useState('up');
  const id = useId();
  const stock = preparing ? [] : assets.filter(({ type, change }) => type === 'stock' && Number.isFinite(change));
  const rows = {
    up: stock.filter(({ change }) => change > 0).sort((a, b) => b.change - a.change),
    down: stock.filter(({ change }) => change < 0).sort((a, b) => a.change - b.change),
  };
  function moveTab(event) {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const next = event.key === 'Home' ? 'up' : event.key === 'End' ? 'down' : tab === 'up' ? 'down' : 'up';
    setTab(next);
    document.getElementById(id + '-' + next)?.focus();
  }
  return <section className="city-panel city-movers">
    <h2><ChartNoAxesCombined size={22} aria-hidden="true" />이번 라운드 주가</h2>
    <p className="city-muted">라운드 시작 전 가격 대비 변동률이에요. 종목을 눌러 기업 소개와 변동 요인을 확인하세요.</p>
    <div className="city-mover-tabs" role="tablist" aria-label="주가 등락 구분">
      {moverTabs.map(({ key, label }) => <button key={key} id={id + '-' + key} type="button" role="tab" tabIndex={tab === key ? 0 : -1} aria-selected={tab === key} aria-controls={id + '-panel-' + key} onClick={() => setTab(key)} onKeyDown={moveTab}>{label} {rows[key].length}</button>)}
    </div>
    {moverTabs.map(({ key, label }) => <div key={key} hidden={tab !== key} role="tabpanel" tabIndex={0} id={id + '-panel-' + key} aria-labelledby={id + '-' + key}>
      {rows[key].length ? rows[key].map(asset => <details key={asset.id} className="city-mover">
        <summary><strong>{asset.name}</strong><span>{won(asset.price)}</span><PriceChange value={asset.change} /></summary>
        <StockContext asset={asset} news={news} closed={closed} />
      </details>) : <p className="city-muted city-mover-empty">{preparing ? '장이 열리면 이번 라운드의 변동률을 표시해요.' : `표시할 ${label}가 없어요.`}</p>}
    </div>)}
  </section>;
}

function StockMoveAlert({ snapshot, history }) {
  const [alert, setAlert] = useState(null);
  const roundKey = snapshot ? `${snapshot.pin}:${snapshot.round}` : '';
  const active = snapshot && (snapshot.status === '장 진행 중' || snapshot.closed);
  const current = active && alert?.key === roundKey
    ? snapshot.assets.find(asset => asset.id === alert.id && Math.abs(asset.change) >= 8 && Math.sign(asset.change) === alert.direction)
    : null;
  useEffect(() => {
    if (!active) return;
    const seen = history.current;
    const candidates = snapshot.assets
      .filter(asset => asset.type === 'stock' && Math.abs(asset.change) >= 8)
      .sort((a, b) => Math.abs(b.change) - Math.abs(a.change));
    const tick = window.setTimeout(() => {
      if (current) return;
      const asset = candidates.find(item => !seen.has(`${roundKey}:${item.id}:${Math.sign(item.change)}`));
      if (asset) {
        if (seen.size >= 1200) seen.delete(seen.values().next().value);
        seen.add(`${roundKey}:${asset.id}:${Math.sign(asset.change)}`);
        setAlert({ key: roundKey, id: asset.id, direction: Math.sign(asset.change) });
      }
    }, alert ? 350 : 0);
    return () => window.clearTimeout(tick);
  }, [active, alert, current, history, roundKey, snapshot]);

  useEffect(() => {
    if (!alert) return;
    const timer = window.setTimeout(() => setAlert(null), 6500);
    return () => window.clearTimeout(timer);
  }, [alert]);

  if (!current) return null;
  const asset = current;
  const { closed, news } = snapshot;
  const top = stockFactors(asset, news, closed)[0];
  return <aside className="city-move-popup" aria-label="주가 급변 알림">
    <div className="city-move-popup-body">
      <div role="status"><strong>{asset.change > 0 ? '급등' : '급락'} · {asset.name}</strong><PriceChange value={asset.change} /></div>
      {Number.isFinite(asset.reference) && <p className="city-muted">라운드 시작 전 {won(asset.reference)} → {won(asset.price)}</p>}
      {stockIntro(asset) && <p>{stockIntro(asset)}</p>}
      <p><strong>{closed ? '반영된 직접 요인' : '관련 공개 뉴스'}:</strong> {top?.title ?? '확인된 뉴스 없음'}{top?.direction ? ` · ${top.direction === 'up' ? '상승 요인' : '하락 요인'}` : ''}</p>
      {top?.detail && <p className="city-move-popup-detail">{top.detail}</p>}
    </div>
    <button type="button" className="command secondary" onClick={() => setAlert(null)}>닫기</button>
  </aside>;
}

function MarketActivity({ trades, round, showTrades }) {
  const [metric, setMetric] = useState('amount');
  const active = [...trades].sort((a, b) => b[metric] - a[metric]).slice(0, 3);
  return <div className="city-activity">
    {showTrades && <section className="city-panel city-volume"><h2>거래가 활발한 종목</h2><div className="city-switch" aria-label="거래 집계 기준">
      <button type="button" aria-pressed={metric === 'amount'} onClick={() => setMetric('amount')}>거래대금</button>
      <button type="button" aria-pressed={metric === 'count'} onClick={() => setMetric('count')}>거래 횟수</button>
    </div>
      {active.length ? active.map((asset) => <div className="city-volume-row" key={asset.id}><div className="city-market-row"><span>{asset.name}</span><strong>{metric === 'count' ? asset.count + '회' : won(asset.amount)}</strong></div><div className="city-volume-track"><span style={{ width: (asset[metric] / active[0][metric] * 100) + '%' }} /></div></div>) : <p className="city-muted">{round}라운드에 체결된 주문이 없습니다.</p>}
    </section>}
  </div>;
}

export function MarketDisplay({ snapshot, stale, waiting, disconnectHref, onRefresh }) {
  const moveHistory = useRef(new Set());
  const [fullscreenError, setFullscreenError] = useState(false);
  function toggleFullscreen() {
    const operation = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
    operation.catch(() => setFullscreenError(true));
  }
  const presenting=snapshot?.phase==='closed' && snapshot.step<3;
  const joining = snapshot?.status === '입장 대기';
  const preparing = snapshot?.phase === 'setup' || snapshot?.status === '라운드 준비';
  return (
    <main className="city-display">
      <header className="city-display-header"><div className="city-display-brand"><Monitor size={24} aria-hidden="true" /><span>마켓 시티</span><strong>공용 시장</strong></div>
        <div className="display-header-tools">
        {stale && <strong role="status">최신 자료 확인 중 · 직전 화면입니다</strong>}
        {onRefresh && <button className="command secondary" type="button" onClick={onRefresh}>현재 방 다시 연결</button>}
        {disconnectHref && <a href={disconnectHref}>다른 방 연결</a>}
        {document.fullscreenEnabled && <button className="command secondary" type="button" onClick={toggleFullscreen}><Maximize size={17} aria-hidden="true" />전체 화면 전환</button>}</div>
      </header>
      {fullscreenError && <p role="status">브라우저의 전체 화면 기능을 이용해 주세요.</p>}
      {!snapshot ? <section className="city-panel"><h1>공용 시장 연결 대기</h1><p>{waiting}</p></section> : <>
        <div className="city-display-title"><div><p className="city-muted">{snapshot.local ? '로컬 연습 · ' : ''}수업방 {snapshot.pin}</p><h1>{snapshot.round}라운드 <span>/ {snapshot.totalRounds}</span></h1></div><strong className="city-phase">{snapshot.status}</strong></div>
        {presenting ? <RevealBoard snapshot={snapshot} /> : <>
        {snapshot.phase==='open' && <p className="city-muted">이번 분기 예상 기록 {snapshot.count ?? 0}명 · 마감 후 의견을 비교합니다.</p>}
        <div className="city-display-grid">
          {joining ? <CityMarketMap assets={snapshot.assets} /> : <div className="city-market-main"><StockMovers key={snapshot.round} assets={snapshot.assets} news={snapshot.news} closed={snapshot.closed} preparing={preparing} /><section className="city-panel city-public-news">
            <h2><Megaphone size={21} aria-hidden="true" />{snapshot.closed ? '마감 결과' : '이번 라운드 뉴스'}</h2>
            {snapshot.news.length ? <ul>{snapshot.news.map(({ title, detail, result }, index) => <li key={index}>{result && <span className="city-news-result">{result}</span>}<strong>{title}</strong><p>{detail}</p></li>)}</ul> : <p className="city-muted">공개된 뉴스가 없습니다.</p>}
          </section></div>}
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
        {!joining && snapshot.showTrades && <MarketActivity trades={snapshot.trades} round={snapshot.round} showTrades={snapshot.showTrades} />}
        <div className="city-public-macro"><span>기준금리 <strong>{snapshot.baseRate.toFixed(1)}%</strong></span><span>원/달러 <strong>{won(snapshot.exchangeRate)}</strong></span><span>물가지수 <strong>{snapshot.priceIndex.toFixed(3)}</strong></span></div>
        </>}
      </>}
      <StockMoveAlert snapshot={presenting?null:snapshot} history={moveHistory} />
    </main>
  );
}
