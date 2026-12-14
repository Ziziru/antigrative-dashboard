import {BackgroundStatistics} from './background-statistics.mjs';
import {dirname,join} from 'node:path';
import {collectionFailure} from './collection-state.mjs';
import { createHash } from 'node:crypto';
import {setImmediate as yieldToRenderer} from 'node:timers/promises';
import { AntigravityClient, isRestrictedRpcError } from './client.mjs';
import { quotaMetrics, trajectoryMetrics } from './metrics.mjs';
import { contextMetrics, isRunningStatus } from './context.mjs';
import { hostContextUsageMetrics, tokenBaseDrilldownMetrics, combineContextComposition, contextTrendMetrics, safeContextTrend, DEFAULT_TREND_POINTS, MAX_FULL_TREND_POINTS } from './composition.mjs';
import { SessionHistory, usableMetrics, reconcileMetrics, safeMetrics } from './history.mjs';
import { TranscriptReader } from './transcript.mjs';
import {DelegatedUsage} from './delegated-usage.mjs';
import {safeTaskUsage} from './task-usage.mjs';
import {delegatedIds,normalizeConversationId} from './delegation.mjs';
import {sliceForkTrajectory} from './fork-slice.mjs';

const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const LOCAL_SCOPE = createHash('sha256').update('ag-pulse:local-unauthenticated').digest('hex');
const BACKGROUND_RECHECK_MS=5*60*1000, BACKGROUND_MANUAL_COOLDOWN_MS=10*1000, DEFAULT_IDENTITY_TTL_MS=3000;
const COMPACTION_RETRY_MS = [3000, 15000];
const settledStatus=s=>/IDLE|DONE|COMPLETED|CANCELLED|CANCELED|STOPPED|FAILED|ERROR/.test(String(s||''));
export class MetricsStore {
  constructor(client = new AntigravityClient(), { history = new SessionHistory(), onTrajectory = null, onBackgroundResult = null, background = undefined, transcripts = new TranscriptReader(), owns=()=>true, maxCachedSessions=32, identityTtlMs=DEFAULT_IDENTITY_TTL_MS } = {}) {
    this.client = client; this.history = history; this.onTrajectory=onTrajectory; this.onBackgroundResult=onBackgroundResult; this.transcripts=transcripts; this.owns=owns; this.maxCachedSessions=maxCachedSessions;
    this.identityTtlMs=Number.isFinite(identityTtlMs)&&identityTtlMs>=0?identityTtlMs:DEFAULT_IDENTITY_TTL_MS;
    this.background=background===undefined?(typeof client.streamTrajectoryPage==='function'&&history.directory?new BackgroundStatistics({directory:join(dirname(history.directory),'collection-jobs'),owns:()=>this.owned(),onComplete:(...args)=>this.acceptBackground(...args)}):null):background;
    if(this.background&&client.reader)client.reader.isBackgroundManaged=id=>this.sessions.get(id)?.backgroundOnly===true;
    this.delegated=new DelegatedUsage(client,{owns,
      onSource:async(scope,id,raw,options={})=>{if(this.owned()&&scope===this.storageScope()&&this.onTrajectory&&(!options.isCurrent||options.isCurrent()===true))await this.onTrajectory(scope,id,raw,options);},
      onUpdate:async(scope,id,taskUsage,delegatedConversations)=>{
        const entry=this.sessions.get(id);if(!this.owned()||scope!==this.storageScope()||!entry?.data)return;
        const identity=this.identity,epoch=this.epoch,current=()=>this.owned()&&identity===this.identity&&epoch===this.epoch&&this.sessions.get(id)===entry;
        entry.data={...entry.data,taskUsage,delegatedConversations};
        try{const saved=await this.history.save(scope,id,entry.data,{isCurrent:current});if(saved&&current())entry.savedAt=saved.savedAt;}
        catch{if(current())this.persistenceError='统计暂时无法保存到本地';}
      },
    });
  }
  storageScope(identity = this.identity) { return identity || LOCAL_SCOPE; }
  quota = null;
  quotaAt = 0;
  quotaPending = null;
  identity = null;
  identityAt = 0;
  identityPending = null;
  serverPid = null;
  summaries = [];
  summariesAt = 0;
  sessions = new Map();
  compositionCache = new Map();
  fullTrends = new Map();
  persistenceError = null;
  usagePersistenceError = false;
  usagePersistenceFailures = new Set();
  usagePersistenceFailureVersions = new Map();
  usagePersistenceFailureSerial = 0;
  epoch = 0;
  disposed = false;
  // Collection callbacks need a synchronous boolean. A Promise must never grant
  // ownership, and this hot predicate must not start disk I/O.
  owned(){return !this.disposed&&this.owns()===true;}
  setUsagePersistenceError(source,failed){
    if(failed){this.usagePersistenceFailures.add(source);this.usagePersistenceFailureVersions.set(source,++this.usagePersistenceFailureSerial);}else{this.usagePersistenceFailures.delete(source);this.usagePersistenceFailureVersions.delete(source);}
    this.usagePersistenceError=this.usagePersistenceFailures.size>0;
  }
  usageFailureVersion(source){return this.usagePersistenceFailureVersions.get(source)||0;}
  clearUsagePersistenceErrors(){this.usagePersistenceFailures.clear();this.usagePersistenceFailureVersions.clear();this.usagePersistenceError=false;}

  trimSessions(keepId=null){
    if(!(this.maxCachedSessions>0)||this.sessions.size<=this.maxCachedSessions)return;
    for(const [key,entry]of this.sessions){
      if(this.sessions.size<=this.maxCachedSessions)break;
      if(key===keepId||entry?.pending)continue;
      if(entry?.backgroundOnly&&!entry.backgroundReady)continue;
      if(this.background?.state?.(key)?.state==='processing')continue;
      this.sessions.delete(key);
    }
  }
  touchSession(id,entry){
    this.sessions.delete(id);
    this.sessions.set(id,entry);
    this.trimSessions(id);
  }
  rememberFullTrend(id,trend){
    if(!id)return;
    const key=id.toLowerCase();
    if(!trend||!Array.isArray(trend.points)||trend.points.length<=DEFAULT_TREND_POINTS){
      this.fullTrends.delete(key);
      return;
    }
    this.fullTrends.delete(key);
    this.fullTrends.set(key,trend);
    while(this.fullTrends.size>4){
      const oldest=this.fullTrends.keys().next().value;
      if(oldest===key)break;
      this.fullTrends.delete(oldest);
    }
  }

  async cachedSession(id) {
    if (!this.owned() || !GUID.test(id)) return null;
    id=id.toLowerCase();
    const identity = this.identity, scope = this.storageScope(identity), epoch = this.epoch;
    const entry = this.sessions.get(id);
    if (usableMetrics(entry?.data)) { this.touchSession(id,entry); return { ...entry.data, transcriptRestoredFromHistory:!!entry.data.transcriptStats, restoredFromHistory: true, savedAt: entry.savedAt || null }; }
    const saved = await this.history.load(scope,id);
    if (!this.owned() || identity !== this.identity || epoch !== this.epoch) return null;
    if (!saved) return null;
    if (!this.sessions.has(id)) this.touchSession(id,{data:saved.metrics,savedAt:saved.savedAt,updatedAt:0});
    return {...saved.metrics,transcriptRestoredFromHistory:!!saved.metrics.transcriptStats,restoredFromHistory:true,savedAt:saved.savedAt};
  }

  applyIdentity(identity) {
    this.identityAt = Date.now();
    if (identity === this.identity) return false;
    this.epoch++;
    this.background?.reset();
    this.delegated.reset();
    this.transcripts?.reset();
    this.client.resetTrajectories?.();
    this.quota = null;
    this.quotaAt = 0;
    this.sessions.clear();
    this.compositionCache.clear();
    this.fullTrends.clear();
    this.summaries = [];
    this.summariesAt = 0;
    this.clearUsagePersistenceErrors();
    this.identity = identity;
    return true;
  }

  async refreshIdentity({ force = false } = {}) {
    if (!this.owned()) throw new Error('后台已重新连接，请等待刷新');
    if (!force && this.identityAt > 0 && Date.now() - this.identityAt < this.identityTtlMs) return false;
    if (this.identityPending) return this.identityPending;
    const epoch = this.epoch;
    this.identityPending = (async () => {
      const user = await this.client.call('GetUserStatus');
      if (!this.owned() || epoch !== this.epoch) throw new Error('后台已重新连接，请等待刷新');
      // A transient empty {} GetUserStatus payload must not wipe an already
      // established signed-in identity or cancel running background workers.
      if (this.identity !== null && (!user || typeof user !== 'object' || !Object.hasOwn(user, 'userStatus'))) {
        this.identityAt = Date.now();
        return false;
      }
      const email = user?.userStatus?.email;
      const identity = email ? createHash('sha256').update(email).digest('hex') : null;
      return this.applyIdentity(identity);
    })().finally(() => { this.identityPending = null; });
    return this.identityPending;
  }

  async refreshQuota(force = false) {
    if (!this.owned()) throw new Error('后台已重新连接，请等待刷新');
    let identityAlreadyChecked = false;
    if (!force && this.quota && Date.now() - this.quotaAt < 60000) {
      if (this.quotaPending) return this.quotaPending;
      const changed = await this.refreshIdentity();
      if (!changed && this.quota) return;
      identityAlreadyChecked = true;
    }
    if (this.quotaPending) return this.quotaPending;
    if (!identityAlreadyChecked) {
      await this.refreshIdentity({ force: true });
      if (!this.owned()) throw new Error('后台已重新连接，请等待刷新');
    }
    if (this.quotaPending) return this.quotaPending;
    const epoch = this.epoch, identity = this.identity;
    this.quotaPending = (async () => {
      const response = await this.client.call('RetrieveUserQuotaSummary',force?{forceRefresh:true}:{});
      if (!this.owned() || epoch !== this.epoch || identity !== this.identity) throw new Error('后台已重新连接，请等待刷新');
      this.quota = quotaMetrics(response);
      this.quotaAt = Date.now();
    })().finally(() => { this.quotaPending = null; });
    return this.quotaPending;
  }

  async listConversations(force = false) {
    if (!this.owned()) throw new Error('后台已重新连接，请等待刷新');
    const listTtlMs = this.summaries.length && this.summaries.every(s => settledStatus(s.status)) ? 15000 : 5000;
    if (!force && Date.now() - this.summariesAt < listTtlMs) return this.summaries;
    const scope = this.identity, epoch = this.epoch;
    const response = await this.client.call('GetAllCascadeTrajectories',{excludeSubtrajectories:false});
    if (!this.owned() || scope !== this.identity || epoch !== this.epoch) throw new Error('后台已重新连接，请等待刷新');
    this.client.reader?.ingestSummaries?.(response.trajectorySummaries);
    this.summaries = Object.entries(response.trajectorySummaries || {}).map(([id, value]) => ({
      id, title: value.summary || '未命名会话', modifiedAt: value.lastModifiedTime, status: value.status,stepCount:value.stepCount,lastUserInputStepIndex:value.lastUserInputStepIndex,
    })).sort((a, b) => Date.parse(b.modifiedAt) - Date.parse(a.modifiedAt));
    this.summariesAt = Date.now();
    return this.summaries;
  }

  async acceptBackground(scope,id,result,{database,revision,isCurrent}) {
    const entry=this.sessions.get(id),epoch=this.epoch,identity=this.identity;
    const current=()=>isCurrent()&&this.owned()&&scope===this.storageScope(identity)&&identity===this.identity&&epoch===this.epoch&&this.sessions.get(id)===entry;
    if(!entry||!current())return;
    const fresh=safeMetrics(result.metrics,id);
    fresh.delegatedConversations=[...new Set([...(result.delegatedIds||[]),...(entry.data?.delegatedConversations||[])])].filter(x=>GUID.test(x)).slice(0,128);
    // A large parent snapshot does not verify its descendants. Display the
    // new root alone, never an old root/subagent aggregate as current. Keep
    // the previous verified aggregate separately for recovery, not arithmetic.
    const previousTask=safeTaskUsage(entry.data?.previousTaskUsage)||safeTaskUsage(entry.data?.taskUsage);
    if(previousTask)fresh.previousTaskUsage=previousTask;
    if(fresh.delegatedConversations.length||result.delegatedTruncated){
      const {latestHitRate:_latestHitRate,...taskCache}=fresh.cache;
      const rootCost=fresh.cost?{totalUsd:fresh.cost.totalUsd,ownUsd:fresh.cost.totalUsd,subagentUsd:fresh.cost.pricedRequests>0?0:null,pricedRequests:fresh.cost.pricedRequests,unpricedRequests:fresh.cost.unpricedRequests}:null;
      fresh.taskUsage={tokens:{...fresh.tokens,outputAvailable:fresh.tokens.outputRequests>0,complete:false},cache:{...taskCache,complete:false},...(rootCost?{cost:rootCost}:{}),ownTokens:fresh.tokens.totalTokens,subagentTokens:0,subagents:Math.max(1,fresh.delegatedConversations.length),loadedSubagents:0,state:'partial',complete:false};
    }
    if(this.onBackgroundResult){
      try{await this.onBackgroundResult(scope,id,database,{isCurrent:current});if(current()){this.setUsagePersistenceError('background:'+id,false);entry.backgroundUsageComplete=true;}}
      catch(error){if(current()){this.setUsagePersistenceError('background:'+id,true);entry.backgroundUsageComplete=false;throw error;}return;}
    }
    if(!current())return;
    this.rememberCompaction(entry,result.metrics.postCompaction,fresh.status);
    entry.data={...reconcileMetrics(entry.data,fresh,entry.savedAt||null),...(previousTask?{previousTaskUsage:previousTask}:{}),conversationId:id};entry.collection=null;entry.backgroundRevision=revision;entry.backgroundCheckedAt=Date.now();entry.backgroundCompletedAt=Date.now();entry.backgroundReady=true;entry.updatedAt=Date.now();entry.lastSuccessAt=new Date().toISOString();
    const bgFullTrend=result?.fullContextTrend?safeContextTrend(result.fullContextTrend,{maxPoints:MAX_FULL_TREND_POINTS}):null;
    if(bgFullTrend)this.rememberFullTrend(id,bgFullTrend);
    else this.fullTrends.delete(id);
    try{const saved=await this.history.save(scope,id,entry.data,{isCurrent:current});if(saved&&current())entry.savedAt=saved.savedAt;}catch{if(current())this.persistenceError='统计暂时无法保存到本地';}
  }
  startBackground(scope,id,entry,current,force=false){
    const started=this.background?.request(scope,id,this.client.server||this.client.reader?.endpoint,{summary:this.client.reader?.summaries?.[id],force,isCurrent:current});
    if(started){entry.backgroundOnly=true;entry.backgroundReady=false;}
    return started;
  }
  async session(id, force = false, { parentConversationId = null } = {}) {
    if (!GUID.test(id)) throw new Error('会话标识无效');
    if (!this.owned()) throw new Error('后台已重新连接，请等待刷新');
    id=id.toLowerCase();
    const explicitParent = normalizeConversationId(parentConversationId);
    const identity = this.identity, scope = this.storageScope(identity), epoch = this.epoch;
    let entry = this.sessions.get(id);
    if (explicitParent && explicitParent !== id && entry && entry.parentConversationId !== explicitParent) {
      entry.parentConversationId = explicitParent;
      entry.updatedAt = 0;
    }
    if (entry?.pending) return entry.pending;
    if (!force && entry?.data && Date.now() - entry.updatedAt < 1800) { this.touchSession(id,entry); return entry.data; }
    entry ||= {};
    if (explicitParent && explicitParent !== id) entry.parentConversationId = explicitParent;
    this.touchSession(id, entry);
    const current = () => this.owned() && identity === this.identity && epoch === this.epoch && this.sessions.get(id) === entry;
    entry.pending = (async () => {
      if (!entry.data) {
        const saved = await this.history.load(scope,id);
        if (!current()) throw new Error('后台已重新连接，请等待刷新');
        if (saved) { entry.data = saved.metrics; entry.savedAt = saved.savedAt; entry.lastSuccessAt=saved.savedAt; }
      }
      if(entry.backgroundOnly&&this.background){
        const state=this.background.state(id);
        if(state?.state==='processing')return entry.data||null;
        if(entry.backgroundReady){
          // Host summaries can stay unchanged while final token/timing metadata
          // arrives. Revalidate slowly, with a shorter manual cooldown, rather
          // than returning an indefinitely frozen result or scanning each poll.
          const age=Date.now()-(entry.backgroundCompletedAt||0);
          if(force&&age<BACKGROUND_MANUAL_COOLDOWN_MS)return entry.data;
          if(!force&&Date.now()-entry.backgroundCheckedAt<30000)return entry.data;
          const summary=await this.client.reader.summary(id,null,force,12000);if(!current())throw Error('后台已重新连接，请等待刷新');
          entry.backgroundCheckedAt=Date.now();const revision=JSON.stringify([summary.stepCount??null,summary.lastModifiedTime??null,summary.status??null,summary.lastUserInputStepIndex??null]);
          if(revision===entry.backgroundRevision&&age<(force?BACKGROUND_MANUAL_COOLDOWN_MS:BACKGROUND_RECHECK_MS))return entry.data;
        }
        this.startBackground(scope,id,entry,current,force);return entry.data||null;
      }
      const isSettled=Boolean(entry.data?.status&&settledStatus(entry.data.status)&&(!entry.data.taskUsage||entry.data.taskUsage.state==='ready'));
      const raw = await this.client.trajectory(id,{force,isCurrent:current,summaryTtlMs:isSettled?12000:1800});
      if (!current()) throw new Error('后台已重新连接，请等待刷新');
      // A reader cache hit is stronger than matching counts/timestamps: a new
      // trajectory can correct usage or timing without adding any steps.
      const started=performance.now();
      const cacheable=this.client.reader?.isCached?.(id,raw)===true;
      const hit=cacheable&&!force&&entry.derived?.source.deref()===raw?entry.derived:null;
      const observation=cacheable?(hit?.observation??{}):null;
      const stepLinks=hit?.stepLinks??delegatedIds(id,raw);
      const links=[...new Set([...stepLinks,...delegatedIds(id,null,this.client.reader?.summaries)])];
      if(this.onTrajectory){
        try{
          const result=await this.onTrajectory(scope,id,raw,{isCurrent:current,guardKey:entry,observation,links});
          if(current()&&result?.deferred!==true)this.setUsagePersistenceError('foreground:'+id,false);
        }catch{if(current())this.setUsagePersistenceError('foreground:'+id,true);}
      }
      // Give other windows a turn between expensive passes on a new long
      // trajectory. Ordinary cache hits need no extra turn or timer.
      if(!hit&&performance.now()-started>16)await yieldToRenderer();
      if (!current()) throw new Error('后台已重新连接，请等待刷新');
      entry.collection=null;entry.lastSuccessAt=new Date().toISOString();
      const summaryMeta = this.client.reader?.summaries?.[id]?.trajectoryMetadata;
      const summaryParent = normalizeConversationId(summaryMeta?.parentConversationId);
      const savedParent = normalizeConversationId(entry.data?.parentConversationId);
      const resolvedParent = [entry.parentConversationId, savedParent, summaryParent].find(p => p && p !== id) || null;
      let effectiveRaw = raw, forkScoped = false;
      if (resolvedParent && typeof this.client.trajectory === 'function') {
        entry.parentConversationId = resolvedParent;
        const parentRaw = await this.client.trajectory(resolvedParent, { force: false, isCurrent: current, summaryTtlMs: 30000 }).catch(() => null);
        if (!current()) throw new Error('后台已重新连接，请等待刷新');
        if (parentRaw) {
          const sliced = sliceForkTrajectory(raw, parentRaw);
          if (sliced.forked) {
            effectiveRaw = sliced.raw;
            forkScoped = true;
          }
        }
      }
      const statsStart=performance.now();
      const canReuseHit = Boolean(hit && !forkScoped && !entry.derived?.forkScoped);
      const metrics=canReuseHit?hit.metrics:trajectoryMetrics(effectiveRaw);
      if(!canReuseHit&&performance.now()-statsStart>16){
        await yieldToRenderer();
        if(!current())throw new Error('后台已重新连接，请等待刷新');
      }
      const {postCompaction,...fresh}=metrics;
      if (forkScoped) {
        fresh.forkScoped = true;
        fresh.parentConversationId = resolvedParent;
      }
      this.rememberCompaction(entry,postCompaction,fresh.status);
      if(!canReuseHit){
        // A strong reference here would defeat the trajectory reader's LRU.
        entry.derived=cacheable&&!forkScoped?{source:new WeakRef(raw),metrics,stepLinks,observation,forkScoped:false}:null;
        if(fresh.contextTrend&&fresh.contextTrend.totalRequests>fresh.contextTrend.points.length){
          const fullTrend=contextTrendMetrics(effectiveRaw?.trajectory?.steps,effectiveRaw?.trajectory?.generatorMetadata,{maxPoints:MAX_FULL_TREND_POINTS,status:effectiveRaw?.status});
          this.rememberFullTrend(id,fullTrend);
        }else this.fullTrends.delete(id);
      }
      // Child summaries, task totals and transcript progress can advance
      // while the parent is unchanged. Never put them in the derived cache.
      const upgradingToForkScoped = forkScoped && entry.data?.forkScoped !== true;
      if (upgradingToForkScoped) this.delegated.evict?.(id);
      const ownDelegated = forkScoped ? delegatedIds(id, effectiveRaw, this.client.reader?.summaries || {}) : links;
      fresh.delegatedConversations=[...new Set([...ownDelegated,...(upgradingToForkScoped ? [] : (entry.data?.delegatedConversations||[]))])].slice(0,128);
      fresh.taskUsage=this.delegated.request(scope,id,effectiveRaw,{saved:upgradingToForkScoped ? null : entry.data?.taskUsage,knownIds:fresh.delegatedConversations,links:ownDelegated,force,isCurrent:current});
      // Optional background I/O cannot delay or fail the core metrics request.
      try { if(this.transcripts)fresh.transcriptStats=this.transcripts.request(scope,id,raw); } catch {}
      entry.data = {...reconcileMetrics(entry.data,fresh,entry.savedAt || null),conversationId:id}; entry.updatedAt = Date.now();
      try { const saved = await this.history.save(scope,id,entry.data,{isCurrent:current}); if (saved&&current()) entry.savedAt = saved.savedAt; if (current()) this.persistenceError = null; }
      catch { if(current())this.persistenceError = '统计暂时无法保存到本地'; }
      if (!current()) throw new Error('后台已重新连接，请等待刷新');
      return entry.data;
    })().catch(async error => {
      if(current()){
        entry.collection=collectionFailure(error);
        if(entry.collection&&entry.collection.kind!=='field')this.startBackground(scope,id,entry,current,force);
      }
      if (current() && usableMetrics(entry.data)) { entry.updatedAt = Date.now(); entry.data = {...entry.data,transcriptRestoredFromHistory:!!entry.data.transcriptStats,restoredFromHistory:true,savedAt:entry.savedAt || null}; return entry.data; }
      if (current() && isRestrictedRpcError(error) && typeof this.transcripts?.readMetrics === 'function') {
        try {
          const fallback = await this.transcripts.readMetrics(id);
          if (current() && usableMetrics(fallback)) {
            entry.updatedAt = Date.now();
            return { ...fallback, conversationId: id };
          }
        } catch {}
      }
      throw error;
    }).finally(() => { entry.pending = null; });
    return entry.pending;
  }

  rememberCompaction(entry, event, status) {
    // A running poll hides any previous estimate without starting the same
    // compaction budget over if the run produces no newer model request.
    if (isRunningStatus(status)) return;
    if (!event) entry.compaction = null;
    else if (entry.compaction?.key !== event.key || entry.compaction.checkpointOnly !== event.checkpointOnly) {
      const prior = entry.compaction?.sample;
      entry.compaction = { ...event, attempts: 0, nextAt: 0, prior };
    }
  }

  async refreshCompactedContext(id, entry, speed) {
    const probe = entry?.compaction;
    if (!probe || !speed?.context || isRunningStatus(entry.data?.status) || !this.client.streamContextWindowUsage) return null;
    if (probe.sample) return probe.sample;
    if (probe.pending) return probe.pending;
    if (probe.attempts > COMPACTION_RETRY_MS.length || Date.now() < probe.nextAt) return null;
    probe.attempts++;
    const current = () => this.owned() && this.sessions.get(id) === entry && entry.compaction === probe && !isRunningStatus(entry.data?.status);
    probe.pending = (async () => {
      const raw = await this.client.streamContextWindowUsage(id, { timeoutMs: 4000 });
      if (!current()) return null;
      const sample = raw?.update?.contextWindowUsage ?? raw?.contextWindowUsage;
      const previous = entry.data?.context;
      if (!sample || !previous) return null;
      const context = contextMetrics({ estimatedTokensUsed: sample.estimatedTokensUsed,
        maxContextTokens: sample.maxContextTokens ?? previous.maxTokens }, { model: previous.model, sampledAt: new Date().toISOString() });
      // The first stream frame may still describe the previous window. Compare
      // it with the pre-compaction host estimate (same units) when available.
      const before = previous.hostEstimatedTokens > 0 ? previous.hostEstimatedTokens : previous.usedTokens;
      // Consecutive compactions may share the same last ordinary request.
      const prior = probe.prior;
      const ceiling = prior && prior.requestAt === previous.sampledAt
        ? Math.min(before, prior.context.usedTokens) : before;
      // A plain checkpoint is only a hint. Require a >10% drop against both
      // the host estimate and the displayed usage, not merely estimate jitter.
      const limit = probe.checkpointOnly ? Math.min(ceiling, previous.usedTokens) * 0.9 : ceiling;
      if (context?.usedTokens > 0 && context.usedTokens < limit) {
        probe.sample = { context, raw: sample.tokenGroups?.length ? raw : null, requestAt: previous.sampledAt };
        probe.prior = null;
      }
      return probe.sample || null;
    })().catch(() => null).finally(() => {
      probe.nextAt = Date.now() + (COMPACTION_RETRY_MS[probe.attempts - 1] ?? 0);
      probe.pending = null;
    });
    return probe.pending;
  }

  async contextComposition(id, { force = false, steps = null, requests = null, sampledUsage = null } = {}) {
    if (!this.owned() || !GUID.test(id)) return null;
    id = id.toLowerCase();
    const revisionKey = `${steps ?? ''}:${requests ?? ''}`;
    let entry = this.compositionCache.get(id);
    if (entry?.pending) return entry.pending;
    if (!force && entry?.value && entry.key === revisionKey) {
      const ttl = entry.value.available ? 15000 : 30000;
      if (Date.now() - entry.fetchedAt < ttl) return entry.value;
    }
    entry ||= { key: revisionKey, value: null, fetchedAt: 0, pending: null };
    this.compositionCache.delete(id);
    this.compositionCache.set(id, entry);
    while (this.compositionCache.size > 8) {
      const oldest = this.compositionCache.keys().next().value;
      if (oldest === id) break;
      this.compositionCache.delete(oldest);
    }
    const epoch = this.epoch, identity = this.identity;
    const current = () => this.owned() && epoch === this.epoch && identity === this.identity && this.compositionCache.get(id) === entry;
    entry.pending = (async () => {
      const [rawUsage, rawBase] = await Promise.all([
        sampledUsage ?? (typeof this.client.streamContextWindowUsage === 'function'
          ? this.client.streamContextWindowUsage(id).catch(() => null)
          : Promise.resolve(null)),
        typeof this.client.getTokenBase === 'function'
          ? this.client.getTokenBase().catch(() => null)
          : Promise.resolve(null),
      ]);
      if (!current()) return null;
      const hostUsage = hostContextUsageMetrics(rawUsage);
      const drilldowns = tokenBaseDrilldownMetrics(rawBase);
      const value = { ...combineContextComposition({ hostUsage, drilldowns }), conversationId: id };
      entry.key = revisionKey;
      entry.value = value;
      entry.fetchedAt = Date.now();
      return value;
    })().finally(() => { entry.pending = null; });
    return entry.pending;
  }

  async snapshot({ conversationId, parentConversationId = null, force = false, quotaRefresh = false, selectLatest = true, includeComposition = false } = {}) {
    let connection = 'live', error = null, speed = null, sessionError = null, collection = null, contextComposition = null, fullContextTrend = null;
    try {
      if (!this.owned()) throw new Error('后台已重新连接，请等待刷新');
      const server = await this.client.discover();
      if (!this.owned()) throw new Error('后台已重新连接，请等待刷新');
      if (server.pid !== this.serverPid) {
        this.epoch++; this.background?.reset();this.delegated.reset();this.transcripts?.reset(); this.quota = null; this.quotaAt = 0; this.sessions.clear(); this.compositionCache.clear(); this.fullTrends.clear(); this.identity = null; this.identityAt = 0; this.summaries = []; this.summariesAt = 0; this.serverPid = server.pid;this.clearUsagePersistenceErrors();
      }
      try { await this.refreshQuota(force || quotaRefresh); }
      catch (e) { connection = this.quota ? 'stale' : 'offline'; error = e.message; }
      let summaries = this.summaries;
      // The inline composer already supplies its exact ID. Enumerating every
      // conversation first adds unrelated RPC latency to a route transition.
      // An unresolved inline composer must not read an unrelated recent chat.
      // Standalone panels retain their default automatic conversation selection.
      if (!conversationId && selectLatest !== false) {
        try { summaries = await this.listConversations(force); }
        catch (e) { connection = this.quota ? 'stale' : 'offline'; error ||= e.message; }
      }
      const selected = conversationId || (selectLatest !== false ? summaries[0]?.id : null);
      if (selected) {
        try { speed = await this.session(selected, force, { parentConversationId }); }
        catch (e) { sessionError = e.message; }
        const entry=this.sessions.get(selected.toLowerCase());
        if(entry?.collection||this.background?.state(selected.toLowerCase()))collection={...entry?.collection,...this.background?.state(selected.toLowerCase()),freshness:usableMetrics(speed)?'saved':'unavailable',lastSuccessAt:entry.lastSuccessAt||null};
        if (GUID.test(selected)) {
          const key = selected.toLowerCase(), probe = entry?.compaction;
          const compacted = probe ? await this.refreshCompactedContext(key, entry, speed) : null;
          const current = probe && this.sessions.get(key) === entry && entry.compaction === probe && !isRunningStatus(entry.data?.status);
          if (current) {
            const prior = probe.prior;
            const reading = compacted || (prior?.requestAt && prior.requestAt === speed?.context?.sampledAt ? prior : null);
            if (reading) speed = { ...speed, context: reading.context };
          } else if (probe && this.sessions.get(key) === entry) {
            speed = entry.data;
          }
          if (includeComposition === true) {
            const trendPromise = (async () => {
              let cachedFull = this.fullTrends.get(key) || null;
              const baseTotal = speed?.contextTrend?.totalRequests || 0;
              const basePoints = speed?.contextTrend?.points?.length || 0;
              if ((!cachedFull || cachedFull.totalRequests < baseTotal) && baseTotal > basePoints && !entry?.backgroundOnly && typeof this.client.trajectory === 'function') {
                const raw = await this.client.trajectory(selected, { force: false, summaryTtlMs: 12000 }).catch(() => null);
                if (raw && this.owned()) {
                  const computed = contextTrendMetrics(raw?.trajectory?.steps, raw?.trajectory?.generatorMetadata, { maxPoints: MAX_FULL_TREND_POINTS, status: raw?.status });
                  if (computed) {
                    this.rememberFullTrend(key, computed);
                    cachedFull = computed;
                  }
                }
              }
              return cachedFull && cachedFull.points.length > basePoints ? cachedFull : null;
            })();
            const [compResult, trendResult] = await Promise.all([
              this.contextComposition(selected, {
                force,
                steps: speed?.steps ?? null,
                requests: speed?.requests ?? null,
                sampledUsage: current ? compacted?.raw : null,
              }).catch(() => null),
              trendPromise.catch(() => null),
            ]);
            contextComposition = compResult;
            fullContextTrend = trendResult;
          } else {
            contextComposition = this.compositionCache.get(selected.toLowerCase())?.value || null;
          }
        }
      }
    } catch (e) {
      connection = this.quota ? 'stale' : 'offline'; error = e.message;
      if (conversationId) speed = await this.cachedSession(conversationId);
    }
    if(!collection&&conversationId){
      const entry=this.sessions.get(conversationId.toLowerCase());
      if(entry?.collection||this.background?.state(conversationId.toLowerCase()))collection={...entry?.collection,...this.background?.state(conversationId.toLowerCase()),freshness:usableMetrics(speed)?'saved':'unavailable',lastSuccessAt:entry.lastSuccessAt||null};
    }
    if (!contextComposition && conversationId && GUID.test(conversationId)) {
      contextComposition = this.compositionCache.get(conversationId.toLowerCase())?.value || null;
    }
    return {
      connection, error, sessionError, collection, serverTime: new Date().toISOString(),
      quotaUpdatedAt: this.quotaAt ? new Date(this.quotaAt).toISOString() : null,
      groups: this.quota || [], speed, contextComposition,
      ...(fullContextTrend ? { fullContextTrend } : {}),
      conversations: this.summaries,
      persistenceError: this.persistenceError,
      source: 'Antigravity local API',
    };
  }
  dispose(){this.disposed=true;this.background?.dispose();this.delegated.dispose();this.transcripts?.reset();this.sessions.clear();this.compositionCache.clear();this.fullTrends.clear();this.epoch++;}
}
