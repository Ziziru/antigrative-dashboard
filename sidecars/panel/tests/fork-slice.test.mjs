import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { sliceForkTrajectory } from '../fork-slice.mjs';
import { trajectoryMetrics } from '../metrics.mjs';
import { delegatedIds } from '../delegation.mjs';
import { MetricsStore } from '../store.mjs';
import { SessionHistory } from '../history.mjs';
import { validatedInput } from '../../../compat/runtime-ui.mjs';

const PARENT_ID = '72b1d1c4-7da6-4a1d-94cb-7427a4b9ee38';
const BTW_ID = '30941473-49cc-4222-a045-9a70c872d3d6';
const SUBAGENT_ID = 'cddaab7e-109f-429c-bc3f-e53c9edba3d5';
const BTW_SUBAGENT_ID = '11111111-2222-3333-4444-555555555555';

function makeGen({ responseId, createdAt, model = 'Gemini 4 Neon (Medium)', input = 1000, cacheRead = 0, output = 100, stepIndices = [], maxContext = 512000, estUsed = 87000 }) {
  return {
    stepIndices,
    chatModel: {
      modelDisplayName: model,
      streamingDuration: '2.0s',
      timeToFirstToken: '0.5s',
      chatStartMetadata: {
        createdAt,
        contextWindowMetadata: { estimatedTokensUsed: estUsed, maxContextTokens: maxContext },
      },
      usage: {
        responseId,
        inputTokens: String(input),
        cacheReadTokens: String(cacheRead),
        outputTokens: String(output),
        responseOutputTokens: String(output),
      },
    },
  };
}

function makeFixtures() {
  const sharedSteps = [
    { type: 'CORTEX_STEP_TYPE_USER_INPUT', metadata: { createdAt: '2026-12-14T04:50:00.000Z' } },
    { type: 'CORTEX_STEP_TYPE_PLANNER_RESPONSE', metadata: { createdAt: '2026-12-14T04:50:05.000Z' }, plannerResponse: { response: 'parent reply' } },
    { type: 'CORTEX_STEP_TYPE_INVOKE_SUBAGENT', metadata: { createdAt: '2026-12-14T04:51:00.000Z' }, invokeSubagent: { conversationId: SUBAGENT_ID } },
  ];
  const sharedGen = makeGen({
    responseId: 'resp-parent-1',
    createdAt: '2026-12-14T04:50:02.000Z',
    input: 200000,
    cacheRead: 1800000,
    output: 10000,
    stepIndices: [1],
    estUsed: 92000,
  });

  const parentRaw = {
    status: 'CASCADE_RUN_STATUS_IDLE',
    trajectory: {
      cascadeId: PARENT_ID,
      steps: [
        ...sharedSteps,
        { type: 'CORTEX_STEP_TYPE_PLANNER_RESPONSE', metadata: { createdAt: '2026-12-14T05:05:00.000Z' }, plannerResponse: { response: 'parent later' } },
      ],
      generatorMetadata: [
        sharedGen,
        makeGen({ responseId: 'resp-parent-2', createdAt: '2026-12-14T05:04:55.000Z', input: 5000, cacheRead: 85000, output: 1000, stepIndices: [3], estUsed: 95000 }),
      ],
    },
  };

  const btwRaw = {
    status: 'CASCADE_RUN_STATUS_IDLE',
    trajectory: {
      cascadeId: BTW_ID,
      steps: [
        ...sharedSteps,
        { type: 'CORTEX_STEP_TYPE_USER_INPUT', metadata: { createdAt: '2026-12-14T05:02:10.000Z' } },
        { type: 'CORTEX_STEP_TYPE_PLANNER_RESPONSE', metadata: { createdAt: '2026-12-14T05:02:14.804Z' }, plannerResponse: { response: 'step 1' } },
        { type: 'CORTEX_STEP_TYPE_PLANNER_RESPONSE', metadata: { createdAt: '2026-12-14T05:02:26.174Z' }, plannerResponse: { response: 'step 2' } },
        { type: 'CORTEX_STEP_TYPE_PLANNER_RESPONSE', metadata: { createdAt: '2026-12-14T05:02:39.278Z' }, plannerResponse: { response: 'final btw' } },
      ],
      generatorMetadata: [
        sharedGen,
        makeGen({ responseId: 'resp-btw-1', createdAt: '2026-12-14T05:02:14.804Z', input: 87394, cacheRead: 0, output: 272, stepIndices: [4], estUsed: 87394 }),
        makeGen({ responseId: 'resp-btw-2', createdAt: '2026-12-14T05:02:26.174Z', input: 2634, cacheRead: 85345, output: 607, stepIndices: [5], estUsed: 87979 }),
        makeGen({ responseId: 'resp-btw-3', createdAt: '2026-12-14T05:02:39.278Z', input: 2829, cacheRead: 85930, output: 733, stepIndices: [6], estUsed: 88759 }),
      ],
    },
  };

  return { parentRaw, btwRaw };
}

test('sliceForkTrajectory strips inherited requests and inherited subagents while keeping real Ctx and net cost', () => {
  const { parentRaw, btwRaw } = makeFixtures();
  const sliced = sliceForkTrajectory(btwRaw, parentRaw);

  assert.equal(sliced.forked, true);
  assert.equal(sliced.inheritedRequests, 1);
  assert.equal(sliced.forkStepIndex, 3);

  const m = trajectoryMetrics(sliced.raw);
  assert.equal(m.requests, 3);
  assert.equal(m.rounds, 1);
  assert.equal(m.tokens.totalTokens, 265744);
  assert.ok(Math.abs(m.cost.totalUsd - 0.328442) < 1e-5, `expected ~0.328442, got ${m.cost.totalUsd}`);
  // Real total context window from the latest /btw request (~17% of 512K) is preserved
  assert.ok(m.context && m.context.usedTokens === 88759, `expected context usedTokens 88759, got ${m.context?.usedTokens}`);
  // Inherited parent subagent is stripped from delegatedIds
  assert.deepEqual(delegatedIds(BTW_ID, sliced.raw, {}), []);
});

test('sliceForkTrajectory preserves subagents spawned inside /btw after the fork point', () => {
  const { parentRaw, btwRaw } = makeFixtures();
  btwRaw.trajectory.steps.push({
    type: 'CORTEX_STEP_TYPE_INVOKE_SUBAGENT',
    metadata: { createdAt: '2026-12-14T05:02:40.000Z' },
    invokeSubagent: { conversationId: BTW_SUBAGENT_ID },
  });
  const sliced = sliceForkTrajectory(btwRaw, parentRaw);
  assert.deepEqual(delegatedIds(BTW_ID, sliced.raw, {}), [BTW_SUBAGENT_ID]);
});

test('sliceForkTrajectory leaves fresh subagent trajectories untouched (0 shared requests)', () => {
  const { parentRaw } = makeFixtures();
  const freshSubagentRaw = {
    status: 'CASCADE_RUN_STATUS_IDLE',
    trajectory: {
      cascadeId: SUBAGENT_ID,
      steps: [
        { type: 'CORTEX_STEP_TYPE_USER_INPUT', metadata: { createdAt: '2026-12-14T04:51:01.000Z' } },
        { type: 'CORTEX_STEP_TYPE_PLANNER_RESPONSE', metadata: { createdAt: '2026-12-14T04:51:05.000Z' }, plannerResponse: { response: 'subagent' } },
      ],
      generatorMetadata: [
        makeGen({ responseId: 'resp-sub-1', createdAt: '2026-12-14T04:51:02.000Z', input: 4000, cacheRead: 0, output: 500, stepIndices: [1] }),
      ],
    },
  };
  const sliced = sliceForkTrajectory(freshSubagentRaw, parentRaw);
  assert.equal(sliced.forked, false);
  assert.equal(sliced.raw, freshSubagentRaw);
});

test('MetricsStore upgrades legacy un-scoped /btw history to net fork-scoped metrics and remembers parentConversationId', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'ag-fork-slice-'));
  try {
    const { parentRaw, btwRaw } = makeFixtures();
    const trajectories = new Map([[PARENT_ID, parentRaw], [BTW_ID, btwRaw]]);
    const client = {
      server: { pid: 1234 },
      reader: { summaries: {} },
      discover: async () => ({ pid: 1234 }),
      call: async method => method === 'GetUserStatus' ? { userStatus: { email: 'test@example.com' } } : { groups: [] },
      trajectory: async id => trajectories.get(id.toLowerCase()),
    };
    const history = new SessionHistory(join(dir, 'history-v1'));
    const store = new MetricsStore(client, { history, background: null, transcripts: null });

    // 1) Seed legacy un-scoped history (as if recorded before this feature: 4 requests, includes parent + subagent)
    const legacy = await store.snapshot({ conversationId: BTW_ID, force: true, selectLatest: false });
    assert.equal(legacy.speed.requests, 4);
    assert.deepEqual(legacy.speed.delegatedConversations, [SUBAGENT_ID]);

    // 2) Now poll with parentConversationId from Side Question pane -> upgrades to forkScoped net-only
    const scoped = await store.snapshot({ conversationId: BTW_ID, parentConversationId: PARENT_ID, force: true, selectLatest: false });
    assert.equal(scoped.speed.forkScoped, true);
    assert.equal(scoped.speed.parentConversationId, PARENT_ID);
    assert.equal(scoped.speed.requests, 3);
    assert.equal(scoped.speed.tokens.totalTokens, 265744);
    assert.deepEqual(scoped.speed.delegatedConversations, []);

    // 3) Restart store and open /btw standalone without parentConversationId -> still remembers parent from history-v1
    const store2 = new MetricsStore(client, { history: new SessionHistory(join(dir, 'history-v1')), background: null, transcripts: null });
    const reopened = await store2.snapshot({ conversationId: BTW_ID, force: true, selectLatest: false });
    assert.equal(reopened.speed.forkScoped, true);
    assert.equal(reopened.speed.requests, 3);
    assert.equal(reopened.speed.tokens.totalTokens, 265744);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('validatedInput accepts valid parentConversationId and drops self-referential or invalid values', () => {
  const ok = validatedInput({ conversationId: BTW_ID, parentConversationId: PARENT_ID });
  assert.equal(ok.parentConversationId, PARENT_ID);
  const selfRef = validatedInput({ conversationId: BTW_ID, parentConversationId: BTW_ID });
  assert.equal(selfRef.parentConversationId, undefined);
  const bad = validatedInput({ conversationId: BTW_ID, parentConversationId: 'not-a-guid' });
  assert.equal(bad.parentConversationId, undefined);
});
