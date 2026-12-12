'use client';
import {useEffect,useRef,useState} from 'react';
import {empty,sample,summarize,money,number,dateLabel,tradeLabel,isSale,withTradeTags,tagChoices,feeKnown,isoDate} from './model';
import {useLocalSession,validBook,decode} from './session';
import {readBook} from './workbook';
import {Welcome,Icon,Mark,Toast,EmptyState,Dialog,TradeForm,TradeTags,ExportDialog,PortfolioDialog} from './ui';
import {CloudGate,cloudEnabled} from './cloud';
import {Calendar,Plan} from './planner';
import {Dashboard,initialLayout,Trades} from './dashboard';
const tabs=['Overzicht','Portefeuille','Transacties','Agenda','Instellingen'];
const defaults = {
  book: empty, session: '', profile: {name: 'Gebruiker', portfolio: 'Mijn portefeuille'},
  goal: null, entries: [], links: [], layout: initialLayout, compact: false, tab: tabs[0],
};
export default function Page() {
  if (cloudEnabled) return <CloudGate defaults={defaults} render={(local,account)=> <Workspace key={local.data.portfolioEpoch || local.data.session || 'start'} local={local} account={account}/>}/>;
  return <LocalPage/>;
}
function LocalPage() {
  const local = useLocalSession(defaults);
  if (local.status === 'laden') return <main className="welcome" aria-busy="true">Folio wordt geopend…</main>;
  return <Workspace key={local.data.portfolioEpoch || local.data.session || 'start'} local={local}/>;
}

function Workspace({local,account}) {
 const {book, session, profile, entries, links, layout, compact} = local.data;
 const restoredTab = local.data.tab === 'Beleggingsplan' ? 'Agenda' : local.data.tab;
 const tab = tabs.includes(restoredTab) ? restoredTab : tabs[0];
 const showTradeAction = tab === 'Overzicht' || tab === 'Portefeuille';
 const [welcome,W]=useState(!session),[busy,L]=useState(false),[toast,N]=useState(null),[modal,M]=useState(null);
 const [custom,C]=useState(false),[query,Q]=useState(''),[filter,F]=useState(''),[month,H]=useState(''),[sort,O]=useState('recent');
 const [tag,setTag]=useState('');
 function clearFilters() { setMissing(false); Q(''); F(''); H(''); setTag(''); }
 const [missing,setMissing]=useState(false);
 const currentBook=useRef(book);currentBook.current=book;
 const seenRevision=useRef(local.revision);
 useEffect(()=>{
   if(seenRevision.current===local.revision)return;
   seenRevision.current=local.revision;
   M(open=>open?.type==='edit' ? open : null);
 },[local.revision]);
 const backupInput=useRef(null);
 function downloadBackup() {
   const url=URL.createObjectURL(new Blob([JSON.stringify({version:1,data:local.data},null,2)],{type:'application/json'}));
   const link=document.createElement('a');link.href=url;link.download='Folio-backup-'+isoDate()+'.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
 }
 async function readBackup(event) {
   const file=event.target.files?.[0];event.target.value='';
   if (!file) return;
   try { M({type:'restore',data:decode(await file.text())}); }
   catch { notify('Deze back-up bevat geen geldige Folio-sessie.','error'); }
 }
 const B = book => local.patch({book}), E = entries => local.patch({entries});
 const P = profile => local.patch({profile}), G = layout => local.patch({layout});
 const K = links => local.patch({links}), U = compact => local.patch({compact});
 const storageLabel = {hersteld: 'Sessie hersteld', opgeslagen: 'Lokaal opgeslagen',
   conflict: 'Niet opgeslagen · andere sessieversie', onbeschikbaar: 'Niet opgeslagen op dit apparaat'}[local.status];
 const openExport = year => M({type: 'export', year});
 const picker=useRef(null);const s=summarize(book);
 const notify=(msg,kind='success')=>N({msg,kind}),go=t=>{if(tab!==t)local.patch({tab:t});M(null);window.scrollTo(0,0)},close=()=>M(null),add=()=>M({type:'new'}),detail=b=>M({type:'detail',b}),position=ticker=>M({type:'position',ticker});
 function registerPlan(entry) {
   M({type:'new', planned:entry});
 }
 function saveTrade(trade) {
   const original = modal?.original;
   const current=original && book.buys.find(row=>row.id===original.id);
   if (original && (!current || Object.keys(original).some(key=>JSON.stringify(original[key])!==JSON.stringify(current[key]))))
     return 'Deze boeking is intussen gewijzigd of verwijderd. Open ze opnieuw.';
   const buys = original ? book.buys.map(row => row.id === original.id ? {...row,...trade} : row) : [...book.buys, trade];
   const next = {...book, buys};
   const invalid = summarize(next).invalidSale;
   if (invalid) return 'Onvoldoende aandelen voor de verkoop van '+invalid.ticker+' op '+dateLabel(invalid.date)+'. Controleer ticker, datum en aantal.';
   if (original) {
     if (!local.patch({book:next}, {requireStorage:true})) return 'Opslaan mislukt. Controleer je lokale sessie.';
     close();
     notify('Transactie bijgewerkt.');
     return;
   }
   if (modal?.planned) {
     const entry = modal.planned;
     if (!entries.some(e=>e.id===entry.id && e.kind==='Belegging') || entry.kind !== 'Belegging') return 'Open de geplande belegging opnieuw vanuit de agenda.';
     const changes = {book:next, entries:entries.filter(item => item.id !== entry.id)};
     if (!local.patch(changes, {requireStorage:true})) return 'Registreren is niet gelukt. Controleer de lokale opslag en de actuele planning.';
   } else if (!B(next)) return 'De sessie is gewijzigd. Open de transactie opnieuw.';
   close();
   notify(tradeLabel(trade) + ' toegevoegd.');
 }
 function editTrade(original) { M({type:'edit',original}); }
 const undoKey=local.storageKey+'.undo';
 const epoch=local.data.portfolioEpoch ?? null;
 function forgetUndo() {
   try { sessionStorage.removeItem(undoKey); } catch {}
 }
 function offerUndo(record) {
   N({msg:'Transactie verwijderd.',kind:'info',expires:record.expires,action:()=>{
     const live=currentBook.current;
     const snapshot=record.trade;
     if (Date.now()>=record.expires || record.epoch!==epoch || live.buys.some(t=>t.id===snapshot.id)) {
       forgetUndo();notify('Herstellen is niet meer beschikbaar.','info');return;
     }
     const buys=live.buys.slice();
     const after=buys.findIndex(t=>t.id===record.after);
     const before=buys.findIndex(t=>t.id===record.before);
     const at=after>=0 ? after : before>=0 ? before+1 : Math.min(record.index,buys.length);
     buys.splice(at,0,snapshot);
     const restored={...live,buys};
     if (summarize(restored).invalidSale) {notify('Herstellen zou een verkoop ongeldig maken.','error');return}
     if (local.patch({book:restored},{requireStorage:true})) {
       forgetUndo();notify('Transactie hersteld.');
     } else notify('Herstellen mislukt. Controleer de lokale opslag.','error');
   }});
 }
 useEffect(()=>{
   try {
     const record=JSON.parse(sessionStorage.getItem(undoKey));
     if(record?.trade && record.epoch===epoch && session && record.expires>Date.now() && !book.buys.some(t=>t.id===record.trade.id)) offerUndo(record);
     else forgetUndo();
   } catch {forgetUndo()}
 },[undoKey,epoch]);
 function deleteTrade(trade) {
   const index=book.buys.findIndex(item=>item.id===trade.id);
   if(index<0){close();notify('Deze transactie is al verwijderd.','info');return}
   const next={...book,buys:book.buys.filter(item=>item.id!==trade.id)};
   if (summarize(next).invalidSale) {
     M({type:'detail', b:trade, error:'Een latere verkoop gebruikt deze aandelen. Verwijder eerst de bijbehorende verkoop.'});
     return;
   }
   if(local.patch({book:next},{requireStorage:true})) {
     const record={trade:book.buys[index],index,before:book.buys[index-1]?.id,after:book.buys[index+1]?.id,
       epoch,expires:Date.now()+10000};
     try {sessionStorage.setItem(undoKey,JSON.stringify(record))} catch {}
     close();offerUndo(record);
   } else notify('Verwijderen mislukt. Controleer de lokale opslag.','error');
 }
 function start(data, source) {
   if (!local.patch({portfolioEpoch:crypto.randomUUID(), book:withTradeTags(data), session:source, entries:[], tab:tabs[0]})) return;
   W(false); M(null); C(false); clearFilters(); O('recent'); window.scrollTo(0,0);
 }
 function requestStart(data, source) {
   if (session) M({type:'replace', data, source});
   else start(data, source);
 }
 async function importFile(e) {
   const input=e.target, file=input.files?.[0];
   if (!file) return;
   L(true);
   try {
     const nextBook = await readBook(file);
     if (!validBook(nextBook)) throw new Error('Controleer de cijfers in de werkmap. Een aankoop of doelgewicht bevat een ongeldige waarde.');
     M({type:'import',data:nextBook});
   }
   catch (err) { notify(err.message || 'Kies een geldige Excelwerkmap.', 'error'); }
   finally { L(false); input.value=''; }
 }
 function clearSession() {
   if (!local.remove()) notify('Wissen is niet gelukt. Controleer de lokale opslag van je browser.', 'error');
 }
 const clearDialog = modal?.type === 'clear' && (
   <Dialog title="Sessie wissen?" sub="Lokale opslag" close={close}>
     <p>Je verwijdert de transacties, ETF’s, het plan, je profiel, je indeling en je agenda {account ? 'uit dit account en van de gekoppelde apparaten zodra ze synchroniseren' : 'uit deze browser'}. Je oorspronkelijke Excelbestand blijft bewaard.</p>
     <footer><button onClick={close}>Annuleren</button><button className="danger" onClick={clearSession}>Sessie wissen</button></footer>
   </Dialog>
 );
 if (local.status === 'beschadigd') return <main className="welcome"><section className="card">
   <h1>Sessie kan niet worden geopend</h1><p>De lokale gegevens zijn onleesbaar of komen uit een andere versie van Folio. Je kunt ze wissen om opnieuw te starten.</p>
   <button onClick={()=>M({type:'clear'})}>Sessie wissen</button>{clearDialog}<Toast item={toast} clear={()=>N(null)}/></section></main>;
 const rows = tab === 'Transacties' ? s.recent.filter(trade =>
   (!missing || !feeKnown(trade)) && (!filter || trade.ticker === filter) &&
   (!month || trade.date.startsWith(month)) &&
   (!tag || trade.tags.includes(tag)) &&
   [trade.ticker, trade.name, trade.note, ...trade.tags].join(' ').toLowerCase().includes(query.trim().toLowerCase())
 ).sort((a,b) => sort === 'oud' ? a.date.localeCompare(b.date) : sort === 'hoog' ? b.total-a.total : 0) : [];
 const calendar=<Calendar buys={book.buys} entries={entries} update={E} openBuy={detail} registerPlan={registerPlan} settings={()=>go('Instellingen')} notify={notify}/>;
 const selected=s.positions.find(p=>p.ticker===modal?.ticker),b=modal?.b && book.buys.find(t=>t.id===modal.b.id);
 const noTrades=<EmptyState title="Je eerste transactie" body="Registreer een aankoop. Je inleg, posities en grafieken volgen automatisch." action="Transactie toevoegen" onAction={add}/>;
 function navigateFromSidebar(destination){
  if(welcome && !session)start(sample(),'Voorbeelddata');
  W(false);
  go(destination);
 }
 const sidebar=<aside><div className="brand word"><Mark/><span>Folio.</span></div><nav>{tabs.slice(0,-1).map(t=><button key={t} aria-label={t} aria-current={!welcome&&t===tab?'page':undefined} title={t} onClick={()=>navigateFromSidebar(t)}><Icon name={t}/><span>{t}</span></button>)}</nav><button className="account" aria-current={!welcome && tab==='Instellingen' ? 'page' : undefined} title="Profiel en instellingen" aria-label="Profiel en instellingen" onClick={()=>navigateFromSidebar('Instellingen')}><span className="avatar">{profile.name[0]}</span><span>{profile.name}<em>Instellingen</em></span></button></aside>;
 return <><input type="file" ref={backupInput} hidden accept=".json" onChange={readBackup}/><input ref={picker} type="file" accept=".xlsx" hidden onChange={importFile}/>{welcome?<div className="shell welcomeShell">{sidebar}<Welcome busy={busy} resume={session ? ()=>W(false) : null} portfolio={profile.portfolio} restore={()=>backupInput.current.click()}
   demo={()=>requestStart(sample(),'Voorbeelddata')} open={()=>picker.current.click()} markEmpty={()=>requestStart({...empty},'Lege start')}/></div>:<div className={'shell '+(compact?'compact':'')}>{sidebar}<main className="workspace"><header className="pageTitle"><div><div className="sourceLine"><button className="portfolioSwitch" aria-haspopup="dialog" aria-label={'Portefeuilles bekijken: '+profile.portfolio} onClick={()=>M({type:'portfolios'})}><Icon name="Portefeuille"/><span>{profile.portfolio}</span><Icon name="chevron"/></button><small>{session==='Eigen bestand'?book.file:session}</small><small className={'storageStatus '+local.status} role="status">{storageLabel}</small></div><h1>{tab==='Overzicht'?'Portefeuilleoverzicht':tab}</h1></div></header>
 {showTradeAction && <button className="primary addTrade" aria-label="Transactie toevoegen" title="Transactie toevoegen" onClick={add}><Icon name="plus"/></button>}
 {tab==='Overzicht'&&<Dashboard edit={editTrade} s={s} goal={local.data.goal} saveGoal={goal=>local.patch({goal})} book={book} add={add} review={period=>{clearFilters();H(period);setMissing(true);go('Transacties')}} detail={detail} go={go} calendar={calendar} layout={layout} setLayout={G} custom={custom} C={C} profile={profile} entries={entries} select={position} notify={notify} onExport={openExport} registerPlan={registerPlan} prepare={suggestion=>M({type:'new',suggestion})}/>}
 {tab==='Portefeuille' && <section className="card">
   <header><div><small>ETF-beheer</small><h2>Posities</h2></div><button onClick={()=>M({type:'fund'})}><Icon name="plus"/>ETF toevoegen</button></header>
   {s.positions.length ? s.positions.map(p => (
     <button className="row fundRow" key={p.ticker} onClick={()=>position(p.ticker)}>
       <span className="rowName"><b>{p.name}</b><em>{p.ticker} · {number(p.qty)} st.</em></span>
       <span className="fundWeights"><b>{s.total ? number(Math.round(1000*p.value/s.total)/10) : 0}% van inleg</b>
         <em>{p.target == null ? 'Geen doelgewicht' : 'Doel '+number(p.target*100)+'%'}</em></span>
       <span className="amount">{money(p.value)}</span>
     </button>
   )) : <EmptyState title="Welke ETF wil je volgen?" body="Voeg je eerste ETF toe. Je kunt meteen een doelgewicht kiezen." action="ETF toevoegen" onAction={()=>M({type:'fund'})}/>}
   <button className="link" onClick={()=>go('Transacties')}>Alle transacties bekijken</button>
 </section>}
 {tab==='Transacties' && <section className="card">
   <header><div><small>Historiek</small><h2>Alle transacties</h2></div></header>
   <div className="filters">{missing && <button onClick={()=>setMissing(false)}>Onbevestigde kosten ×</button>}
     <input aria-label="Zoek transacties" type="search" placeholder="Zoek op ETF, notitie of tag" value={query} onChange={e=>Q(e.target.value)}/>
     <select aria-label="Filter ETF" value={filter} onChange={e=>F(e.target.value)}><option value="">Alle ETF’s</option>{s.positions.map(p=><option key={p.ticker}>{p.ticker}</option>)}</select>
     <select aria-label="Filter maand" value={month} onChange={e=>H(e.target.value)}><option value="">Alle maanden</option>{[...new Set(s.recent.map(t=>t.date.slice(0,7)))].map(m=><option key={m}>{m}</option>)}</select>
     <select aria-label="Filter op tag" value={tag} onChange={e=>setTag(e.target.value)}><option value="">Alle tags</option>{tagChoices.map(choice=><option key={choice}>{choice}</option>)}</select>
     <select aria-label="Sortering" value={sort} onChange={e=>O(e.target.value)}><option value="recent">Nieuwste eerst</option><option value="oud">Oudste eerst</option><option value="hoog">Hoogste bedrag</option></select>
   </div>
   {rows.length ? <Trades rows={rows} detail={detail} edit={editTrade}/> : book.buys.length
     ? <EmptyState title="Geen transacties gevonden" body="Geen enkele transactie voldoet aan deze filters." action="Filters wissen" onAction={clearFilters}/>
     : noTrades}
 </section>}
 {tab==='Agenda' && <>{calendar}<Plan rows={book.plan} save={plan=>B({...book,plan})} notify={notify}/></>}
 {tab==='Instellingen'&&<div className="settings"><section className="card"><small>Account</small><h2>Profiel</h2><form onSubmit={e=>{e.preventDefault();const d=new FormData(e.target);P({name:d.get('name').trim(),portfolio:d.get('portfolio').trim()});notify('Profiel bijgewerkt.')}}><div className="fields"><label>Weergavenaam<input required pattern=".*\S.*" maxLength="40" name="name" defaultValue={profile.name}/></label><label>Portefeuillenaam<input required pattern=".*\S.*" maxLength="48" name="portfolio" defaultValue={profile.portfolio}/></label></div><footer><button>Profiel opslaan</button></footer></form><label className="check"><input type="checkbox" checked={compact} onChange={e=>{U(e.target.checked);notify('Weergave aangepast.')}}/>Compacte tabellen</label></section><section className="card"><small>Gegevens</small><h2>Werkmap</h2><p>{book.file||'Lege portefeuille'}</p>{book.checks.map(v=><p className="sub" key={v}>{v}</p>)}<p className="sub">Een nieuwe werkmap vervangt de gegevens in deze sessie.</p><div className="actions"><button disabled={busy} aria-busy={busy} onClick={()=>picker.current.click()}>{busy?'Bestand openen…':'Open Excelbestand'}</button><button onClick={()=>openExport()}><Icon name="download"/>Exporteer</button><button className="link" onClick={()=>W(true)}>Naar startscherm</button></div><div className="localSettings"><h3>Back-up en herstel</h3><div className="actions"><button onClick={downloadBackup}>Back-up downloaden</button><button onClick={()=>backupInput.current.click()}>Back-up herstellen</button></div>
   {account && <><h3>Privéaccount</h3><p role="status">{account.status}</p><button onClick={account.logout}>Afmelden</button></>}
   <h3>Lokale sessie</h3>
   {local.status==='conflict' ? <><p>Een ander tabblad heeft de opgeslagen sessie gewijzigd of gewist. Je eigen wijzigingen blijven hier beschikbaar. Je kunt je transacties en ETF’s eerst exporteren.</p>
     <button onClick={()=>M({type:'reopen'})}>Opgeslagen versie openen</button></>
   : local.status==='onbeschikbaar' ? <><p>De browser kon je wijzigingen niet bewaren. Maak zo nodig ruimte vrij en probeer opnieuw.</p>
     <button onClick={()=>local.patch({})}>Opnieuw opslaan</button></>
   : <p>Folio bewaart wijzigingen automatisch in deze browser.</p>}
   <button className="danger" onClick={()=>M({type:'clear'})}>Sessie wissen</button></div>{book.instructions.length>0&&<details><summary>Instructies uit Excel</summary>{book.instructions.map(([t,v],i)=><p key={i}><b>{t}</b><br/>{v}</p>)}</details>}</section><section className="card wide"><small>Agenda</small><h2>Agenda-abonnementen</h2><p className="sub">Bewaar een abonnementslink in deze sessie. Automatisch inladen volgt later.</p><form onSubmit={e=>{e.preventDefault();const d=new FormData(e.target);K([...links,{id:crypto.randomUUID(),name:d.get('name'),url:d.get('url')}]);e.target.reset();notify('Agenda als concept toegevoegd.')}}><div className="fields"><label>Naam van de agenda<input required name="name" placeholder="Bijv. Bedrijfsresultaten"/></label><label>Abonnementslink<input type="url" required pattern="(https?|webcal)://.+" name="url" placeholder="webcal://…"/></label></div><footer><button>Link toevoegen</button></footer></form>{links.map(l=><div className="line" key={l.id}><span>{l.name}<em>{l.url} · Concept</em></span><button onClick={()=>{K(links.filter(k=>k!==l));notify('Abonnement verwijderd.')}}>Verwijderen</button></div>)}</section></div>}
 </main><nav className="mobileNav">{tabs.map(t=><button aria-current={tab===t?'page':undefined} key={t} onClick={()=>go(t)}><Icon name={t}/>{t==='Instellingen'?'Profiel':t}</button>)}</nav></div>}
 {clearDialog}
 {modal?.type==='restore' && <Dialog title="Back-up herstellen?" close={close}><p>{modal.data.profile.portfolio} · {modal.data.book.buys.length} transacties · {modal.data.book.funds.length} ETF’s · {modal.data.entries.length} agenda-items.</p><p>De volledige huidige sessie wordt vervangen.</p><footer><button onClick={close}>Annuleren</button><button onClick={()=>{if(local.patch({...modal.data,portfolioEpoch:crypto.randomUUID()},{requireStorage:true})){W(false);clearFilters();close();notify('Back-up hersteld.')}else notify('Herstellen mislukt.','error')}}>Herstellen</button></footer></Dialog>}
 {modal?.type==='import' && <Dialog title="Werkmap controleren" close={close}><p>{modal.data.file} · {modal.data.buys.length} aankopen · {modal.data.funds.length} ETF’s.</p>{modal.data.checks.map((v,i)=><p key={i} className="sub">{v}</p>)}<p>Importeren vervangt je werkmap en geplande activiteiten.</p><footer><button onClick={close}>Annuleren</button><button onClick={()=>start(modal.data,'Eigen bestand')}>Importeren</button></footer></Dialog>}
 {modal?.type==='reopen' && <Dialog title="Opgeslagen versie openen?" close={close}>
   <p>De onopgeslagen wijzigingen in dit tabblad gaan verloren. Als de sessie elders is gewist, keer je terug naar het startscherm.</p>
   <footer><button onClick={close}>Annuleren</button><button onClick={()=>{if(!local.reopen())close();}}>Opgeslagen versie openen</button></footer>
 </Dialog>}
 {modal?.type==='replace' && <Dialog title="Portefeuillegegevens vervangen?" close={close}>
   <p>Je huidige transacties, ETF’s, plan en agenda-items worden vervangen door {modal.source==='Eigen bestand' ? modal.data.file : modal.source==='Lege start' ? 'een lege portefeuille' : 'de voorbeeldportefeuille'}. Je profiel, indeling en agendalinks blijven bewaard.</p>
   <footer><button onClick={close}>Annuleren</button><button className="danger" onClick={()=>start(modal.data,modal.source)}>Gegevens vervangen</button></footer>
 </Dialog>}
 {modal?.type==='export' && <ExportDialog book={book} close={close} year={modal.year} notify={notify}/>}
 {modal?.type==='portfolios' && <PortfolioDialog name={profile.portfolio} close={close}/>}
 {['new','edit'].includes(modal?.type)&&<TradeForm original={modal.original} funds={s.positions} close={close} suggestion={modal.suggestion} planned={modal.planned} save={saveTrade}/>}
 {modal?.type==='detail'&&b&&<Dialog title={b.name} sub={tradeLabel(b)+' · '+dateLabel(b.date)} close={close}><div className="detailAmount">{money(b.total)}<em>{isSale(b) ? 'Opbrengst na kosten' : 'Geboekt totaalbedrag'}</em></div>{[[number(b.qty)+' aandelen × '+number(b.price)+' €',money(b.qty*b.price)],['Extra kosten',money(b.extra)],['Automatische kosten',money(b.automatic)],['Geboekte kosten',feeKnown(b)?money(b.fees):'Onbekend']].map(([k,v])=><div className="line" key={k}>{k}<b>{v}</b></div>)}{!isSale(b)&&Math.abs(b.total-b.price*b.qty-b.fees)>.005&&<p className="hint">Excel telt extra en automatische kosten samen in het kostenveld. Het geboekte aankoopbedrag gebruikt slechts een deel daarvan.</p>}{s.realized.has(b.id)&&<section><h3>Gerealiseerd resultaat</h3><div className="line">Toegerekende kostbasis<b>{money(s.realized.get(b.id).basis)}</b></div><div className="line">Resultaat na kosten<b className={s.realized.get(b.id).result>=0?'positive':'negative'}>{money(s.realized.get(b.id).result)}</b></div></section>}<section className="tradeNote"><header><h3>Notitie</h3><TradeTags tags={b.tags}/></header><p>{b.note||'Geen notitie bij deze transactie.'}</p></section>{modal.error&&<p className="hint negative" role="alert">{modal.error}</p>}<footer><button onClick={()=>editTrade(b)}>Bewerken</button><button className="danger" onClick={()=>deleteTrade(b)}>Transactie verwijderen</button><button onClick={close}>Sluiten</button></footer></Dialog>}
 {modal?.type==='position'&&selected&&<Dialog title={selected.name} sub={selected.ticker} close={close}><div className="detailAmount">{money(selected.value)}<em>Geïnvesteerd</em></div>{[['Aantal aandelen',number(selected.qty)],['Gemiddelde aankoopkoers',selected.qty?money(selected.principal/selected.qty):'—']].map(([k,v])=><div className="line" key={k}>{k}<b>{v}</b></div>)}<form onSubmit={e=>{e.preventDefault();const d=new FormData(e.target);const quote={ticker:selected.ticker,price:Number(d.get('price')),date:d.get('date')};if(B({...book,quotes:[...(book.quotes||[]).filter(q=>q.ticker!==selected.ticker),quote]}))notify('Koers opgeslagen.')}}><h3>Handmatige koers</h3><div className="fields"><label>Koers (€)<input required type="number" step="any" min=".00000001" name="price" defaultValue={book.quotes?.find(q=>q.ticker===selected.ticker)?.price}/></label><label>Koersdatum<input required type="date" name="date" max={isoDate()} defaultValue={book.quotes?.find(q=>q.ticker===selected.ticker)?.date||isoDate()}/></label></div><button>Koers opslaan</button></form>
 {book.quotes?.filter(q=>q.ticker===selected.ticker).map(q=><div className="line" key={q.ticker}>Koerswaarde op {dateLabel(q.date)}<b>{money(q.price*selected.qty)}</b></div>)}<h3>Transacties</h3>{s.recent.some(t=>t.ticker===selected.ticker)?<Trades rows={s.recent.filter(b=>b.ticker===selected.ticker)} detail={detail} edit={editTrade}/>:noTrades}<footer><button onClick={()=>M({type:'fund',ticker:selected.ticker})}>ETF bewerken</button>{!s.recent.some(t=>t.ticker===selected.ticker)&&<button className="danger" onClick={()=>{B({...book,funds:book.funds.filter(f=>f.ticker!==selected.ticker),quotes:(book.quotes||[]).filter(q=>q.ticker!==selected.ticker)});close();notify('ETF verwijderd.')}}>ETF verwijderen</button>}</footer></Dialog>}
 {modal?.type==='fund'&&<Dialog title={selected?'ETF bewerken':'ETF toevoegen'} close={close}><form onSubmit={e=>{e.preventDefault();const d=new FormData(e.target),ticker=String(d.get('ticker')).trim(),name=d.get('name').trim(),target=d.get('target')===''?null:Number(d.get('target'))/100;if(!selected&&s.positions.some(p=>p.ticker.toLowerCase()===ticker.toLowerCase())){notify('Deze ticker bestaat al. Open de ETF om die te bewerken.','error');return}B({...book,funds:[...book.funds.filter(f=>f.ticker!==ticker),{ticker,name,target}]});close();notify('ETF opgeslagen.')}}><div className="fields"><label>Naam<input required name="name" defaultValue={selected?.name} pattern=".*\S.*"/></label><label>Ticker<input required readOnly={!!selected} name="ticker" defaultValue={selected?.ticker} pattern=".*\S.*"/></label><label>Doelgewicht (%)<input type="number" step=".01" min="0" max="100" name="target" defaultValue={selected?.target!=null?selected.target*100:''}/></label></div><footer><button type="button" onClick={close}>Annuleren</button><button className="primary">Opslaan</button></footer></form></Dialog>}
 <Toast item={toast} clear={()=>N(null)}/></>
}
