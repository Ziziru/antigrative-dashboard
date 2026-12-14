import { tokenCount } from './metrics.mjs';

const stepType = step => String(step?.type || '').replace(/^CORTEX_STEP_TYPE_/, '');
const stampMs = value => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T/.test(value)) return null;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : null;
};

function generatorPrimaryKey(generator) {
  const usage = generator?.chatModel?.usage;
  if (!usage) return null;
  if (usage.responseId) return `response:${usage.apiProvider || ''}:${usage.responseId}`;
  if (usage.messageId) return `message:${usage.messageId}`;
  return null;
}

function generatorContentKey(generator, steps) {
  const chat = generator?.chatModel;
  const usage = chat?.usage;
  if (!usage) return null;
  const input = tokenCount(usage.inputTokens);
  const read = usage.cacheReadTokens === undefined && input !== null ? 0 : tokenCount(usage.cacheReadTokens);
  const write = usage.cacheWriteTokens === undefined && input !== null ? 0 : tokenCount(usage.cacheWriteTokens);
  const output = tokenCount(usage.outputTokens);
  if (input === null && read === null && write === null && output === null) return null;
  let at = stampMs(chat.chatStartMetadata?.createdAt);
  if (at === null && Array.isArray(generator.stepIndices) && Array.isArray(steps)) {
    const times = generator.stepIndices
      .map(i => Number.isInteger(i) && i >= 0 ? stampMs(steps[i]?.metadata?.createdAt) : null)
      .filter(t => t !== null);
    if (times.length) at = Math.min(...times);
  }
  if (at === null) return null;
  return `content:${at}|${input ?? ''}|${read ?? ''}|${write ?? ''}|${output ?? ''}`;
}

function commonStepPrefixLength(childSteps, parentSteps) {
  const limit = Math.min(childSteps.length, parentSteps.length);
  let i = 0;
  for (; i < limit; i++) {
    const c = childSteps[i], p = parentSteps[i];
    if (stepType(c) !== stepType(p)) break;
    const ct = c?.metadata?.createdAt ?? null;
    const pt = p?.metadata?.createdAt ?? null;
    if ((ct !== null || pt !== null) && ct !== pt) break;
  }
  return i;
}

/**
 * Isolates a forked or Side Question (/btw) trajectory to only the steps and
 * model requests created after diverging from its parent conversation.
 *
 * Returns `{ forked: false, raw: childRaw }` when the child does not actually
 * share inherited requests with the parent (e.g. a fresh subagent session).
 */
export function sliceForkTrajectory(childRaw, parentRaw) {
  const childTraj = childRaw?.trajectory;
  const parentTraj = parentRaw?.trajectory;
  if (!childTraj || !parentTraj) return { forked: false, raw: childRaw, inheritedRequests: 0, forkStepIndex: 0 };

  const childSteps = Array.isArray(childTraj.steps) ? childTraj.steps : [];
  const parentSteps = Array.isArray(parentTraj.steps) ? parentTraj.steps : [];
  const childGens = Array.isArray(childTraj.generatorMetadata) ? childTraj.generatorMetadata : [];
  const parentGens = Array.isArray(parentTraj.generatorMetadata) ? parentTraj.generatorMetadata : [];

  if (!childGens.length || !parentGens.length) {
    return { forked: false, raw: childRaw, inheritedRequests: 0, forkStepIndex: 0 };
  }

  const parentPrimary = new Set();
  const parentContent = new Set();
  for (const g of parentGens) {
    const pk = generatorPrimaryKey(g);
    if (pk) parentPrimary.add(pk);
    const ck = generatorContentKey(g, parentSteps);
    if (ck) parentContent.add(ck);
  }

  const rawPrefix = commonStepPrefixLength(childSteps, parentSteps);
  let inheritedCount = 0;
  let maxInheritedStep = -1;
  const ownGenerators = [];

  for (const g of childGens) {
    const pk = generatorPrimaryKey(g);
    const ck = generatorContentKey(g, childSteps);
    const linked = Array.isArray(g?.stepIndices)
      ? g.stepIndices.filter(i => Number.isInteger(i) && i >= 0 && i < childSteps.length)
      : [];
    const matchedByParent = (pk && parentPrimary.has(pk)) || (ck && parentContent.has(ck));
    const matchedByStepPrefix = !matchedByParent && rawPrefix > 0 && linked.length > 0 && linked.every(i => i < rawPrefix);
    if (matchedByParent || matchedByStepPrefix) {
      inheritedCount++;
      for (const i of linked) if (i > maxInheritedStep) maxInheritedStep = i;
      continue;
    }
    ownGenerators.push(g);
  }

  if (inheritedCount === 0) {
    return { forked: false, raw: childRaw, inheritedRequests: 0, forkStepIndex: 0 };
  }

  let minOwnStep = Infinity;
  for (const g of ownGenerators) {
    if (!Array.isArray(g?.stepIndices)) continue;
    for (const i of g.stepIndices) {
      if (Number.isInteger(i) && i >= 0 && i < minOwnStep) minOwnStep = i;
    }
  }

  let forkStepIndex = rawPrefix;
  if (maxInheritedStep >= forkStepIndex) forkStepIndex = maxInheritedStep + 1;
  if (Number.isFinite(minOwnStep) && minOwnStep < forkStepIndex) forkStepIndex = minOwnStep;
  if (forkStepIndex < 0) forkStepIndex = 0;
  if (forkStepIndex > childSteps.length) forkStepIndex = childSteps.length;

  const ownSteps = childSteps.slice(forkStepIndex);
  const remappedGenerators = ownGenerators.map(g => {
    if (!Array.isArray(g?.stepIndices)) return g;
    const stepIndices = g.stepIndices
      .filter(i => Number.isInteger(i) && i >= forkStepIndex)
      .map(i => i - forkStepIndex);
    return { ...g, stepIndices };
  });

  return {
    forked: true,
    inheritedRequests: inheritedCount,
    forkStepIndex,
    raw: {
      ...childRaw,
      numTotalSteps: ownSteps.length,
      numTotalGeneratorMetadata: remappedGenerators.length,
      trajectory: {
        ...childTraj,
        steps: ownSteps,
        generatorMetadata: remappedGenerators,
      },
    },
  };
}
