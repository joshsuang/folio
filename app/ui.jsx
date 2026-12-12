'use client';
import {useEffect,useRef,useState} from 'react';
import {money,number,dateLabel,isoDate,portfolioCsv,csvFilename,tradesForYear,tagChoices,cleanTags,feeKnown} from './model';
export const glyphs={Overzicht:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',Portefeuille:'M3 7l9-4 9 4-9 4z M3 12l9 4 9-4 M3 17l9 4 9-4',Transacties:'M3 7h17m-4-4 4 4-4 4 M21 17H4m4-4-4 4 4 4',Agenda:'M4 5h16v16H4z M8 3v4m8-4v4 M4 10h16 M8 14h2m4 0h2',Instellingen:'M3 7h6m4 0h8M3 17h10m4 0h4 M9 4v6m4 4v6',download:'M12 3v12m-5-5 5 5 5-5 M4 16v4h16v-4',chevron:'m7 10 5 5 5-5',plus:'M12 5v14 M5 12h14',grip:'M4 6h16M4 12h16M4 18h16',file:'M5 3h9l5 5v13H5z M14 3v6h5 M8 14h8 M8 17h6',close:'M5 5l14 14M19 5L5 19',check:'M4 12l5 5L20 6',chart:'M3 3v18h18M6 17l4-5h4l5-7'};
export function Icon({name}){return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d={glyphs[name]}/></svg>}
export const markSvg='<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 48 48"><rect x="1" y="1" width="46" height="46" rx="13" fill="#192d24" stroke="#516a58"/><text x="8" y="36" font-family="Georgia,serif" font-size="39" font-style="italic" fill="#e1eadc">F</text><circle cx="35" cy="34" r="3" fill="#c6a575"/></svg>';
export function Mark(){return <img className="mark" alt="Folio" src={'data:image/svg+xml,'+encodeURIComponent(markSvg)}/>}
export function EmptyState({title,body,action,onAction}){return <div className="empty"><Icon name="chart"/><strong>{title}</strong><p>{body}</p><button onClick={onAction}>{action}</button></div>}
export function Toast({item,clear}){useEffect(()=>{if(item){const id=setTimeout(clear,item.expires ? Math.max(0,item.expires-Date.now()) : 4500);return()=>clearTimeout(id)}},[item]);return item?<div className={'toast '+item.kind} role={item.kind==='error'?'alert':'status'}><span>{item.kind==='success'?'✓':item.kind==='error'?'!':'i'}</span>{item.msg}{item.action && <button className="undoTrade" onClick={item.action}>Herstellen</button>}<button aria-label="Melding sluiten" onClick={clear}><Icon name="close"/></button></div>:null}
export function Dialog({title,sub,children,close}){const ref=useRef(null);useEffect(()=>{const el=ref.current;el.showModal();el.querySelector('[data-initial-focus]')?.focus();return()=>el.close()},[]);return <dialog ref={ref} aria-label={title} onCancel={e=>{e.preventDefault();close()}}><header><div>{sub&&<small>{sub}</small>}<h2>{title}</h2></div><button className="iconOnly" aria-label="Sluiten" onClick={close}><Icon name="close"/></button></header>{children}</dialog>}
export function reorder(items,from,to){if(to<0||to>=items.length||from===to)return items;const next=[...items];next.splice(to,0,...next.splice(from,1));return next}
export function Handle({group,index,move,label}){
 const ref=useRef(null);
 function finish(apply){const drag=ref.current;if(!drag)return;cancelAnimationFrame(drag.frame);drag.target?.classList.remove('dropTarget');ref.current=null;if(apply&&drag.target)move(Number(drag.target.dataset.idx))}
 useEffect(()=>()=>finish(false),[]);
 function frame(){const drag=ref.current;if(!drag)return;const y=drag.y;if(y<65||y>innerHeight-65)window.scrollBy(0,y<65?-12:12);const t=document.elementFromPoint(drag.x,y)?.closest('[data-group="'+group+'"]');if(t!==drag.target){drag.target?.classList.remove('dropTarget');t?.classList.add('dropTarget');drag.target=t}drag.frame=requestAnimationFrame(frame)}
 return <button type="button" className="grip" aria-label={'Verplaats '+label} title="Versleep of gebruik de pijltjestoetsen" onPointerDown={e=>{if(e.button!==0)return;e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId);ref.current={x:e.clientX,y:e.clientY};frame()}} onPointerMove={e=>{if(ref.current)Object.assign(ref.current,{x:e.clientX,y:e.clientY})}} onPointerUp={e=>{if(ref.current){cancelAnimationFrame(ref.current.frame);Object.assign(ref.current,{x:e.clientX,y:e.clientY});frame()}finish(true)}} onPointerCancel={()=>finish(false)} onKeyDown={e=>{if(e.key.startsWith('Arrow')){e.preventDefault();move(index+(['ArrowLeft','ArrowUp'].includes(e.key)?-1:1))}}}><Icon name="grip"/></button>
}
export function Welcome({demo,open,busy,markEmpty,resume,portfolio,restore}){return <main className="welcome"><header><div className="word"><Mark/>Folio<span>.</span></div></header><div className="welcomeGrid"><section><small>Persoonlijke ETF-tracker</small><h1>Je portefeuille,<br/><i>in één oogopslag.</i></h1><p>Volg je inleg, vergelijk je ETF-verdeling met je doel en plan je volgende aankoop.</p><div className="welcomeActions">{resume && <button className="primary" onClick={resume}>Verder met {portfolio}</button>}<button className={resume?'':'primary'} onClick={demo}>Probeer met voorbeelddata</button><button disabled={busy} aria-busy={busy} onClick={open}><Icon name="file"/>{busy?'Bestand openen…':'Open eigen Excelbestand'}</button></div><button className="link" onClick={markEmpty}>Start met een lege portefeuille</button><button className="link" onClick={restore}>Back-up herstellen</button></section><div className="coverArt" aria-hidden="true">
 <div className="artOrbit"/>
 <svg viewBox="0 0 400 320" fill="none">
   <path d="M29 240H104Q108 240 108 236V209H184Q188 209 188 205V164H263Q267 164 267 160V122H346Q350 122 350 118V88" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round"/>
   <circle cx="350" cy="88" r="2.5" fill="var(--gold)"/>
 </svg>
</div></div></main>}
export function TradeForm({funds, save, close, suggestion, planned, original}) {
  const [kind, setKind] = useState(original?.kind || suggestion?.action || 'buy');
  const [qty, setQty] = useState(original?.qty ?? suggestion?.suggestedQty ?? ''), [price, setPrice] = useState(original?.price ?? ''), [fee, setFee] = useState(original && feeKnown(original) ? original.fees : '');
  const [error,setError] = useState('');
  const selling = kind === 'sale';
  const gross = Number(qty) * Number(price);
  const fees = Number(fee);
  // Een Excel-boeking kan een eigen nettototaal hebben. Bewaar het verschil met de standaardformule.
  const feeSign = selling ? -1 : 1;
  const total = original ? original.total + (gross - original.price * original.qty) +
    feeSign * (fees - original.fees) : gross + feeSign * fees;
  function submit(e) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const input = data.get('ticker').trim();
    const fund = funds.find(f => f.ticker.toLowerCase() === input.toLowerCase());
    if (!input || !Number.isFinite(total)) { setError('Controleer de ticker, het aantal en de koers.'); return; }
    const message = save({...original, id:original?.id ?? crypto.randomUUID(), kind, ticker:fund?.ticker || input, name:original && original.ticker === (fund?.ticker || input) ? original.name : fund?.name || input,
      date:data.get('date'), price:Number(price), qty:Number(qty), extra:original?.extra ?? fees,
      automatic:original?.automatic ?? 0, fees, feesKnown:fee !== '', total, note:data.get('note'), tags:cleanTags(data.getAll('tags'))});
    if (message) { setError(message); e.currentTarget.elements.qty.focus(); }
  }
  return <Dialog title={original ? 'Transactie bewerken' : suggestion ? 'Transactie voorbereiden' : 'Transactie toevoegen'} sub={planned ? 'Geplande belegging' : selling ? 'Verkoop' : 'Aankoop'} close={close}>
    <form onSubmit={submit}>
      {planned && <p className="hint"><b>{planned.title}</b>{planned.amount && <> · Gepland bedrag: {money(Number(planned.amount))}</>}</p>}
      {suggestion && <p className="hint">Voorgestelde {selling ? 'afbouw' : 'inleg'} op kostbasis: <b>{money(suggestion.amount)}</b>. {selling ? 'Controleer het voorgestelde aantal en vul de uitgevoerde verkoopkoers in.' : 'Vul de uitgevoerde koers en het aantal aandelen in.'}</p>}
      <div className="fields">
        {!original && !suggestion && !planned && <label className="wide">Soort transactie<select value={kind} onChange={e=>{setKind(e.target.value);setError('')}}><option value="buy">Aankoop</option><option value="sale">Verkoop</option></select></label>}
        <label>ETF of ticker<input required autoFocus={!suggestion} readOnly={!!suggestion} data-initial-focus={original ? true : undefined} name="ticker" pattern=".*\S.*" defaultValue={original?.ticker || planned?.ticker || suggestion?.ticker || ''} list="funds" placeholder="Bijv. WEBN"/></label>
        <datalist id="funds">{funds.map(f=><option key={f.ticker}>{f.ticker}</option>)}</datalist>
        <label>Transactiedatum<input required name="date" type="date" defaultValue={original?.date || planned?.date || isoDate()}/></label>
        <label>Aantal aandelen<input name="qty" autoFocus={!!suggestion} required type="number" step="any" min=".00000001" value={qty} onChange={e=>setQty(e.target.value)}/></label>
        <label>Koers per aandeel (€)<input name="price" required type="number" step="any" min=".00000001" value={price} onChange={e=>setPrice(e.target.value)}/></label>
        {error && <p className="wide hint negative" role="alert">{error}</p>}
        <label>Geboekte kosten (€)<input name="fee" type="number" step="any" min="0" value={fee} placeholder="Onbekend" onChange={e=>setFee(e.target.value)}/></label>
        <label className="wide">Notitie <em>optioneel</em><textarea name="note" defaultValue={original?.note ?? planned?.note ?? ''} rows="2" placeholder="Wat wil je onthouden over deze transactie?"/></label><TagChoices selected={original?.tags} rebalance={!!suggestion}/>
      </div>
      <div className="previewTotal"><span>{selling ? 'Verkoopopbrengst na kosten' : 'Totaal inclusief kosten'}</span><strong>{money(total)}</strong></div>
      <footer><button type="button" onClick={close}>Annuleren</button><button className="primary">{original?'Wijzigingen opslaan':selling?'Verkoop toevoegen':'Aankoop toevoegen'}</button></footer>
    </form>
  </Dialog>;
}

export function TradeTags({tags}) {
  if (!tags?.length) return null;
  return <span className="tradeTags">{tags.map(tag => <span className="tag" key={tag}>{tag}</span>)}</span>;
}

function TagChoices({rebalance, selected=[]}) {
  return (
    <fieldset className="tagChoices wide">
      <legend>Tags <em>optioneel</em></legend>
      <div className="tagOptions">{[...new Set([...tagChoices,...selected])].map(tag => (
        <label key={tag}>
          <input type="checkbox" name="tags" value={tag} defaultChecked={selected.includes(tag) || (rebalance && tag === 'Herbalancering')}/>
          <span>{tag}</span>
        </label>
      ))}</div>
    </fieldset>
  );
}

export function ExportDialog({book, close, year, notify}) {
  const filename = csvFilename(year);
  const count = tradesForYear(book, year).length;
  function download() {
    try {
      const file = new Blob([portfolioCsv(book, year)], {type: 'text/csv;charset=utf-8'});
      const url = URL.createObjectURL(file);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      try { link.click(); }
      finally { link.remove(); window.setTimeout(() => URL.revokeObjectURL(url), 30000); }
      close();
      notify('CSV-download gestart.');
    } catch {
      notify('De CSV kon niet worden gedownload. Probeer het opnieuw.', 'error');
    }
  }
  return (
    <Dialog title="Exporteer" sub={year ? 'Jaaroverzicht · ' + year : 'Portefeuille'} close={close}>
      <div className="filePreview"><Icon name="file"/><span><em>CSV voor Excel en Numbers</em>{filename}</span></div>
      <p className="sub">{count} {count===1?'transactie':'transacties'}{year?' in '+year:''}, plus alle huidige ETF’s en hun doelgewichten. Gebruik de kolom Recordtype om aankopen en ETF’s te filteren.</p>
      <footer><button onClick={close}>Annuleren</button><button className="primary" onClick={download}><Icon name="download"/>Download CSV</button></footer>
    </Dialog>
  );
}

export function PortfolioDialog({name, close}) {
  return (
    <Dialog title="Portefeuilles" close={close}>
      <div className="portfolioChoice"><Icon name="Portefeuille"/><strong>{name}</strong><span className="tag activeTag">Actief</span></div>
      <div className="portfolioChoice"><Icon name="Portefeuille"/><span>Langetermijnreserve</span><em>Voorbeeld</em></div>
      <p className="sub">Extra portefeuilles worden later beschikbaar.</p>
      <footer><button onClick={close}>Sluiten</button></footer>
    </Dialog>
  );
}

const sampleQuotes = {
  webn: {price: '€ 13,80', value: '€ 248,40', change: '+ € 6,28', tone: 'positive', basis: '18 aandelen WEBN'},
  world: {price: '€ 20,75', value: '€ 166,00', change: '− € 2,00', tone: 'negative', basis: '8 aandelen Wereldfonds'},
};

export function PositionQuote({example}) {
  const quote = sampleQuotes[example];
  return (
    <section className="quotePanel">
      <header><h3>Marktwaarde</h3><span className="contextLabel">{quote ? 'Koersvoorbeeld' : 'Koers ontbreekt'}</span></header>
      <dl className="pairedStats">
        <div><dt>Huidige koers</dt><dd>{quote?.price ?? '—'}</dd></div>
        <div><dt>Huidige waarde</dt><dd>{quote?.value ?? '—'}</dd></div>
      </dl>
      <div className="quoteResult"><span>Ongerealiseerde winst/verlies</span><strong className={quote?.tone}>{quote?.change ?? '—'}</strong></div>
      {quote && <em>Vast voorbeeld voor {quote.basis}.</em>}
    </section>
  );
}
