'use client';
import {useState} from 'react';
import {RegisterButton} from './planner';
import {money,number,dateLabel,isoDate,purchasesForYear,tradesForYear,tradeLabel,isSale,rebalance,depositPlan,feeKnown} from './model';
import {EmptyState,Handle,reorder,TradeTags,Icon,Dialog} from './ui';
export const initialLayout=['Kerncijfers','Geïnvesteerd vermogen','Allocatie','Inleg per maand','Doelverdeling','Recente transacties','Kostenanalyse','Doelbedrag','Jaaroverzicht'];
const widgetSizes = {
  'Kerncijfers': 'wide',
  'Geïnvesteerd vermogen': 'wide',
  'Doelverdeling': 'wide',
  'Doelbedrag': 'compact',
  'Aankoopritme': 'compact',
  'Geplande inleg': 'compact',
};
const colors=['#a1cfb1','#c4a276','#96b5c5','#ba9caf','#c7c594'];
const percent=n=>number(Math.round(n*1000)/10)+'%';
function TargetRow({item, prepare}) {
 const {name, actual, target, pp, action, amount} = item;
 const buying = action === 'buy';
 const label = (buying ? 'Bijkopen · + ' : 'Verkopen · − ') + money(amount);
 return (
   <div className="targetRow">
     <div className="targetHeading"><strong>{name}</strong><span>{percent(actual)}</span></div>
     <div className="bar" aria-hidden="true">
       <i style={{width:actual * 100 + '%'}}/><u style={{left:target * 100 + '%'}}/>
     </div>
     <div className="targetCaption">
       <span>Doel {percent(target)} · {pp > 0 ? '+' : ''}{number(Math.round(pp * 10) / 10)} pp</span>
       {action === 'hold' ? <span>Op doel</span> :
         <button className={'targetTrade '+(buying ? 'positive' : 'negative')}
           aria-label={label+' voor '+name+' · Transactie voorbereiden'} onClick={()=>prepare(item)}>
           {label}<span aria-hidden="true">›</span>
         </button>}
     </div>
   </div>
 );
}
export function Trades({rows, detail, edit}) {
  return <div>{rows.map((trade, i) => (
    <div key={trade.id ?? i} className={edit ? "editableTrade" : undefined}><button className="row trade" onClick={() => detail(trade)}>
      <span className="coin">{trade.name.slice(0, 1)}</span>
      <span className="rowName">
        <b>{trade.name}</b>
        <span className="rowMeta"><em>{dateLabel(trade.date)}</em><TradeTags tags={trade.tags}/></span>
        {trade.note && <span className="noteExcerpt">{trade.note}</span>}
      </span>
      <span className="qty">{number(trade.qty)} st.</span>
      <span className="amount">{money(trade.total)}<em>{tradeLabel(trade)}</em></span>
    </button>{edit && <button className="editTrade" aria-label={'Bewerken: '+trade.name+' '+dateLabel(trade.date)} onClick={()=>edit(trade)}>Bewerken</button>}</div>
  ))}</div>;
}

function Rebalance({summary, prepare, editTargets, add}) {
  const [budget,setBudget]=useState('');
  const plan=depositPlan(summary,Number(budget));
  const suggestions = rebalance(summary);
  const deposit=<section className="deposit"><label>Nieuwe inleg verdelen (€)<input type="number" min="0" step=".01" placeholder="Bijv. 100" value={budget} onChange={e=>setBudget(e.target.value)}/></label>
    {Number(budget)>0 && <><p className="sub">Verdeling naar tekorten op kostbasis, vóór kosten.</p>{plan.map(p=><button key={p.ticker} onClick={()=>prepare(p)}>{p.ticker} · {money(p.amount)}</button>)}
    {Number(budget)-plan.reduce((sum,p)=>sum+p.amount,0)>.005 && <p>Onverdeeld: {money(Number(budget)-plan.reduce((sum,p)=>sum+p.amount,0))}</p>}</>}
  </section>;
  if (!summary.total) return <><EmptyState title="Geen inleg om te verdelen"
    body="Na je eerste inleg kun je de verdeling vergelijken met je doelgewichten."
    action="Transactie toevoegen" onAction={add}/>{deposit}</>;
  if (!suggestions.length) return <EmptyState title="Stel eerst doelgewichten in"
    body="Open een ETF in je portefeuille en kies ETF bewerken om een doelgewicht in te vullen."
    action="Naar portefeuille" onAction={editTargets}/>;
  const targetSum = suggestions.reduce((sum, item) => sum + item.target, 0);
  return (
    <>
      <p className="sub"><span className="targetKey"/> Doelgewicht</p>
      {suggestions.map(item => <TargetRow key={item.ticker} item={item} prepare={prepare}/>)}
      {deposit}
      {Math.abs(targetSum - 1) > 0.000001 && <p className="sub">Je ingestelde doelen tellen op tot {percent(targetSum)}.</p>}
    </>
  );
}

function GoalCard({goal, invested, saveGoal, notify}) {
  const [editing, setEditing] = useState(false);
  const reached = goal !== null && invested >= goal;
  const progress = goal ? Math.min(100, Math.max(0, invested / goal * 100)) : 0;
  const percentage = reached ? '100%' : progress > 0 && progress < 0.1
    ? '< 0,1%' : number(Math.min(99.9, Math.round(progress * 10) / 10)) + '%';

  function save(value) {
    if (!saveGoal(value)) return;
    setEditing(false);
    notify(value === null ? 'Doelbedrag gewist.' : goal ? 'Doelbedrag gewijzigd.' : 'Doelbedrag ingesteld.');
  }

  return (
    <section className="card goalCard">
      <header><div><small>Spaardoel</small><h2>Doelbedrag</h2></div>
        {goal !== null && <button onClick={()=>setEditing(true)}>Doel wijzigen</button>}
      </header>
      {goal === null ? (
        <EmptyState title="Welk bedrag wil je bereiken?"
          body="Stel je doel in en volg hoeveel je al hebt geïnvesteerd."
          action="Doel instellen" onAction={()=>setEditing(true)}/>
      ) : (
        <>
          <strong className="goalNumber">{money(goal)}</strong>
          <div className="goalProgress">
            <span>{reached ? 'Doel bereikt · 100%' : percentage + ' bereikt'}</span>
            <progress aria-label="Voortgang naar je doelbedrag" value={progress} max="100"/>
          </div>
          <dl className="pairedStats">
            <div><dt>Huidige inleg</dt><dd>{money(invested)}</dd></div>
            <div><dt>Doel</dt><dd>{money(goal)}</dd></div>
          </dl>
        </>
      )}
      {editing && <Dialog title={goal ? 'Doelbedrag wijzigen' : 'Doelbedrag instellen'} close={()=>setEditing(false)}>
        <form onSubmit={event=>{
          event.preventDefault();
          const amount = event.currentTarget.elements.goal.valueAsNumber;
          if (Number.isFinite(amount) && amount > 0) save(amount);
        }}>
          <div className="fields"><label className="wide">Doelbedrag in euro
            <input autoFocus required type="number" inputMode="decimal" min="0.01" step="0.01" name="goal" defaultValue={goal ?? ''} placeholder="Bijv. 1000"/>
          </label></div>
          <footer>
            {goal !== null && <button type="button" className="danger" onClick={()=>save(null)}>Doel wissen</button>}
            <button type="button" onClick={()=>setEditing(false)}>Annuleren</button>
            <button className="primary">Doel opslaan</button>
          </footer>
        </form>
      </Dialog>}
    </section>
  );
}

function AnnualCard({book, onExport}) {
  const years = [...new Set(book.buys.map(b => b.date.slice(0,4)))].sort().reverse();
  if (!years.length) years.push(isoDate().slice(0,4));
  const [picked, setYear] = useState('');
  const year = years.includes(picked) ? picked : years[0];
  const buys = purchasesForYear(book, year);
  const total = buys.reduce((sum, b) => sum + b.total, 0);
  const fees = tradesForYear(book,year).reduce((sum, b) => sum + b.fees, 0);
  return (
    <section className="card annualCard">
      <header><div><small>Rapport</small><h2>Jaaroverzicht</h2></div>
        <select aria-label="Jaar van het rapport" value={year} onChange={e => setYear(e.target.value)}>
          {years.map(value=><option key={value}>{value}</option>)}</select></header>
      <div className="annualTotal"><em>Totale inleg</em><strong>{money(total)}</strong></div>
      <dl className="annualStats">
        <div><dt>Kosten</dt><dd>{money(fees)}</dd></div><div><dt>Aankopen</dt><dd>{buys.length}</dd></div>
        <div><dt>Per maand (12 mnd.)</dt><dd>{money(total/12)}</dd></div>
      </dl>
      <button className="exportLink" onClick={() => onExport(year)}><Icon name="download"/>Exporteer jaaroverzicht</button>
    </section>
  );
}

function Costs({trades, add, review}) {
  const [month, setMonth] = useState('');
  const months = [...new Set(trades.map(t => t.date.slice(0,7)))].sort().reverse();
  const period = months.includes(month) ? month : '';
  const rows = trades.filter(t => t.date.startsWith(period));
  if (!rows.length) return <EmptyState title="Nog geen transacties" body="Je kostenoverzicht begint bij je eerste boeking." action="Transactie toevoegen" onAction={add}/>;
  let purchases = 0, sales = 0, gross = 0, unknown = 0;
  let missingBuy = false, missingSale = false, knownBuy = false, knownSale = false;
  const funds = new Map();
  for (const t of rows) {
    const known = feeKnown(t);
    const cost = known ? t.fees : 0;
    if (!known) {
      unknown++;
      if (isSale(t)) missingSale = true;
      else missingBuy = true;
    }
    if (known && isSale(t)) knownSale=true;
    if (known && !isSale(t)) knownBuy=true;
    if (isSale(t)) sales += cost;
    else purchases += cost;
    gross += t.qty * t.price;
    const fund = funds.get(t.ticker) || {ticker:t.ticker,count:0,fees:0,known:0};
    fund.count++;
    if (known) fund.known++;
    fund.fees += cost;
    funds.set(t.ticker, fund);
  }
  const total = purchases + sales;
  return <>
    <label>Periode <select value={period} onChange={e=>setMonth(e.target.value)}>
      <option value="">Alles</option>{months.map(m=><option key={m}>{m}</option>)}
    </select></label>
    <div className="costHeadline"><strong>{unknown===rows.length ? 'Onbekend' : money(total)}</strong>
      {!unknown && gross>0 && <span>{number(Math.round(total/gross*10000)/100)}% van bruto transactiewaarde</span>}
    </div>
    {unknown>0 ? <p className="sub">{unknown} boeking(en) zonder bevestigde kosten. Bij oudere boekingen kan nul ook een leeg kostenveld betekenen. Alleen bekende kosten zijn opgeteld. <button className="link" onClick={()=>review(period)}>Kosten aanvullen</button></p>
      : total===0 && <p className="sub">Geen kosten geboekt in deze periode.</p>}
    <p className="sub">Aankopen {missingBuy && !knownBuy ? 'Onbekend' : money(purchases)+(missingBuy?' bekend':'')} · Verkopen {missingSale && !knownSale ? 'Onbekend' : money(sales)+(missingSale?' bekend':'')}</p>
    <table className="costTable"><thead><tr><th>ETF</th><th>Transacties</th><th>Kosten</th></tr></thead>
      <tbody>{[...funds.values()].sort((a,b)=>b.fees-a.fees).map(f=><tr key={f.ticker}>
        <td>{f.ticker}</td><td>{f.count}</td><td>{f.known ? money(f.fees) : 'Onbekend'}</td>
      </tr>)}</tbody></table>
  </>;
}
function Chart({points,empty}){const [range,R]=useState('Alles'),[pick,P]=useState(null);
 const ts=d=>Date.parse(d+'T12:00:00Z'),end=points.length?ts(points.at(-1).d):0;
 const pts=points.filter(p=>range==='Alles'||ts(p.d)>=end-(range==='1M'?30:90)*86400000);
 const x=i=>pts.length===1?290:18+(ts(pts[i].d)-ts(pts[0].d))/(end-ts(pts[0].d)||1)*536;
 const max=Math.max(1,...pts.map(p=>p.v))*1.12,y=v=>156-125*v/max;
 const line=pts.map((p,i)=>(i?'H'+x(i)+'V':'M'+x(i)+' ')+y(p.v)).join(' ');
 function hover(e){const matrix=e.currentTarget.getScreenCTM();if(!matrix)return;const pos=new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse());let at=0;pts.forEach((p,i)=>{if(x(i)<=pos.x+2)at=i});P(at)}
 return <section className="card chart"><header><div><small>Historiek</small><h2>Geïnvesteerd vermogen</h2></div><div className="segments">{['1M','3M','Alles'].map(s=><button key={s} aria-pressed={s===range} onClick={()=>{R(s);P(null)}}>{s}</button>)}</div></header>{pts.length?<><p className="sub">Resterende inleg inclusief geboekte aankoopkosten</p><svg role="group" aria-label="Inleg op aankoopdatum" viewBox="0 0 620 175" onPointerMove={hover} onPointerDown={hover} onPointerLeave={()=>P(null)}><defs><linearGradient id="chartFill" x2="0" y2="1"><stop stopColor="#9ed7bb" stopOpacity=".25"/><stop offset="1" stopColor="#9ed7bb" stopOpacity=".01"/></linearGradient></defs>{[0,1,2].map(n=><g key={n}><path d={'M12 '+(156-n*58)+'h548'} stroke="#35473c" strokeDasharray="2 6"/><text x="612" y={159-n*58} textAnchor="end">{Math.round(n*58*max/125)} €</text></g>)}<path d={line+'V156H'+x(0)+'Z'} fill="url(#chartFill)"/><path d={line} fill="none" stroke="#a3d8b8" strokeWidth="2.8"/>{pts.map((p,i)=><circle key={p.d} tabIndex={0} aria-label={dateLabel(p.d)+' '+money(p.v)} onFocus={()=>P(i)} onBlur={()=>P(null)} cx={x(i)} cy={y(p.v)} r={pick===i?6:4} fill="#b7e5c4"/>)}{pts[pick]&&<g pointerEvents="none"><path d={'M'+x(pick)+' 8V156'} stroke="#b3d6c1" strokeDasharray="3 5"/><rect x={Math.max(4,Math.min(435,x(pick)-82))} y="2" width="172" height="24" rx="6" fill="#365242"/><text x={Math.max(4,Math.min(435,x(pick)-82))+86} y="18" textAnchor="middle">{dateLabel(pts[pick].d)} · {money(pts[pick].v)}</text></g>}</svg><div className="axis"><span>{dateLabel(pts[0].d)}</span><span>{dateLabel(pts.at(-1).d)}</span></div></>:empty}</section>}
export function Dashboard({edit,s,goal,saveGoal,book,add,review,detail,go,calendar,layout,setLayout,custom,C,profile,entries,select,notify,onExport,prepare,registerPlan}){
 const noBuys=<EmptyState title="Je eerste aankoop" body="Voeg een transactie toe om je inleg en verdeling te bekijken." action="Transactie toevoegen" onAction={add}/>;
 const planned=entries.filter(e=>e.kind==='Belegging').sort((a,b)=>a.date.localeCompare(b.date));
 const [market,setMarket]=useState(false);
 const quotes=new Map((book.quotes||[]).map(q=>[q.ticker,q]));
 const ready=s.held>0 && s.positions.every(p=>!p.qty || quotes.has(p.ticker));
 const valued=market && ready;
 const value=p=>valued ? p.qty*(quotes.get(p.ticker)?.price||0) : p.value;
 const sum=s.positions.reduce((n,p)=>n+value(p),0);
 const weight=p=>sum ? value(p)/sum : 0;
 let angle=0;
 const ring=s.positions.filter(p=>value(p)>0).map((p,i)=>{const a=angle;angle+=weight(p)*100;return colors[i%colors.length]+' '+a+'% '+angle+'%'}).join(',');
 const card=(title,small,content)=><section className="card"><small>{small}</small><h2>{title}</h2>{content}</section>;
 const widgets={
 'Kerncijfers':<section className="hero"><div><small>{profile.portfolio}</small><h2>Resterende inleg</h2><strong className="big">{money(s.total)}</strong><p><i/> Kostbasis van je huidige posities</p></div><div className="metrics">{[['Kosten sinds start',money(s.fees)],['Aandelen',number(s.qty)],['Aankopen sinds start',s.purchaseCount],['ETF’s in bezit',s.held]].map(([k,v])=><div key={k}><span>{k}</span><b>{v}</b></div>)}</div></section>,
 'Geïnvesteerd vermogen':<Chart points={s.daily} empty={noBuys}/>,
 'Allocatie':card('ETF-verdeling','Allocatie',s.held?<><label>Verdeling op <select value={valued?"markt":"inleg"} onChange={e=>setMarket(e.target.value==="markt")}><option value="inleg">Resterende inleg</option><option value="markt" disabled={!ready}>Koerswaarde</option></select></label><div className="alloc"><div className="ring" style={{background:'conic-gradient('+ring+')'}}><div><strong>{s.held}</strong><em>{s.held===1?'ETF':'ETF’s'}</em></div></div><div className="legend">{s.positions.map((p,i)=><button onClick={()=>select(p.ticker)} key={p.ticker}><i style={{background:colors[i%colors.length]}}/><span>{p.name}<em>{money(value(p))}</em></span><b>{percent(weight(p))}</b></button>)}</div></div><p className="sub">{valued?'Op basis van je handmatige EUR-koersen.':ready?'Gewicht op basis van inleg.':'Vul bij elke open positie een EUR-koers en koersdatum in voor de koersverdeling.'}</p></>:noBuys),
 'Inleg per maand':card('Inleg per maand','Aankopen',s.monthly.length?s.monthly.map(([m,v])=><div className="barrow" key={m}><div>{new Date(m+'-15T12:00:00').toLocaleDateString('nl-BE',{month:'long',year:'numeric'})}<b>{money(v)}</b></div><div className="bar"><i style={{width:100*v/Math.max(...s.monthly.map(x=>x[1]))+'%'}}/></div></div>):noBuys),
 'Doelverdeling':card('Werkelijk en beoogd','Strategie',<Rebalance summary={s} prepare={prepare} add={add} editTargets={()=>go('Portefeuille')}/>),
 'Recente transacties':card('Laatste transacties','Transacties',s.recent.length?<><Trades rows={s.recent.slice(0,4)} detail={detail} edit={edit}/><button className="link" onClick={()=>go('Transacties')}>Alle transacties bekijken</button></>:noBuys),
 'Kostenanalyse':card('Geboekte transactiekosten','Kostenanalyse',<Costs trades={book.buys} add={add} review={review}/>),
 'Doelbedrag':<GoalCard goal={goal} invested={s.total} saveGoal={saveGoal} notify={notify}/>,
 'Jaaroverzicht':<AnnualCard book={book} onExport={onExport}/>,
 'Agenda':calendar,
 'Geplande inleg':card('Geplande inleg','Planning',planned.length?<><strong className="stat">{money(planned.reduce((sum,e)=>sum+Number(e.amount),0))}</strong>{planned.slice(0,3).map(e=><div className="line plannedEntry" key={e.id}>
      <span>{e.title}<em>{dateLabel(e.date)}{e.amount && ' · '+money(+e.amount)}</em></span>
      <RegisterButton entry={e} onRegister={registerPlan}/>
    </div>)}</>:<EmptyState title="Nog geen inleg gepland" body="Zet je volgende belegging in de agenda." action="Naar agenda" onAction={()=>go('Agenda')}/>),
 'Aankoopritme':card('Aankoopritme','Historiek',s.recent.length?<><div className="line">Actieve maanden<b>{s.monthly.length}</b></div><div className="line">Gemiddeld per actieve maand<b>{money(s.grossInvested/s.monthly.length)}</b></div><div className="line">Gemiddeld per aankoop<b>{money(s.grossInvested/s.purchaseCount)}</b></div></>:noBuys)};
 return <><div className={custom ? "widgets editing" : "widgets"}>{layout.map((k,i)=><div key={k} className={'widget '+(widgetSizes[k] ?? 'normal')} data-group="widgets" data-idx={i}><div className="widgetTools" aria-hidden={!custom}><div className="widgetClip"><div className="widgetbar"><Handle label={k} group="widgets" index={i} move={j=>setLayout(reorder(layout,i,j))}/><b>{k}</b><button aria-label={'Verwijder widget '+k} onClick={()=>setLayout(layout.filter(v=>v!==k))} title={"Verwijder "+k}>×</button></div></div></div>{widgets[k]}</div>)}</div>{!layout.length&&!custom&&<EmptyState title="Je overzicht is leeg" body="Kies welke cijfers en grafieken je wilt volgen." action="Widgets kiezen" onAction={()=>C(true)}/>}<div className="layoutTools">{custom&&<><h2>Widgets toevoegen</h2><div className="actions">{Object.keys(widgets).filter(k=>!layout.includes(k)).map(k=><button key={k} onClick={()=>setLayout([...layout,k])}>＋ {k}</button>)}</div><p className="sub">Versleep de drie streepjes of gebruik de pijltjestoetsen.</p></>}<button aria-pressed={custom} onClick={()=>{C(!custom);if(custom)notify('Indeling bijgewerkt.')}}>{custom?'Indeling afronden':'Overzicht aanpassen'}</button></div></>
}
