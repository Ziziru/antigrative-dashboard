// Headless Chromium/Edge CDP regression: the context inspector must stay inside
// the visible host pane when Antigravity's browser side panel (a native view
// over the aux pane of [data-testid=aux-pane-split]) is open, collapse to one
// column via container query, and fall back to a bottom sheet in narrow panes.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { spawn, spawnSync } from 'node:child_process';
import { accessSync } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { CdpConnection } from '../compat/runtime-ui.mjs';

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..');
const extract = s => s.slice(s.indexOf('module.exports = ') + 17).trim().replace(/;$/, '');

const BROWSER_EXE = [
  process.env.AG_EDGE_PATH,
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  '/usr/bin/chromium',
  '/usr/bin/google-chrome',
].filter(Boolean).find(file => { try { accessSync(file); return true; } catch { return false; } });
if (!BROWSER_EXE) {
  console.log('SKIP: No Chromium/Edge executable found');
  process.exit(0);
}

const [i18nSrc, contextSrc] = await Promise.all(['compat/i18n.cjs', 'compat/context-ui.cjs'].map(p => readFile(join(REPO, p), 'utf8')));
const composition = {
  version: 1, available: true, usedTokens: 470000, maxTokens: 1000000,
  groups: [{ id: 'chatMessages', name: 'Chat Messages', tokens: 380000 }, { id: 'tools', name: 'System tools', tokens: 45000 }, { id: 'skills', name: 'Skills', tokens: 8000 }],
  drilldowns: [{ id: 'skills', name: 'Skills', tokens: 8000, count: 1, items: [{ name: 'frontend-design', tokens: 8000 }] }],
};
const html = `<!doctype html><html><head><meta charset="utf-8"><style>
html,body{margin:0;height:100%;overflow:hidden;font:13px system-ui}
.split{display:flex;width:100%;height:100%}
.main{flex:1 1 auto;min-width:0;background:#f7f7f8}
.aux{flex:none;width:0;background:#222}
#host{margin:600px auto 0;width:300px;height:28px}
</style></head><body>
<div class="split" data-testid="aux-pane-split"><div class="main" id="main"><div id="host"></div></div><div class="aux" id="aux"></div></div>
<script>
  const language = (${extract(i18nSrc)})('zh-CN');
  const factory = (${extract(contextSrc)});
  const root = document.getElementById('host').attachShadow({ mode: 'open' });
  window.inspector = factory({ root, language, setMarkup: (el, markup) => { el.innerHTML = markup; }, onRefresh: async () => {} });
  window.openInspector = () => window.inspector.open({ contextComposition: ${JSON.stringify(composition)} }, null);
  window.measure = () => {
    const dlg = root.getElementById('context-inspector');
    if (!dlg) return { open: false };
    const r = dlg.getBoundingClientRect();
    const body = dlg.firstElementChild.shadowRoot.getElementById('ctx-body');
    return {
      open: dlg.matches(':popover-open'),
      layout: dlg.dataset.ctxLayout,
      left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top), bottom: Math.round(r.bottom), width: Math.round(r.width),
      columns: getComputedStyle(body).gridTemplateColumns.split(' ').length,
      vw: innerWidth, vh: innerHeight,
    };
  };
</script></body></html>`;

const server = createServer((req, res) => { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); res.end(html); });
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const userDataDir = await mkdtemp(join(tmpdir(), 'ag-ctx-layout-'));
let child = null, cdp = null;
const errors = [];

function killBrowser(proc) {
  if (!proc) return;
  try { proc.stderr?.destroy(); } catch {}
  if (process.platform === 'win32') spawnSync('taskkill', ['/F', '/T', '/PID', String(proc.pid)], { stdio: 'ignore', windowsHide: true, timeout: 15000 });
  else try { proc.kill('SIGKILL'); } catch {}
}

try {
  child = spawn(BROWSER_EXE, [...(process.platform === 'linux' ? ['--no-sandbox'] : []), '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--remote-debugging-port=0', `--user-data-dir=${userDataDir}`, `http://127.0.0.1:${server.address().port}/`], { stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true });
  child.unref();
  const port = await new Promise((resolve, reject) => {
    let text = '';
    const timer = setTimeout(() => reject(new Error('Browser start timeout: ' + text)), 30000);
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', chunk => {
      text += chunk;
      const m = text.match(/DevTools listening on ws:\/\/[^:]+:(\d+)\//);
      if (m) { clearTimeout(timer); child.stderr.removeAllListeners('data'); resolve(Number(m[1])); }
    });
    child.once('exit', code => { clearTimeout(timer); reject(new Error('Browser exited ' + code)); });
  });
  let target;
  for (let i = 0; i < 150 && !target; i++) {
    try { target = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find(t => t.type === 'page' && t.url.startsWith('http://127.0.0.1')); } catch {}
    if (!target) await new Promise(r => setTimeout(r, 100));
  }
  if (!target) throw new Error('Page target not found');
  cdp = new CdpConnection(target.webSocketDebuggerUrl, { timeout: 30000 });
  await cdp.open();
  await cdp.command('Runtime.enable');
  cdp.onEvent = msg => { if (msg.method === 'Runtime.exceptionThrown') errors.push(msg.params?.exceptionDetails?.exception?.description || msg.params?.exceptionDetails?.text || 'exception'); };
  const viewport = (width, height) => cdp.command('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  const evalJs = async expr => {
    const res = await cdp.command('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
    if (res.exceptionDetails) throw new Error('Eval failed: ' + (res.exceptionDetails.exception?.description || res.exceptionDetails.text));
    return res.result?.value;
  };
  const settle = async (label, check, timeoutMs = 4000) => {
    const deadline = Date.now() + timeoutMs;
    let last = null;
    while (Date.now() < deadline) {
      last = await evalJs('window.measure && window.measure()');
      if (last && check(last)) return last;
      await new Promise(r => setTimeout(r, 40));
    }
    throw new Error(`Timed out waiting for ${label}: ${JSON.stringify(last)}`);
  };
  const near = (a, b, tol = 2) => Math.abs(a - b) <= tol;

  await viewport(1400, 800);
  await settle('page ready', () => true);

  // 1. No side panel: centered in the full window, two columns.
  await evalJs('window.openInspector()');
  const wide = await settle('wide modal', m => m.open && m.width === 680);
  assert.ok(near((wide.left + wide.right) / 2, 700), 'centered in window without side panel: ' + JSON.stringify(wide));
  assert.equal(wide.columns, 2, 'two columns when roomy');

  // 2. Side panel opens while the modal is visible: ResizeObserver re-centers inside the main pane.
  await evalJs(`document.getElementById('aux').style.width = '600px'`);
  const split = await settle('re-centered in main pane', m => m.right <= 800 && m.width === 680);
  assert.ok(near((split.left + split.right) / 2, 400), 'centered in the visible pane: ' + JSON.stringify(split));
  assert.equal(split.columns, 2);
  assert.equal(wide.layout, 'modal');

  // 3. Pane narrower than 600px of content: container query collapses to one column.
  await evalJs(`document.getElementById('aux').style.width = '780px'`);
  const narrow = await settle('single column modal', m => m.width === 584);
  assert.equal(narrow.layout, 'modal');
  assert.equal(narrow.columns, 1, 'container query stacks the columns: ' + JSON.stringify(narrow));
  assert.ok(narrow.right <= 620, 'stays left of the side panel: ' + JSON.stringify(narrow));

  // 4. Very narrow pane: bottom sheet spanning the pane, flush with its bottom edge.
  await evalJs(`document.getElementById('aux').style.width = '960px'`);
  const sheet = await settle('bottom sheet', m => m.layout === 'sheet');
  assert.equal(sheet.left, 0);
  assert.equal(sheet.width, 440, 'sheet spans the visible pane: ' + JSON.stringify(sheet));
  assert.equal(sheet.bottom, 800, 'sheet docks to the pane bottom: ' + JSON.stringify(sheet));
  assert.ok(sheet.bottom - sheet.top <= Math.round(800 * 0.85) + 1, 'sheet height capped: ' + JSON.stringify(sheet));
  assert.equal(sheet.columns, 1);

  // 5. Closing destroys the session; reopening after the panel closes re-measures.
  await evalJs('window.inspector.close()');
  await settle('closed', m => !m.open);
  await evalJs(`document.getElementById('aux').style.width = '0px'`);
  await evalJs('window.openInspector()');
  const reopened = await settle('reopened wide', m => m.open && m.layout === 'modal' && m.width === 680);
  assert.ok(near((reopened.left + reopened.right) / 2, 700));
  await evalJs('window.inspector.close()');

  // 6. Hosts without an aux split (panel sidecar / IDE webview) keep the viewport modal even when narrow.
  await evalJs(`document.body.append(document.getElementById('host'))`);
  await viewport(420, 700);
  await evalJs('window.openInspector()');
  const plain = await settle('viewport fallback', m => m.open && m.vw === 420);
  assert.equal(plain.layout, 'modal', 'no sheet outside the desktop split: ' + JSON.stringify(plain));
  assert.equal(plain.width, 384);
  assert.ok(near((plain.left + plain.right) / 2, 210));
  await evalJs('window.inspector.close()');

  assert.deepEqual(errors, [], 'zero page exceptions');
  console.log(JSON.stringify({ passed: true, wide, split, narrow, sheet, plain }, null, 2));
} finally {
  try { cdp?.close(); } catch {}
  killBrowser(child);
  await new Promise(r => server.close(r));
  await rm(userDataDir, { recursive: true, force: true, maxRetries: 6, retryDelay: 200 }).catch(() => {});
}
