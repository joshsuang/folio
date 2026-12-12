export type Buy={date:string,name:string,ticker:string,price:number,qty:number,extra:number,automatic:number,fees:number,total:number,note:string,tags:string[]};
export type Fund={name:string,ticker:string,target:number|null};
export type Book={buys:Buy[],funds:Fund[],plan:string[][],instructions:string[][],file:string,checks:string[]};
export const empty:Book={buys:[],funds:[],plan:[],instructions:[],file:'',checks:[]};
export const euro=(n:number)=>n.toLocaleString('nl-BE',{style:'currency',currency:'EUR'});
export const num=(n:number)=>n.toLocaleString('nl-BE',{maximumFractionDigits:4});
type Row=Record<string,string>;
function elements(root:Element|Document,tag:string){return Array.from(root.getElementsByTagNameNS('*',tag))}
async function unzip(file:File){
 const buf=await file.arrayBuffer(),v=new DataView(buf),bytes=new Uint8Array(buf),decoder=new TextDecoder();
 let end=buf.byteLength-22;
 while(end>=0 && v.getUint32(end,true)!==0x06054b50)end--;
 if(end<0)throw Error('Kies een geldig .xlsx-bestand.');
 const entries=new Map<string,[number,number,number]>();
 let at=v.getUint32(end+16,true);
 for(let i=0;i<v.getUint16(end+10,true);i++){
  const len=v.getUint16(at+28,true), name=decoder.decode(bytes.slice(at+46,at+46+len));
  entries.set(name,[v.getUint32(at+42,true),v.getUint32(at+20,true),v.getUint16(at+10,true)]);
  at+=46+len+v.getUint16(at+30,true)+v.getUint16(at+32,true);
 }
 return async(name:string)=>{
  const e=entries.get(name);if(!e)return null;
  const [offset,size,method]=e,start=offset+30+v.getUint16(offset+26,true)+v.getUint16(offset+28,true);
  const blob=new Blob([bytes.slice(start,start+size)]);
  const xml=method===0?await blob.text():await new Response(blob.stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
  const doc=new DOMParser().parseFromString(xml,'application/xml');if(doc.querySelector('parsererror'))throw Error('Ongeldige Excel-inhoud.');return doc;
 };
}
export async function readBook(file:File):Promise<Book>{
 const read=await unzip(file), workbook=await read('xl/workbook.xml'), relations=await read('xl/_rels/workbook.xml.rels'),strings=await read('xl/sharedStrings.xml');
 if(!workbook||!relations)throw Error('Werkmap ontbreekt.');
 const shared=strings?elements(strings,'si').map(x=>elements(x,'t').map(t=>t.textContent).join('')):[];
 const sheets=new Map<string,Row[]>();
 for(const sheet of elements(workbook,'sheet')){
  const rel=elements(relations,'Relationship').find(r=>r.getAttribute('Id')===sheet.getAttribute('r:id')),target=rel?.getAttribute('Target');
  if(!target)continue;
  const doc=await read(new URL(target,'https://local/xl/workbook.xml').pathname.slice(1));if(!doc)continue;
  sheets.set(sheet.getAttribute('name')||'',elements(doc,'row').map(row=>{
   const result:Row={_row:row.getAttribute("r")||"?"};for(const c of elements(row,'c')){
    const col=(c.getAttribute('r')||'').replace(/\d/g,''),value=elements(c,'v')[0]?.textContent||'';
    result[col]=c.getAttribute('t')==='s'?shared[Number(value)]||'':c.getAttribute('t')==='inlineStr'?elements(c,'t').map(t=>t.textContent).join(''):value;
   }return result;
  }));
 }
 if(!sheets.has('Aankopen')||!sheets.has('ETFs'))throw Error('De tabbladen Aankopen en ETFs ontbreken.');
 const rows=(key:string,header:string)=>{const all=sheets.get(key)||[];const i=all.findIndex(r=>r.A===header);if(i<0)throw Error('Onbekende kolomindeling in '+key);return all.slice(i+1)};
 const warnings:string[]=[];
 const fundTickers=new Set<string>();
 const funds=rows('ETFs','Naam').filter(r=>{
   if ((!r.A&&!r.B) || r.A==='TOTAAL' || r.A?.endsWith(':'))return false;
   if (!r.A || !r.B || (r.C && !(Number(r.C)>=0 && Number(r.C)<=1)) || fundTickers.has(r.B)) {
     warnings.push('ETFs, rij '+r._row+': onvolledig, dubbel of ongeldig doelgewicht. Rij overgeslagen.');return false;
   }
   fundTickers.add(r.B);return true;
 }).map(r=>({name:r.A,ticker:r.B,target:r.C?Number(r.C):null}));
 const seen=new Set<string>();
 const buys=rows('Aankopen','Datum').filter(r=>{
   if (![r.A,r.B,r.C,r.D,r.E].some(Boolean) || r.A==='TOTAAL') return false;
   const serial=Number(r.A);
   const dateOK=r.A && (Number.isFinite(serial) ? serial>0 && serial<2958466 : /^\d{4}-\d{2}-\d{2}$/.test(r.A) && Number.isFinite(Date.parse(r.A)));
   if (!dateOK || !r.B || !(Number(r.D)>0) || !(Number(r.E)>0) || [r.D,r.E,r.F,r.G,r.I,r.J,r.K].some(v=>v && !Number.isFinite(Number(v)))) {
     warnings.push('Aankopen, rij '+r._row+': overgeslagen wegens ontbrekende of ongeldige waarden.');return false;
   }
   const key=JSON.stringify([r.A,r.C||r.B,Number(r.D),Number(r.E)]);
   if(seen.has(key)) warnings.push('Aankopen, rij '+r._row+': mogelijk dubbel, blijft opgenomen.');
   seen.add(key);return true;
 }).map(r=>{
  const price=Number(r.D),qty=Number(r.E),extra=Number(r.F)||0,automatic=r.I?Number(r.I):price*qty*(Number(r.G)||0);
  const date=Number.isFinite(Number(r.A))?new Date((Number(r.A)-25569)*86400000).toISOString().slice(0,10):r.A.slice(0,10);
  return {date,name:r.B,ticker:r.C||funds.find(f=>f.name===r.B)?.ticker||r.B,price,qty,extra,automatic,feesKnown:Boolean(r.J || r.F || r.I || r.G),fees:r.J?Number(r.J):extra+automatic,total:r.K?Number(r.K):price*qty+extra+automatic,note:r.L||'',tags:[]};
 });
 const pairs=(s:string)=>(sheets.get(s)||[]).filter(r=>r.A&&r.B).map(r=>[r.A,r.B]);
 const dash=sheets.get('Dashboard')||[],idx=dash.findIndex(r=>r.A==='Totaal geïnvesteerd'),tot=idx>=0?dash[idx+1]:undefined;
 const checks=['total','fees'].map((key,i)=>{const sum=buys.reduce((s,b)=>s+b[key as 'total'|'fees'],0),raw=tot?.[i?'C':'A'];return (i?'Kosten':'Geïnvesteerd')+': '+euro(sum)+(raw?Math.abs(sum-Number(raw))<0.005?' · gelijk aan Excel':' · Excel toont '+euro(Number(raw)):' · geen opgeslagen controletotaal')});
 return {funds,buys,plan:pairs('Beleggingsplan'),instructions:pairs('Instructies'),file:file.name,checks:[...warnings,...checks]};
}
