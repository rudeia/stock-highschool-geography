import { useState } from 'react';
import { lessons, directions, stages, roleFor, showStage, outcomeStory } from './lib/lessonPlan.js';
import './lesson.css';

const won = n => Math.round(n).toLocaleString('ko-KR') + '원';
const signed = n => (n > 0 ? '+' : '') + won(n);
const percent = n => (n>0?'+':'') + n.toFixed(2)+'%';

export function LessonPicker({ seed, change, disabled }) {
  const key=seed?.lesson || '';
  const plan=lessons[key];
  return <section className="mc-plan">
    <label>수업 시나리오
      <select aria-label="수업 시나리오" disabled={disabled} value={key} onChange={e=>change({lesson:e.target.value})}>
        <option value="">자유 수업 · 직접 뉴스 선택</option>
        {Object.entries(lessons).map(([id,l])=><option key={id} value={id}>{l.title} · 4분기</option>)}
      </select>
    </label>
    {plan ? <><small>{plan.subject} · 한 차시 50분</small><h3>{plan.lead}</h3>
      <ol>{plan.chapters.map(c=><li key={c.event}>{c.title}</li>)}</ol>
      <p>분기마다 준비된 뉴스 한 건으로 시작합니다. 첫 두 분기는 종목별 임의 변동 폭을 절반으로 줄입니다. 직접 뉴스를 등록하면 그 분기의 기본 기사를 대체합니다.</p>
    </> : <p>첫 수업은 ‘세계 에너지 위기’를 추천합니다. 자유 수업에서는 뉴스가 없어도 시작할 수 있습니다.</p>}
  </section>;
}

export function LessonControl({ seed, change, round, phase, participants, count, custom, disabled }) {
  const lesson=lessons[seed?.lesson];
  const chapter=lesson?.chapters[round-1];
  const step=showStage(seed,round);
  const closed=phase==='closed';
  if(!closed && !chapter && phase!=='open')return null;
  return <section className="mc-plan mc-director">
    <strong>{lesson?.title || '자유 수업'} · {round}분기</strong>
    {phase==='setup' && chapter && <><h3>{custom?'직접 등록한 뉴스를 사용합니다':chapter.title}</h3>
      {!custom && <><p>{chapter.detail}</p><b>{chapter.question}</b></>}</>}
    {phase==='open' && <><h3>예상 기록 {count} / {participants}명</h3><p>관망한 학생도 참여할 수 있어요. 응답을 기다리지 않고 마감해도 됩니다.</p></>}
    {closed && <><h3>공용 화면 · {stages[step]}</h3>
      <div className="mc-choices">{stages.map((label,i)=><button key={label} type="button" aria-pressed={i===step} disabled={disabled} onClick={()=>change({reveal:{round,step:i}})}>{i+1}. {label}</button>)}</div>
      {step<3 && <button type="button" className="command primary" disabled={disabled} onClick={()=>change({reveal:{round,step:step+1}})}>{['사건 결과 공개','가격 공개','시장 전체 보기'][step]} →</button>}
      <p>{step<2?'학생 화면에도 가격이 아직 공개되지 않았습니다.':chapter&&!custom?chapter.talk:'예상과 실제 결과가 달랐다면 어떤 조건이 달랐을까요?'}</p>
    </>}
  </section>;
}

export function StudentDecision({ topic, round, forecast, onSave, inspect, teamIndex, disabled }) {
  const [direction,choose]=useState(forecast?.direction);
  const [reason,explain]=useState(forecast?.reason);
  const [editing,edit]=useState(!forecast);
  const [pending,setPending]=useState(false);
  const [notice,setNotice]=useState('');
  if(!topic)return null;
  const {asset}=topic;
  const role=teamIndex==null?'':roleFor(teamIndex,round);
  const record=async()=>{
    setPending(true);setNotice('');
    try {
      await onSave({direction,reason,role,asset:asset.id,name:asset.name,opening:asset.price});
      edit(false);
    }catch(e){setNotice(e.message || '기록이 저장되지 않았어요. 다시 시도하세요.');}
    finally{setPending(false);}
  };
  return <section className="mc-plan mc-student">
    <small>{round}분기 · {role?'내 역할 '+role:'가격 예상'}</small>
    {!editing && forecast ? <><b>{forecast.name} · {forecast.direction} 예상</b>
      <p>근거 {forecast.reason} · 개인 기록 완료</p>
      <div className="mc-choices"><button type="button" onClick={()=>edit(true)}>판단 수정</button><button type="button" onClick={()=>inspect(asset.id)}>종목 보기</button></div></> :
    <><h3>{topic.title}</h3><p>{topic.detail}</p><b>{topic.question}</b>
      <div className="mc-quote"><span>{asset.name}</span><strong>{won(asset.price)}</strong></div>
      <span>마감가는 지금보다 어떻게 될까요?</span>
      <div className="mc-choices">{directions.map(d=><button key={d} type="button" aria-pressed={direction===d} onClick={()=>choose(d)}>{d}</button>)}</div>
      <span>가장 중요하게 본 단서는?</span>
      <div className="mc-choices">{topic.reasons.map(d=><button key={d} type="button" aria-pressed={reason===d} onClick={()=>explain(d)}>{d}</button>)}</div>
      <button className="command primary" type="button" onClick={record} disabled={pending||disabled||!direction||!reason}>{pending?'저장 중…':'내 예상 기록하기'}</button>
      <button className="mc-link" type="button" onClick={()=>inspect(asset.id)}>상품 먼저 살펴보기 →</button>
      <small>기록은 선택입니다. 실제 매수는 ‘시장·주문’에서 합니다.</small>
      {notice && <p role="alert">{notice}</p>}</>}
  </section>;
}

export function StudentRecap({ result, forecast, logs, round, teamMode, answers, finished }) {
  const current=logs.find(r=>r.round===round);
  const last=logs.find(r=>r.round===round-1);
  const change=current && (round===1||last) ? current.totalAsset-current.investedPrincipal-((last?.totalAsset||0)-(last?.investedPrincipal||0)) : null;
  if(!result)return null;
  const decisions=Object.values(answers || {}).map(answer=>answer.forecast).filter(f=>f?.reason);
  const matched=forecast?.direction===result.direction;
  const alternative=result.alternative;
  return <section className="mc-plan mc-student">
    <small>{round}분기 · {teamMode?'모둠 계좌와 나의 판단':'내 투자 돌아보기'}</small>
    {change!=null && <h3>{teamMode?'모둠':'내'} 분기 손익 {signed(change)}</h3>}
    <p>{forecast ? '내 예상 '+forecast.direction+' · '+forecast.reason : '이번 분기 예상 기록 없음'}</p>
    <b>{result.name} {result.direction} {percent(result.movement)}</b>
    <p>{result.reference>0 && <>뉴스 전 {won(result.reference)} → </>}개장 {won(result.opening)} → 마감 {won(result.closing)}</p>
    {forecast && <p className="mc-reason">{forecast.direction==='판단 보류' ? '어떤 정보가 더 있었다면 결정할 수 있었을까요?' : matched ? '예상한 방향과 같아요. 내가 고른 단서가 실제로 작용했을까요?' : '예상과 달랐어요. 개장가에 이미 반영된 정보는 무엇일까요?'}</p>}
    <details><summary>1,000만 원을 다르게 썼다면?</summary>
      <div className="mc-quote"><span>개장 때 매수</span><b>{signed(result.gain)}</b></div>
      <div className="mc-quote"><span>예금 연 {result.rate.toFixed(2)}%</span><b>{signed(result.interest)}</b></div>
      <div className="mc-quote"><span>현금 유지</span><b>0원</b></div>
      <small>한 분기 비교 실험 · {result.units}단위 보유, 매수 수수료와 배당·이자 반영. 매도 비용 제외.</small>
    </details>
    {alternative && <details><summary>사건이 {alternative.applied?'실현':'무산'}됐다면?</summary>
      <p>마감 {won(alternative.closing)} · 매수 손익 {signed(alternative.gain)}</p>
      <small>같은 1,000만 원으로 개장 때 매수하고, 다른 조건은 유지한 채 이 뉴스의 결말만 바꾼 실험입니다. 실제 계좌에는 반영되지 않아요.</small>
    </details>}
    <p>{result.talk}</p>
    {finished && decisions.length>0 && <details className="mc-reason"><summary>나의 판단 기록 · {decisions.length}분기 참여</summary>
      {Object.entries(answers).filter(([,a])=>a.forecast).map(([n,{forecast:f}])=><p key={n}>{n}분기 {f.name} · {f.direction} · {f.reason}</p>)}
      <b>{decisions.length===round?'모든 분기에 근거를 남겼어요. ':''}생각이 가장 크게 달라진 순간을 골라 아래 후기에 써 보세요.</b>
    </details>}
  </section>;
}

export function RevealBoard({ snapshot }) {
  const { round, lesson, step, votes, count, comparison, news }=snapshot;
  const next=lessons[lesson]?.chapters[round];
  const chapter=lessons[lesson]?.chapters[round-1];
  const planned=chapter && (news[0]?.title === chapter.title || news[0]?.title === chapter.title+' 무산 · 기대 재평가');
  return <section key={step} className="mc-board" aria-live="polite">
    <div className="mc-board-top">{lessons[lesson]?.title || '마켓 시티'} / {round}분기 · {stages[step]}</div>
    {step===0 && <><h2>{comparison?.name || (planned && snapshot.assets?.find(asset=>asset.id===chapter.asset)?.name) || '이번 분기'}의 마감가를 어떻게 예상했나요?</h2>
      {votes ? <div className="mc-votes">{directions.map((d,i)=><div key={d}><b>{d}</b><span><i style={{width:100*votes[i]/count+'%'}} /></span><strong>{votes[i]}명</strong></div>)}</div> :
      <p>{count ? count+'명이 예상했습니다. 소수 의견 보호를 위해 분포를 숨깁니다.' : '예상 기록이 없습니다. 옆 친구에게 각자 중요하게 본 단서를 말해 봅시다.'}</p>}
      {planned && <div className="mc-debate">{chapter.reasons.slice(0,2).map(reason=><span key={reason}>{reason}</span>)}</div>}
      <p>{planned?'두 단서 중 어느 쪽을 더 중요하게 봤나요?':'생각이 다른 두 사람의 근거를 들어 봅시다.'}</p></>}
    {step===1 && <><h2>속보가 도착했습니다</h2>
      {news.map((n,i)=><article key={i}><b>{n.result}</b> {outcomeStory(lesson,round,n) || n.title}<p>{planned && i===0?chapter.question:n.detail}</p></article>)}
      {!news.length && <p>공개 뉴스가 없었습니다. 시장은 그대로였을까요?</p>}
      <p>예상했던 사건이 일어나면 지금 가격은 얼마나 더 움직일까요?</p></>}
    {step===2 && comparison && <>
      <h2>{comparison.name} {percent(comparison.movement)}</h2>
      <p>{comparison.reference>0 && <>뉴스 전 {won(comparison.reference)} → </>}개장 {won(comparison.opening)} → 마감 {won(comparison.closing)}</p>
      <div className="mc-compare">{[['개장 때 매수',comparison.gain],['예금',comparison.interest],['현금 유지',0]].map(([label,v])=><div key={label}>{label}<strong>{signed(v)}</strong></div>)}</div>
      <small>1,000만 원 한 분기 비교 · 매수 수수료 및 배당·이자 포함, 매도 비용 제외</small>
      {comparison.alternative && <div className="mc-other">만약 사건이 {comparison.alternative.applied?'실현':'무산'}됐다면? 매수 손익 {signed(comparison.alternative.gain)}</div>}
      <p>{comparison.talk}</p>
      {next && <small>다음 분기 예고 {next.title}</small>}
    </>}
    {step===2 && !comparison && <h2>전체 시장에서 이번 분기의 가격을 확인하세요.</h2>}
  </section>;
}
