'use client';
import {useEffect, useRef, useState} from 'react';
import {summarize,withTradeTags} from './model';


const isText = value => typeof value === 'string';
const listOf = (list, test) => Array.isArray(list) && list.every(test);
const pair = row => Array.isArray(row) && row.length === 2 && row.every(isText);
const hasText = (row, keys) => row && keys.every(key => isText(row[key]));

export function validBook(book) {
  return book && isText(book.file) && listOf(book.checks, isText)
    && listOf(book.plan, pair) && listOf(book.instructions, pair)
    && listOf(book.funds, f => hasText(f, ['ticker', 'name']) && (f.target == null || Number.isFinite(f.target)))
    && listOf(book.buys, b => hasText(b, ['ticker', 'name', 'date', 'note'])
      && (b.tags === undefined || listOf(b.tags, isText))
      && ['qty', 'price', 'total', 'fees', 'extra', 'automatic'].every(key => Number.isFinite(b[key])));
}

export function decode(raw) {
  const {version, data} = JSON.parse(raw);
  if (version !== 1 || !data || !validBook(data.book) || !hasText(data.profile, ['name','portfolio'])
      || !['Eigen bestand','Lege start','Voorbeelddata'].includes(data.session)
      || typeof data.compact !== 'boolean' || !listOf(data.layout, isText)
      || !listOf(data.entries, e => hasText(e, ['id','title','date','kind','note','ticker']) && isText(e.amount))
      || (data.book.quotes !== undefined && !listOf(data.book.quotes, q=>hasText(q,['ticker','date']) && Number.isFinite(q.price) && q.price>0))
      || !listOf(data.links, l => hasText(l, ['id','name','url']))) {
    throw new Error('Onleesbare sessie');
  }
  // Een ontbrekend of ongeldig optioneel doel mag het herstel van de werkmap niet blokkeren.
  if (summarize(data.book).invalidSale) throw new Error('Ongeldige verkoopvolgorde');
  const goal = Number.isFinite(data.goal) && data.goal > 0 ? data.goal : null;
  return {...data, goal, book:withTradeTags(data.book)};
}

// Navigatie staat in de sessie voor herstel na herladen, maar is geen portefeuillewijziging.
function samePortfolio(previous, incoming) {
  if (!previous || !incoming) return false;
  try {
    const before = JSON.parse(previous);
    const after = JSON.parse(incoming);
    if (before.version !== after.version || !before.data || !after.data) return false;
    delete before.data.tab;
    delete after.data.tab;
    return JSON.stringify(before) === JSON.stringify(after);
  } catch { return false; }
}

export function useLocalSession(defaults, storageKey='folio.sessie.v1') {
  const [data, setData] = useState(defaults);
  const [status, setStatus] = useState('laden');
  const [revision, setRevision] = useState(0);
  const current = useRef(defaults);
  const lastRaw = useRef(null);
  const unsaved = useRef(false);

  function show(next) {
    current.current = next;
    setData(next);
  }
  function restore(raw) {
    lastRaw.current = raw;
    unsaved.current = false;
    try {
      show(raw === null ? defaults : {...defaults, ...decode(raw)});
      setStatus(raw === null ? 'leeg' : 'hersteld');
    } catch {
      show(defaults);
      setStatus('beschadigd');
    }
    setRevision(n => n + 1);
  }
  function acceptNavigation(raw) {
    if (raw === lastRaw.current) return true;
    if (!samePortfolio(lastRaw.current, raw)) return false;
    lastRaw.current = raw;
    return true;
  }
  function reopen() {
    try { restore(window.localStorage.getItem(storageKey)); return true; }
    catch { setStatus('onbeschikbaar'); return false; }
  }
  useEffect(() => {
    function read() {
      try { restore(window.localStorage.getItem(storageKey)); }
      catch { setStatus('onbeschikbaar'); }
    }
    function changed(event) {
      if (event.storageArea === window.localStorage && (event.key === storageKey || event.key === null)) {
        try {
          const raw = window.localStorage.getItem(storageKey);
          if (!acceptNavigation(raw)) {
            if (unsaved.current) setStatus('conflict');
            else restore(raw);
          }
        } catch { setStatus('onbeschikbaar'); }
      }
    }
    read();
    window.addEventListener('storage', changed);
    return () => window.removeEventListener('storage', changed);
  }, []);

  function patch(changes, {requireStorage = false} = {}) {
    const next = {...current.current, ...changes};
    if (!next.session || status === 'beschadigd') return false;
    try {
      const storage = window.localStorage;
      const previous = storage.getItem(storageKey);
      if (!acceptNavigation(previous)) {
        if (unsaved.current) {
          if (requireStorage) { setStatus('conflict'); return false; }
          show(next);
          setStatus('conflict');
          return true;
        }
        restore(previous);
        return false;
      }
      const raw = JSON.stringify({version: 1, data: next});
      storage.setItem(storageKey, raw);
      lastRaw.current = raw;
      unsaved.current = false;
      setStatus('opgeslagen');
    } catch {
      if (requireStorage) { setStatus('onbeschikbaar'); return false; }
      // De huidige bewerking blijft beschikbaar voor export en een volgende opslagpoging.
      unsaved.current = true;
      setStatus('onbeschikbaar');
    }
    show(next);
    return true;
  }
  function remove() {
    try {
      const storage = window.localStorage;
      const raw = storage.getItem(storageKey);
      if (!acceptNavigation(raw)) {
        if (unsaved.current) setStatus('conflict');
        else restore(raw);
        return false;
      }
      storage.removeItem(storageKey);
    } catch {
      return false;
    }
    restore(null);
    return true;
  }
  return {data, status, revision, storageKey, patch, remove, reopen};
}
