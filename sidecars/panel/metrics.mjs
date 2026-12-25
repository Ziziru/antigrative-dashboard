// Pure transforms. No credentials, prompts, or message text enter the public result.
import { createRequire } from 'node:module';
import { contextMetrics, hasActualContextUsage, isRunningStatus } from './context.mjs';
import { contextTrendMetrics } from './composition.mjs';
import { classifyRates, RATE_VERSION, RATE_REASONS } from './rate-quality.mjs';

const pricing = createRequire(import.meta.url)('../../compat/pricing.cjs')();
const LOCAL_TIME_ZONE = (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; } catch { return 'UTC'; } })();
const dayFormatter = new Intl.DateTimeFormat('en-CA', { timeZone: LOCAL_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' });
const stampMs = value => typeof value === 'string' && /^20\d\d-\d\d-\d\dT/.test(value) && Number.isFinite(Date.parse(value)) ? Date.parse(value) : null;
export const roundUsd = value => Math.round(value * 1e6) / 1e6;
function localDateKey(ms) {
  if (!Number.isFinite(ms)) return '';
  const parts = dayFormatter.formatToParts(ms);
  let y = '', m = '', d = '';
  for (const p of parts) {
    if (p.type === 'year') y = p.value;
    else if (p.type === 'month') m = p.value;
    else if (p.type === 'day') d = p.value;
  }
  return y && m && d ? `${y}-${m}-${d}` : '';
}
export function estimateRequestCost({ model, uncached = 0, cacheRead = 0, cacheWrite = 0, output = 0, at = null }) {
  if (!model) return null;
  const day = at !== null ? localDateKey(at) : '';
  const usd = pricing.requestCostUsd({ model, uncached: uncached ?? 0, cacheRead: cacheRead ?? 0, cacheWrite: cacheWrite ?? 0, output: output ?? 0 }, day);
  return typeof usd === 'number' && Number.isFinite(usd) && usd >= 0 ? roundUsd(usd) : null;
}
export function seconds(value) {
  if (typeof value === 'number') return Number.isFinite(value) && value >= 0 ? value : null;
  if (typeof value === 'string' && /^\d+(?:\.\d+)?s$/.test(value)) {
    const n = Number(value.slice(0, -1));
    return Number.isFinite(n) ? n : null;
  }
  if (value && typeof value === 'object') {
    if (value.seconds === undefined && value.nanos === undefined) return null;
    const whole = Number(value.seconds ?? 0), nanos = Number(value.nanos ?? 0);
    if (!Number.isSafeInteger(whole) || whole < 0 || !Number.isInteger(nanos) || nanos < 0 || nanos >= 1e9) return null;
    const n = whole + nanos / 1e9;
    return Number.isFinite(n) && n >= 0 ? n : null;
  }
  return null;
}

export function tokenCount(value) {
  if (typeof value !== 'number' && !(typeof value === 'string' && /^\d+$/.test(value))) return null;
  const n = Number(value);
  return Number.isSafeInteger(n) && n >= 0 ? n : null;
}

export function requestCacheMetrics(usage) {
  const input = tokenCount(usage.inputTokens);
  if ((usage.cacheReadTokens !== undefined && tokenCount(usage.cacheReadTokens) === null) ||
      (usage.cacheWriteTokens !== undefined && tokenCount(usage.cacheWriteTokens) === null)) return null;
  const read = tokenCount(usage.cacheReadTokens) ?? 0;
  const write = tokenCount(usage.cacheWriteTokens) ?? 0;
  const provider = String(usage.apiProvider || '');
  if (input === null) return null;
  // Antigravity ModelUsageStats normalizes inputTokens to uncached input,
  // including Gemini (verified against live records with cacheRead > input).
  // These are NOT upstream Gemini/OpenAI prompt_tokens. Add the separate
  // cache read/write counts exactly once for this local interface.
  const total = input + read + write;
  // A tool follow-up can explicitly report zero input. It is a valid neutral
  // sample, even though an all-zero denominator cannot produce a hit ratio.
  if (!Number.isSafeInteger(total) || total < 0 || read + write > total) return null;
  // A provider label is unnecessary for a validated zero denominator: it
  // contributes neither numerator nor denominator and never invents a ratio.
  if (total > 0 && !/GOOGLE_GEMINI|OPENAI|ANTHROPIC/.test(provider)) return null;
  return { inputTokens:total, cachedTokens:read, cacheWriteTokens:write, uncachedTokens:total-read-write };
}

function unionSeconds(intervals) {
  const sorted = intervals.filter(([a, b]) => Number.isFinite(a) && Number.isFinite(b) && b >= a).sort((a, b) => a[0] - b[0]);
  let total = 0, start = null, end = null;
  for (const [a, b] of sorted) {
    if (start === null) { start = a; end = b; }
    else if (a <= end) end = Math.max(end, b);
    else { total += end - start; start = a; end = b; }
  }
  if (start !== null) total += end - start;
  return total / 1000;
}

const stepType = step => String(step?.type || '').replace(/^CORTEX_STEP_TYPE_/, '');
const compactionStep = step => ['COMPACTION', 'CONTEXT_COMPACTION'].includes(stepType(step));
const stepTime = step => step?.metadata?.completedAt || step?.metadata?.startedAt || step?.metadata?.createdAt || null;

export function trajectoryMetrics(response, storage = null) {
  const trajectory = response.trajectory || {};
  const generators = trajectory.generatorMetadata || [];
  const samples = storage?.samples || [], ids = storage?.ids || new Map();
  const steps = trajectory.steps || [];
  const counts = { input: 0, output: 0, responseOutput: 0, thinkingOutput: 0, cacheRead: 0, cacheWrite: 0 };
  let modelSeconds = 0, ttftSeconds = 0, ttftSamples = 0, missingTiming = 0;
  const cache = { inputTokens:0, cachedTokens:0, cacheWriteTokens:0, uncachedTokens:0, outputTokens:0, measuredRequests:0, missingRequests:0 };
  let latestCacheHitRate = null;
  // Token availability is independent of cache-ratio availability. In particular,
  // a historical request may retain output usage but lack normalized input data.
  const tokens = { inputTokens:0, cachedTokens:0, cacheWriteTokens:0, uncachedTokens:0, outputTokens:0,
    measuredRequests:0, inputRequests:0, outputRequests:0, missingInputRequests:0, missingOutputRequests:0,
    uncachedRequests:0, cachedRequests:0, cacheWriteRequests:0 };
  let costTotalUsd = 0, pricedRequests = 0, unpricedRequests = 0;
  let lastChat = null, lastActualChat = null, lastNonCompactionChat = null, lastUnlinked = null, afterCompaction = false;
  let compactionIndex = -1, compactionTime = null, checkpointOnly = false;
  // Desktop also records /compact as a bare CHECKPOINT. Probe it, but do not
  // downgrade an explicit compaction followed by its adjacent checkpoint.
  if (!isRunningStatus(response.status)) for (const [i, step] of steps.entries()) {
    const checkpoint = stepType(step) === 'CHECKPOINT';
    if (checkpoint && compactionIndex >= 0 && !checkpointOnly && i === compactionIndex + 1) continue;
    if (!checkpoint && !compactionStep(step)) continue;
    compactionIndex = i;
    compactionTime = stepTime(step);
    checkpointOnly = checkpoint;
  }
  for (const [index, generator] of generators.entries()) {
    const chat = generator?.chatModel;
    if (chat && typeof chat === 'object' && !Array.isArray(chat)) {
      lastChat = chat;
      if (hasActualContextUsage(chat)) lastActualChat = chat;
      if (compactionIndex >= 0) {
        const linked = (generator.stepIndices || []).filter(i => Number.isInteger(i) && i >= 0 && i < steps.length);
        const ordinary = linked.filter(i => !compactionStep(steps[i]) && stepType(steps[i]) !== 'CHECKPOINT');
        if (ordinary.length || !linked.length) {
          lastNonCompactionChat = chat;
          if (ordinary.some(i => i > compactionIndex)) afterCompaction = true;
          if (!linked.length) lastUnlinked = chat;
        }
      }
    }
    if (!chat?.usage) continue;
    const usage = chat.usage;
    // IDE executionId identifies a planner run/turn, not an individual model
    // request: tool follow-ups share it while having distinct responseIds.
    // Never collapse those follow-ups, even when no request ID was returned.
    const id = usage.responseId ? `response:${usage.apiProvider||''}:${usage.responseId}`
      : usage.messageId ? `message:${usage.messageId}` : `index:${index}`;
    const signature = JSON.stringify([usage.outputTokens,usage.responseOutputTokens,usage.thinkingOutputTokens,
      seconds(chat.streamingDuration),seconds(chat.timeToFirstToken),chat.responseModel,chat.model,usage.model]);
    if (ids.has(id)) {
      const previous = ids.get(id);
      if (previous.signature !== signature && !previous.sample.reasons.includes('duplicate-scope')) previous.sample.reasons.push('duplicate-scope');
      if(storage)ids.set(id,previous);
      continue;
    }
    const cached = requestCacheMetrics(usage);
    if(cached) {
      for(const key of ['inputTokens','cachedTokens','cacheWriteTokens','uncachedTokens'])cache[key]+=cached[key];
      cache.outputTokens+=tokenCount(usage.outputTokens)??0;
      cache.measuredRequests++;
      if(cached.inputTokens>0)latestCacheHitRate=cached.cachedTokens/cached.inputTokens;
    } else cache.missingRequests++;
    const output = tokenCount(usage.outputTokens);
    // These fields come from the local normalized ModelUsageStats contract,
    // not upstream prompt_tokens. Account for each readable component even
    // when another component (or the cache-ratio provider) is unavailable.
    const input = tokenCount(usage.inputTokens);
    const read = usage.cacheReadTokens === undefined && input !== null ? 0 : tokenCount(usage.cacheReadTokens);
    const write = usage.cacheWriteTokens === undefined && input !== null ? 0 : tokenCount(usage.cacheWriteTokens);
    const parts = [['uncachedTokens','uncachedRequests',input],['cachedTokens','cachedRequests',read],['cacheWriteTokens','cacheWriteRequests',write]];
    for (const [field,coverage,value] of parts) if (value !== null) {
      tokens[field] = tokens[field] === null ? null : tokenCount(tokens[field]+value);
      tokens[coverage]++;
    }
    if (input !== null && read !== null && write !== null && tokenCount(input+read+write) !== null) tokens.inputRequests++;
    else tokens.missingInputRequests++;
    if (output !== null) { tokens.outputTokens = tokens.outputTokens === null ? null : tokenCount(tokens.outputTokens+output); tokens.outputRequests++; }
    else tokens.missingOutputRequests++;
    if (parts.some(([, ,value])=>value!==null) || output !== null) tokens.measuredRequests++;
    const visible = tokenCount(usage.responseOutputTokens);
    const thinking = tokenCount(usage.thinkingOutputTokens);
    // Gemini may finish thinking before the first visible streaming token. Pair the
    // response token count with streamingDuration; do not charge thinking to that span.
    const responseTokens = visible ?? (output !== null && thinking !== null ? Math.max(0, output - thinking) : output);
    const duration = seconds(chat.streamingDuration);
    const ttft = seconds(chat.timeToFirstToken);
    counts.input += tokenCount(usage.inputTokens) ?? 0;
    counts.output += output ?? 0;
    counts.responseOutput += responseTokens ?? 0;
    counts.thinkingOutput += thinking ?? 0;
    counts.cacheRead += tokenCount(usage.cacheReadTokens) ?? 0;
    counts.cacheWrite += tokenCount(usage.cacheWriteTokens) ?? 0;
    if (ttft !== null) { ttftSeconds += ttft; ttftSamples++; }
    modelSeconds += (ttft ?? 0) + (duration ?? 0);
    const reasons = [];
    if (['outputTokens','responseOutputTokens','thinkingOutputTokens'].some(key=>usage[key] !== undefined && tokenCount(usage[key]) === null) ||
        output !== null && (visible !== null && visible > output || thinking !== null && thinking > output ||
          visible !== null && thinking !== null && visible + thinking > output)) reasons.push('token-scope');
    // One retryInfos entry is the ordinary attempt record, not evidence of a retry.
    // Multiple differing usage records lack attempt-specific timing in this API.
    const attempts = (Array.isArray(chat.retryInfos) ? chat.retryInfos : []).filter(info=>info?.usage);
    if (attempts.length > 1 && attempts.some(info=>['outputTokens','responseOutputTokens','thinkingOutputTokens'].some(key=>
        tokenCount(info.usage[key]) !== tokenCount(usage[key])))) reasons.push('retry-scope');
    const planners = (generator.stepIndices || []).map(i=>Number.isInteger(i) && i >= 0 ? steps[i] : null)
      .filter(step=>/PLANNER_RESPONSE/.test(String(step?.type || '')));
    const reqModel = chat.modelDisplayName || chat.responseModel || String(chat.model || usage.model || '');
    if (parts.some(([, , value]) => value !== null) || output !== null) {
      const plannerTimes = planners.map(step => stampMs(step.metadata?.createdAt)).filter(t => t !== null);
      const reqAt = stampMs(chat.chatStartMetadata?.createdAt) ?? (plannerTimes.length ? Math.min(...plannerTimes) : null);
      const reqCost = estimateRequestCost({ model: reqModel, uncached: input ?? 0, cacheRead: read ?? 0, cacheWrite: write ?? 0, output: output ?? 0, at: reqAt });
      if (reqCost !== null) { costTotalUsd += reqCost; pricedRequests++; }
      else unpricedRequests++;
    }
    const toolOnly = planners.length > 0 && planners.every(step=>step.plannerResponse?.toolCalls?.length > 0 &&
      !String(step.plannerResponse?.response || '').trim());
    const basis = visible !== null || thinking !== null ? 'response' : 'all-output';
    const sample = { responseTokens, duration, ttft, reasons, toolOnly,
      tps: responseTokens !== null && duration > 0 ? responseTokens / duration : null,
      model: reqModel, basis,
      profile: JSON.stringify([usage.apiProvider || '',chat.responseModel || usage.model || chat.model || chat.modelDisplayName || '',basis]) };
    samples.push(sample);
    ids.set(id,{signature,sample});
  }
  (storage?.classify || classifyRates)(samples);
  const accepted = samples.filter(sample=>sample.status === 'ok');
  missingTiming = samples.filter(sample=>sample.status === 'missing' && sample.responseTokens > 0).length;
  const excludedTiming = samples.filter(sample=>sample.status === 'unreliable').length;
  const rateWarnings = samples.filter(sample=>sample.status === 'ok' && (sample.duration < 1 || sample.outlier)).length;
  const timingReasons = Object.fromEntries(RATE_REASONS.map(reason=>[reason,samples.filter(sample=>sample.reasons.includes(reason)).length]));
  let acceptedCount = 0, streamingSeconds = 0, sampledTokens = 0, peakTps = null;
  const recentTps = [];
  for (const s of accepted) {
    acceptedCount++;
    streamingSeconds += s.duration;
    sampledTokens += s.responseTokens;
    if (typeof s.tps === 'number' && Number.isFinite(s.tps)) {
      if (peakTps === null || s.tps > peakTps) peakTps = s.tps;
      if (recentTps.length === 16) recentTps.shift();
      recentTps.push(Math.round(s.tps * 10) / 10);
    }
  }
  const basisSamples = acceptedCount ? accepted : samples;
  const tools = steps.filter(s => /SEARCH_WEB|BROWSE|RUN_COMMAND|COMMAND|READ|WRITE|EDIT|CODE_ACTION|TOOL|MCP|LIST|GREP|VIEW|FIND|TERMINAL/i.test(String(s.type || '')) || s.metadata?.toolCall);
  const toolSeconds = storage ? storage.toolSeconds() : unionSeconds(tools.map(s => [Date.parse(s.metadata.startedAt || s.metadata.createdAt), Date.parse(s.metadata.completedAt)]));
  const latest = samples.at(-1) || null;
  if (!lastChat && storage?.lastChat) lastChat = storage.lastChat();
  const lastHasHostEstimate = tokenCount(lastChat?.chatStartMetadata?.contextWindowMetadata?.estimatedTokensUsed) !== null;
  // When a non-running conversation ends with a failed/aborted attempt that
  // carries only a pre-request host estimate (no valid API usage), retain the
  // most recent completed request's API-reported context instead of jumping to
  // the inflated pre-request estimate.
  // An unlinked request can supersede the estimate if it is newer. If the
  // latest ordinary request is unlinked and undated, its order is unknown.
  const unlinkedTime = Date.parse(lastUnlinked?.chatStartMetadata?.createdAt);
  const afterByTime = unlinkedTime > Date.parse(compactionTime);
  const unknownOrder = lastUnlinked && lastUnlinked === lastNonCompactionChat && !(unlinkedTime <= Date.parse(compactionTime));
  const postCompaction = compactionIndex >= 0 && !afterCompaction && !afterByTime && !unknownOrder && lastNonCompactionChat !== null;
  // A checkpoint may be unrelated to compaction. Preserve its normal request
  // reading until the host confirms a substantial drop.
  const contextChat = postCompaction && !checkpointOnly ? lastNonCompactionChat
    : lastChat && !hasActualContextUsage(lastChat) && lastHasHostEstimate && !isRunningStatus(response.status) && lastActualChat
      ? lastActualChat
      : lastChat;
  let lastActiveMs = NaN;
  const considerTime = value => {
    if (typeof value !== 'string') return;
    const ms = Date.parse(value);
    if (Number.isFinite(ms) && (!Number.isFinite(lastActiveMs) || ms > lastActiveMs)) lastActiveMs = ms;
  };
  considerTime(lastChat?.chatStartMetadata?.createdAt);
  for (let i = steps.length - 1, stop = Math.max(0, steps.length - 8); i >= stop; i--) {
    const meta = steps[i]?.metadata;
    considerTime(meta?.completedAt);
    considerTime(meta?.startedAt);
    considerTime(meta?.createdAt);
  }
  const lastActiveAt = Number.isFinite(lastActiveMs) ? new Date(lastActiveMs).toISOString() : null;
  const inputParts=[tokens.uncachedTokens,tokens.cachedTokens,tokens.cacheWriteTokens];
  tokens.inputTokens = tokenCount(inputParts.reduce((sum,value)=>sum+(value??0),0));
  const totalTokens=tokenCount((tokens.inputTokens??0)+(tokens.outputTokens??0));
  return {
    source: 'Antigravity request metadata', status: response.status || null,
    conversationId: trajectory.cascadeId || null,
    steps: Number(response.numTotalSteps ?? steps.length), rounds: steps.filter(s => /USER_INPUT/.test(String(s.type))).length,
    requests: ids.size, measuredRequests: acceptedCount, missingTiming, excludedTiming, rateWarnings, timingReasons, rateVersion: RATE_VERSION, counts,
    tokens:{...tokens,totalTokens,
      complete:tokens.missingInputRequests===0&&tokens.missingOutputRequests===0&&inputParts.every(value=>value!==null)&&tokens.outputTokens!==null&&totalTokens!==null},
    cache:{...cache,totalTokens:cache.inputTokens+cache.outputTokens,hitRate:cache.inputTokens>0?cache.cachedTokens/cache.inputTokens:null,latestHitRate:latestCacheHitRate,complete:cache.missingRequests===0},
    cost:{totalUsd:pricedRequests>0?roundUsd(costTotalUsd):null,pricedRequests,unpricedRequests},
    tps: streamingSeconds > 0 ? sampledTokens / streamingSeconds : null, latestTps: latest?.status === 'ok' ? latest.tps : null,
    peakTps, recentTps, lastActiveAt,
    latestRateStatus: latest?.status ?? 'missing',
    rateBasis: basisSamples.length && basisSamples.every(s => s.basis === 'response') ? 'response' : 'all-output',
    streamingSeconds, modelSeconds, toolSeconds, ttftSeconds: ttftSamples ? ttftSeconds / ttftSamples : null,
    latestShortSample: latest?.status === 'ok' && latest.duration < 1, model: latest?.model || null,
    context: contextMetrics(contextChat?.chatStartMetadata?.contextWindowMetadata, {
      usage: contextChat?.usage,
      model: contextChat?.modelDisplayName || contextChat?.responseModel || String(contextChat?.model || ''),
      sampledAt: contextChat?.chatStartMetadata?.createdAt,
    }),
    ...(postCompaction ? { postCompaction: { key: `${compactionIndex}:${compactionTime ?? ''}`, checkpointOnly } } : {}),
    contextTrend: contextTrendMetrics(steps, generators, { status: response.status }),
    complete: Number(response.numTotalGeneratorMetadata ?? generators.length) === generators.length,
  };
}

export function quotaMetrics(response, now = Date.now()) {
  const object=value=>value&&typeof value==='object'&&!Array.isArray(value);
  const text=value=>typeof value==='string'?value:'';
  const root = object(response?.response)?response.response:object(response)?response:{};
  const bucketFamily=bucket=>text(bucket?.bucketId).replace(/-(5h|weekly)$/, '');
  const cadence=bucket=>{
    // Do not reinterpret an explicitly different cadence from its name.
    if(Object.hasOwn(bucket,'window'))return ['5h','weekly'].includes(bucket.window)?bucket.window:null;
    return text(bucket.bucketId).match(/-(5h|weekly)$/)?.[1]||null;
  };
  const remainingValue=(bucket,field)=>Object.hasOwn(bucket,field)?bucket[field]
    :object(bucket.remaining)?bucket.remaining[field]:undefined;
  const fraction=value=>{
    // Proto JSON uses a number. Also accept decimal text from legacy adapters,
    // but never turn null, blanks, booleans or arrays into an exhausted quota.
    // Mid-cycle quota resets/top-ups without resetting the window can briefly
    // push remainingFraction slightly above 1.0 (or up to 2.0 on stacked grants);
    // clamp (1, 2] to 1 while still rejecting bogus percentage-scale values (>2).
    if(typeof value!=='number'&&!(typeof value==='string'&&/^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/.test(value)))return null;
    const result=Number(value);return Number.isFinite(result)&&result>=0&&result<=2?Math.min(1,result):null;
  };
  let groups=Array.isArray(root.groups)?root.groups.filter(object):[];
  if(!groups.length&&Array.isArray(root.buckets)){
    // Older summaries may return only a flat bucket list. Keep each bucket
    // family distinct so Argon's weekly allowance cannot replace Gemini's.
    const families=new Map();
    for(const [index,bucket]of root.buckets.entries()){
      if(!object(bucket))continue;
      const key=bucketFamily(bucket)||`group-${index}`;
      if(!families.has(key))families.set(key,{displayName:text(bucket.displayName)||key,buckets:[]});
      families.get(key).buckets.push(bucket);
    }
    groups=[...families.values()];
  }
  return groups.map((group, index) => ({
    id: (Array.isArray(group.buckets)?group.buckets.filter(object).map(bucketFamily).find(Boolean):null)||`group-${index}`,
    name: text(group.displayName) || `额度组 ${index + 1}`, description: text(group.description),
    windows: Object.fromEntries(['5h', 'weekly'].map(window => {
      const bucket = (Array.isArray(group.buckets)?group.buckets:[]).find(b=>object(b)&&cadence(b)===window);
      if (!bucket) return [window, { available: false, reason: '账户未返回此额度窗口' }];
      const remaining = fraction(remainingValue(bucket,'remainingFraction'));
      const date = typeof bucket.resetTime==='string'&&/^\d{4}-\d{2}-\d{2}T/.test(bucket.resetTime)?Date.parse(bucket.resetTime):NaN;
      return [window, { available: true, id: text(bucket.bucketId), remaining, amount: tokenCount(remainingValue(bucket,'remainingAmount')),
        resetAt: Number.isFinite(date) ? new Date(date).toISOString() : null,
        expired: Number.isFinite(date) && date <= now, disabled: bucket.disabled === true, description: text(bucket.description) }];
    })),
  }));
}
