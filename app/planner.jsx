'use client';
import {useState} from 'react';
import {Dialog,Handle,reorder,EmptyState} from './ui';
import {isoDate,dateLabel,money,tradeLabel} from './model';
const periods=['Week','Maand','3 maanden','Halfjaar','Jaar','Aangepast','Alles'];
const day=s=>new Date(s+'T12:00:00'),month=(d,n=0)=>new Date(d.getFullYear(),d.getMonth()+n,1,12),move=(d,n)=>new Date(d.getFullYear(),d.getMonth(),d.getDate()+n,12),monthName=d=>d.toLocaleDateString('nl-BE',{month:'long',year:'numeric'});
export function RegisterButton({entry, onRegister}) {
  return <button type="button" className="registerPlan" aria-label={'Registreer '+entry.title+' als aankoop'} onClick={()=>onRegister(entry)}>Registreren</button>;
}

export function Calendar({buys,entries,update,openBuy,registerPlan,settings,notify}){
 const [period,P]=useState('Maand'),[anchor,A]=useState(isoDate()),[from,F]=useState(isoDate()),[to,T]=useState(isoDate()),[draft,D]=useState(null);
 const all=[...entries,...buys.map((b,i)=>({id:'buy-'+i,date:b.date,kind:tradeLabel(b),title:b.name,note:b.note,amount:b.total,buy:b}))].sort((a,b)=>a.date.localeCompare(b.date));
 const counts=new Map();all.forEach(e=>counts.set(e.date,(counts.get(e.date)||0)+1));
 const a=day(anchor),span=({'3 maanden':3,Halfjaar:6,Jaar:12})[period]||1,start=period==='Week'?move(a,-((a.getDay()+6)%7)):month(a,-(a.getMonth()%span));
 const low=period==='Alles'?'':period==='Aangepast'?from:isoDate(start),high=period==='Alles'?'9999':period==='Aangepast'?to:isoDate(period==='Week'?move(start,6):move(month(start,span),-1));
 const visible=all.filter(e=>e.date>=low&&e.date<=high),manual=['Aangepast','Alles'].includes(period),single=['Week','Maand'].includes(period);
 const create=(date=isoDate())=>D({id:'',date,title:'',kind:'Belegging',ticker:'',amount:'',note:''});
 function jump(n){A(isoDate(period==='Week'?move(start,7*n):month(start,span*n)))}
 function save(e){e.preventDefault();const values=Object.fromEntries(new FormData(e.currentTarget));const entry={...draft,...values,title:values.title.trim(),id:draft.id||crypto.randomUUID()};if(!entry.title)return;update([...entries.filter(v=>v.id!==entry.id),entry]);A(entry.date);P('Maand');D(null);notify('Activiteit opgeslagen.')}
 const heat=d=>Math.min(counts.get(d)||0,3);
 return <section className="card agenda"><header><div><small>Planning</small><h2>Beleggingsagenda</h2></div><button onClick={()=>create()}>Activiteit plannen</button></header><div className="segments wrap">{periods.map(p=><button key={p} aria-pressed={p===period} onClick={()=>P(p)}>{p}</button>)}</div>
 {period==='Aangepast'&&<div className="fields"><label>Van<input type="date" value={from} max={to} onChange={e=>{if(e.target.value)F(e.target.value)}}/></label><label>Tot<input type="date" value={to} min={from} onChange={e=>{if(e.target.value)T(e.target.value)}}/></label></div>}
 <div className="calhead"><b>{manual?period==='Alles'?'Alle datums':'Gekozen periode':period==='Maand'?monthName(start):dateLabel(low)+' – '+dateLabel(high)}</b>{!manual&&<div><button aria-label="Vorige periode" onClick={()=>jump(-1)}>‹</button><button onClick={()=>A(isoDate())}>Vandaag</button><button aria-label="Volgende periode" onClick={()=>jump(1)}>›</button></div>}</div>
 {single?<div className="calgrid">{['Ma','Di','Wo','Do','Vr','Za','Zo'].map(x=><small key={x}>{x}</small>)}{Array.from({length:period==='Week'?7:Math.ceil((((start.getDay()+6)%7)+day(high).getDate())/7)*7},(_,i)=>{const d=move(start,i-(period==='Maand'?(start.getDay()+6)%7:0)),iso=isoDate(d);return <button key={iso} data-heat={heat(iso)} className={(iso<low||iso>high?'outside ':'')+(iso===isoDate()?'today':'')} aria-label={dateLabel(iso)+' · '+(counts.get(iso)||0)+' activiteiten · toevoegen'} onClick={()=>create(iso)}>{d.getDate()}<em>{counts.get(iso)||''}</em></button>})}</div>:<div className="months">{(manual?[...new Set(visible.map(e=>e.date.slice(0,7)))]:Array.from({length:span},(_,i)=>isoDate(month(start,i)).slice(0,7))).map(prefix=>{const m=day(prefix+'-01');return <button key={prefix} onClick={()=>{A(isoDate(m));P('Maand')}}>{monthName(m)}<span className="miniheat">{Array.from({length:move(month(m,1),-1).getDate()},(_,j)=>{const d=isoDate(move(m,j));return <i key={d} style={j?undefined:{gridColumnStart:(m.getDay()+6)%7+1}} data-heat={d>=low&&d<=high?heat(d):0}/>})}</span></button>})}</div>}
 <div className="heatkey">Activiteiten per dag {[0,1,2,3].map(n=><span key={n}><i data-heat={n}/>{n===3?'3+':n}</span>)}</div>{visible.length ? visible.map(entry => (
   <div className="agendaEntry" key={entry.id}>
     <button className="event row" onClick={()=>entry.buy ? openBuy(entry.buy) : D(entry)}>
       <time>{dateLabel(entry.date)}</time>
       <span><b>{entry.title}</b><em>{entry.kind}{entry.note ? ' · '+entry.note : ''}</em></span>
       <strong>{entry.amount ? money(+entry.amount) : '›'}</strong>
     </button>
     {entry.kind === 'Belegging' && <RegisterButton entry={entry} onRegister={registerPlan}/>}
   </div>
 )):<EmptyState title="Geen activiteiten in deze periode" body="Plan je volgende inleg of voeg een nieuwsmoment of notitie toe." action="Belegging plannen" onAction={()=>create()}/>}<button className="link" onClick={settings}>Agenda-abonnementen beheren</button>
 {draft&&<Dialog title={draft.id?'Activiteit bewerken':'Activiteit plannen'} close={()=>D(null)}><form onSubmit={save}><div className="fields"><label>Soort<select value={draft.kind} onChange={e=>D({...draft,kind:e.target.value,ticker:'',amount:''})}>{['Belegging','Nieuws','Earnings','Notitie','Activiteit'].map(k=><option key={k}>{k}</option>)}</select></label><label>Datum<input required name="date" type="date" defaultValue={draft.date}/></label><label className="wide">Titel<input required autoFocus name="title" defaultValue={draft.title} placeholder={draft.kind==='Belegging' ? 'Bijv. Maandelijkse inleg' : 'Bijv. Kwartaalresultaten'}/></label>{draft.kind==='Belegging'&&<><label>Ticker<input name="ticker" defaultValue={draft.ticker}/></label><label>Gepland bedrag (€)<input name="amount" type="number" step=".01" min="0" defaultValue={draft.amount}/></label></>}<label className="wide">Notities<textarea name="note" defaultValue={draft.note}/></label></div><footer>{draft.id&&<button type="button" className="danger" onClick={()=>{update(entries.filter(x=>x.id!==draft.id));D(null);notify('Activiteit verwijderd.')}}>Verwijderen</button>}<button type="button" onClick={()=>D(null)}>Annuleren</button><button className="primary">Opslaan</button></footer></form></Dialog>}</section>
}
export function Plan({rows,save,notify}){const [draft,D]=useState(null);
 return <section className="card"><header><div><small>Strategie</small><h2>Mijn beleggingsplan</h2></div>{draft===null&&<button onClick={()=>D(rows.map(r=>[...r]))}>Plan bewerken</button>}</header>
 {draft===null?(rows.length?rows.map(([t,v],i)=><article data-group="plan" data-idx={i} key={i}><Handle group="plan" index={i} move={j=>save(reorder(rows,i,j))} label={t}/><div><h3>{t}</h3><p>{v}</p></div></article>):<EmptyState title="Bepaal je eerste stap" body="Leg je doel en je aanpak vast." action="Stap toevoegen" onAction={()=>D([['','']])}/>):<form onSubmit={e=>{e.preventDefault();save(draft);D(null);notify('Beleggingsplan bijgewerkt.')}}>{draft.map(([t,v],i)=><article key={i} data-group="plan" data-idx={i}><Handle group="plan" index={i} move={j=>D(reorder(draft,i,j))} label={t||'stap'}/><div><label>Titel<input required value={t} onChange={e=>D(draft.map((r,j)=>i===j?[e.target.value,v]:r))}/></label><label>Beschrijving<textarea value={v} onChange={e=>D(draft.map((r,j)=>i===j?[t,e.target.value]:r))}/></label><button type="button" className="link danger" onClick={()=>D(draft.filter((_,j)=>i!==j))}>Stap verwijderen</button></div></article>)}<footer><button type="button" onClick={()=>D([...draft,['','']])}>＋ Stap</button><button type="button" onClick={()=>D(null)}>Annuleren</button><button className="primary">Plan opslaan</button></footer></form>}</section>}
