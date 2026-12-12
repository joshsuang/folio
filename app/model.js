export const money = value => new Intl.NumberFormat('nl-BE', {style:'currency',currency:'EUR'}).format(value);
export const number = value => new Intl.NumberFormat('nl-BE',{maximumFractionDigits:3}).format(value);
export const dateLabel = iso => new Date(iso+'T12:00:00').toLocaleDateString('nl-BE',{day:'numeric',month:'short',year:'numeric'});
export function isoDate(d=new Date()){return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')}
export const empty={buys:[],funds:[],plan:[],instructions:[],checks:[],file:''};
export const tagChoices = ['Periodieke inleg', 'Eerste aankoop', 'Herbalancering'];

export function cleanTags(tags = []) {
  const unique = new Map();
  for (const value of tags) {
    const tag = value.trim();
    const key = tag.toLocaleLowerCase('nl-BE');
    if (tag && !unique.has(key)) unique.set(key, tag);
  }
  return [...unique.values()];
}

export function withTradeTags(book) {
  const used = new Set(book.buys.map(trade => trade.id));
  function legacyId(index) {
    let id = 'folio-oud-' + index;
    while (used.has(id)) id += '-';
    used.add(id);
    return id;
  }
  const assigned = new Set();
  return {...book, buys:book.buys.map((trade, index) => {
    const id = trade.id != null && trade.id !== '' && !assigned.has(trade.id) ? trade.id : legacyId(index);
    assigned.add(id);
    return {...trade, id, tags:cleanTags(trade.tags)};
  })};
}

export function sample(){return withTradeTags(structuredClone((process.env.NODE_ENV === "development" && process.env.NEXT_PUBLIC_FOLIO_PREVIEW ? JSON.parse(process.env.NEXT_PUBLIC_FOLIO_PREVIEW) : null) || {...empty,file:'Voorbeelddata',funds:[{name:'Wereldfonds',ticker:'DEMO',target:1}],buys:[{name:'Wereldfonds',ticker:'DEMO',qty:5,price:20,total:101,extra:1,automatic:0,fees:1,date:'2026-10-12',note:''},{name:'Wereldfonds',ticker:'DEMO',qty:3,price:22,total:67,extra:1,automatic:0,fees:1,date:'2026-11-12',note:''}],plan:[['Periodiek beleggen','Bekijk maandelijks je inleg en doelverdeling.']]}))}
export const isSale = trade => trade.kind === 'sale';
export const tradeLabel = trade => isSale(trade) ? 'Verkoop' : 'Aankoop';

export function summarize(book) {
  const positions = new Map();
  const realized = new Map();
  function position(fund) {
    if (!positions.has(fund.ticker)) {
      positions.set(fund.ticker, {ticker:fund.ticker, name:fund.name, target:fund.target ?? null,
        qty:0, value:0, principal:0, fees:0});
    }
    return positions.get(fund.ticker);
  }
  book.funds.forEach(position);
  const days = new Map(), months = new Map();
  // Bij gelijke datum blijft de oorspronkelijke boekingsvolgorde behouden.
  const trades = [...book.buys].sort((a,b) => a.date.localeCompare(b.date));
  let invested = 0, fees = 0, grossInvested = 0, purchaseCount = 0, invalidSale = null;
  for (const trade of trades) {
    const p = position(trade);
    const previousValue = p.value;
    if (isSale(trade)) {
      const tolerance = 8 * Number.EPSILON * Math.max(p.qty, trade.qty);
      if (p.qty <= 0 || trade.qty > p.qty + tolerance) {
        invalidSale = trade;
        break;
      }
      const remaining = p.qty - trade.qty;
      const fraction = remaining <= tolerance ? 0 : remaining / p.qty;
      p.principal *= fraction;
      p.value *= fraction;
      realized.set(trade.id, {basis:previousValue-p.value, result:trade.total-(previousValue-p.value)});
      p.qty = fraction ? remaining : 0;
    } else {
      p.qty += trade.qty;
      p.principal += trade.qty * trade.price;
      p.value += trade.total;
      purchaseCount++;
      grossInvested += trade.total;
      const month = trade.date.slice(0,7);
      months.set(month, (months.get(month) || 0) + trade.total);
    }
    p.fees += trade.fees;
    fees += trade.fees;
    invested += p.value - previousValue;
    days.set(trade.date, Math.max(0, invested));
  }
  const holdings = [...positions.values()].sort((a,b) => b.value - a.value);
  const total = holdings.reduce((sum,p) => sum + p.value, 0);
  const qty = holdings.reduce((sum,p) => sum + p.qty, 0);
  return {realized, total, qty, fees, grossInvested, purchaseCount, invalidSale, positions:holdings,
    held:holdings.filter(p => p.qty > 0).length,
    daily:[...days].map(([d,v]) => ({d,v})), monthly:[...months].sort(),
    recent:[...trades].reverse()};
}

export function hasTarget(position) {
  return Number.isFinite(position.target) && position.target >= 0 && position.target <= 1;
}

export function rebalance(summary) {
  if (summary.total <= 0) return [];
  return summary.positions.filter(hasTarget).map(p => {
    const actual = p.value / summary.total;
    const delta = summary.total * p.target - p.value;
    const amount = Math.abs(delta);
    const pp = (actual - p.target) * 100;
    const onTarget = amount < 5 - 1e-9 || Math.abs(pp) < 0.5 - 1e-9;
    return {ticker:p.ticker, name:p.name, actual, target:p.target, pp, amount,
      suggestedQty:delta < 0 && p.value > 0 ? Number((p.qty * (amount / p.value)).toPrecision(12)) : null,
      action:onTarget ? 'hold' : delta > 0 ? 'buy' : 'sale'};
  });
}

export function tradesForYear(book, year) {
  return year ? book.buys.filter(trade => trade.date.slice(0,4) === year) : book.buys;
}
export function purchasesForYear(book, year) {
  return tradesForYear(book, year).filter(trade => !isSale(trade));
}

export function csvFilename(year) {
  return year ? 'Folio-jaaroverzicht-' + year + '.csv' : 'Folio-portefeuille.csv';
}

const csvNumber = new Intl.NumberFormat('nl-BE', {useGrouping: false, maximumFractionDigits: 15});
function csvCell(value) {
  if (value == null) return '';
  if (typeof value === 'number') return csvNumber.format(value);
  let text = String(value);
  // Houd ingevoerde notities en tickers als tekst wanneer Excel het bestand opent.
  if (/^\s*[=+@-]|^[\t\r\n]/.test(text)) text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
}

export function portfolioCsv(book, year) {
  const rows = [['Recordtype', 'Datum', 'Naam', 'Ticker', 'Koers (€)', 'Aantal', 'Extra kosten (€)',
    'Automatische kosten (€)', 'Geboekte kosten (€)', 'Geboekt totaal (€)', 'Notitie', 'Doelgewicht (%)', 'Tags', 'Kosten bevestigd']];
  for (const b of tradesForYear(book, year)) {
    rows.push([tradeLabel(b), b.date, b.name, b.ticker, b.price, b.qty, b.extra, b.automatic, b.fees, b.total, b.note, null, cleanTags(b.tags).join(', '), feeKnown(b) ? 'Ja' : 'Nee']);
  }
  // Inclusief gevolgde ETF’s zonder aankoop en tickers die enkel in de aankopen staan.
  for (const f of summarize(book).positions) {
    rows.push(['ETF', null, f.name, f.ticker, null, null, null, null, null, null, null,
      f.target == null ? null : f.target * 100, null, null]);
  }
  return '\uFEFF' + rows.map(row => row.map(csvCell).join(';')).join('\r\n') + '\r\n';
}

export function feeKnown(trade) {
  return typeof trade.feesKnown === 'boolean' ? trade.feesKnown : Number.isFinite(trade.fees) && trade.fees !== 0;
}

// Verdeel hele centen naar verhouding van de tekorten na de nieuwe storting.
export function depositPlan(summary, budget) {
  const cents = Math.round(budget * 100);
  if (!Number.isSafeInteger(cents) || cents <= 0) return [];
  const deficits = summary.positions.filter(hasTarget).map(p => ({
    ...p, gap:Math.max(0, (summary.total + cents/100)*p.target - p.value)
  })).filter(p => p.gap > 0);
  const gap = deficits.reduce((sum,p)=>sum+p.gap,0);
  const available = Math.min(cents, Math.round(gap*100));
  const rows = deficits.map(p => {
    const exact = available*p.gap/gap;
    return {...p, cents:Math.floor(exact), fraction:exact-Math.floor(exact)};
  }).sort((a,b)=>b.fraction-a.fraction);
  const remaining = available-rows.reduce((sum,p)=>sum+p.cents,0);
  rows.forEach((p,i)=>{if(i<remaining)p.cents++});
  return rows.filter(p=>p.cents>0).map(p=>({...p, action:'buy',amount:p.cents/100}));
}
