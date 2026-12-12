'use client';
import {useEffect,useRef,useState} from 'react';
import {decode,useLocalSession} from './session';

const endpoint=(process.env.NEXT_PUBLIC_SUPABASE_URL||'').replace(/\/$/,'');
const apiKey=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
export const cloudEnabled=Boolean(endpoint || apiKey);
const loginKey='folio.login.'+endpoint;
// JSONB kan objectsleutels herschikken. De volgorde van transacties blijft betekenisvol.
function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.keys(value).sort().map(key=>[key,canonical(value[key])]));
}
const identical=(a,b)=>JSON.stringify(canonical(a && {...a,tab:''}))===JSON.stringify(canonical(b && {...b,tab:''}));

async function request(path,token,options={}) {
  const response=await fetch(endpoint+path,{...options,cache:'no-store',headers:{
    apikey:apiKey,'Content-Type':'application/json',Prefer:'return=representation',
    ...(token?{Authorization:'Bearer '+token}:{})
  }});
  if (!response.ok) throw new Error(String(response.status));
  return response.status===204 ? null : response.json();
}

export function CloudGate({defaults,render}) {
  const [auth,setAuth]=useState(null), [error,setError]=useState(''), [busy,setBusy]=useState(false);
  useEffect(()=>{
    try {
      const session=JSON.parse(sessionStorage.getItem(loginKey));
      if(session?.expires_at>Date.now()/1000)setAuth(session);
    } catch {setError('Aanmelden is opnieuw nodig.')}
  },[]);
  function logout(message='') {
    sessionStorage.removeItem(loginKey);setAuth(null);setError(message);
  }
  async function login(e) {
    e.preventDefault();const d=new FormData(e.currentTarget);setBusy(true);setError('');
    try {
      if(!/^https:\/\//.test(endpoint)||!apiKey)throw Error('config');
      const session=await request('/auth/v1/token?grant_type=password',null,{method:'POST',
        body:JSON.stringify({email:d.get('email'),password:d.get('password')})});
      const credentials={access_token:session.access_token,expires_at:session.expires_at,user:session.user.id};
      sessionStorage.setItem(loginKey,JSON.stringify(credentials));setAuth(credentials);
    } catch(err){setError(err.message==='config'?'Controleer de Supabase-instellingen.':'Aanmelden mislukt. Controleer je gegevens en verbinding.')}
    finally{setBusy(false)}
  }
  if(auth)return <Connected key={auth.user} auth={auth} defaults={defaults} render={render} logout={logout}/>;
  return <main className="welcome"><section className="card login"><h1>Folio.</h1><h2>Privé aanmelden</h2><form onSubmit={login}><label>E-mailadres<input type="email" name="email" required autoComplete="username"/></label><label>Wachtwoord<input name="password" type="password" required autoComplete="current-password"/></label>{error&&<p role="alert">{error}</p>}<button disabled={busy} className="primary">Aanmelden</button></form></section></main>;
}

function Connected({auth,defaults,render,logout}) {
  const key='folio.account.'+endpoint+'.'+auth.user;
  const local=useLocalSession(defaults,key);
  const live=useRef(local);live.current=local;
  const [status,setStatus]=useState('Verbinden…'),[conflict,setConflict]=useState(false),[ready,setReady]=useState(false);
  const resolve=useRef(null);
  const conflictVersion=useRef(null);
  useEffect(()=>{
    let stopped=false, timer;
    const controller=new AbortController();
    const path='/rest/v1/folio_sessions?owner=eq.'+encodeURIComponent(auth.user);
    async function sync() {
      if(stopped || live.current.status==='laden')return;
      if(['conflict','onbeschikbaar','beschadigd'].includes(live.current.status)){
        setStatus('Synchronisatie gepauzeerd. Controleer de lokale opslag.');return;
      }
      const raw=localStorage.getItem(key);
      const localData=raw ? decode(raw) : null;
      const base=JSON.parse(localStorage.getItem(key+'.base')||'null');
      const opts={signal:controller.signal};
      const [row]=await request(path+'&select=revision,payload',auth.access_token,opts);
      if(stopped || raw!==localStorage.getItem(key))return;
      const remote=row?.payload ? decode(JSON.stringify(row.payload)) : null;
      const version=row?.revision||0;
      const choice=resolve.current;resolve.current=null;
      const accept=choice?.version===version ? choice.source : null;
      if(identical(remote,localData)){
        // Ook na een onderbroken netwerkantwoord kan dezelfde inhoud al bevestigd zijn.
      } else if(accept==='server' || ((!base ? !localData : identical(localData,base.data)) && version!==base?.revision)){
        if(remote)localStorage.setItem(key,JSON.stringify({version:1,data:remote}));
        else localStorage.removeItem(key);
        live.current.reopen();
      } else if(accept==='local' || version===(base?.revision||0)){
        const payload=localData?{version:1,data:localData}:null;
        const written=await request(row?path+'&revision=eq.'+version:'/rest/v1/folio_sessions',auth.access_token,{
          ...opts,method:row?'PATCH':'POST',body:JSON.stringify({owner:auth.user,revision:version+1,payload})
        });
        if(stopped)return;
        if(!written?.length) {setStatus('Nieuwe serverversie gevonden. Opnieuw vergelijken…');return}
        localStorage.setItem(key+'.base',JSON.stringify({revision:version+1,data:localData}));
        setStatus('Gesynchroniseerd');setConflict(false);return;
      } else {
        conflictVersion.current=version;setConflict(true);setStatus('Beide apparaten hebben wijzigingen. Bewaar eerst een lokale back-up en kies welke versie je wilt gebruiken.');return;
      }
      localStorage.setItem(key+'.base',JSON.stringify({revision:version,data:remote}));
      setConflict(false);setStatus('Gesynchroniseerd');
    }
    async function tick(){
      try {
        if(navigator.locks)await navigator.locks.request(key+'.sync',sync);else await sync();
      }catch(err){
        if(!stopped){
          if(err.message==='401')logout('Je sessie is verlopen. Meld je opnieuw aan.');
          else setStatus('Nog niet gesynchroniseerd. Folio probeert opnieuw.');
        }
      }finally{if(!stopped){setReady(true);timer=setTimeout(tick,2500)}}
    }
    tick();return()=>{stopped=true;controller.abort();clearTimeout(timer)};
  },[key,auth]);
  if(!ready || local.status==='laden')return <p role="status">Portefeuille openen…</p>;
  return <>{render(local,{status,logout:()=>logout()})}<div className="cloudState" role="status">
    {status}{conflict&&<><button onClick={()=>{if(window.confirm('De serverversie vervangt je lokale sessie. Verdergaan?'))resolve.current={source:'server',version:conflictVersion.current}}}>Serverversie openen</button><button onClick={()=>{if(window.confirm('De lokale versie vervangt de getoonde serverversie op je apparaten. Verdergaan?'))resolve.current={source:'local',version:conflictVersion.current}}}>Lokale versie behouden</button></>}
  </div></>;
}
