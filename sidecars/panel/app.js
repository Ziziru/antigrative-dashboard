import { percent, rate, count, elapsed, countdown, resetDate } from './format.mjs';
import { createI18n } from './i18n.js';
import { createTheme } from './theme.js';
function initPanel(){
if(!document.querySelector('.widget')||window.__agPulsePanelInstalled)return;
window.__agPulsePanelInstalled=true;
const theme=createTheme();
let usageGuideDismissed=false,scopeRequestEpoch=0,usageDashboard=null,lastTrailSamples=[],lastSessionAvg=null;
const onThemeChange=()=>{
  if(snapshot?.usage&&usageDashboard?.isOpen)usageDashboard.update(snapshot.usage);
  if(snapshot){renderPanelSpeedChart(lastTrailSamples,lastSessionAvg);renderPanelUsageChart(snapshot.usage);}
};
let themeController=theme.attach(document.documentElement,{onChange:onThemeChange});
window.addEventListener('pagehide',()=>themeController.dispose());
window.addEventListener('pageshow',event=>{if(event.persisted)themeController=theme.attach(document.documentElement,{onChange:onThemeChange});});
const localGet=key=>{try{return localStorage.getItem(key);}catch{return null;}};
const localSet=(key,value)=>{try{localStorage.setItem(key,value);}catch{}};
const language=createI18n(localGet('ag-pulse-language'));
const t=language.t;

const $ = id => document.getElementById(id);
const text=(id,value)=>{const element=$(id);if(element.textContent!==String(value))element.textContent=String(value);};
const hidden=(id,value)=>{const element=$(id),next=Boolean(value);if(element.hasAttribute('hidden')!==next)element.toggleAttribute('hidden',next);};
const compact=n=>{if(typeof n!=='number'||!Number.isFinite(n))return '—';for(const [base,suffix,nextBase,nextSuffix]of [[1e12,'T',0,''],[1e9,'B',1e12,'T'],[1e6,'M',1e9,'B'],[1e3,'K',1e6,'M']])if(n>=base){const scaled=n/base,rounded=Number(scaled.toFixed(1));return nextBase&&rounded*base>=nextBase?`1${nextSuffix}`:`${rounded}${suffix}`;}return String(n);};
const tokUnit=n=>n===1?'tok':'toks';
const compactDetail=n=>{if(typeof n!=='number'||!Number.isFinite(n))return '—';for(const [base,suffix,nextBase,nextSuffix]of [[1e12,'T',0,''],[1e9,'B',1e12,'T'],[1e6,'M',1e9,'B'],[1e3,'K',1e6,'M']])if(n>=base){const scaled=n/base,rounded=Number(scaled.toFixed(scaled<10?2:1));return nextBase&&rounded*base>=nextBase?`1${nextSuffix}`:`${rounded}${suffix}`;}return String(n);};
const chips = [...document.querySelectorAll('[data-card]')];
let snapshot = null, selectedGroup = null, group = null, autoGroupId = null, lastModelSig = null;
let lastQuotaUsageAccount = null; const lastQuotaWindowUsage = new Map();
let pending = false, timer = null, serverOffset = 0, lastExpiredRefresh = 0;
let selectedCard='speed',cardMotion=null;
let refreshRequest=null,manualRequest=null;
let compositionExpanded=false,compositionLoading=false;
const openPanelDrills=new Set();
const PANEL_CAT_COLORS={
  chatMessages:'var(--pulse-accent)',
  tools:'var(--ctx-cat-tools)',
  systemPrompt:'var(--ctx-cat-prompt)',
  mcpTools:'var(--ctx-cat-mcp)',
  skills:'var(--ctx-cat-tail)',
  rules:'var(--ctx-cat-tail)',
  subagents:'var(--ctx-cat-tail)',
  plugins:'var(--ctx-cat-tail)',
  other:'var(--ctx-cat-tail)',
  free:'var(--pulse-track)',
};
const PANEL_CAT_LABELS={
  chatMessages:'catMessages',
  tools:'catSystemTools',
  systemPrompt:'catSystemPrompt',
  mcpTools:'catMcpTools',
  skills:'catSkills',
  rules:'catRules',
  subagents:'catSubagents',
  plugins:'catPlugins',
  other:'catOther',
  free:'catFree',
};
const host = window.sidecar;
if (!host) document.body.classList.add('standalone');
const preferenceRequest=async(input)=>{
  const transport=host?.fetch?host.fetch.bind(host):fetch;
  const response=await transport('/api/preferences',input?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(input)}:{cache:'no-store'});
  if(!response.ok)throw new Error('Preferences unavailable');return response.json();
};
const syncPrefFlags=value=>{if(value?.usageGuideDismissed===true){usageGuideDismissed=true;usageDashboard?.syncGuideDismissed();}};
const connectPreferences=()=>language.connectPreferences({read:async()=>{const value=await preferenceRequest();syncPrefFlags(value);usageScope.sync(value);return value;},write:async input=>{const value=await preferenceRequest(input);syncPrefFlags(value);usageScope.sync(value);return value;},
  cache:value=>localSet('ag-pulse-language',value),changed:()=>{localize();render();updateCountdowns();}});
let languagePicker=null;
const usageScope=language.connectUsageScope({initial:localGet('ag-pulse-usage-scope'),cache:value=>localSet('ag-pulse-usage-scope',value),write:preferenceRequest,changed:()=>{}});
let preferences=connectPreferences();
const speedStyle=language.connectSpeedStyle({initial:localGet('ag-pulse-speed-style'),cache:value=>localSet('ag-pulse-speed-style',value),write:preferenceRequest,
  changed:()=>{applySpeedStyle();localize();render();}});
const cacheRateMode=language.connectCacheRateMode({initial:localGet('ag-pulse-cache-rate-mode'),cache:value=>localSet('ag-pulse-cache-rate-mode',value),write:preferenceRequest,
  changed:()=>{render();}});
let htmlPolicy=null;
if(window.trustedTypes?.createPolicy){try{htmlPolicy=window.trustedTypes.createPolicy('ag-pulse-panel',{createHTML:s=>s});}catch{}}
const setMarkup=(target,markup)=>{try{target.innerHTML=htmlPolicy?htmlPolicy.createHTML(markup):markup;}catch{target.innerHTML=markup;}};
const updateUsageEntry=data=>{
  const available=Boolean(data);
  hidden('usage-entry',!available);
  hidden('usage-14d-section',!available);
  text('usage-today',compact(data?.todayTokens));text('usage-today-unit',tokUnit(data?.todayTokens));
  text('usage-month',compact(data?.monthTokens));text('usage-month-unit',tokUnit(data?.monthTokens));
  renderPanelUsageChart(data);
};
if(typeof createUsageDashboard==='function'&&typeof createPricing==='function'){
  usageDashboard=createUsageDashboard({
    root:document.body,language,setMarkup,pricing:createPricing(),hostLabel:'Antigravity',
    guideDismissed:usageGuideDismissed,inset:16,maxHeight:host?null:840,
    onDismissGuide:async()=>{
      const saved=await preferenceRequest({usageGuideDismissed:true});
      if(saved?.usageGuideDismissed!==true)throw Error('Usage guide could not be saved');
      syncPrefFlags(saved);
    },
    onLanguage:next=>preferences.choose(next),
    onRefresh:()=>refreshManually(true),
    onScope:async next=>{
      const ticket=++scopeRequestEpoch,save=usageScope.choose(next);
      try{
        const params=new URLSearchParams({usageOnly:'1',usageScope:next});
        const transport=host?.fetch?host.fetch.bind(host):fetch;
        const response=await transport(`/api/metrics?${params}`,{cache:'no-store'});
        if(!response.ok)throw new Error(t('panelUnavailable'));
        const result=await response.json();
        if(ticket===scopeRequestEpoch&&result?.usage){
          if(snapshot)snapshot={...snapshot,usage:result.usage};
          updateUsageEntry(result.usage);
          usageDashboard?.update(result.usage);
        }
      }finally{await save;}
    },
  });
}
function applySpeedStyle(){
  document.documentElement.dataset.speedStyle=speedStyle.style;
  $('speed-hero-icon')?.setAttribute('href',speedStyle.style==='cat'?'#gauge':'#pulse');
}

function showCard(name,animate=false) {
  if(!['speed','cache','context'].includes(name))return;
  const changed=selectedCard!==name;selectedCard=name;
  cardMotion?.cancel();cardMotion=null;
  for (const chip of chips){const selected=chip.dataset.card===name;chip.setAttribute('aria-selected',String(selected));chip.tabIndex=selected?0:-1;}
  for (const nameKey of ['speed','cache','context']) $(`${nameKey}-card`).hidden = name !== nameKey;
  if(name==='speed'&&snapshot)renderPanelSpeedChart(lastTrailSamples,lastSessionAvg);
  if(name==='cache'&&snapshot)renderPanelUsageChart(snapshot.usage);
  if(changed&&animate&&!matchMedia('(prefers-reduced-motion: reduce)').matches)cardMotion=$(`${name}-card`).animate([{opacity:.6,transform:'translateY(4px)'},{opacity:1,transform:'translateY(0)'}],{duration:160,easing:'cubic-bezier(.23,1,.32,1)'});
}
for (const chip of chips) {
  chip.addEventListener('click', event => showCard(chip.dataset.card,event.detail>0));
  chip.addEventListener('keydown',event=>{
    const current=chips.indexOf(chip);let next;
    if(event.key==='ArrowRight')next=(current+1)%chips.length;else if(event.key==='ArrowLeft')next=(current+chips.length-1)%chips.length;else if(event.key==='Home')next=0;else if(event.key==='End')next=chips.length-1;else return;
    event.preventDefault();showCard(chips[next].dataset.card);chips[next].focus();
  });
}
function localize(){
  document.documentElement.lang=language.language;
  for(const e of document.querySelectorAll('[data-i18n]')){const value=t(e.dataset.i18n);if(e.textContent!==value)e.textContent=value;}
  for(const e of document.querySelectorAll('[data-i18n-aria]')){const value=t(e.dataset.i18nAria);if(e.getAttribute('aria-label')!==value)e.setAttribute('aria-label',value);}
  for(const e of document.querySelectorAll('[data-i18n-aria][title]')){const value=t(e.dataset.i18nAria);if(e.title!==value)e.title=value;}
  languagePicker?.update();$('language-toggle').dataset.saveFailed=String(preferences.error);if(preferences.error)$('language-toggle').title+=' · '+t('languageSaveFailed');
  for(const button of document.querySelectorAll('[data-speed-style-choice]')){
    const value=button.dataset.speedStyleChoice,name=t(value==='cat'?'styleCat':'styleMinimal'),failed=speedStyle.error&&speedStyle.style===value;
    button.setAttribute('aria-label',name);button.title=failed?`${name} · ${t('styleSaveFailed')}`:name;
    button.setAttribute('aria-pressed',String(speedStyle.style===value));button.dataset.saveFailed=String(failed);
  }
}

function chooseGroup(groups, speed, composerModel) {
  return language.chooseQuotaGroup(groups,[composerModel,speed?.model],selectedGroup);
}
function groupLabel(value) {
  return language.quotaGroupLabel(value);
}

function renderQuota(window, prefix, now = Date.now() + serverOffset) {
  const bucket = group?.windows?.[window];
  const remaining = language.quotaRemaining(bucket);
  $(`${prefix}-balance`).textContent = bucket?.disabled?t('unavailableQuota'):percent(remaining);
  const winKey = group?.id ? `${group.id}:${window}` : null;
  const forecastWinUsage = winKey && !bucket?.disabled && bucket?.available ? snapshot?.usage?.quotaWindows?.[winKey] || null : null;
  const forecast = language.quotaForecast(bucket, window, now, forecastWinUsage);
  const barBg = remaining !== null && remaining < .05 ? 'var(--pulse-danger)' : (remaining !== null && remaining < .2) || forecast?.willExhaust ? 'var(--pulse-warning)' : '';
  const fill = $(`${prefix}-fill`), projectedFill = $(`${prefix}-projected-fill`), track = $(`${prefix}-track`);
  // Solid fill is always the real balance; the hatched tail marks what the
  // current pace is expected to consume before the window resets.
  const hatch = Boolean(forecast?.forecastReady && remaining !== null && forecast.projectedRemaining < remaining - 0.005);
  fill.style.width = typeof remaining === 'number' ? `${remaining * 100}%` : '0%';
  fill.style.background = barBg;
  if (projectedFill) {
    projectedFill.style.left = hatch ? `${forecast.projectedRemaining * 100}%` : '0%';
    projectedFill.style.width = hatch ? `${(remaining - forecast.projectedRemaining) * 100}%` : '0%';
  }
  const forecastRow = $(`${prefix}-forecast`), forecastMain = $(`${prefix}-forecast-text`);
  if (forecastRow && forecastMain) {
    const showForecast = Boolean(forecast && typeof forecast.timeRemaining === 'number');
    hidden(`${prefix}-forecast`, !showForecast);
    if (showForecast) {
      if (forecast.willExhaust) {
        forecastMain.textContent = t('forecastDepletes', { eta: language.shortEta(forecast.exhaustInMs), early: language.shortEta(forecast.earlyByMs) });
        forecastMain.setAttribute('data-alert', 'true');
      } else {
        forecastMain.removeAttribute('data-alert');
        forecastMain.textContent = forecast.warmingUp ? t('forecastWarming', { pct: percent(forecast.used) }) : t('forecastLeft', { pct: percent(forecast.projectedRemaining) });
      }
      forecastRow.title = t('forecastBasis', { remaining: percent(forecast.remaining), time: percent(forecast.timeRemaining) });
    }
  }
  if (typeof remaining === 'number') { track.setAttribute('aria-valuenow', String(remaining * 100)); track.setAttribute('aria-valuemin','0'); track.setAttribute('aria-valuemax','100'); }
  else track.removeAttribute('aria-valuenow');
  const unavailableNote = !bucket?.available ? t('noQuota') : bucket.disabled ? t('disabledQuota') : remaining === null ? t('noFraction') : '';
  text(`${prefix}-note`, unavailableNote);
  hidden(`${prefix}-note`, !unavailableNote);
  const usageRow = $(`${prefix}-usage`);
  if (usageRow) {
    const usageAccount = snapshot?.usage?.activeAccountKey ?? null;
    if (snapshot?.usage && usageAccount !== lastQuotaUsageAccount) { lastQuotaUsageAccount = usageAccount; lastQuotaWindowUsage.clear(); }
    const winKey = group?.id ? `${group.id}:${window}` : null;
    const resetMs = typeof bucket?.resetAt === 'string' ? Date.parse(bucket.resetAt) : NaN;
    const resetMinute = Number.isFinite(resetMs) ? Math.round(resetMs / 60000) : null;
    const rawWinUsage = winKey && !bucket?.disabled && bucket?.available ? snapshot?.usage?.quotaWindows?.[winKey] : null;
    let winUsage = rawWinUsage && typeof rawWinUsage.observedTokens === 'number' && rawWinUsage.observedTokens > 0 ? rawWinUsage : null;
    if (winKey && winUsage) {
      lastQuotaWindowUsage.set(winKey, { resetMinute, usage: winUsage });
    } else if (winKey && !bucket?.disabled && bucket?.available && (snapshot?.usage?.summaryStale === true || !snapshot?.usage) && resetMinute !== null) {
      const prev = lastQuotaWindowUsage.get(winKey);
      if (prev && prev.resetMinute !== null && Math.abs(prev.resetMinute - resetMinute) <= 2) {
        const usedFrac = typeof remaining === 'number' ? Math.max(0, Math.min(1, 1 - remaining)) : null;
        const estFull = prev.usage.estimatedFullTokens ?? (prev.usage.observedTokens > 0 && usedFrac !== null && usedFrac >= 0.05 ? Math.round(prev.usage.observedTokens / usedFrac) : null);
        winUsage = { ...prev.usage, estimatedFullTokens: estFull };
      }
    } else if (winKey && snapshot?.usage && snapshot.usage.summaryStale !== true) {
      lastQuotaWindowUsage.delete(winKey);
    }
    const showUsage = Boolean(winUsage && typeof winUsage.observedTokens === 'number' && winUsage.observedTokens > 0);
    hidden(`${prefix}-usage`, !showUsage);
    if (showUsage) {
      const refText = winUsage.estimatedFullTokens ? ` (${t('quotaWindowFullRef', { full: compact(winUsage.estimatedFullTokens) })})` : '';
      text(`${prefix}-usage-value`, `${compact(winUsage.observedTokens)} ${tokUnit(winUsage.observedTokens)}${refText}`);
      usageRow.title = t('quotaWindowBasis');
    } else usageRow.removeAttribute('title');
  }
}

function renderPanelTrail(samples) {
  const svg = $('panel-speed-trail');
  if (!svg) return;
  const key = speedStyle.style + '|' + samples.join(',');
  if (svg.dataset.renderKey === key) return;
  svg.dataset.renderKey = key;
  const NS = 'http://www.w3.org/2000/svg', W = 120, H = 44, TOP = 14, snap = v => Math.round(v / 2) * 2;
  if (speedStyle.style !== 'cat') {
    const node = (tag, attrs) => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v)); return n; };
    const shape = language.minimalTrail(samples, { width: W, height: H, top: 5, bottom: 2, right: 4 });
    svg.replaceChildren(
      node('line', { class: 'panel-min-base', x1: 0, x2: W, y1: H - 0.5, y2: H - 0.5 }),
      ...(shape ? [node('path', { class: 'panel-min-area', d: shape.area }), node('path', { class: 'panel-min-line', d: shape.line }), node('circle', { class: 'panel-min-dot', cx: shape.end[0], cy: shape.end[1], r: 2.4 })] : []),
    );
    return;
  }
  const el = (tag, attrs) => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v)); return n; };
  let line = '', start = 0;
  if (samples.length) {
    const rawMax = Math.max(...samples), rawMin = Math.min(...samples), flat = rawMax === rawMin;
    const max = rawMax * 1.04, min = rawMin * 0.82, slots = Math.max(samples.length, 10), last = samples.length - 1;
    const x = idx => snap(W - ((last - idx) * (W - 4)) / (slots - 1)), y = val => flat ? snap(Math.round(H * 0.55)) : snap(TOP + (H - TOP - 4) * (1 - (val - min) / (max - min || 1)));
    start = Math.max(0, snap(x(0) - (W - 4) / (slots - 1)));
    line = `M${start} ${y(samples[0])}`;
    samples.forEach((v, idx) => { if (idx) line += `H${x(idx)}V${y(v)}`; });
    line += `H${W - 2}`;
  }
  svg.replaceChildren(
    el('line', { class: 'panel-speed-base', x1: 0, x2: W, y1: H - 0.5, y2: H - 0.5 }),
    ...(line ? [el('path', { class: 'panel-speed-area', d: `${line}V${H}H${start}Z` }), el('path', { class: 'panel-speed-line', d: line })] : []),
  );
}

const chartThemeKey=()=>`${document.documentElement.dataset.pulseTheme||''}|${document.documentElement.style.getPropertyValue('--pulse-accent')}|${document.documentElement.style.getPropertyValue('--pulse-background')}`;
const niceCeil=v=>{if(!(v>0))return 10;const exp=10**Math.floor(Math.log10(v)),f=v/exp;return (f<=1.2?1.2:f<=1.5?1.5:f<=2?2:f<=2.5?2.5:f<=3?3:f<=4?4:f<=5?5:f<=6?6:f<=8?8:10)*exp;};
const isoShift=(iso,delta)=>{const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(iso||'');return m?new Date(Date.UTC(+m[1],+m[2]-1,+m[3]+delta)).toISOString().slice(0,10):null;};
const svgNode=(tag,attrs,textVal)=>{const n=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [k,v]of Object.entries(attrs||{}))n.setAttribute(k,String(v));if(textVal!==undefined)n.textContent=String(textVal);return n;};

function renderPanelSpeedChart(samples, sessionAvg) {
  const body = $('speed-trend-body'), svg = $('panel-speed-chart'), empty = $('speed-trend-empty');
  if (!body || !svg || !empty) return;
  const list = Array.isArray(samples) ? samples.slice(-16) : [];
  if (list.length < 2) {
    empty.hidden = false; svg.toggleAttribute('hidden', true); text('speed-trend-meta', ''); svg.dataset.renderKey = ''; return;
  }
  empty.hidden = true; svg.toggleAttribute('hidden', false);
  text('speed-trend-meta', t('panelSpeedTrendMeta', { n: list.length }));
  const w = Math.round(body.clientWidth), h = Math.round(body.clientHeight);
  if (w < 60 || h < 48) return;
  const avg = typeof sessionAvg === 'number' && Number.isFinite(sessionAvg) && sessionAvg > 0 ? sessionAvg : null;
  const key = [speedStyle.style, list.join(','), avg !== null ? rate(avg) : '', w, h, chartThemeKey(), language.language].join('|');
  if (svg.dataset.renderKey === key) return;
  svg.dataset.renderKey = key;
  const L = 40, R = 10, T = 14, B = 18, pw = Math.max(20, w - L - R), ph = Math.max(20, h - T - B);
  const rawMax = Math.max(...list, avg || 0), yMax = niceCeil(rawMax * 1.12);
  const x = i => +(L + (i * pw) / (list.length - 1)).toFixed(1);
  const y = v => +(T + ph * (1 - Math.max(0, Math.min(1, v / yMax)))).toFixed(1);
  const fmtTick = val => val === 0 ? '0' : (yMax < 10 && val % 1 ? val.toFixed(1) : String(Math.round(val)));
  svg.setAttribute('viewBox', `0 0 ${w} ${h}`); svg.setAttribute('width', String(w)); svg.setAttribute('height', String(h));
  svg.setAttribute('aria-label', `${t('panelSpeedTrend')} · ${t('panelSpeedTrendMeta', { n: list.length })}`);
  const nodes = [svgNode('text', { class: 'extra-axis', x: L, y: T - 3 }, 'tok/s')];
  for (const val of [0, yMax / 2, yMax]) {
    const gy = y(val);
    nodes.push(svgNode('line', { class: 'extra-grid', x1: L, x2: w - R, y1: gy, y2: gy }));
    nodes.push(svgNode('text', { class: 'extra-axis', x: L - 5, y: +(gy + 3).toFixed(1), 'text-anchor': 'end' }, fmtTick(val)));
  }
  const baseY = +(T + ph).toFixed(1);
  if (speedStyle.style === 'cat') {
    let line = `M${x(0)} ${y(list[0])}`;
    for (let i = 1; i < list.length; i++) line += `H${x(i)}V${y(list[i])}`;
    nodes.push(svgNode('path', { class: 'panel-speed-area', d: `${line}V${baseY}H${x(0)}Z` }), svgNode('path', { class: 'panel-speed-line', d: line }));
  } else {
    let line = `M${x(0)} ${y(list[0])}`;
    for (let i = 1; i < list.length; i++) line += `L${x(i)} ${y(list[i])}`;
    nodes.push(svgNode('path', { class: 'panel-min-area', d: `${line}L${x(list.length - 1)} ${baseY}L${x(0)} ${baseY}Z` }), svgNode('path', { class: 'panel-min-line', d: line }), svgNode('circle', { class: 'panel-min-dot', cx: x(list.length - 1), cy: y(list.at(-1)), r: 2.6 }));
  }
  if (avg !== null) {
    const ay = y(avg);
    nodes.push(svgNode('line', { class: 'extra-avg-line', x1: L, x2: w - R, y1: ay, y2: ay }));
    nodes.push(svgNode('text', { class: 'extra-avg-label', x: w - R, y: +(ay > T + 13 ? ay - 4 : ay + 11).toFixed(1), 'text-anchor': 'end' }, t('panelSpeedAvgTag', { rate: rate(avg) })));
  }
  nodes.push(svgNode('text', { class: 'extra-axis', x: L, y: h - 4, 'text-anchor': 'start' }, '#1'));
  if (list.length >= 5) {
    const mid = Math.floor((list.length - 1) / 2);
    nodes.push(svgNode('text', { class: 'extra-axis', x: x(mid), y: h - 4, 'text-anchor': 'middle' }, `#${mid + 1}`));
  }
  nodes.push(svgNode('text', { class: 'extra-axis', x: w - R, y: h - 4, 'text-anchor': 'end' }, `#${list.length}`));
  list.forEach((v, i) => {
    const hit = svgNode('circle', { class: 'extra-hit', cx: x(i), cy: y(v), r: 6 });
    hit.append(svgNode('title', null, `#${i + 1} · ${rate(v)} tok/s`));
    nodes.push(hit);
  });
  svg.replaceChildren(...nodes);
}

function renderPanelUsageChart(usage) {
  const body = $('usage-14d-body'), svg = $('panel-usage-chart');
  if (!body || !svg) return;
  if (!usage) { svg.dataset.renderKey = ''; return; }
  const today = typeof usage.today === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(usage.today) ? usage.today : new Date().toISOString().slice(0, 10);
  const dayMap = new Map();
  for (const day of usage.days || []) {
    if (!day?.date || !day.models) continue;
    let total = 0, cacheRead = 0;
    for (const r of Object.values(day.models)) { total += r?.total || 0; cacheRead += r?.cacheRead || 0; }
    const prev = dayMap.get(day.date);
    dayMap.set(day.date, { total: (prev?.total || 0) + total, cacheRead: (prev?.cacheRead || 0) + cacheRead });
  }
  const days14 = [];
  let sum14 = 0;
  for (let i = -13; i <= 0; i++) {
    const date = isoShift(today, i), entry = dayMap.get(date);
    const total = entry?.total || 0, cacheRead = Math.min(total, entry?.cacheRead || 0), fresh = Math.max(0, total - cacheRead);
    sum14 += total;
    days14.push({ date, total, cacheRead, fresh, isToday: i === 0 });
  }
  text('usage-14d-total', `${compact(sum14)} ${tokUnit(sum14)}`);
  const w = Math.round(body.clientWidth), h = Math.round(body.clientHeight);
  if (w < 60 || h < 48) return;
  const sig = days14.map(d => `${d.date}:${d.total}:${d.cacheRead}`).join(',');
  const key = [sig, w, h, chartThemeKey(), language.language].join('|');
  if (svg.dataset.renderKey === key) return;
  svg.dataset.renderKey = key;
  const L = 40, R = 8, T = 10, B = 18, pw = Math.max(20, w - L - R), ph = Math.max(20, h - T - B);
  const maxTot = Math.max(0, ...days14.map(d => d.total)), yMax = maxTot > 0 ? niceCeil(maxTot) : 1;
  const y = v => +(T + ph * (1 - Math.max(0, Math.min(1, v / yMax)))).toFixed(1);
  svg.setAttribute('viewBox', `0 0 ${w} ${h}`); svg.setAttribute('width', String(w)); svg.setAttribute('height', String(h));
  svg.setAttribute('aria-label', `${t('panelUsage14d')} · ${compact(sum14)} ${tokUnit(sum14)}`);
  const nodes = [];
  for (const val of maxTot > 0 ? [0, yMax / 2, yMax] : [0]) {
    const gy = y(val);
    nodes.push(svgNode('line', { class: 'extra-grid', x1: L, x2: w - R, y1: gy, y2: gy }));
    nodes.push(svgNode('text', { class: 'extra-axis', x: L - 5, y: +(gy + 3).toFixed(1), 'text-anchor': 'end' }, val === 0 ? '0' : compact(Math.round(val))));
  }
  const slot = pw / 14, bw = Math.max(4, Math.min(slot * 0.66, 28)), baseY = T + ph;
  days14.forEach((d, i) => {
    const bx = +(L + i * slot + (slot - bw) / 2).toFixed(1);
    const g = svgNode('g', { class: d.isToday ? 'usage-bar is-today' : 'usage-bar', 'data-date': d.date });
    g.append(svgNode('rect', { class: 'extra-hit', x: +(L + i * slot).toFixed(1), y: T, width: +slot.toFixed(1), height: ph }));
    if (d.total > 0) {
      const totalH = Math.max(2, (d.total / yMax) * ph);
      let cacheH = d.cacheRead > 0 ? Math.max(d.fresh > 0 ? 1 : totalH, (d.cacheRead / d.total) * totalH) : 0;
      cacheH = Math.min(totalH, cacheH);
      const freshH = Math.max(0, totalH - cacheH);
      if (cacheH > 0) g.append(svgNode('rect', { class: 'usage-bar-cache', x: bx, y: +(baseY - cacheH).toFixed(1), width: +bw.toFixed(1), height: +cacheH.toFixed(1), rx: 1.5 }));
      if (freshH > 0) g.append(svgNode('rect', { class: 'usage-bar-fresh', x: bx, y: +(baseY - totalH).toFixed(1), width: +bw.toFixed(1), height: +freshH.toFixed(1), rx: 1.5 }));
    } else {
      g.append(svgNode('rect', { class: 'usage-bar-zero', x: bx, y: +(baseY - 1).toFixed(1), width: +bw.toFixed(1), height: 1 }));
    }
    const tip = d.total > 0 ? `${d.date} · ${compact(d.total)} ${tokUnit(d.total)} (${count(d.total)} · ${t('cacheRead')} ${compact(d.cacheRead)})` : `${d.date} · 0 toks`;
    g.append(svgNode('title', null, tip));
    nodes.push(g);
  });
  nodes.push(svgNode('text', { class: 'extra-axis', x: L, y: h - 4, 'text-anchor': 'start' }, days14[0].date.slice(5)));
  nodes.push(svgNode('text', { class: 'extra-axis', x: +(L + 6.5 * slot).toFixed(1), y: h - 4, 'text-anchor': 'middle' }, days14[6].date.slice(5)));
  nodes.push(svgNode('text', { class: 'extra-axis', x: w - R, y: h - 4, 'text-anchor': 'end' }, days14[13].date.slice(5)));
  svg.replaceChildren(...nodes);
}

function renderPanelContextInspector(speed, comp, hasCapacity) {
  const segWrap = $('context-segments'), fillEl = $('context-fill');
  const context = speed?.context;
  const activeConv = speed?.conversationId || null;
  const compMatches = Boolean(comp?.available && Array.isArray(comp.groups) && comp.groups.length && (!comp.conversationId || !activeConv || comp.conversationId === activeConv));
  if (segWrap && compMatches && hasCapacity) {
    fillEl.hidden = true;
    segWrap.hidden = false;
    const totalGroups = comp.groups.reduce((s, g) => s + (g.tokens || 0), 0);
    const fillPct = Math.min(100, context.usedFraction * 100);
    const sig = `${fillPct.toFixed(1)}|${comp.groups.map(g => `${g.id}:${g.tokens}`).join(',')}`;
    if (segWrap.dataset.sig !== sig) {
      segWrap.dataset.sig = sig;
      const scale = totalGroups > 0 ? fillPct / totalGroups : 0;
      segWrap.replaceChildren(...comp.groups.filter(g => g.tokens > 0).map(g => {
        const i = document.createElement('i');
        i.style.width = `${Math.max(0.5, g.tokens * scale)}%`;
        i.style.background = PANEL_CAT_COLORS[g.id] || PANEL_CAT_COLORS.other;
        return i;
      }));
    }
  } else {
    if (segWrap) { segWrap.hidden = true; if (segWrap.dataset.sig) { segWrap.dataset.sig = ''; segWrap.replaceChildren(); } }
    fillEl.hidden = false;
    fillEl.style.width = hasCapacity ? `${Math.min(1, context.usedFraction) * 100}%` : '0%';
    fillEl.style.background = hasCapacity && context.usedFraction >= .9 ? 'var(--pulse-danger)' : hasCapacity && context.usedFraction >= .75 ? 'var(--pulse-warning)' : '';
  }

  const panel = $('panel-context-inspector');
  const toggleBtn = $('panel-context-inspect');
  if (!panel || !toggleBtn) return;
  toggleBtn.setAttribute('aria-expanded', String(compositionExpanded));
  panel.hidden = !compositionExpanded;
  if (!compositionExpanded) return;

  const statusEl = $('panel-ctx-status'), rowsEl = $('panel-ctx-breakdown'), drillsEl = $('panel-ctx-drills');
  const pct1 = r => (typeof r === 'number' && Number.isFinite(r)) ? `${(r * 100).toFixed(1)}%` : '—';
  const mk = (tag, cls, txt) => { const n = document.createElement(tag); if (cls) n.className = cls; if (txt !== undefined) n.textContent = String(txt); return n; };

  if (compositionLoading && !comp) {
    statusEl.hidden = false; statusEl.textContent = t('loadingComposition');
    rowsEl.hidden = true; drillsEl.hidden = true;
  } else if (compMatches) {
    statusEl.hidden = true;
    rowsEl.hidden = false;
    rowsEl.replaceChildren();
    const maxTok = context?.maxTokens || comp.maxTokens || comp.usedTokens || 1;
    for (const g of comp.groups) {
      const row = mk('div', 'ctx-cat-row');
      const sw = mk('i', 'ctx-swatch'); sw.style.background = PANEL_CAT_COLORS[g.id] || PANEL_CAT_COLORS.other;
      row.append(sw, mk('span', 'ctx-cat-name', t(PANEL_CAT_LABELS[g.id] || 'catOther')), mk('span', 'ctx-cat-toks', compact(g.tokens)), mk('span', 'ctx-cat-pct', pct1(g.tokens / maxTok)));
      rowsEl.append(row);
    }
    const usedTok = comp.usedTokens ?? context?.usedTokens;
    if (maxTok > 0 && typeof usedTok === 'number') {
      const freeTok = Math.max(0, maxTok - usedTok);
      rowsEl.append(mk('div', 'ctx-divider'));
      const freeRow = mk('div', 'ctx-cat-row is-muted');
      const sw = mk('i', 'ctx-swatch'); sw.style.background = PANEL_CAT_COLORS.free;
      freeRow.append(sw, mk('span', 'ctx-cat-name', t('catFree')), mk('span', 'ctx-cat-toks', compact(freeTok)), mk('span', 'ctx-cat-pct', pct1(freeTok / maxTok)));
      rowsEl.append(freeRow);
    }
    const drillList = (comp.drilldowns || []).filter(d => Array.isArray(d.items) && d.items.length > 0);
    drillsEl.hidden = !drillList.length;
    drillsEl.replaceChildren();
    for (const d of drillList) {
      const open = openPanelDrills.has(d.id);
      const head = mk('button', 'ctx-drill-head'); head.type = 'button'; head.setAttribute('aria-expanded', String(open));
      head.append(mk('span', '', `${open ? '▾' : '▸'} ${t(PANEL_CAT_LABELS[d.id] || 'catOther')}`), mk('span', '', String(d.count || d.items.length)));
      head.addEventListener('click', () => { if (openPanelDrills.has(d.id)) openPanelDrills.delete(d.id); else openPanelDrills.add(d.id); render(); });
      drillsEl.append(head);
      if (open) {
        const list = mk('div', 'ctx-drill-list');
        for (const item of d.items) {
          const r = mk('div', 'ctx-drill-row');
          const shortName = item.name.length > 28 && (item.name.includes('\\') || item.name.includes('/'))
            ? item.name.split(/[\\/]+/).filter(Boolean).slice(-2).join('/')
            : item.name;
          const labelEl = mk('span', '', shortName);
          labelEl.title = item.name;
          r.append(labelEl, mk('span', '', compact(item.tokens)));
          list.append(r);
        }
        drillsEl.append(list);
      }
    }
  } else {
    statusEl.hidden = true;
    drillsEl.hidden = true;
    const tr = speed?.transcriptStats;
    if (tr && ['ready', 'partial'].includes(tr.status) && tr.totalTokens > 0) {
      rowsEl.hidden = false;
      rowsEl.replaceChildren();
      for (const [k, v, c] of [['transcriptUser', tr.userTokens, 'var(--pulse-accent)'], ['transcriptAssistant', tr.assistantTokens, 'var(--ctx-cat-prompt)'], ['transcriptTool', tr.toolTokens, 'var(--ctx-cat-tools)'], ['transcriptSystem', tr.systemTokens, 'var(--ctx-cat-tail)']]) {
        if (!(v > 0)) continue;
        const row = mk('div', 'ctx-cat-row');
        const sw = mk('i', 'ctx-swatch'); sw.style.background = c;
        row.append(sw, mk('span', 'ctx-cat-name', t(k)), mk('span', 'ctx-cat-toks', compact(v)), mk('span', 'ctx-cat-pct', pct1(v / tr.totalTokens)));
        rowsEl.append(row);
      }
    } else {
      rowsEl.hidden = true;
      rowsEl.replaceChildren();
    }
  }

  // Trend SVG (bounded to recent 64 points for compact sidebar layout)
  const trend = speed?.contextTrend || null;
  const allPoints = Array.isArray(trend?.points) ? trend.points : [];
  const sliceStart = Math.max(0, allPoints.length - 64);
  const points = sliceStart > 0 ? allPoints.slice(sliceStart) : allPoints;
  const rawCompactions = Array.isArray(trend?.compactions) ? trend.compactions : [];
  const compactions = sliceStart > 0
    ? rawCompactions.filter(c => c && typeof c.pointIndex === 'number' && c.pointIndex >= sliceStart).map(c => ({ ...c, pointIndex: c.pointIndex - sliceStart }))
    : rawCompactions;
  const rawCacheHits = Array.isArray(trend?.cacheHits) ? trend.cacheHits : [];
  const cacheHits = points.map((_, i) => {
    const v = rawCacheHits[sliceStart + i];
    return typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1 ? v : null;
  });
  const hasCacheHits = cacheHits.some(v => v !== null);
  const turnMap = new Map();
  for (const item of (Array.isArray(trend?.turns) ? trend.turns : [])) {
    if (!item || typeof item !== 'object') continue;
    const pi = item.pointIndex - sliceStart;
    if (Number.isInteger(pi) && pi >= 0 && pi < points.length && Number.isInteger(item.turn) && item.turn >= 1) {
      turnMap.set(pi, item.turn);
    }
  }
  const turnEntries = [...turnMap.entries()].sort((a, b) => a[0] - b[0]);
  const metaEl = $('panel-ctx-trend-meta'), boxEl = $('panel-ctx-trend-box'), emptyEl = $('panel-ctx-trend-empty'), legendEl = $('panel-ctx-trend-legend');
  const oldSvg = boxEl.querySelector('svg.ctx-trend-svg'); if (oldSvg) oldSvg.remove();
  metaEl.textContent = points.length
    ? (turnEntries.length ? t('contextTrendReqTurns', { n: trend.totalRequests || points.length, turns: turnEntries.length }) : t('contextTrendReqCount', { n: trend.totalRequests || points.length }))
    : '';
  if (!points.length) {
    emptyEl.hidden = false; emptyEl.textContent = t('contextTrendEmpty');
    if (legendEl) { legendEl.hidden = true; legendEl.replaceChildren(); }
  } else {
    emptyEl.hidden = true;
    if (legendEl) {
      legendEl.hidden = !hasCacheHits && !compactions.length && !turnEntries.length;
      if (!legendEl.hidden) {
        legendEl.replaceChildren();
        const addItem = (swatchCls, color, label) => {
          const item = mk('span', 'ctx-legend-item');
          const sw = mk('i', swatchCls);
          if (color) sw.style.background = color;
          item.append(sw, mk('span', '', label));
          legendEl.append(item);
        };
        addItem('ctx-legend-dot', 'var(--pulse-accent)', t('contextTrendLegendContext'));
        if (hasCacheHits) addItem('ctx-legend-dot', 'var(--ctx-trend-cache)', t('contextTrendLegendCache'));
        if (turnEntries.length) addItem('ctx-legend-ring', '', t('contextTrendLegendTurn'));
        if (compactions.length) addItem('ctx-legend-dash', '', t('contextTrendLegendCompact'));
      }
    }
    const NS = 'http://www.w3.org/2000/svg';
    const sv = (tag, attrs) => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v)); return n; };
    const W = 260, H = 76, padL = 4, padR = 4, padT = 6, padB = 6, plotW = W - padL - padR, plotH = H - padT - padB;
    const yAt = r => Math.round((padT + plotH * (1 - Math.max(0, Math.min(1, r)))) * 10) / 10;
    const fallbackMax = context?.maxTokens || Math.max(...points.map(p => p.maxTokens || p.usedTokens), 1);
    const ratios = points.map(p => Math.min(1, p.usedTokens / (p.maxTokens || fallbackMax || 1)));
    const coords = ratios.map((r, i) => [
      Math.round((points.length === 1 ? padL + plotW / 2 : padL + (i / (points.length - 1)) * plotW) * 10) / 10,
      yAt(r),
    ]);
    const svg = sv('svg', { class: 'ctx-trend-svg', viewBox: `0 0 ${W} ${H}` });
    svg.append(
      sv('line', { x1: padL, x2: W - padR, y1: padT + plotH * 0.1, y2: padT + plotH * 0.1, stroke: 'var(--pulse-danger)', 'stroke-width': 1, 'stroke-dasharray': '3 3', opacity: 0.45 }),
      sv('line', { x1: padL, x2: W - padR, y1: padT + plotH * 0.5, y2: padT + plotH * 0.5, stroke: 'var(--pulse-separator)', 'stroke-width': 1, 'stroke-dasharray': '3 3' }),
    );
    let lastGuideX = -Infinity;
    for (const [pi] of turnEntries) {
      const cx = coords[pi][0];
      if (cx - lastGuideX < 5) continue;
      lastGuideX = cx;
      svg.append(sv('line', {
        x1: cx, x2: cx, y1: padT, y2: padT + plotH,
        stroke: 'var(--pulse-foreground)', 'stroke-width': 0.7, 'stroke-dasharray': '1.5 2.5', opacity: 0.12,
      }));
    }
    if (coords.length === 1) {
      if (!turnMap.has(0)) svg.append(sv('circle', { cx: coords[0][0], cy: coords[0][1], r: 3, fill: 'var(--pulse-accent)' }));
    } else {
      const lineD = 'M' + coords.map(c => c.join(' ')).join('L');
      svg.append(
        sv('path', { d: `${lineD}L${coords.at(-1)[0]} ${padT + plotH}L${coords[0][0]} ${padT + plotH}Z`, fill: 'color-mix(in srgb,var(--pulse-accent) 14%,transparent)' }),
        sv('path', { d: lineD, fill: 'none', stroke: 'var(--pulse-accent)', 'stroke-width': 1.6, 'stroke-linejoin': 'round' }),
      );
    }
    if (hasCacheHits) {
      let seg = [];
      let lastCachePt = null;
      const flushSeg = () => {
        if (seg.length === 1) {
          svg.append(sv('circle', { cx: seg[0][0], cy: seg[0][1], r: 2, fill: 'var(--ctx-trend-cache)' }));
        } else if (seg.length > 1) {
          svg.append(sv('path', {
            d: 'M' + seg.map(c => c.join(' ')).join('L'),
            fill: 'none', stroke: 'var(--ctx-trend-cache)', 'stroke-width': 1.4, 'stroke-linejoin': 'round', 'stroke-linecap': 'butt', opacity: 0.92,
          }));
        }
        seg = [];
      };
      for (let i = 0; i < cacheHits.length; i++) {
        const r = cacheHits[i];
        if (r !== null) { const pt = [coords[i][0], yAt(r)]; seg.push(pt); lastCachePt = pt; }
        else flushSeg();
      }
      flushSeg();
      if (lastCachePt && coords.length > 1) {
        svg.append(sv('circle', { cx: lastCachePt[0], cy: lastCachePt[1], r: 2.2, fill: 'var(--ctx-trend-cache)' }));
      }
    }
    const turnR = coords.length === 1 ? 3 : points.length > 45 ? 2.1 : 2.4;
    const turnStrokeW = 1.45;
    for (const [pi, tn] of turnEntries) {
      const [cx, cy] = coords[pi];
      svg.append(sv('circle', {
        cx, cy, r: turnR, 'data-turn': tn,
        fill: 'var(--pulse-card)', stroke: 'var(--pulse-accent)', 'stroke-width': turnStrokeW,
      }));
    }
    for (const c of compactions) {
      const idx = Math.max(0, Math.min(coords.length - 1, c.pointIndex > 0 ? c.pointIndex - 1 : 0));
      const cx = coords[idx][0];
      svg.append(
        sv('line', { x1: cx, x2: cx, y1: padT, y2: padT + plotH, stroke: 'var(--pulse-warning)', 'stroke-width': 1.1, 'stroke-dasharray': '2 2' }),
        sv('circle', { cx, cy: coords[idx][1], r: 2.5, fill: 'var(--pulse-card)', stroke: 'var(--pulse-warning)', 'stroke-width': 1.4 }),
      );
    }
    boxEl.append(svg);
  }
  const compListEl = $('panel-ctx-comp-list');
  if (compactions.length) {
    compListEl.hidden = false;
    compListEl.replaceChildren();
    const baseOffset = Math.max(0, (trend?.totalRequests || points.length) - points.length);
    for (const c of compactions) {
      const row = mk('div', 'ctx-comp-row');
      row.append(
        mk('span', '', t('compactionStepLabel', { index: baseOffset + Math.max(1, c.pointIndex) })),
        mk('span', '', `${c.beforeTokens !== null ? compact(c.beforeTokens) : '—'} → ${c.afterTokens !== null ? compact(c.afterTokens) : '—'}`),
      );
      compListEl.append(row);
    }
  } else {
    compListEl.hidden = true;
    compListEl.replaceChildren();
  }
}

function render() {
  if (!snapshot) return;
  const groups = snapshot.groups || [], speed = snapshot.speed, composerModel = snapshot.composerModel || null;
  const modelSig = `${composerModel || ''}\n${speed?.model || ''}`;
  if (lastModelSig === null) lastModelSig = modelSig;
  else if (modelSig !== lastModelSig) { lastModelSig = modelSig; selectedGroup = null; }
  autoGroupId = language.chooseQuotaGroup(groups, [composerModel, speed?.model], null)?.id || null;
  group = chooseGroup(groups, speed, composerModel);
  const optionsKey = JSON.stringify([groups.map(g => [g.id,groupLabel(g)]),Boolean(group),language.language]);
  const select = $('quota-group');
  if (select.dataset.options !== optionsKey) {
    const options=groups.map(g=>new Option(groupLabel(g),g.id));
    if(!group){const empty=new Option(t('unavailableQuota'),'');empty.disabled=true;options.unshift(empty);}
    select.replaceChildren(...options);
    select.dataset.options = optionsKey;
  }
  select.value = group?.id||'';
  select.dataset.quotaFamily=language.quotaGroupKind(group)||'';
  select.title = group?groupLabel(group):t('unavailableQuota');
  for (const element of document.querySelectorAll('.group-name')) element.textContent = group ? groupLabel(group) : '—';
  const now = Date.now() + serverOffset;
  const panelSpot = $('panel-active-group');
  if (panelSpot) {
    text('panel-group-name', group ? groupLabel(group) : '—');
    hidden('panel-active-group', !group);
    const pace = group ? language.groupQuotaPace(group, now, snapshot?.usage?.quotaWindows || null) : null;
    const badge = $('panel-quota-pace');
    if (badge) {
      hidden('panel-quota-pace', !pace);
      if (pace) {
        text('panel-quota-pace-text', pace.label);
        badge.dataset.pace = pace.pace;
        if (pace.critical) badge.dataset.critical = 'true'; else badge.removeAttribute('data-critical');
        badge.title = pace.title;
      }
    }
  }
  const visibleQuotaWindows=language.quotaWindows(group),isArgon=language.quotaGroupKind(group)==='gemini-argon';
  for(const [key,prefix]of[['5h','five'],['weekly','week']]){
    hidden(`${prefix}-summary`,!visibleQuotaWindows.includes(key));hidden(`${prefix}-details`,!visibleQuotaWindows.includes(key));
  }
  $('quota-overview').dataset.windows=String(visibleQuotaWindows.length);
  text('week-summary-label',t(isArgon?'argonWeek':'weekShort'));text('week-quota-title',t(isArgon?'argonWeek':'week'));
  $('week-details').setAttribute('aria-label',t(isArgon?'argonWeek':'week'));
  renderQuota('5h','five',now); renderQuota('weekly','week',now);
  const sibWrap = $('panel-quota-siblings');
  if (sibWrap) {
    const siblings = group ? groups.filter(g => g.id !== group.id) : groups;
    hidden('panel-quota-siblings', !siblings.length);
    const sibSig = JSON.stringify(siblings.map(g => [g.id, groupLabel(g), language.quotaWindows(g), language.quotaGroupKind(g) === 'gemini-argon', language.language]));
    if (sibWrap.dataset.signature !== sibSig) {
      sibWrap.replaceChildren(...siblings.map(g => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'quota-sibling';
        btn.dataset.group = g.id;
        const wins = language.quotaWindows(g), sibArgon = language.quotaGroupKind(g) === 'gemini-argon';
        const lbl = document.createElement('span'); lbl.className = 'sibling-label';
        const dot = document.createElement('i'); dot.className = 'sibling-dot'; dot.setAttribute('aria-hidden', 'true');
        const name = document.createElement('span'); name.className = 'sibling-name'; name.textContent = groupLabel(g);
        lbl.append(dot, name);
        const metrics = document.createElement('span'); metrics.className = 'sibling-metrics';
        for (const w of wins) {
          const winEl = document.createElement('span'); winEl.className = 'sibling-win'; winEl.dataset.window = w;
          const tagEl = document.createElement('span'); tagEl.className = 'sibling-tag'; tagEl.textContent = w === '5h' ? '5h' : t(sibArgon ? 'argonWeek' : 'weekShort');
          const valEl = document.createElement('span'); valEl.className = 'sibling-val'; valEl.textContent = '—';
          const bar = document.createElement('i'); bar.className = 'sibling-bar';
          const fill = document.createElement('i'); bar.append(fill);
          winEl.append(tagEl, valEl, bar);
          metrics.append(winEl);
        }
        btn.append(lbl, metrics);
        btn.addEventListener('click', () => {
          const kb = btn.matches(':focus-visible');
          selectedGroup = g.id === autoGroupId ? null : g.id;
          render();
          if (kb) sibWrap.querySelector('.quota-sibling')?.focus({ preventScroll: true });
        });
        return btn;
      }));
      sibWrap.dataset.signature = sibSig;
    }
    for (const btn of sibWrap.children) {
      const g = groups.find(item => item.id === btn.dataset.group);
      if (!g) continue;
      const wins = language.quotaWindows(g), sibArgon = language.quotaGroupKind(g) === 'gemini-argon';
      const tipParts = [groupLabel(g)];
      for (const w of wins) {
        const winEl = btn.querySelector(`.sibling-win[data-window="${w}"]`);
        if (!winEl) continue;
        const b = g?.windows?.[w], remaining = language.quotaRemaining(b), val = b?.disabled ? t('unavailableQuota') : percent(remaining);
        const valEl = winEl.querySelector('.sibling-val'), fillEl = winEl.querySelector('.sibling-bar i');
        if (valEl && valEl.textContent !== val) valEl.textContent = val;
        if (fillEl) {
          const nextWidth = typeof remaining === 'number' ? `${remaining * 100}%` : '0%';
          const nextBg = remaining !== null && remaining < .05 ? 'var(--pulse-danger)' : remaining !== null && remaining < .2 ? 'var(--pulse-warning)' : '';
          if (fillEl.style.width !== nextWidth) fillEl.style.width = nextWidth;
          if (fillEl.style.background !== nextBg) fillEl.style.background = nextBg;
        }
        const tag = w === '5h' ? '5h' : t(sibArgon ? 'argonWeek' : 'weekShort');
        tipParts.push(`${tag} ${val}`);
      }
      const tip = tipParts.join(' · ');
      if (btn.title !== tip) btn.title = tip;
    }
  }
  const isFiniteRate=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0;
  const legacyRate=speed?.latestRateStatus==='legacy',unreliableRate=speed?.latestRateStatus==='unreliable';
  const latestVal=!speed||legacyRate?null:!unreliableRate&&isFiniteRate(speed.latestTps)?speed.latestTps:isFiniteRate(speed.tps)?speed.tps:null;
  const trailSamples=speed&&!legacyRate?(Array.isArray(speed.recentTps)&&speed.recentTps.length?speed.recentTps.filter(v=>isFiniteRate(v)&&v>0):latestVal>0?[Math.round(latestVal*10)/10]:[]):[];
  renderPanelTrail(trailSamples);
  lastTrailSamples=trailSamples;
  lastSessionAvg=!legacyRate&&isFiniteRate(speed?.tps)&&speed.tps>0?speed.tps:null;
  renderPanelSpeedChart(lastTrailSamples,lastSessionAvg);
  $('strip-tps').textContent = rate(speed?.tps);
  $('speed-tab').title=rate(speed?.tps)+' tok/s';
  $('session-tps').textContent = legacyRate?t('ratePending'):rate(speed?.tps);
  hidden('panel-session-unit',Boolean(legacyRate));
  $('latest-tps').textContent = unreliableRate?t('timingUnreliable'):legacyRate?t('ratePending'):rate(latestVal);
  if(unreliableRate||legacyRate)$('latest-tps').setAttribute('data-status','true');else $('latest-tps').removeAttribute('data-status');
  hidden('panel-latest-unit',Boolean(unreliableRate||legacyRate));
  const peakCandidate=legacyRate||!speed?-1:isFiniteRate(speed.peakTps)?speed.peakTps:Math.max(isFiniteRate(speed.tps)?speed.tps:-1,!unreliableRate&&isFiniteRate(speed.latestTps)?speed.latestTps:-1);
  text('peak-tps',peakCandidate>=0?rate(peakCandidate):'—');
  $('request-count').textContent = t('sampleCount',{n:speed?.measuredRequests??0});
  $('session-steps').textContent = speed ? t('rounds',{rounds:speed.rounds,steps:speed.steps}).replace(/\s*·\s*$/,'') : '';
  const collectionLimited=snapshot.collection?.state==='limited',collectionProcessing=snapshot.collection?.state==='processing'&&snapshot.collection.code==='background-collection';
  $('strip-model').textContent = collectionProcessing?t(speed?'collectionSaved':'collectionProcessing'):collectionLimited?t(speed?'collectionSaved':'collectionLimited'):speed?.model || t(snapshot.sessionError?'collectionUnavailable':'waitingRequest');
  $('strip-model').title=$('strip-model').textContent;
  $('model-time').textContent = language.elapsed(speed?.modelSeconds);
  $('tool-time').textContent = language.elapsed(speed?.toolSeconds);
  text('speed-times', speed ? `${language.elapsed(speed.modelSeconds)} / ${language.elapsed(speed.toolSeconds)}` : '—');
  if ($('speed-times')?.parentElement) $('speed-times').parentElement.title = speed ? `${t('modelTime')}: ${language.elapsed(speed.modelSeconds)} · ${t('toolTime')}: ${language.elapsed(speed.toolSeconds)}` : '';
  $('ttft').textContent = language.elapsed(speed?.ttftSeconds);
  const respOut = speed?.counts?.responseOutput, thinkOut = speed?.counts?.thinkingOutput;
  $('token-detail').textContent = speed ? `${count(respOut)} / ${count(thinkOut)} ${tokUnit((respOut || 0) + (thinkOut || 0))}` : '—';
  text('speed-basis-tag', speed ? t(speed.rateBasis === 'all-output' ? 'basisShortAll' : 'basisShortResponse') : '');
  const taskUsage=Number.isSafeInteger(speed?.taskUsage?.subagents)&&speed.taskUsage.subagents>0?speed.taskUsage:null;
  const usage=taskUsage||speed,cache=usage?.cache;
  const currentOnly=!collectionLimited&&!collectionProcessing&&taskUsage?.state==='partial'&&taskUsage.loadedSubagents===0;
  const cacheTab=$('cache-tab');
  const setAttr=(el,name,value)=>{if(el&&el.getAttribute(name)!==value){if(value===null)el.removeAttribute(name);else el.setAttribute(name,value);}};
  setAttr(cacheTab,'data-task-current-only',currentOnly?'true':null);
  setAttr(cacheTab,'aria-label',currentOnly?t('taskCurrentOnly'):null);
  const context=speed?.context,hasCapacity=typeof context?.usedFraction==='number';
  const transcript=speed?.transcriptStats;
  const trendCompactions=typeof speed?.contextTrend?.totalCompactions==='number'&&speed.contextTrend.totalCompactions>0?speed.contextTrend.totalCompactions:null;
  const trCompactions=transcript&&['ready','partial'].includes(transcript.status)&&typeof transcript.compactionMarkers==='number'?transcript.compactionMarkers:null;
  const compactions=trendCompactions??trCompactions;
  const compSuffix=compactions!==null&&compactions>0?` · 🗜 ${t('contextCompactionCount',{n:compactions})}`:'';
  const hasHostEst=typeof context?.hostEstimatedTokens==='number'&&Number.isFinite(context.hostEstimatedTokens);
  const ctxDetailTip=context?(context.estimated===false
    ?`${t('contextActualLabel')}: ${t('contextTokens',{used:count(context.usedTokens),max:context.maxTokens===null?'—':count(context.maxTokens)})}${hasHostEst?` · ${t('contextHostEstShort',{est:count(context.hostEstimatedTokens)})}`:''}`
    :`${t('contextEstimateLabel')}: ${t('contextTokens',{used:count(context.usedTokens),max:context.maxTokens===null?'—':count(context.maxTokens)})}`):null;
  $('strip-context').textContent=hasCapacity?`${Math.round(context.usedFraction*100)}%`:'—';
  $('strip-context-size').textContent=context?`${compact(context.usedTokens)} / ${context.maxTokens===null?'—':compact(context.maxTokens)}`:'—';
  $('context-tab').title=(ctxDetailTip||t('contextUnknown'))+compSuffix;
  $('context-summary').textContent=hasCapacity?t('contextUsed',{used:Math.round(context.usedFraction*100),remaining:Math.round(context.remainingFraction*100)}):t('contextUnknown');
  $('context-tokens').textContent=context?t('contextTokens',{used:compact(context.usedTokens),max:context.maxTokens===null?'—':compact(context.maxTokens)}):'—';
  if(ctxDetailTip)$('context-tokens').setAttribute('title',ctxDetailTip);else $('context-tokens').removeAttribute('title');
  $('context-model').textContent=context?.model||'—';
  const compactionPill=$('context-compaction-pill');
  if(compactionPill){
    hidden('context-compaction-pill',!(compactions!==null&&compactions>0));
    if(compactions!==null&&compactions>0){
      compactionPill.textContent=`🗜 ${t('contextCompactionCount',{n:compactions})}`;
      compactionPill.title=t('contextCompactionsTitle',{n:compactions});
    }
  }
  renderPanelContextInspector(speed, snapshot.contextComposition || null, hasCapacity);
  if(hasCapacity){$('context-track').setAttribute('aria-valuenow',String(Math.min(100,context.usedFraction*100)));$('context-track').setAttribute('aria-valuemin','0');$('context-track').setAttribute('aria-valuemax','100');}else $('context-track').removeAttribute('aria-valuenow');
  const setTip=(el,tip)=>setAttr(el,'title',tip);
  const latestHit=typeof speed?.cache?.latestHitRate==='number'&&Number.isFinite(speed.cache.latestHitRate)?speed.cache.latestHitRate:null;
  const avgHit=typeof cache?.hitRate==='number'&&Number.isFinite(cache.hitRate)?cache.hitRate:null;
  const canToggleRate=latestHit!==null&&avgHit!==null;
  const showLatest=latestHit!==null&&(avgHit===null||cacheRateMode.mode==='latest');
  const stripHit=showLatest?latestHit:avgHit;
  text('strip-cache',percent(stripHit));
  const ratePill=$('cache-rate');
  text('cache-rate',canToggleRate?t(showLatest?'cacheLatestPill':'cacheAvgPill',{rate:percent(stripHit)}):percent(stripHit));
  ratePill?.toggleAttribute('disabled',!canToggleRate);
  setAttr(ratePill,'aria-pressed',canToggleRate?String(showLatest):null);
  const hits={latest:percent(latestHit),avg:percent(avgHit)};
  const taskAverage=taskUsage?.loadedSubagents>0;
  const detailTipKey=showLatest?(taskAverage?'cacheTaskRateLatestTip':'cacheRateLatestTip'):(taskAverage?'cacheTaskRateAvgTip':'cacheRateAvgTip');
  setTip(ratePill,canToggleRate?t(detailTipKey,hits):null);
  const chipTip=canToggleRate?t(taskAverage?'cacheTaskRateTip':'cacheRateTip',hits):null;
  setTip(cacheTab,currentOnly?t('taskCurrentOnly'):chipTip);
  const tokens=usage?.tokens || cache;
  // Coverage remains available in raw statistics and documented separately.
  const hasTotal=tokens?.measuredRequests&&Number.isSafeInteger(tokens.totalTokens)&&tokens.totalTokens>=0;
  text('strip-cache-total',hasTotal?`${compact(tokens.totalTokens)} tok`:'— tok');
  text('cache-coverage',hasTotal?(tokens.totalTokens>=1e9?compactDetail(tokens.totalTokens):count(tokens.totalTokens)):'—');
  text('cache-coverage-unit',hasTotal?tokUnit(tokens.totalTokens):'toks');
  setTip($('cache-coverage')?.parentElement,hasTotal&&tokens.totalTokens>=1e9?`${count(tokens.totalTokens)} ${tokUnit(tokens.totalTokens)}`:null);
  const inputCoverage={uncachedTokens:'uncachedRequests',cachedTokens:'cachedRequests',cacheWriteTokens:'cacheWriteRequests'};
  for(const [field,id,labelKey]of[['cachedTokens','cache-read','cacheRead'],['uncachedTokens','cache-miss','cacheMiss'],['outputTokens','cache-output','cacheOutput']]) {
    const available=field==='outputTokens'?(tokens?.outputAvailable??(tokens?.outputRequests??tokens?.measuredRequests)):(tokens?.[inputCoverage[field]]??tokens?.inputRequests??tokens?.measuredRequests);
    const known=Number.isSafeInteger(tokens?.[field])&&tokens[field]>=0;
    const cell=$(`${id}-cell`);
    if(available&&known){
      const v=tokens[field];
      text(id,compactDetail(v));text(`${id}-unit`,` ${tokUnit(v)}`);hidden(`${id}-unit`,false);
      setTip(cell,`${t(labelKey)}: ${count(v)} ${tokUnit(v)}`);
    }else{
      text(id,'—');hidden(`${id}-unit`,true);
      setTip(cell,null);
    }
  }
  const cwAvail=tokens?.cacheWriteRequests??tokens?.inputRequests??tokens?.measuredRequests;
  const cwKnown=cwAvail&&Number.isSafeInteger(tokens?.cacheWriteTokens)&&tokens.cacheWriteTokens>=0;
  const cwVal=tokens?.cacheWriteTokens;
  text('cache-write',cwKnown?`${cwVal>=1e9?compactDetail(cwVal):count(cwVal)} ${tokUnit(cwVal)}`:'—');
  setTip($('cache-write-row'),cwKnown&&cwVal>=1e9?`${count(cwVal)} ${tokUnit(cwVal)}`:null);
  const readVal=Number.isSafeInteger(tokens?.cachedTokens)&&tokens.cachedTokens>0?tokens.cachedTokens:0;
  const missVal=Number.isSafeInteger(tokens?.uncachedTokens)&&tokens.uncachedTokens>0?tokens.uncachedTokens:0;
  const outVal=Number.isSafeInteger(tokens?.outputTokens)&&tokens.outputTokens>0?tokens.outputTokens:0;
  const meterSum=readVal+missVal+outVal;
  $('cache-seg-read').style.width=meterSum?`${(readVal/meterSum)*100}%`:'0%';
  $('cache-seg-miss').style.width=meterSum?`${(missVal/meterSum)*100}%`:'0%';
  $('cache-seg-out').style.width=meterSum?`${(outVal/meterSum)*100}%`:'0%';
  hidden('cache-write-row',!(tokens?.cacheWriteTokens>0));
  hidden('task-own-row',!taskUsage);hidden('task-subagents-row',!taskUsage);
  text('task-subagents-label',taskUsage?t('taskSubagents',{n:count(taskUsage.subagents)}):'');
  for(const [field,id,rowId]of[['ownTokens','task-own','task-own-row'],['subagentTokens','task-subagents','task-subagents-row']]){
    const value=taskUsage?.[field],known=field!=='subagentTokens'||taskUsage?.loadedSubagents>0;
    const ok=known&&Number.isSafeInteger(value)&&value>=0;
    text(id,ok?`${value>=1e9?compactDetail(value):count(value)} ${tokUnit(value)}`:'—');
    setTip($(rowId),ok&&value>=1e9?`${count(value)} ${tokUnit(value)}`:null);
  }
  const taskNote=taskUsage?.state==='loading'?t('taskLoading'):taskUsage?.state==='partial'?t(taskUsage.loadedSubagents===0?'taskCurrentOnly':'taskPartial'):'';
  text('cache-note',taskNote);hidden('cache-note',!taskNote);
  updateUsageEntry(snapshot.usage);usageDashboard?.update(snapshot.usage);
  $('connection-dot').className = `connection-dot ${snapshot.connection}`;
  $('connection-dot').title = t(snapshot.connection === 'live'?'live':snapshot.connection === 'stale'?'stale':'offline');
  const timestamp = snapshot.quotaUpdatedAt ? new Date(snapshot.quotaUpdatedAt).toLocaleTimeString(language.language,{hour12:false}) : null;
  $('health-note').textContent = (collectionProcessing?t('collectionProcessingReason'):collectionLimited?t('collectionReason'):language.errorMessage(snapshot.error||snapshot.sessionError)) || (timestamp ? t('health',{time:timestamp}) : t('firstUpdate'));
  $('health-note').classList.toggle('warning', snapshot.connection !== 'live' || !!snapshot.sessionError || collectionLimited);
  const integration = snapshot.integration;
  const integrationKey = !integration || ['mounted','disabled'].includes(integration.state) ? ''
    : integration.reason === 'remote-hub' ? 'panelRemoteHub'
    : integration.reason === 'debug-port-disabled' ? (integration.launchConfigured ? 'panelDebugPortReady' : 'panelDebugPortManual') : 'panelInlineReconnecting';
  $('integration-note').textContent = integrationKey ? t(integrationKey) : '';
  updateCountdowns();
}

function updateCountdowns() {
  const now = Date.now() + serverOffset;
  for (const [window,prefix] of [['5h','five'],['weekly','week']]) {
    const bucket = group?.windows?.[window];
    $(`${prefix}-countdown`).textContent = language.countdown(bucket?.resetAt,now);
    $(`${prefix}-summary-countdown`).textContent=language.countdown(bucket?.resetAt,now,true);
    const remaining=language.quotaRemaining(bucket);
    $(`${prefix}-summary-balance`).textContent=bucket?.disabled?t('unavailableQuota'):percent(remaining);
    $(`${prefix}-summary-fill`).style.width=remaining!==null?`${remaining*100}%`:'0%';
    if (bucket?.resetAt && Date.parse(bucket.resetAt) <= now && snapshot?.connection === 'live' && now - lastExpiredRefresh > 30000) {
      lastExpiredRefresh = now; setTimeout(() => refresh(true),0);
    }
  }
}

function refreshBusy(busy){
  const button=$('refresh-button');button.setAttribute('aria-busy',String(busy));button.setAttribute('aria-disabled',String(busy));
  button.dataset.i18nAria=busy?'refreshing':'refreshStats';button.title=t(button.dataset.i18nAria);button.setAttribute('aria-label',button.title);
}
function refreshManually(syncUsage=false){
  if(manualRequest)return manualRequest;
  refreshBusy(true);const started=performance.now();
  manualRequest=(async()=>{
    try{if(pending)await refreshRequest;await refresh(true,{includeComposition:compositionExpanded,usageSync:syncUsage});}
    finally{
      const remaining=250-(performance.now()-started);
      if(remaining>0)await new Promise(resolve=>setTimeout(resolve,remaining));
      refreshBusy(false);manualRequest=null;
    }
  })();
  return manualRequest;
}
function refresh(force = false, { includeComposition = false, usageSync = false } = {}) {
  if (pending && !includeComposition && !usageSync) return refreshRequest;
  if (pending && (includeComposition || usageSync)) return refreshRequest.then(() => refresh(force, { includeComposition, usageSync }));
  pending = true;
  if (includeComposition) compositionLoading = true;
  const scopeEpoch = scopeRequestEpoch;
  refreshRequest=(async()=>{
  try {
    const params = new URLSearchParams();
    if (host?.conversationId) params.set('conversationId',host.conversationId);
    if (force) params.set('force','1');
    if (includeComposition) params.set('includeComposition','1');
    if (usageSync) params.set('usageSync','1');
    const transport = host?.fetch ? host.fetch.bind(host) : fetch;
    const response = await transport(`/api/metrics?${params}`,{cache:'no-store'});
    if (!response.ok) throw new Error(t('panelUnavailable'));
    const value = await response.json();
    if (!['live','stale','offline'].includes(value.connection)) throw new Error(t('invalidData'));
    if (scopeEpoch !== scopeRequestEpoch && snapshot?.usage && value.usage?.scope && value.usage.scope !== usageScope.scope) value.usage = snapshot.usage;
    snapshot = value;
    if(Object.hasOwn(value,'theme'))themeController.setHostTheme(value.theme);
    if(value.preferences){preferences.sync(value.preferences);speedStyle.sync(value.preferences);cacheRateMode.sync(value.preferences);usageScope.sync(value.preferences);syncPrefFlags(value.preferences);}
    serverOffset = Date.parse(value.serverTime) - Date.now();
    if (!Number.isFinite(serverOffset)) serverOffset = 0;
    render();
  } catch (error) {
    if (snapshot) { snapshot.connection = 'stale'; snapshot.error = error.message; render(); }
    else { $('health-note').textContent = language.errorMessage(error.message); $('health-note').classList.add('warning'); }
  } finally {
    pending = false; refreshRequest=null;
    if (includeComposition) { compositionLoading = false; render(); }
    clearTimeout(timer); timer = setTimeout(refresh, document.hidden ? 10000 : 2200);
  }
  })();
  return refreshRequest;
}
$('cache-rate')?.addEventListener('click', () => void cacheRateMode.choose(cacheRateMode.mode === 'latest' ? 'avg' : 'latest'));
$('panel-context-inspect')?.addEventListener('click', () => {
  compositionExpanded = !compositionExpanded;
  render();
  const activeConv = snapshot?.speed?.conversationId || null;
  const comp = snapshot?.contextComposition;
  const hasComp = Boolean(comp && (!comp.conversationId || !activeConv || comp.conversationId === activeConv));
  if (compositionExpanded && !hasComp) void refresh(false, { includeComposition: true });
});
const openUsageDashboard=trigger=>{if(!usageDashboard||!snapshot?.usage)return;usageDashboard.open(snapshot.usage,trigger);void refresh(true,{usageSync:true});};
$('open-usage')?.addEventListener('click',()=>openUsageDashboard($('open-usage')));
$('usage-14d-body')?.addEventListener('click',()=>openUsageDashboard($('usage-14d-body')));
$('usage-14d-body')?.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();openUsageDashboard($('usage-14d-body'));}});
const chartResize=typeof ResizeObserver==='function'?new ResizeObserver(entries=>{for(const entry of entries){if(entry.target.id==='speed-trend-body')renderPanelSpeedChart(lastTrailSamples,lastSessionAvg);else if(entry.target.id==='usage-14d-body')renderPanelUsageChart(snapshot?.usage);}}):null;
if($('speed-trend-body'))chartResize?.observe($('speed-trend-body'));
if($('usage-14d-body'))chartResize?.observe($('usage-14d-body'));
$('quota-group').addEventListener('change', event => { selectedGroup = event.target.value === autoGroupId ? null : event.target.value; render(); });
$('refresh-button').addEventListener('click', () => void refreshManually());
languagePicker=language.mountLanguagePicker({button:$('language-toggle'),parent:document.body,choose:value=>preferences.choose(value)});
for(const button of document.querySelectorAll('[data-speed-style-choice]'))button.addEventListener('click',()=>void speedStyle.choose(button.dataset.speedStyleChoice));
document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
window.addEventListener('pagehide',()=>{preferences.dispose();speedStyle.dispose();cacheRateMode.dispose();usageScope.dispose();languagePicker.close(false);});
window.addEventListener('pageshow',event=>{if(event.persisted)preferences=connectPreferences();});
setInterval(updateCountdowns,1000);
applySpeedStyle();
localize();
showCard('speed');
refresh();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',initPanel,{once:true});
else initPanel();
