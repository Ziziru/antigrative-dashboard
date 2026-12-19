import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { spawn, spawnSync } from 'node:child_process';
import { accessSync } from 'node:fs';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { CdpConnection } from '../../../compat/runtime-ui.mjs';
import { trajectoryMetrics, roundUsd } from '../metrics.mjs';
import { DiskStatistics } from '../disk-statistics.mjs';
import { taskRecords, aggregateTaskUsage, safeTaskUsage } from '../task-usage.mjs';
import { SessionHistory, safeMetrics } from '../history.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const require = createRequire(import.meta.url);
const pricing = require('../../../compat/pricing.cjs')();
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

test('trajectoryMetrics and DiskStatistics compute exact multi-model session USD via pricing.cjs', async t => {
  const id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
  const steps = [
    { type: 'USER_INPUT' },
    { type: 'CORTEX_STEP_TYPE_PLANNER_RESPONSE', metadata: { createdAt: '2026-12-05T15:00:00Z' }, plannerResponse: { response: 'ok' } },
  ];
  const generators = [
    {
      stepIndices: [1],
      chatModel: {
        modelDisplayName: 'Gemini 4 Hydrogen (High)',
        chatStartMetadata: { createdAt: '2026-12-05T15:00:00Z' },
        usage: { apiProvider: 'API_PROVIDER_GOOGLE_GEMINI', responseId: 'r1', inputTokens: '100000', cacheReadTokens: '400000', outputTokens: '20000' },
        streamingDuration: '2s',
      },
    },
    // Duplicate responseId must be deduplicated
    {
      stepIndices: [1],
      chatModel: {
        modelDisplayName: 'Gemini 4 Hydrogen (High)',
        chatStartMetadata: { createdAt: '2026-12-05T15:00:00Z' },
        usage: { apiProvider: 'API_PROVIDER_GOOGLE_GEMINI', responseId: 'r1', inputTokens: '100000', cacheReadTokens: '400000', outputTokens: '20000' },
        streamingDuration: '2s',
      },
    },
    {
      stepIndices: [1],
      chatModel: {
        modelDisplayName: 'Claude Opus 5.5 (Medium)',
        chatStartMetadata: { createdAt: '2026-12-05T15:01:00Z' },
        usage: { apiProvider: 'API_PROVIDER_ANTHROPIC', responseId: 'r2', inputTokens: '50000', cacheReadTokens: '100000', cacheWriteTokens: '20000', outputTokens: '10000' },
        streamingDuration: '2s',
      },
    },
    // Date-gated Gemini 4 Carbon post-2026-12-01 pricing ($4 / $0.2 / $20)
    {
      stepIndices: [1],
      chatModel: {
        modelDisplayName: 'Gemini 4 Carbon (High)',
        chatStartMetadata: { createdAt: '2026-12-05T15:02:00Z' },
        usage: { apiProvider: 'API_PROVIDER_GOOGLE_GEMINI', responseId: 'r3', inputTokens: '100000', cacheReadTokens: '0', outputTokens: '10000' },
        streamingDuration: '2s',
      },
    },
    // Unpriced model
    {
      stepIndices: [1],
      chatModel: {
        modelDisplayName: 'experimental-unpriced-v9',
        chatStartMetadata: { createdAt: '2026-12-05T15:03:00Z' },
        usage: { apiProvider: 'API_PROVIDER_OPENAI', responseId: 'r4', inputTokens: '10000', outputTokens: '1000' },
        streamingDuration: '1s',
      },
    },
  ];

  const expected1 = pricing.requestCostUsd({ model: 'Gemini 4 Hydrogen (High)', uncached: 100000, cacheRead: 400000, cacheWrite: 0, output: 20000 }, '2026-12-05');
  const expected2 = pricing.requestCostUsd({ model: 'Claude Opus 5.5 (Medium)', uncached: 50000, cacheRead: 100000, cacheWrite: 20000, output: 10000 }, '2026-12-05');
  const expected3 = pricing.requestCostUsd({ model: 'Gemini 4 Carbon (High)', uncached: 100000, cacheRead: 0, cacheWrite: 0, output: 10000 }, '2026-12-05');
  const expectedTotal = roundUsd(expected1 + expected2 + expected3);

  const metrics = trajectoryMetrics({ trajectory: { cascadeId: id, steps, generatorMetadata: generators }, status: 'IDLE' });
  assert.deepEqual(metrics.cost, { totalUsd: expectedTotal, pricedRequests: 3, unpricedRequests: 1 });

  // Verify DiskStatistics.finish() matches trajectoryMetrics identically
  const dir = await mkdtemp(join(tmpdir(), 'ag-cost-disk-'));
  const disk = new DiskStatistics({ file: join(dir, 'stats.db'), conversationId: id });
  t.after(async () => { disk.close(); await rm(dir, { recursive: true, force: true }); });
  steps.forEach((s, i) => disk.addStep(i, s));
  generators.forEach((g, i) => disk.addGenerator(i, g));
  const diskResult = disk.finish({ status: 'IDLE', numTotalSteps: steps.length, numTotalGeneratorMetadata: generators.length });
  assert.deepEqual(diskResult.metrics.cost, metrics.cost);

  // Empty & unpriced-only sessions degrade cleanly to totalUsd: null
  const emptyMetrics = trajectoryMetrics({ trajectory: { cascadeId: id, steps: [], generatorMetadata: [] } });
  assert.deepEqual(emptyMetrics.cost, { totalUsd: null, pricedRequests: 0, unpricedRequests: 0 });
  const unpricedOnly = trajectoryMetrics({ trajectory: { cascadeId: id, steps, generatorMetadata: [generators[4]] } });
  assert.deepEqual(unpricedOnly.cost, { totalUsd: null, pricedRequests: 0, unpricedRequests: 1 });
});

test('delegated taskUsage aggregates root and subagent USD cost and remains backward-compatible with history-v1', async t => {
  const rootId = '11111111-1111-1111-1111-111111111111';
  const childId = '22222222-2222-2222-2222-222222222222';
  const scope = createHash('sha256').update('cost-test-account').digest('hex');

  const rootRaw = {
    trajectory: {
      cascadeId: rootId,
      steps: [{ type: 'USER_INPUT' }],
      generatorMetadata: [{
        chatModel: {
          modelDisplayName: 'Gemini 4 Hydrogen',
          chatStartMetadata: { createdAt: '2026-12-05T15:00:00Z' },
          usage: { apiProvider: 'API_PROVIDER_GOOGLE_GEMINI', responseId: 'root-1', inputTokens: '100000', cacheReadTokens: '0', outputTokens: '10000' },
          streamingDuration: '1s',
        },
      }],
    },
  };
  const childRaw = {
    trajectory: {
      cascadeId: childId,
      steps: [{ type: 'USER_INPUT' }],
      generatorMetadata: [
        // Duplicate of root request must be deduplicated as own
        rootRaw.trajectory.generatorMetadata[0],
        {
          chatModel: {
            modelDisplayName: 'Claude Opus 5.5',
            chatStartMetadata: { createdAt: '2026-12-05T15:01:00Z' },
            usage: { apiProvider: 'API_PROVIDER_ANTHROPIC', responseId: 'child-1', inputTokens: '100000', cacheReadTokens: '0', cacheWriteTokens: '0', outputTokens: '20000' },
            streamingDuration: '1s',
          },
        },
        {
          chatModel: {
            modelDisplayName: 'unpriced-helper',
            chatStartMetadata: { createdAt: '2026-12-05T15:02:00Z' },
            usage: { apiProvider: 'API_PROVIDER_OPENAI', responseId: 'child-2', inputTokens: '1000', outputTokens: '500' },
            streamingDuration: '1s',
          },
        },
      ],
    },
  };

  const ownExpected = pricing.requestCostUsd({ model: 'Gemini 4 Hydrogen', uncached: 100000, cacheRead: 0, cacheWrite: 0, output: 10000 }, '2026-12-05');
  const subExpected = pricing.requestCostUsd({ model: 'Claude Opus 5.5', uncached: 100000, cacheRead: 0, cacheWrite: 0, output: 20000 }, '2026-12-05');
  const rootRows = taskRecords(rootRaw, rootId);
  const childRows = taskRecords(childRaw, childId);
  const taskUsage = aggregateTaskUsage(rootRows, [childRows], { subagents: 1, loadedSubagents: 1, state: 'ready' });
  assert.deepEqual(taskUsage.cost, {
    totalUsd: roundUsd(ownExpected + subExpected),
    ownUsd: roundUsd(ownExpected),
    subagentUsd: roundUsd(subExpected),
    pricedRequests: 2,
    unpricedRequests: 1,
  });
  assert.deepEqual(safeTaskUsage(taskUsage), taskUsage);

  // Legacy taskUsage without cost field still validates cleanly
  const { cost: _omit, ...legacyTask } = taskUsage;
  const safeLegacyTask = safeTaskUsage(legacyTask);
  assert.ok(safeLegacyTask);
  assert.equal(Object.hasOwn(safeLegacyTask, 'cost'), false);

  // Persist & reload with cost in history-v1
  const dir = await mkdtemp(join(tmpdir(), 'ag-cost-hist-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const history = new SessionHistory(dir);
  const metrics = { ...trajectoryMetrics(rootRaw), taskUsage };
  await history.save(scope, rootId, metrics);
  const loaded = await history.load(scope, rootId);
  assert.deepEqual(loaded.metrics.cost, metrics.cost);
  assert.deepEqual(loaded.metrics.taskUsage.cost, taskUsage.cost);

  // Legacy history-v1 record without cost loads cleanly without errors
  const legacyId = '33333333-3333-3333-3333-333333333333';
  const legacyMetrics = safeMetrics(metrics, legacyId);
  delete legacyMetrics.cost;
  delete legacyMetrics.taskUsage.cost;
  await mkdir(join(dir, scope), { recursive: true });
  await writeFile(join(dir, scope, `${legacyId}.json`), JSON.stringify({
    schema: 1, account: scope, conversationId: legacyId, savedAt: new Date().toISOString(), metrics: legacyMetrics,
  }), 'utf8');
  const loadedLegacy = await history.load(scope, legacyId);
  assert.ok(loadedLegacy);
  assert.equal(loadedLegacy.metrics.cost, undefined);
  assert.equal(loadedLegacy.metrics.taskUsage.cost, undefined);
});

test('cost chip renders ONLY in footer mode, hides in inline and .minimal modes, and formats delegated/unpriced sessions', { skip: !EDGE_EXE }, async () => {
  const userDataDir = await mkdtemp(join(tmpdir(), 'ag-cost-chip-'));
  let child = null, cdp = null, server = null;
  try {
    const [i18nSrc, themeSrc, widgetSrc, surfaceSrc] = await Promise.all([
      read('compat/i18n.cjs'),
      read('compat/theme.cjs'),
      read('compat/inline-widget.cjs'),
      read('ide/surface.cjs'),
    ]);
    const id = '44444444-4444-4444-4444-444444444444';
    let prefs = { language: 'en', languageGuideDismissed: true, usageGuideDismissed: true, barPlacement: 'inline', barHidden: [], revision: 1 };
    let scenario = 'standard';

    const makeSpeed = () => {
      if (scenario === 'unpriced') {
        return trajectoryMetrics({
          trajectory: {
            cascadeId: id,
            steps: [{ type: 'USER_INPUT' }],
            generatorMetadata: [{
              chatModel: {
                modelDisplayName: 'mystery-unpriced-model',
                chatStartMetadata: { createdAt: '2026-12-05T15:00:00Z', contextWindowMetadata: { estimatedTokensUsed: 20000, maxContextTokens: 512000 } },
                usage: { apiProvider: 'API_PROVIDER_OPENAI', responseId: 'u1', inputTokens: '10000', outputTokens: '2000' },
                streamingDuration: '1s',
              },
            }],
          },
        });
      }
      if (scenario === 'delegated') {
        const rootRaw = {
          trajectory: {
            cascadeId: id,
            steps: [{ type: 'USER_INPUT' }],
            generatorMetadata: [{
              chatModel: {
                modelDisplayName: 'Claude Opus 5.5',
                chatStartMetadata: { createdAt: '2026-12-05T15:00:00Z', contextWindowMetadata: { estimatedTokensUsed: 64000, maxContextTokens: 512000 } },
                usage: { apiProvider: 'API_PROVIDER_ANTHROPIC', responseId: 'd-root', inputTokens: '100000', cacheReadTokens: '0', cacheWriteTokens: '0', outputTokens: '10000' },
                streamingDuration: '1s',
              },
            }],
          },
        };
        const subRaw = {
          trajectory: {
            cascadeId: '55555555-5555-5555-5555-555555555555',
            steps: [{ type: 'USER_INPUT' }],
            generatorMetadata: [{
              chatModel: {
                modelDisplayName: 'Claude Opus 5.5',
                chatStartMetadata: { createdAt: '2026-12-05T15:01:00Z' },
                usage: { apiProvider: 'API_PROVIDER_ANTHROPIC', responseId: 'd-sub', inputTokens: '200000', cacheReadTokens: '0', cacheWriteTokens: '0', outputTokens: '20000' },
                streamingDuration: '1s',
              },
            }],
          },
        };
        const base = trajectoryMetrics(rootRaw);
        base.taskUsage = aggregateTaskUsage(taskRecords(rootRaw, id), [taskRecords(subRaw, '55555555-5555-5555-5555-555555555555')], { subagents: 1, loadedSubagents: 1, state: 'ready' });
        return base;
      }
      if (scenario === 'thousand') {
        const base = trajectoryMetrics({
          trajectory: {
            cascadeId: id,
            steps: [{ type: 'USER_INPUT' }],
            generatorMetadata: [{
              chatModel: {
                modelDisplayName: 'Gemini 4 Hydrogen',
                chatStartMetadata: { createdAt: '2026-12-05T15:00:00Z', contextWindowMetadata: { estimatedTokensUsed: 64000, maxContextTokens: 512000 } },
                usage: { apiProvider: 'API_PROVIDER_GOOGLE_GEMINI', responseId: 'k1', inputTokens: '10000', outputTokens: '1000' },
                streamingDuration: '1s',
              },
            }],
          },
        });
        base.cost = { totalUsd: 1234.56, pricedRequests: 50, unpricedRequests: 0 };
        return base;
      }
      // standard: Gemini 4 Hydrogen: 100K uncached ($0.15) + 400K cacheRead ($0.03) + 100K output ($0.75) = $0.93
      return trajectoryMetrics({
        trajectory: {
          cascadeId: id,
          steps: [{ type: 'USER_INPUT' }],
          generatorMetadata: [{
            chatModel: {
              modelDisplayName: 'Gemini 4 Hydrogen',
              chatStartMetadata: { createdAt: '2026-12-05T15:00:00Z', contextWindowMetadata: { estimatedTokensUsed: 64000, maxContextTokens: 512000 } },
              usage: { apiProvider: 'API_PROVIDER_GOOGLE_GEMINI', responseId: 's1', inputTokens: '100000', cacheReadTokens: '400000', outputTokens: '100000' },
              streamingDuration: '2s',
            },
          }],
        },
      });
    };

    const metricsPayload = () => ({
      connection: 'live',
      theme: { mode: 'dark', dark: { background: '#1e1e1e' } },
      preferences: prefs,
      serverTime: new Date().toISOString(),
      quotaUpdatedAt: new Date().toISOString(),
      groups: [{
        id: 'gemini',
        name: 'Gemini',
        windows: {
          '5h': { available: true, remaining: 0.82, resetAt: new Date(Date.now() + 9000000).toISOString() },
          weekly: { available: true, remaining: 0.76, resetAt: new Date(Date.now() + 300000000).toISOString() },
        },
      }],
      speed: makeSpeed(),
    });

    const inlineHtml = `<!doctype html><html><head><meta charset="utf-8"><style>
      body{margin:0;padding:40px;background:#17181a;color:#ddd;font:13px "Segoe UI",sans-serif}
      .composer{width:680px;margin:0 auto;padding:12px;border-radius:16px;background:#252629}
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
      return bar?.dataset.layout === 'ready' && bar.shadowRoot?.getElementById('strip-cost')?.textContent === '$0.93';
    }`, 'bar hydrated with cost value');

    // 1. Inline mode: cost chip must be hidden; 5 other chips visible
    const inlineState = await evalJs(`() => {
      const bar = document.getElementById('ag-pulse-status-bar');
      const sr = bar.shadowRoot;
      const cost = sr.querySelector('[data-card="cost"]');
      const visible = [...sr.querySelectorAll('.bar .chip')].filter(c => getComputedStyle(c).display !== 'none' && !c.hidden).map(c => c.dataset.card);
      return {
        placement: bar.dataset.placement,
        costDisplay: getComputedStyle(cost).display,
        costRects: cost.getClientRects().length,
        visible,
      };
    }`);
    assert.deepEqual(inlineState, {
      placement: 'inline',
      costDisplay: 'none',
      costRects: 0,
      visible: ['speed', 'cache', 'context', 'five', 'week'],
    });

    // 2. Switch to Footer mode: cost chip appears as 6th rightmost chip with ≈ $0.93
    await evalJs(`() => {
      const sr = document.getElementById('ag-pulse-status-bar').shadowRoot;
      sr.querySelector('[data-card="context"]').click();
      sr.getElementById('bar-prefs-toggle').click();
      sr.getElementById('bar-place-footer').click();
    }`);
    await waitUntil(`() => document.getElementById('ag-pulse-status-bar')?.dataset.placement === 'footer'`, 'switched to footer placement');
    const footerState = await evalJs(`() => {
      const bar = document.getElementById('ag-pulse-status-bar');
      const sr = bar.shadowRoot;
      const cost = sr.querySelector('[data-card="cost"]');
      const week = sr.querySelector('[data-card="week"]');
      const visible = [...sr.querySelectorAll('.bar .chip')].filter(c => getComputedStyle(c).display !== 'none' && !c.hidden).map(c => c.dataset.card);
      return {
        placement: bar.dataset.placement,
        visible,
        costText: sr.getElementById('strip-cost').textContent,
        approxHidden: sr.getElementById('strip-cost-approx').hidden,
        costTitle: cost.getAttribute('title'),
        costRightOfWeek: cost.getBoundingClientRect().left > week.getBoundingClientRect().right,
      };
    }`);
    assert.deepEqual(footerState.visible, ['speed', 'cache', 'context', 'five', 'week', 'cost']);
    assert.equal(footerState.costText, '$0.93');
    assert.equal(footerState.approxHidden, false);
    assert.equal(footerState.costTitle, 'Est. API cost (list prices): $0.93');
    assert.equal(footerState.costRightOfWeek, true, 'cost chip should sit to the right of Wk chip in footer mode');

    // 3. Clicking cost chip opens #cache-card
    const costClick = await evalJs(`() => {
      const sr = document.getElementById('ag-pulse-status-bar').shadowRoot;
      sr.querySelector('[data-card="cost"]').click();
      return {
        cacheHidden: sr.getElementById('cache-card').hidden,
        costExpanded: sr.querySelector('[data-card="cost"]').getAttribute('aria-expanded'),
      };
    }`);
    assert.deepEqual(costClick, { cacheHidden: false, costExpanded: 'true' });

    // 4. Delegated subagent cost & zh-CN localization tooltip
    scenario = 'delegated';
    await evalJs(`() => {
      const sr = document.getElementById('ag-pulse-status-bar').shadowRoot;
      sr.querySelector('[data-card="context"]').click();
      sr.getElementById('card-language-zh').click();
      sr.querySelector('.refresh').click();
    }`);
    await waitUntil(`() => document.getElementById('ag-pulse-status-bar').shadowRoot.getElementById('strip-cost').textContent === '$1.80'`, 'delegated cost $1.80 rendered');
    const delegatedTip = await evalJs(`() => document.getElementById('ag-pulse-status-bar').shadowRoot.querySelector('[data-card="cost"]').getAttribute('title')`);
    assert.equal(delegatedTip, '按官网 API 标价估算：$1.80（当前 $0.60 · 子代理 $1.20）');

    // 5. Large USD ($1,234.56 -> $1.23K) & unpriced (—)
    scenario = 'thousand';
    await evalJs(`() => document.getElementById('ag-pulse-status-bar').shadowRoot.querySelector('.refresh').click()`);
    await waitUntil(`() => document.getElementById('ag-pulse-status-bar').shadowRoot.getElementById('strip-cost').textContent === '$1.23K'`, 'thousand cost $1.23K rendered');

    scenario = 'unpriced';
    await evalJs(`() => document.getElementById('ag-pulse-status-bar').shadowRoot.querySelector('.refresh').click()`);
    await waitUntil(`() => document.getElementById('ag-pulse-status-bar').shadowRoot.getElementById('strip-cost').textContent === '—'`, 'unpriced session renders —');
    const unpricedState = await evalJs(`() => {
      const sr = document.getElementById('ag-pulse-status-bar').shadowRoot;
      return { approxHidden: sr.getElementById('strip-cost-approx').hidden, title: sr.querySelector('[data-card="cost"]').getAttribute('title') };
    }`);
    assert.deepEqual(unpricedState, { approxHidden: true, title: '当前会话暂无可换算标价的模型用量' });

    // 6. Entering .minimal mode in footer hides cost chip cleanly; restoring speed brings it back
    scenario = 'standard';
    await evalJs(`() => {
      const sr = document.getElementById('ag-pulse-status-bar').shadowRoot;
      sr.querySelector('[data-card="context"]').click();
      sr.getElementById('bar-prefs-toggle').click();
      sr.getElementById('bar-toggle-speed').click();
      sr.getElementById('bar-toggle-cache').click();
    }`);
    await waitUntil(`() => document.getElementById('ag-pulse-status-bar').classList.contains('minimal')`, 'footer bar enters minimal mode');
    const minimalFooter = await evalJs(`() => {
      const sr = document.getElementById('ag-pulse-status-bar').shadowRoot;
      const cost = sr.querySelector('[data-card="cost"]');
      return { display: getComputedStyle(cost).display, rects: cost.getClientRects().length };
    }`);
    assert.deepEqual(minimalFooter, { display: 'none', rects: 0 });

    // Restore chips, open cache-card via cost chip, then switch back to inline -> cost chip hides & cache-card re-anchors cleanly
    await evalJs(`() => {
      const sr = document.getElementById('ag-pulse-status-bar').shadowRoot;
      sr.getElementById('bar-toggle-speed').click();
      sr.getElementById('bar-toggle-cache').click();
    }`);
    await waitUntil(`() => document.getElementById('ag-pulse-status-bar').shadowRoot.querySelector('[data-card="cost"]').getClientRects().length > 0`, 'cost chip restored in footer');

    await evalJs(`() => {
      const sr = document.getElementById('ag-pulse-status-bar').shadowRoot;
      sr.querySelector('[data-card="context"]').click();
      sr.getElementById('bar-prefs-toggle').click();
      sr.getElementById('bar-place-inline').click();
    }`);
    await waitUntil(`() => document.getElementById('ag-pulse-status-bar')?.dataset.placement === 'inline'`, 'switched back to inline');
    const backInline = await evalJs(`() => {
      const sr = document.getElementById('ag-pulse-status-bar').shadowRoot;
      const cost = sr.querySelector('[data-card="cost"]');
      const visible = [...sr.querySelectorAll('.bar .chip')].filter(c => getComputedStyle(c).display !== 'none' && !c.hidden).map(c => c.dataset.card);
      return { display: getComputedStyle(cost).display, rects: cost.getClientRects().length, visible };
    }`);
    assert.deepEqual(backInline, { display: 'none', rects: 0, visible: ['speed', 'cache', 'context', 'five', 'week'] });

    // 7. Verify ide/surface setMarkup accepts the cost chip & its coin/dollar SVG icon
    const ideCostOk = await evalJs(`() => {
      const host = document.createElement('div');
      const costHtml = document.getElementById('ag-pulse-status-bar').shadowRoot.querySelector('[data-card="cost"]').outerHTML;
      window.__agPulseTestSurface.setMarkup(host, costHtml);
      return host.querySelector('[data-card="cost"] svg circle') !== null && host.querySelector('[data-card="cost"] svg path') !== null;
    }`);
    assert.equal(ideCostOk, true, 'ide/surface setMarkup must accept cost chip SVG');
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

test('pricing supports Antigravity 2.42+ versionless Gemini codenames and Gemini Helium', () => {
  const pricing = createRequire(import.meta.url)('../../../compat/pricing.cjs')();
  const neonOld = pricing.parseModelTier('Gemini 4 Neon (Medium)');
  const neonNew = pricing.parseModelTier('Gemini Neon (Medium)');
  assert.equal(neonNew.key, neonOld.key);
  assert.equal(neonNew.name, 'Neon');
  assert.equal(neonNew.tier, 'Medium');

  const helium = pricing.parseModelTier('Gemini Helium (High)');
  assert.equal(helium.key, 'gemini 4 helium');
  assert.equal(helium.name, 'Helium');
  assert.equal(helium.tier, 'High');
  assert.equal(pricing.quotaFamily('Gemini Helium (High)'), 'gemini');
  assert.equal(pricing.parseModelTier('Orchestrator (Helium)').key, 'gemini 4 helium');

  // Verify exact list prices on 2026-12-18 (1M uncached, 1M cacheRead, 1M output)
  const sample = { uncached: 1_000_000, cacheRead: 1_000_000, cacheWrite: 0, output: 1_000_000 };
  assert.equal(pricing.requestCostUsd({ model: 'Gemini Neon (Medium)', ...sample }, '2026-12-18'), 18.15);
  assert.equal(pricing.requestCostUsd({ model: 'Gemini Carbon (High)', ...sample }, '2026-12-18'), 24.2);
  assert.equal(pricing.requestCostUsd({ model: 'Gemini Hydrogen (Low)', ...sample }, '2026-12-18'), 9.075);
  assert.equal(pricing.requestCostUsd({ model: 'Gemini Helium (Medium)', ...sample }, '2026-12-18'), 9.075);

  // Generic Gemini tiers (Pro / Flash) must keep their existing keys and pricing
  assert.equal(pricing.parseModelTier('Gemini Pro').key, 'gemini pro');
  assert.equal(pricing.parseModelTier('Gemini Flash').key, 'gemini flash');
});
