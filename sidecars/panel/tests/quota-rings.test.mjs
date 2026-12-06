import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { spawn, spawnSync } from 'node:child_process';
import { accessSync } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { CdpConnection } from '../../../compat/runtime-ui.mjs';
import { trajectoryMetrics } from '../metrics.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const require = createRequire(import.meta.url);
const read = p => readFile(join(ROOT, p), 'utf8');
const extract = s => s.slice(s.indexOf('module.exports = ') + 17).trim().replace(/;$/, '');

function findEdge() {
  const candidates = [
    process.env.AG_EDGE_PATH,
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  ].filter(Boolean);
  for (const file of candidates) {
    try { accessSync(file); return file; } catch {}
  }
  return null;
}

const EDGE_EXE = findEdge();

function killBrowser(child) {
  if (!child) return;
  try { child.stderr?.destroy(); } catch {}
  if (process.platform === 'win32') {
    spawnSync('taskkill', ['/F', '/T', '/PID', String(child.pid)], { stdio: 'ignore', windowsHide: true, timeout: 15000 });
  } else {
    try { child.kill('SIGKILL'); } catch {}
  }
  try { child.kill(); } catch {}
}

async function launchBrowser(userDataDir, initialUrl) {
  const child = spawn(EDGE_EXE, [
    '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    '--remote-debugging-port=0', `--user-data-dir=${userDataDir}`, initialUrl,
  ], { stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true });
  child.unref();
  let cdp = null;
  try {
    const port = await new Promise((resolve, reject) => {
      let errText = '';
      const cleanup = () => {
        child.stderr?.removeAllListeners('data');
        try { child.stderr?.destroy(); } catch {}
      };
      const timer = setTimeout(() => { cleanup(); reject(new Error('Browser start timeout: ' + errText)); }, 30000);
      child.stderr.setEncoding('utf8');
      child.stderr.on('data', chunk => {
        errText += chunk;
        const m = errText.match(/DevTools listening on ws:\/\/[^:]+:(\d+)\//);
        if (m) { clearTimeout(timer); cleanup(); resolve(Number(m[1])); }
      });
      child.once('exit', code => { clearTimeout(timer); cleanup(); reject(new Error('Browser exited ' + code)); });
    });
    let target;
    for (let i = 0; i < 150; i++) {
      try {
        const resp = await fetch(`http://127.0.0.1:${port}/json/list`);
        const targets = await resp.json();
        target = targets.find(t => t.type === 'page' && t.url.startsWith('http://127.0.0.1'));
        if (target) break;
      } catch {}
      await new Promise(r => setTimeout(r, 100));
    }
    if (!target) throw new Error('Failed to discover Edge page target');
    cdp = new CdpConnection(target.webSocketDebuggerUrl, { timeout: 30000 });
    await cdp.open();
    await cdp.command('Runtime.enable');
    await cdp.command('Page.enable');
    return { child, cdp };
  } catch (err) {
    try { cdp?.close(); } catch {}
    killBrowser(child);
    throw err;
  }
}

test('5h and weekly quota chips render 1-decimal text, 3-segment SVG rings, hover/click context card, and zh-CN labels', { skip: !EDGE_EXE }, async () => {
  const userDataDir = await mkdtemp(join(tmpdir(), 'ag-quota-rings-'));
  let child = null, cdp = null, server = null;
  try {
    const [i18nSrc, themeSrc, widgetSrc, surfaceSrc] = await Promise.all([
      read('compat/i18n.cjs'),
      read('compat/theme.cjs'),
      read('compat/inline-widget.cjs'),
      read('ide/surface.cjs'),
    ]);
    const id = '22222222-2222-2222-2222-222222222222';
    let prefs = { language: 'en', languageGuideDismissed: true, usageGuideDismissed: true, revision: 1 };
    let scenario = 'forecast';

    const makeGroups = () => {
      const now = Date.now();
      if (scenario === 'empty') return [];
      if (scenario === 'argon') {
        return [{
          id: 'gemini-argon',
          name: 'Gemini 4 Argon',
          windows: {
            '5h': { available: false, remaining: null, resetAt: null },
            weekly: { available: true, remaining: 0.035, resetAt: new Date(now + 4 * 86400000).toISOString() },
          },
        }];
      }
      // 5h: 50% elapsed, 26.5% used -> 73.5% remaining, 47.0% projected remaining, 26.5% forecast slice
      // weekly: 5% elapsed, 12% used -> 88.0% remaining, projected 240% used -> willExhaust=true, 0% solid, 88% dashed, 12% gray
      return [{
        id: 'gemini',
        name: 'Gemini',
        windows: {
          '5h': { available: true, remaining: 0.735, resetAt: new Date(now + 9000000).toISOString() },
          weekly: { available: true, remaining: 0.88, resetAt: new Date(now + Math.round(604800000 * 0.95)).toISOString() },
        },
      }];
    };

    const metricsPayload = () => ({
      connection: 'live',
      theme: { mode: 'dark', dark: { background: '#1e1e1e' } },
      preferences: prefs,
      serverTime: new Date().toISOString(),
      quotaUpdatedAt: new Date().toISOString(),
      groups: makeGroups(),
      speed: trajectoryMetrics({
        trajectory: {
          cascadeId: id,
          steps: [{ type: 'USER_INPUT' }],
          generatorMetadata: [{
            chatModel: {
              modelDisplayName: scenario === 'argon' ? 'Gemini 4 Argon' : 'Gemini 4 Hydrogen',
              chatStartMetadata: { contextWindowMetadata: { estimatedTokensUsed: 64000, maxContextTokens: 512000 } },
              usage: { messageId: 'm1', inputTokens: '12000', cacheReadTokens: '10000', outputTokens: '1500', responseOutputTokens: '1200', apiProvider: 'API_PROVIDER_GOOGLE_GEMINI' },
              streamingDuration: '1s',
            },
          }],
        },
      }),
    });

    const inlineHtml = `<!doctype html><html><head><meta charset="utf-8"><style>
      body{margin:0;padding:40px;background:#17181a;color:#ddd;font:13px "Segoe UI",sans-serif}
      .composer{width:880px;margin:0 auto;padding:12px;border-radius:16px;background:#252629}
      .editor{height:40px}.actions{display:flex;align-items:center;justify-content:space-between;gap:6px}.left,.right{display:flex;align-items:center;gap:6px}
      button{background:transparent;border:0;color:inherit;height:28px;font:inherit}
    </style></head><body><div class="composer"><div class="editor" contenteditable="true" role="combobox"></div><div class="actions"><div class="left"><button aria-label="Add">＋</button><button data-testid="model-selector-trigger">Gemini 4 Hydrogen</button></div><div class="right"><button aria-label="Send">➜</button></div></div></div><script>
      history.replaceState({}, '', '/c/${id}');
      window.agPulseHost = {
        getMetrics: async () => (await fetch('/api/metrics')).json(),
        getPreferences: async () => (await fetch('/api/preferences')).json(),
        setPreferences: async input => (await fetch('/api/preferences', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input) })).json(),
        report: () => {},
      };
      window.__agPulseTestSurface = (${extract(surfaceSrc)})();
      window.__agPulseI18nFactory = (${extract(i18nSrc)});
      window.__agPulseThemeFactory = (${extract(themeSrc)});
      (${extract(widgetSrc)})();
    </script></body></html>`;

    server = createServer(async (req, res) => {
      const path = new URL(req.url, 'http://127.0.0.1').pathname;
      if (path === '/inline-fixture') { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); res.end(inlineHtml); return; }
      if (path === '/api/metrics') { res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(metricsPayload())); return; }
      if (path === '/api/preferences') {
        if (req.method === 'POST') { let b = ''; for await (const c of req) b += c; prefs = { ...prefs, ...JSON.parse(b), revision: prefs.revision + 1 }; }
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(prefs)); return;
      }
      res.writeHead(404); res.end();
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const baseUrl = `http://127.0.0.1:${server.address().port}`;
    ({ child, cdp } = await launchBrowser(userDataDir, `${baseUrl}/inline-fixture`));

    const evalJs = async expr => {
      const res = await cdp.command('Runtime.evaluate', { expression: `(${expr})()`, awaitPromise: true, returnByValue: true });
      if (res.exceptionDetails) throw new Error('Page error: ' + JSON.stringify(res.exceptionDetails));
      return res.result?.value;
    };
    const waitUntil = async (expr, label, timeout = 20000) => {
      const end = Date.now() + timeout;
      while (Date.now() < end) {
        if (await evalJs(expr)) return;
        await new Promise(r => setTimeout(r, 80));
      }
      throw new Error('Timed out waiting for: ' + label);
    };

    await waitUntil(`() => {
      const bar = document.getElementById('ag-pulse-status-bar');
      return bar?.dataset.layout === 'ready' && bar.shadowRoot?.getElementById('strip-five-percent')?.textContent === '73.5%';
    }`, 'quota chips hydrated');

    // 1. Check 1-decimal text and 3-segment SVG attributes for 5h (ok + forecast) & Wk (willExhaust -> amber warning)
    const rings = await evalJs(`() => {
      const sr = document.getElementById('ag-pulse-status-bar').shadowRoot;
      const readRing = name => {
        const chip = sr.querySelector('[data-card="' + name + '"]');
        const svg = sr.getElementById('strip-' + name + '-ring');
        const solid = svg.querySelector('.ring-solid');
        const forecast = svg.querySelector('.ring-forecast');
        const used = svg.querySelector('.ring-used');
        return {
          hidden: chip.hidden,
          label: chip.querySelector('.quota-chip-label').textContent,
          pct: sr.getElementById('strip-' + name + '-percent').textContent,
          tone: svg.dataset.tone,
          colorVar: svg.style.getPropertyValue('--quota-ring-color'),
          solidDash: solid.getAttribute('stroke-dasharray'),
          solidOff: solid.getAttribute('stroke-dashoffset'),
          forecastDash: forecast.getAttribute('stroke-dasharray'),
          forecastOff: forecast.getAttribute('stroke-dashoffset'),
          usedDash: used.getAttribute('stroke-dasharray'),
          usedOff: used.getAttribute('stroke-dashoffset'),
        };
      };
      return { five: readRing('five'), week: readRing('week') };
    }`);

    assert.equal(rings.five.hidden, false);
    assert.equal(rings.five.label, '5h');
    assert.equal(rings.five.pct, '73.5%');
    assert.equal(rings.five.tone, 'ok');
    assert.equal(rings.five.colorVar, 'var(--pulse-ring)');
    assert.equal(rings.five.solidDash, '47.00 200');
    assert.equal(rings.five.solidOff, '0');
    assert.ok(rings.five.forecastDash.endsWith(' 200') && rings.five.forecastDash !== '0 200', '5h forecast should render dashed segments: ' + rings.five.forecastDash);
    assert.equal(rings.five.forecastDash.split(' ').length % 2, 0, '5h forecast dasharray must end with 200 in gap slot');
    assert.equal(rings.five.forecastOff, '-49.20');
    assert.equal(rings.five.usedDash, '26.50 200');
    assert.equal(rings.five.usedOff, '-73.50');

    assert.equal(rings.week.hidden, false);
    assert.equal(rings.week.label, 'Wk');
    assert.equal(rings.week.pct, '88.0%');
    assert.equal(rings.week.tone, 'warning');
    assert.equal(rings.week.colorVar, 'var(--pulse-warning)');
    assert.equal(rings.week.solidDash, '0 200');
    assert.equal(rings.week.solidOff, '0');
    assert.ok(rings.week.forecastDash.endsWith(' 200') && rings.week.forecastDash !== '0 200', 'weekly willExhaust should render 88% dashed slice: ' + rings.week.forecastDash);
    assert.equal(rings.week.forecastDash.split(' ').length % 2, 0, 'weekly forecast dasharray must end with 200 in gap slot');
    const weekDashSum = rings.week.forecastDash.split(' ').slice(0, -1).reduce((s, v) => s + Number(v), 0);
    assert.ok(weekDashSum >= 82 && weekDashSum <= 88, 'weekly dashed arc should span ~86% of circle, got ' + weekDashSum);
    assert.equal(rings.week.usedDash, '12.00 200');
    assert.equal(rings.week.usedOff, '-88.00');

    // 2. Hovering [data-card="five"] opens #context-card; clicking [data-card="week"] keeps #context-card open and switches aria-expanded
    await evalJs(`() => {
      const sr = document.getElementById('ag-pulse-status-bar').shadowRoot;
      const fiveBtn = sr.querySelector('[data-card="five"]');
      fiveBtn.dispatchEvent(new MouseEvent('pointerenter', { bubbles: true }));
    }`);
    // Dispatch real pointer move via CDP Input so :hover matches in Chromium
    const fiveBox = await evalJs(`() => {
      const r = document.getElementById('ag-pulse-status-bar').shadowRoot.querySelector('[data-card="five"]').getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    }`);
    await cdp.command('Input.dispatchMouseEvent', { type: 'mouseMoved', x: fiveBox.x, y: fiveBox.y });
    await waitUntil(`() => {
      const sr = document.getElementById('ag-pulse-status-bar').shadowRoot;
      return sr.getElementById('context-card').hidden === false && sr.querySelector('[data-card="five"]').getAttribute('aria-expanded') === 'true';
    }`, 'hovering 5h chip opens context-card');

    const weekClick = await evalJs(`() => {
      const sr = document.getElementById('ag-pulse-status-bar').shadowRoot;
      sr.querySelector('[data-card="week"]').click();
      return {
        contextHidden: sr.getElementById('context-card').hidden,
        fiveExpanded: sr.querySelector('[data-card="five"]').getAttribute('aria-expanded'),
        weekExpanded: sr.querySelector('[data-card="week"]').getAttribute('aria-expanded'),
      };
    }`);
    assert.deepEqual(weekClick, { contextHidden: false, fiveExpanded: 'false', weekExpanded: 'true' });

    // 3. Switch to zh-CN and verify weekShort translates to '周'
    await evalJs(`() => {
      const sr = document.getElementById('ag-pulse-status-bar').shadowRoot;
      sr.getElementById('card-language-zh').click();
    }`);
    await waitUntil(`() => document.getElementById('ag-pulse-status-bar').shadowRoot.getElementById('strip-week-label').textContent === '周'`, 'zh-CN translates weekShort to 周');

    // 4. Verify ide/surface setMarkup accepts the updated quota-chip & 3-circle SVG markup
    const barMatch = widgetSrc.match(/<div class="bar"[\s\S]*?<\/div>/);
    assert.ok(barMatch, 'should locate .bar template in inline-widget.cjs');
    const ideOk = await evalJs(`() => {
      const host = document.createElement('div');
      const barHtml = ${JSON.stringify(barMatch[0])}.replace(/\\$\\{svg\\([^)]+\\)\\}/g, '');
      window.__agPulseTestSurface.setMarkup(host, barHtml);
      return host.querySelector('#strip-five-ring .ring-solid') !== null && host.querySelector('#strip-week-ring .ring-used') !== null;
    }`);
    assert.equal(ideOk, true, 'ide/surface setMarkup must accept 3-circle quota-ring SVG');

    // 5. Verify Argon single-window hides [data-card="five"] and renders danger (< 5%) on [data-card="week"], then empty groups restores placeholders
    scenario = 'argon';
    await evalJs(`() => {
      document.querySelector('[data-testid="model-selector-trigger"]').textContent = 'Gemini 4 Argon';
      document.getElementById('ag-pulse-status-bar').shadowRoot.querySelector('.refresh').click();
    }`);
    await waitUntil(`() => document.getElementById('ag-pulse-status-bar').shadowRoot.getElementById('strip-week-percent').textContent === '3.5%'`, 'argon weekly 3.5% rendered');
    const argonState = await evalJs(`() => {
      const sr = document.getElementById('ag-pulse-status-bar').shadowRoot;
      return {
        fiveHidden: sr.querySelector('[data-card="five"]').hidden,
        weekHidden: sr.querySelector('[data-card="week"]').hidden,
        weekTone: sr.getElementById('strip-week-ring').dataset.tone,
        weekColor: sr.getElementById('strip-week-ring').style.getPropertyValue('--quota-ring-color'),
      };
    }`);
    assert.deepEqual(argonState, { fiveHidden: true, weekHidden: false, weekTone: 'danger', weekColor: 'var(--pulse-danger)' });

    scenario = 'empty';
    await evalJs(`() => document.getElementById('ag-pulse-status-bar').shadowRoot.querySelector('.refresh').click()`);
    await waitUntil(`() => document.getElementById('ag-pulse-status-bar').shadowRoot.getElementById('strip-week-percent').textContent === '—'`, 'empty group resets percent to —');
    const emptyState = await evalJs(`() => {
      const sr = document.getElementById('ag-pulse-status-bar').shadowRoot;
      return {
        fiveHidden: sr.querySelector('[data-card="five"]').hidden,
        weekHidden: sr.querySelector('[data-card="week"]').hidden,
        fiveUsed: sr.getElementById('strip-five-ring').querySelector('.ring-used').getAttribute('stroke-dasharray'),
        fiveSolid: sr.getElementById('strip-five-ring').querySelector('.ring-solid').getAttribute('stroke-dasharray'),
      };
    }`);
    assert.deepEqual(emptyState, { fiveHidden: false, weekHidden: false, fiveUsed: '100 200', fiveSolid: '0 200' });

    // 6. Verify .minimal collapsed mode (via barHidden) hides 5h & Wk chips cleanly and restores them when expanded
    scenario = 'forecast';
    await evalJs(`() => {
      document.querySelector('[data-testid="model-selector-trigger"]').textContent = 'Gemini 4 Hydrogen';
      const sr = document.getElementById('ag-pulse-status-bar').shadowRoot;
      sr.querySelector('[data-card="five"]').click();
      sr.getElementById('bar-prefs-toggle').click();
      sr.getElementById('bar-toggle-speed').click();
      sr.getElementById('bar-toggle-cache').click();
    }`);
    await waitUntil(`() => {
      const bar = document.getElementById('ag-pulse-status-bar');
      return bar.classList.contains('minimal');
    }`, 'bar enters minimal collapsed mode');
    const minimalState = await evalJs(`() => {
      const bar = document.getElementById('ag-pulse-status-bar');
      const sr = bar.shadowRoot;
      const five = sr.querySelector('[data-card="five"]');
      const week = sr.querySelector('[data-card="week"]');
      const ctx = sr.querySelector('[data-card="context"]');
      return {
        minimal: bar.classList.contains('minimal'),
        fiveDisplay: getComputedStyle(five).display,
        weekDisplay: getComputedStyle(week).display,
        fiveRects: five.getClientRects().length,
        weekRects: week.getClientRects().length,
        ctxRects: ctx.getClientRects().length,
        ctxExpanded: ctx.getAttribute('aria-expanded'),
        cardOpen: sr.getElementById('context-card').hidden === false,
      };
    }`);
    assert.deepEqual(minimalState, {
      minimal: true,
      fiveDisplay: 'none',
      weekDisplay: 'none',
      fiveRects: 0,
      weekRects: 0,
      ctxRects: 1,
      ctxExpanded: 'true',
      cardOpen: true,
    });

    await evalJs(`() => {
      const sr = document.getElementById('ag-pulse-status-bar').shadowRoot;
      sr.getElementById('bar-toggle-speed').click();
      sr.getElementById('bar-toggle-cache').click();
    }`);
    await waitUntil(`() => {
      const bar = document.getElementById('ag-pulse-status-bar');
      const sr = bar.shadowRoot;
      return !bar.classList.contains('minimal') && !sr.querySelector('[data-card="cache"]').hidden && sr.querySelector('[data-card="five"]').getClientRects().length > 0 && sr.querySelector('[data-card="week"]').getClientRects().length > 0;
    }`, 'bar expands and restores 5h/Wk chips');

    // 7. Verify v0.9.24 cache-rate toggle pill still works cleanly alongside quota chips
    const cacheBox = await evalJs(`() => {
      const r = document.getElementById('ag-pulse-status-bar').shadowRoot.querySelector('[data-card="cache"]').getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    }`);
    await cdp.command('Input.dispatchMouseEvent', { type: 'mouseMoved', x: cacheBox.x, y: cacheBox.y });
    await evalJs(`() => {
      const sr = document.getElementById('ag-pulse-status-bar').shadowRoot;
      sr.querySelector('[data-card="cache"]').click();
    }`);
    await waitUntil(`() => !document.getElementById('ag-pulse-status-bar').shadowRoot.getElementById('cache-card').hidden`, 'cache card opens');
    const cacheToggle = await evalJs(`() => {
      const sr = document.getElementById('ag-pulse-status-bar').shadowRoot;
      const pill = sr.getElementById('cache-detail-rate');
      const before = pill.getAttribute('aria-pressed');
      pill.click();
      return { disabled: pill.disabled, before, after: pill.getAttribute('aria-pressed') };
    }`);
    assert.equal(cacheToggle.disabled, false);
    assert.notEqual(cacheToggle.before, cacheToggle.after);
  } finally {
    try { cdp?.close(); } catch {}
    killBrowser(child);
    if (server) {
      server.closeAllConnections?.();
      await new Promise(resolve => server.close(() => resolve()));
    }
    await rm(userDataDir, { recursive: true, force: true }).catch(() => {});
  }
});
