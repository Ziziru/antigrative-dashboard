// Shared, serializable translations and quota presentation for both renderers.
module.exports = function createDashboardI18n(initialLanguage) {
  const dictionary={
    en:{
      collectionBackgroundFailed:'Background collection could not finish. It will retry later.',collectionProcessing:'Completing statistics',collectionProcessingReason:'Processing in the background. You can keep working.',collectionProgress:'Processing details',collectionProgressCounts:'Processed {steps} steps · {requests} request records',collectionQueued:'Queued',collectionSteps:'Reading steps',collectionGenerators:'Reading request records',collectionReducing:'Calculating statistics',collectionPublishing:'Saving verified statistics',
      collectionLimited:'Statistics limited',collectionSaved:'Last complete statistics',collectionSavedAt:'Last complete statistics · {time}',collectionReason:'This conversation exceeds the collection limit.',collectionDetails:'View reason',collectionDocs:'About collection limits',collectionProjected:'Serialized statistics',collectionRetained:'Retained-field estimate',collectionField:'Statistics field length',collectionObserved:'Observed at least {observed} / limit {limit}',collectionCharacters:'{n} characters',collectionUnavailable:'Statistics unavailable',collectionNoPartial:'The incomplete read was discarded.',
      tokenPartial:'Known tokens only (≥): {input} requests lack input usage; {output} lack output usage. Output is counted independently of cache availability.',
      tokenLegacy:'Saved token usage is a lower bound (≥); request-level coverage cannot be verified.',unknownCoverage:'unknown',
      cacheZeroInput:'Reported total input is 0; the cache hit rate has no denominator.',
      savedCache:'Cache ratio uses saved statistics ({time}).',savedSpeed:'Speed uses saved statistics ({time}).',
      panelSpeed:'Speed',panelCache:'Cache',panelContext:'Context',panelDetails:'Metric details',panelUsed:'used',panelSharedQuota:'Quota',argonWeek:'Argon weekly quota',
      newConversationStats:'New conversation: send a message or open an existing conversation to view its statistics. Account quota is shown separately below.',
      subagentStats:'Current subagent statistics',accountQuota:'Account quota, shared across agents.',
      taskOwn:'Current agent',taskSubagents:'Subagents ({n})',taskLoading:'Summing subagents…',taskPartial:'Some subagents unavailable',taskCurrentOnly:'Current agent only; subagent statistics unavailable.',
      transcriptTitle:'Recorded text estimate',transcriptUser:'User text',transcriptAssistant:'Replies + thinking',transcriptTool:'Tool output',transcriptSystem:'System text',transcriptMarkers:'Compaction markers',transcriptImages:'Image-generation steps',transcriptPartial:'partial',transcriptLoading:'Loading…',transcriptUnavailable:'Unavailable',transcriptSaved:'saved',transcriptBasis:'Estimated logged text, not active context or billed usage. Hidden prompts, media and tool-call arguments are excluded.',
      contextHostLimit:'Active window (host)',contextProviderCapacity:'Provider capacity reference',contextCompressionLimit:'Compaction threshold',contextLimitUnknown:'Unknown',contextReferenceBasis:'Provider specification; not this session\'s available capacity.',
      contextCompactions:'Compactions',contextCompactionCount:'{n}×',contextCompactionsTitle:'Context compactions recorded in this conversation: {n}',
      context:'Context window',contextShort:'Ctx',contextUsed:'{used}% used',contextTokens:'{used} / {max} toks',contextUnknown:'Context capacity unavailable',contextUnavailable:'Context statistics are unavailable for this request.',contextBasis:'API-reported prompt tokens from the latest completed request; falls back to the host estimate while a request is in flight.',contextActualLabel:'API reported',contextEstimateLabel:'Host estimate',contextHostEstShort:'Host est. {est}',contextModel:'Sampled model',contextLimit:'Window capacity',contextUsage:'Used tokens',contextSaved:'Showing saved context statistics ({time}).',contextExceeded:'The reported prompt tokens exceed the host window capacity.',
      inspectContext:'Inspect',contextInspectorTitle:'Context composition',contextInspectorAria:'Context composition details',catMessages:'Messages',catSystemTools:'System tools',catSystemPrompt:'System prompt',catMcpTools:'MCP tools',catSkills:'Skills',catRules:'Rules',catSubagents:'Subagents',catPlugins:'Plugins',catOther:'Other',catFree:'Free space',kpiSystemTools:'System & tools',kpiMessages:'Messages',kpiPeak:'Peak used',contextTrendTitle:'Occupancy trend',contextTrendEmpty:'Waiting for request samples',contextTrendPoint:'#{index} · {used} ({pct})',contextTrendPointWithCache:'#{index} · {used} ({pct}) · Cache {cache}',contextTrendTurnTag:'Turn {turn} · ',contextTrendReqCount:'{n} reqs',contextTrendReqTurns:'{n} reqs · {turns} turns',contextTrendHoverHint:'Hover chart for per-request occupancy and cache details',contextTrendLegendContext:'Context',contextTrendLegendCache:'Cache hit',contextTrendLegendTurn:'User turn',contextTrendLegendCompact:'Compaction',contextTrendRecentMeta:'Last {win} / {total}',contextTrendRangeMeta:'#{from}–{to} / {total}',contextTrendViewAll:'All',contextTrendResetDefault:'Last 64',contextTrendReset:'Reset',contextCompactionsTitleShort:'Compactions',compactionStepLabel:'After #{index}',hostCompositionUnavailable:'Host did not return system/tool breakdown',loadingComposition:'Loading breakdown…',noConversationContext:'No active conversation selected',close:'Close',back:'Back',
      customizeBar:'Customize status bar',barVisibility:'Visible status chips',barChipSpeed:'Speed',barChipCache:'Cache',barPlacement:'Status bar placement',barPlacementInline:'Inline',barPlacementFooter:'Footer',barPrefsSaveFailed:'Status bar preference could not be saved. Try again.',
      savedStats:'Showing saved conversation statistics ({time}).',saveFailed:'Statistics could not be saved locally.',
      strip:'Antigrative Dashboard statistics',session:'Session statistics',cache:'Cache hit',cacheTitle:'Token usage',five:'Five-hour quota',fiveShort:'5h',week:'Weekly quota',weekShort:'Wk',sessionCost:'Est. API cost (session)',sessionCostTip:'Est. API cost (list prices): {total}',sessionCostSubagents:'Est. API cost (list prices): {total} (current {own} · subagents {sub})',sessionCostPartial:'{n} unpriced requests excluded',sessionCostUnavailable:'No priced model usage in this session',
      modelTime:'Model time',toolTime:'Tool time',ttft:'Average TTFT',ttftShort:'TTFT',latestSpeed:'Latest speed',sessionAvg:'Session avg',peakSpeed:'Peak',basisShortResponse:'Response',basisShortAll:'Output',sessionTps:'Session TPS',latest:'Last request',tokens:'Response / thinking',remaining:'remaining',
      resetIn:'Resets in',resetTime:'Reset time (local)',group:'Quota group',selectGroup:'Select quota group',refresh:'Refresh quota',refreshStats:'Refresh statistics',refreshing:'Refreshing…',
      speedStyle:'Speed card style',styleMinimal:'Minimal',styleCat:'Pixel cat',styleSaveFailed:'Style could not be saved. Try again.',stripMode:'Inline bar display',stripFull:'Full bar',stripMinimal:'Minimal bar',stripCollapse:'Collapse to minimal bar',stripExpand:'Expand full bar',stripModeSaveFailed:'Display mode could not be saved. Try again.',outlookOk:'Comfortable',outlookTight:'Tight',outlookExhaust:'Runs out early',paceIdle:'Unused',forecastLeft:'~{pct} left at reset',forecastDepletes:'Runs out in ~{eta}, {early} before reset',forecastWarming:'Used {pct} · warming up',forecastBasis:'{remaining} quota left · {time} of the window left · linear projection from this window\'s average usage',
      waiting:'Waiting for refresh',connecting:'Connecting to Antigravity…',waitingApp:'Waiting for Antigravity',waitingModel:'Waiting for a model request',waitingRequest:'No requests yet',
      hover:'Hover over the strip for details',autoConnect:'Open the app to connect automatically',loadingQuota:'Loading quota…',unavailableQuota:'Quota unavailable',
      live:'Connected to Antigrative Dashboard',stale:'Showing last available quota',offline:'Antigrative Dashboard is offline',
      responseBasis:'Calculation: response tokens ÷ streaming time; session TPS is time-weighted.',allBasis:'Calculation: output tokens ÷ streaming time; response and thinking are not separated.',
      missingTime:'{n} requests lack timing and are excluded from TPS.',shortSample:'Last request is under 1s; its rate may vary substantially.',running:'Generating; showing completed requests.',
      timingUnreliable:'Timing uncertain',ratePending:'Awaiting recalculation',excludedTime:'{n} requests with uncertain timing are excluded from TPS.',rateWarning:'Another {n} short or unusually fast samples remain included in TPS; their rates may fluctuate.',rateWarningOnly:'{n} short or unusually fast samples remain included in TPS; their rates may fluctuate.',rateReasons:'Reason: {reasons}.',rateReasonCount:'{reason}: {n} requests',rateUsageRetained:'Token and cache usage is still retained in full.',legacyRate:'Saved TPS uses the old calculation. Reopen this conversation while connected to recalculate.',
      reasonToken:'Token scope mismatch',reasonDuplicate:'Conflicting request records',reasonRetry:'Retry/token timing scope uncertain',reasonTool:'Short tool-only timing window',reasonOutlier:'Short sample far above same-model baseline',reasonNonfinite:'Invalid calculated rate',
      sample:'{rounds} turns · {steps} steps · {requests} samples',sampleCount:'{n} samples',rounds:'{rounds} turns {steps} steps ·',
      noQuota:'This account did not return this quota window.',disabledQuota:'This quota window is disabled.',noFraction:'The account did not return a remaining fraction.',
      sharedQuota:'Models in this group share quota.',quotaSource:'Balances and reset times come from the account API.',updated:'Updated {time}',health:'Quota updated {time} · actual request metrics',firstUpdate:'Waiting for the first update',
      cacheRate:'Cache hit',cacheAvgPill:'Avg {rate}',cacheLatestPill:'Latest {rate}',cacheRateAvgTip:'Session average: {avg} · Latest request: {latest} (click to switch to latest)',cacheRateLatestTip:'Latest request: {latest} · Session average: {avg} (click to switch to average)',cacheRateTip:'Latest request cache hit: {latest} · Session average: {avg}',
      cacheTaskRateAvgTip:'Task weighted average: {avg} · Main conversation latest request: {latest} (click to switch to latest)',cacheTaskRateLatestTip:'Main conversation latest request: {latest} · Task weighted average: {avg} (click to switch to average)',cacheTaskRateTip:'Main conversation latest request: {latest} · Task weighted average: {avg}',
      cacheRead:'Cache read',cacheInput:'Total input',cacheMiss:'Uncached input',cacheWrite:'Cache write',cacheOutput:'Output',
      cacheBasis:'Cached input ÷ total input, weighted across requests. Cache writes are not hits.',cacheMissing:'{n} requests have unavailable cache statistics.',cacheUnavailable:'Cache statistics are unavailable for this conversation.',
      cacheCoverage:'{measured} of {total} requests',language:'Language',switchLanguage:'Switch to Chinese',languageSaveFailed:'Language preference could not be saved. Please retry.',checkUpdate:'Check for updates',reconnecting:'Waiting to reconnect',panelUnavailable:'The statistics panel cannot connect right now.',invalidData:'Incompatible statistics data',
      usageToday:'Today',usageMonth:'This month',usageOpen:'View token usage',
      panelSpeedTrend:'Recent request speed',panelSpeedTrendMeta:'Last {n} requests',panelSpeedTrendWaiting:'Waiting for more requests…',panelSpeedAvgTag:'Avg {rate}',panelUsage14d:'Last 14 days',panelUsage14dHint:'Click to open full usage dashboard',panelUsageNew:'New',
      usageScopeLocal:'All local',usageScopeAccount:'Current account',quotaWindowUsage:'Window tokens',quotaWindowFullRef:'~{full} full',quotaWindowBasis:'Recorded local tokens for this account in this quota window; estimated full capacity is a proportional reference only (weighting varies by model and cache).',
      panelInlineReconnecting:'Inline widget is reconnecting automatically; statistics remain available in this panel.',
      panelRemoteHub:'Remote SSH/WSL hub: inline bar unavailable; full statistics remain available here.',
      panelDebugPortReady:'Host started without remote debugging (launch shortcut configured); fully quit and reopen Antigravity for the inline bar. Statistics remain available here.',
      panelDebugPortManual:'Antigravity 2.33+ requires --remote-debugging-port=0 --remote-debugging-address=127.0.0.1 (or python3 manage.py launch) for the inline bar; statistics remain available here.',
    },
    'zh-CN':{
      collectionBackgroundFailed:'后台暂时无法完成，稍后会自动重试。',collectionProcessing:'正在补全统计',collectionProcessingReason:'后台处理中，可继续使用。',collectionProgress:'查看进度',collectionProgressCounts:'已处理 {steps} 个步骤 · {requests} 条请求记录',collectionQueued:'等待处理',collectionSteps:'读取步骤',collectionGenerators:'读取请求记录',collectionReducing:'计算统计',collectionPublishing:'保存已校验统计',
      collectionLimited:'统计受限',collectionSaved:'上次完整统计',collectionSavedAt:'上次完整统计 · {time}',collectionReason:'此会话统计量超过采集限制。',collectionDetails:'查看原因',collectionDocs:'了解采集限制',collectionProjected:'序列化统计大小',collectionRetained:'解析保留量估算',collectionField:'统计字段长度',collectionObserved:'已观测至少 {observed} / 上限 {limit}',collectionCharacters:'{n} 字符',collectionUnavailable:'统计暂不可用',collectionNoPartial:'本次未完成的读取未计入统计。',
      tokenPartial:'仅统计已知 Token（≥）：{input} 次请求缺少输入用量，{output} 次缺少输出用量。输出独立于缓存统计。',
      tokenLegacy:'已保存 Token 用量为下界（≥）；无法确认逐请求统计覆盖情况。',unknownCoverage:'未知',
      cacheZeroInput:'报告的总输入为 0，缓存命中率无可计算的分母。',
      savedCache:'缓存率使用已保存统计（{time}）。',savedSpeed:'速度使用已保存统计（{time}）。',
      panelSpeed:'速度',panelCache:'缓存',panelContext:'上下文',panelDetails:'统计详情',panelUsed:'已用',panelSharedQuota:'额度',argonWeek:'Argon 周额度',
      newConversationStats:'当前为新对话：发送消息或打开已有对话后显示该会话统计。账号额度在下方单独展示。',
      subagentStats:'当前子代理统计',accountQuota:'账号共享额度，所有代理共用。',
      taskOwn:'当前代理',taskSubagents:'子代理（{n}）',taskLoading:'正在汇总子代理…',taskPartial:'部分子代理暂不可读取',taskCurrentOnly:'仅当前代理；子代理统计暂不可用',
      transcriptTitle:'已记录文本估算',transcriptUser:'用户文本',transcriptAssistant:'回复与思考',transcriptTool:'工具输出',transcriptSystem:'系统文本',transcriptMarkers:'压缩标记记录',transcriptImages:'图像生成步骤',transcriptPartial:'不完整',transcriptLoading:'读取中…',transcriptUnavailable:'不可用',transcriptSaved:'已保存',transcriptBasis:'日志文本估算，非当前上下文或计费用量。不含隐藏提示、媒体和工具调用参数。',
      contextHostLimit:'当前窗口容量（宿主）',contextProviderCapacity:'供应商容量参考',contextCompressionLimit:'压缩触发阈值',contextLimitUnknown:'未知',contextReferenceBasis:'供应商规格参考，不代表当前会话可用容量。',
      contextCompactions:'已压缩',contextCompactionCount:'{n} 次',contextCompactionsTitle:'当前会话已记录的上下文压缩次数：{n} 次',
      context:'上下文窗口',contextShort:'上下文',contextUsed:'{used}% 已用',contextTokens:'{used} / {max} toks',contextUnknown:'上下文容量不可用',contextUnavailable:'此请求暂无可用上下文统计。',contextBasis:'优先采用最近一次已完成请求的 API 实报 Prompt Token；请求进行中尚未返回用量时回退为宿主预估值。',contextActualLabel:'API 实报',contextEstimateLabel:'宿主预估',contextHostEstShort:'宿主预估 {est}',contextModel:'采样模型',contextLimit:'窗口容量',contextUsage:'已用 Token',contextSaved:'显示已保存的上下文统计（{time}）。',contextExceeded:'实报 Prompt Token 超过宿主返回的窗口容量。',
      inspectContext:'查看构成',contextInspectorTitle:'上下文构成',contextInspectorAria:'上下文构成详情',catMessages:'对话消息',catSystemTools:'系统工具',catSystemPrompt:'系统提示词',catMcpTools:'MCP 工具',catSkills:'Skills',catRules:'规则与记忆',catSubagents:'子代理',catPlugins:'插件',catOther:'其他',catFree:'剩余空间',kpiSystemTools:'系统与工具',kpiMessages:'对话消息',kpiPeak:'峰值占用',contextTrendTitle:'占用趋势',contextTrendEmpty:'等待请求采样',contextTrendPoint:'第 {index} 次 · {used}（{pct}）',contextTrendPointWithCache:'第 {index} 次 · {used}（{pct}）· 缓存 {cache}',contextTrendTurnTag:'第 {turn} 轮 · ',contextTrendReqCount:'{n} 次请求',contextTrendReqTurns:'{n} 次请求 · {turns} 轮',contextTrendHoverHint:'悬停图表查看单次占用与缓存明细',contextTrendLegendContext:'上下文占用',contextTrendLegendCache:'缓存命中',contextTrendLegendTurn:'提问节点',contextTrendLegendCompact:'压缩',contextTrendRecentMeta:'最近 {win} / {total} 次',contextTrendRangeMeta:'第 {from}–{to} / {total} 次',contextTrendViewAll:'全览',contextTrendResetDefault:'最近 64',contextTrendReset:'重置',contextCompactionsTitleShort:'压缩记录',compactionStepLabel:'第 {index} 次后',hostCompositionUnavailable:'宿主未返回系统与工具构成',loadingComposition:'正在读取构成…',noConversationContext:'当前未选择活跃对话',close:'关闭',back:'返回',
      customizeBar:'自定义底栏',barVisibility:'显示项',barChipSpeed:'速度',barChipCache:'缓存',barPlacement:'底栏位置',barPlacementInline:'行内',barPlacementFooter:'底行',barPrefsSaveFailed:'底栏设置暂时无法保存，请重试。',
      savedStats:'显示已保存的会话统计（{time}）。',saveFailed:'统计暂时无法保存到本地。',
      strip:'Antigrative Dashboard 会话与额度状态条',session:'会话统计',cache:'缓存命中',cacheTitle:'Token 用量',five:'5h 额度',fiveShort:'5h',week:'周额度',weekShort:'周',sessionCost:'估算 API 费用（当前会话）',sessionCostTip:'按官网 API 标价估算：{total}',sessionCostSubagents:'按官网 API 标价估算：{total}（当前 {own} · 子代理 {sub}）',sessionCostPartial:'不含 {n} 次暂无标价的请求',sessionCostUnavailable:'当前会话暂无可换算标价的模型用量',
      modelTime:'模型调用用时',toolTime:'工具调用用时',ttft:'首 token 平均（TTFT）',ttftShort:'首字耗时',latestSpeed:'最新速度',sessionAvg:'会话平均',peakSpeed:'峰值',basisShortResponse:'正文输出',basisShortAll:'总输出',sessionTps:'会话输出速率（TPS）',latest:'最近一次请求',tokens:'正文 / 思考输出',remaining:'剩余',
      resetIn:'重置倒计时',resetTime:'重置时间（本地时间）',group:'额度组',selectGroup:'选择额度组',refresh:'刷新额度',refreshStats:'刷新统计',refreshing:'正在刷新…',
      speedStyle:'速度卡样式',styleMinimal:'简约',styleCat:'像素猫',styleSaveFailed:'样式设置暂时无法保存，请重试。',stripMode:'状态条显示模式',stripFull:'完整状态条',stripMinimal:'极简状态条',stripCollapse:'收起为极简状态条',stripExpand:'展开完整状态条',stripModeSaveFailed:'显示模式暂时无法保存，请重试。',outlookOk:'额度充裕',outlookTight:'额度偏紧',outlookExhaust:'重置前耗尽',paceIdle:'暂未消耗',forecastLeft:'预计重置时剩 ~{pct}',forecastDepletes:'约 {eta} 后耗尽，比重置早 {early}',forecastWarming:'已耗 {pct} · 采样预热中',forecastBasis:'剩余额度 {remaining} · 剩余时间 {time} · 按本窗口平均消耗线性推算',
      waiting:'等待刷新',connecting:'连接 Antigravity…',waitingApp:'等待 Antigravity',waitingModel:'等待模型生成',waitingRequest:'尚无请求',hover:'悬停状态条，查看详细统计',autoConnect:'打开应用后自动连接',loadingQuota:'读取额度…',unavailableQuota:'额度暂不可用',
      live:'已连接 Antigrative Dashboard',stale:'显示上次成功读取的额度',offline:'Antigrative Dashboard 暂未连接',
      responseBasis:'统计方式：正文 Token ÷ 流式时长；会话 TPS 按总时长加权。',allBasis:'统计方式：输出 Token ÷ 流式时长；此模型未拆分正文与思考。',
      missingTime:'{n} 次请求缺少时长，未计入 TPS。',shortSample:'最近请求不足 1 秒，单次速率波动较大。',running:'生成中，显示已完成请求统计。',
      timingUnreliable:'计时异常',ratePending:'等待重算',excludedTime:'已排除 {n} 次异常计时，不计入 TPS。',rateWarning:'另有 {n} 次短时或高速度采样可能波动，仍计入 TPS。',rateWarningOnly:'{n} 次短时或高速度采样可能波动，仍计入 TPS。',rateReasons:'原因：{reasons}。',rateReasonCount:'{reason}：{n} 次',rateUsageRetained:'Token 和缓存用量仍完整保留。',legacyRate:'已保存的 TPS 使用旧算法；连接后打开此对话即可重新计算。',
      reasonToken:'Token 统计范围不一致',reasonDuplicate:'同一请求的记录冲突',reasonRetry:'重试的 Token 与计时范围不明确',reasonTool:'工具输出的计时窗口过短',reasonOutlier:'短时速率显著高于同模型基线',reasonNonfinite:'计算速率无效',
      sample:'{rounds}轮 {steps}步 · {requests} 次采样',sampleCount:'{n} 次采样',rounds:'{rounds}轮 {steps}步 ·',
      noQuota:'账户未返回此额度窗口。',disabledQuota:'此额度窗口已停用。',noFraction:'账户未返回剩余比例。',sharedQuota:'同组模型共享额度。',quotaSource:'余额与重置时间来自账户接口。',updated:'{time} 更新',health:'额度更新于 {time} · 真实请求统计',firstUpdate:'等待首次更新',
      cacheRate:'缓存命中',cacheAvgPill:'均 {rate}',cacheLatestPill:'最新 {rate}',cacheRateAvgTip:'会话加权平均：{avg} · 最新请求：{latest}（点击切换为最新）',cacheRateLatestTip:'最新请求：{latest} · 会话加权平均：{avg}（点击切换为平均）',cacheRateTip:'最新请求缓存命中率：{latest} · 会话加权平均：{avg}',
      cacheTaskRateAvgTip:'任务加权平均：{avg} · 主会话最新请求：{latest}（点击切换为最新）',cacheTaskRateLatestTip:'主会话最新请求：{latest} · 任务加权平均：{avg}（点击切换为平均）',cacheTaskRateTip:'主会话最新请求：{latest} · 任务加权平均：{avg}',
      cacheRead:'缓存读取',cacheInput:'总输入',cacheMiss:'未缓存输入',cacheWrite:'缓存写入',cacheOutput:'输出',cacheBasis:'缓存读取 token ÷ 总输入 token，按请求 token 总量加权；缓存写入不算命中。',cacheMissing:'{n} 次请求缺少缓存统计。',cacheUnavailable:'此会话暂无可用缓存统计。',cacheCoverage:'{measured} / {total} 次请求',
      language:'语言',switchLanguage:'Switch to English',languageSaveFailed:'语言设置暂时无法保存，请重试。',checkUpdate:'检查更新',reconnecting:'等待控件重新连接',panelUnavailable:'统计面板暂时无法连接',invalidData:'统计数据格式不兼容',
      usageToday:'今日用量',usageMonth:'本月用量',usageOpen:'查看用量统计',
      panelSpeedTrend:'最近请求速度',panelSpeedTrendMeta:'最近 {n} 次请求',panelSpeedTrendWaiting:'等待更多请求…',panelSpeedAvgTag:'均值 {rate}',panelUsage14d:'近 14 天用量',panelUsage14dHint:'点击查看完整用量统计',panelUsageNew:'新增',
      usageScopeLocal:'本机全部',usageScopeAccount:'当前账号',quotaWindowUsage:'周期用量',quotaWindowFullRef:'约 {full} 满额',quotaWindowBasis:'当前账号该额度周期内本机实测流经 Token；估算满额仅作同比例参考（不同模型与缓存折算权重不同）。',
      panelInlineReconnecting:'内嵌栏正在自动重连；此面板仍可查看统计。',
      panelRemoteHub:'远程 SSH/WSL 环境：内嵌栏不可用，此面板仍可正常查看完整统计。',
      panelDebugPortReady:'宿主未开启调试端口（已自动配置启动入口）；请完全退出并从快捷方式重开 Antigravity 以恢复内嵌栏，当前可在此面板查看统计。',
      panelDebugPortManual:'Antigravity 2.33+ 需带 --remote-debugging-port=0 --remote-debugging-address=127.0.0.1（或运行 python3 manage.py launch）启动以显示内嵌栏；此面板仍可查看统计。',
    },
    'zh-TW':{
      collectionBackgroundFailed:'背景暫時無法完成，稍後會自動重試。',collectionProcessing:'正在補全統計',collectionProcessingReason:'背景處理中，可繼續使用。',collectionProgress:'查看進度',collectionProgressCounts:'已處理 {steps} 個步驟 · {requests} 筆請求記錄',collectionQueued:'等待處理',collectionSteps:'讀取步驟',collectionGenerators:'讀取請求記錄',collectionReducing:'計算統計',collectionPublishing:'儲存已驗證統計',
      collectionLimited:'統計受限',collectionSaved:'上次完整統計',collectionSavedAt:'上次完整統計 · {time}',collectionReason:'此對話統計量超過採集限制。',collectionDetails:'查看原因',collectionDocs:'瞭解採集限制',collectionProjected:'序列化統計大小',collectionRetained:'解析保留量估算',collectionField:'統計欄位長度',collectionObserved:'已觀測至少 {observed} / 上限 {limit}',collectionCharacters:'{n} 字元',collectionUnavailable:'統計暫時無法取得',collectionNoPartial:'本次未完成的讀取未計入統計。',
      tokenPartial:'僅統計已記錄的 Token（≥）：{input} 次請求缺少輸入用量，{output} 次缺少輸出用量。輸出計算獨立於快取統計。',
      tokenLegacy:'已儲存的 Token 用量為下限（≥）；無法確認個別請求的統計涵蓋情況。',unknownCoverage:'未知',
      cacheZeroInput:'回報的總輸入為 0，快取命中率無有效的分母可供計算。',
      savedCache:'快取率使用已儲存的統計資料（{time}）。',savedSpeed:'生成速率使用已儲存的統計資料（{time}）。',
      panelSpeed:'速率',panelCache:'快取',panelContext:'上下文',panelDetails:'統計詳細資料',panelUsed:'已用',panelSharedQuota:'配額',argonWeek:'Argon 每週配額',
      newConversationStats:'目前為新對話：傳送訊息或開啟既有對話後將顯示統計資料。帳號配額於下方單獨顯示。',
      subagentStats:'目前子代理 (Subagent) 統計',accountQuota:'帳號共用配額，供所有代理共用。',
      taskOwn:'目前代理',taskSubagents:'子代理（{n}）',taskLoading:'正在彙總子代理…',taskPartial:'部分子代理暫時無法讀取',taskCurrentOnly:'僅目前代理；子代理統計暫時無法取得',
      transcriptTitle:'已記錄文字預估',transcriptUser:'使用者文字',transcriptAssistant:'回覆與思考過程',transcriptTool:'工具輸出',transcriptSystem:'系統文字',transcriptMarkers:'壓縮標記記錄',transcriptImages:'圖片生成步驟',transcriptPartial:'部分記錄',transcriptLoading:'載入中…',transcriptUnavailable:'無法提供',transcriptSaved:'已儲存',transcriptBasis:'依記錄文字推算之預估值，非作用中上下文或計費用量。不含隱藏提示詞、媒體檔案與工具呼叫引數。',
      contextHostLimit:'目前視窗容量（宿主環境）',contextProviderCapacity:'供應商規格容量參考',contextCompressionLimit:'觸發壓縮門檻',contextLimitUnknown:'未知',contextReferenceBasis:'模型供應商規格參考值，不代表目前對話的可用容量。',
      contextCompactions:'已壓縮',contextCompactionCount:'{n} 次',contextCompactionsTitle:'目前對話已記錄的上下文壓縮次數：{n} 次',
      context:'上下文視窗',contextShort:'上下文',contextUsed:'{used}% 已使用',contextTokens:'{used} / {max} toks',contextUnknown:'目前無法取得上下文容量',contextUnavailable:'此請求目前無法取得上下文統計資料。',contextBasis:'優先採用最近一次已完成請求的 API 實報 Prompt Token；請求進行中尚未回傳用量時回退為宿主預估值。',contextActualLabel:'API 實報',contextEstimateLabel:'宿主預估',contextHostEstShort:'宿主預估 {est}',contextModel:'取樣模型',contextLimit:'視窗容量',contextUsage:'已用 Token',contextSaved:'顯示已儲存的上下文統計資料（{time}）。',contextExceeded:'實報 Prompt Token 已超過宿主回傳的視窗容量。',
      inspectContext:'檢視構成',contextInspectorTitle:'上下文構成',contextInspectorAria:'上下文構成詳細資料',catMessages:'對話訊息',catSystemTools:'系統工具',catSystemPrompt:'系統提示詞',catMcpTools:'MCP 工具',catSkills:'Skills',catRules:'規則與記憶',catSubagents:'子代理',catPlugins:'外掛',catOther:'其他',catFree:'剩餘空間',kpiSystemTools:'系統與工具',kpiMessages:'對話訊息',kpiPeak:'峰值占用',contextTrendTitle:'占用趨勢',contextTrendEmpty:'等待請求取樣',contextTrendPoint:'第 {index} 次 · {used}（{pct}）',contextTrendPointWithCache:'第 {index} 次 · {used}（{pct}）· 快取 {cache}',contextTrendTurnTag:'第 {turn} 輪 · ',contextTrendReqCount:'{n} 次請求',contextTrendReqTurns:'{n} 次請求 · {turns} 輪',contextTrendHoverHint:'游標移至圖表檢視單次占用與快取明細',contextTrendLegendContext:'上下文占用',contextTrendLegendCache:'快取命中',contextTrendLegendTurn:'提問節點',contextTrendLegendCompact:'壓縮',contextTrendRecentMeta:'最近 {win} / {total} 次',contextTrendRangeMeta:'第 {from}–{to} / {total} 次',contextTrendViewAll:'全覽',contextTrendResetDefault:'最近 64',contextTrendReset:'重設',contextCompactionsTitleShort:'壓縮記錄',compactionStepLabel:'第 {index} 次後',hostCompositionUnavailable:'宿主未回傳系統與工具構成',loadingComposition:'正在讀取構成…',noConversationContext:'目前未選取活躍對話',close:'關閉',back:'返回',
      customizeBar:'自訂狀態列',barVisibility:'顯示項目',barChipSpeed:'速率',barChipCache:'快取',barPlacement:'狀態列位置',barPlacementInline:'行內',barPlacementFooter:'底行',barPrefsSaveFailed:'狀態列設定暫時無法儲存，請重試。',
      savedStats:'顯示已儲存的對話統計資料（{time}）。',saveFailed:'統計資料暫時無法儲存至本機。',
      strip:'Antigrative Dashboard 對話與配額狀態列',session:'工作階段統計',cache:'快取命中',cacheTitle:'Token 用量',five:'5 小時配額',fiveShort:'5h',week:'每週配額',weekShort:'週',sessionCost:'預估 API 費用（目前對話）',sessionCostTip:'按官網 API 標價預估：{total}',sessionCostSubagents:'按官網 API 標價預估：{total}（目前 {own} · 子代理 {sub}）',sessionCostPartial:'不含 {n} 次暫無標價的請求',sessionCostUnavailable:'目前對話暫無可換算標價的模型用量',
      modelTime:'模型呼叫耗時',toolTime:'工具呼叫耗時',ttft:'首字回應平均時間 (TTFT)',ttftShort:'首字耗時',latestSpeed:'最新速率',sessionAvg:'階段平均',peakSpeed:'峰值',basisShortResponse:'回覆輸出',basisShortAll:'總輸出',sessionTps:'連線階段輸出速率 (TPS)',latest:'最近一次請求',tokens:'回覆內文 / 思考輸出',remaining:'剩餘',
      resetIn:'重設倒數',resetTime:'重設時間（當地時間）',group:'配額群組',selectGroup:'選取配額群組',refresh:'重新整理配額',refreshStats:'重新整理統計',refreshing:'正在重新整理…',
      speedStyle:'速度卡樣式',styleMinimal:'簡約',styleCat:'像素貓',styleSaveFailed:'樣式設定暫時無法儲存，請重試。',stripMode:'狀態列顯示模式',stripFull:'完整狀態列',stripMinimal:'極簡狀態列',stripCollapse:'收合為極簡狀態列',stripExpand:'展開完整狀態列',stripModeSaveFailed:'顯示模式暫時無法儲存，請重試。',outlookOk:'配額充裕',outlookTight:'配額偏緊',outlookExhaust:'重設前耗盡',paceIdle:'暫未消耗',forecastLeft:'預計重設時剩 ~{pct}',forecastDepletes:'約 {eta} 後耗盡，比重設早 {early}',forecastWarming:'已耗 {pct} · 取樣預熱中',forecastBasis:'剩餘配額 {remaining} · 剩餘時間 {time} · 依本週期平均消耗線性推算',
      waiting:'等待重新整理',connecting:'連線至 Antigravity…',waitingApp:'等待 Antigravity',waitingModel:'等待模型生成',waitingRequest:'尚無請求',hover:'將游標移至狀態列可檢視詳細統計',autoConnect:'開啟應用程式後將自動連線',loadingQuota:'讀取配額中…',unavailableQuota:'配額暫時無法取得',
      live:'已連線至 Antigrative Dashboard',stale:'顯示前次成功讀取的配額',offline:'Antigrative Dashboard 尚未連線',
      responseBasis:'統計方式：回覆 Token ÷ 串流耗時；連線階段 TPS 依總時長加權計算。',allBasis:'統計方式：輸出 Token ÷ 串流耗時；此模型未區分回覆與思考過程。',
      missingTime:'{n} 次請求缺少耗時記錄，未計入 TPS。',shortSample:'最近一次請求耗時未滿 1 秒，單次速率波動可能較大。',running:'生成中，目前顯示已完成請求之統計。',
      timingUnreliable:'計時異常',ratePending:'等待重新計算',excludedTime:'已排除 {n} 次計時異常的請求，不計入 TPS。',rateWarning:'另有 {n} 次短時間或極高速取樣可能存在波動，仍已計入 TPS。',rateWarningOnly:'{n} 次短時間或極高速取樣可能存在波動，仍已計入 TPS。',rateReasons:'原因：{reasons}。',rateReasonCount:'{reason}：{n} 次',rateUsageRetained:'Token 與快取用量仍完整保留。',legacyRate:'已儲存的 TPS 使用舊版演算法；連線後重新開啟此對話即可重新計算。',
      reasonToken:'Token 統計範圍不一致',reasonDuplicate:'同一請求存在衝突記錄',reasonRetry:'重試的 Token 與計時範圍不明確',reasonTool:'純工具輸出的計時區間過短',reasonOutlier:'短時間速率顯著高於同模型基準線',reasonNonfinite:'計算速率無效',
      sample:'{rounds} 輪 {steps} 步 · {requests} 次取樣',sampleCount:'{n} 次取樣',rounds:'{rounds} 輪 {steps} 步 ·',
      noQuota:'此帳號未回傳該配額區間。',disabledQuota:'此配額區間已停用。',noFraction:'帳號未回傳剩餘比例。',sharedQuota:'同群組之模型共用配額。',quotaSource:'餘額與重設時間來自帳號 API。',updated:'{time} 更新',health:'配額更新於 {time} · 真實請求指標',firstUpdate:'等待初次更新',
      cacheRate:'快取命中率',cacheAvgPill:'均 {rate}',cacheLatestPill:'最新 {rate}',cacheRateAvgTip:'階段加權平均：{avg} · 最新請求：{latest}（點擊切換為最新）',cacheRateLatestTip:'最新請求：{latest} · 階段加權平均：{avg}（點擊切換為平均）',cacheRateTip:'最新請求快取命中率：{latest} · 階段加權平均：{avg}',
      cacheTaskRateAvgTip:'任務加權平均：{avg} · 主對話最新請求：{latest}（點擊切換為最新）',cacheTaskRateLatestTip:'主對話最新請求：{latest} · 任務加權平均：{avg}（點擊切換為平均）',cacheTaskRateTip:'主對話最新請求：{latest} · 任務加權平均：{avg}',
      cacheRead:'快取讀取',cacheInput:'總輸入',cacheMiss:'未快取輸入',cacheWrite:'快取寫入',cacheOutput:'輸出',cacheBasis:'快取讀取 Token ÷ 總輸入 Token，依各請求之 Token 總量加權計算；快取寫入不列入命中。',cacheMissing:'{n} 次請求缺少快取統計資料。',cacheUnavailable:'此對話目前無法取得快取統計資料。',cacheCoverage:'{measured} / {total} 次請求',
      language:'語言',switchLanguage:'Switch to English',languageSaveFailed:'語言設定暫時無法儲存，請再試一次。',checkUpdate:'檢查更新',reconnecting:'等待控制項重新連線',panelUnavailable:'統計面板暫時無法連線',invalidData:'統計資料格式不相容',
      usageToday:'今日用量',usageMonth:'本月用量',usageOpen:'檢視用量統計',
      panelSpeedTrend:'最近請求速率',panelSpeedTrendMeta:'最近 {n} 次請求',panelSpeedTrendWaiting:'等待更多請求…',panelSpeedAvgTag:'均值 {rate}',panelUsage14d:'近 14 天用量',panelUsage14dHint:'點擊檢視完整用量統計',panelUsageNew:'新增',
      usageScopeLocal:'本機全部',usageScopeAccount:'目前帳號',quotaWindowUsage:'週期用量',quotaWindowFullRef:'約 {full} 滿額',quotaWindowBasis:'目前帳號此配額週期內本機實測流經 Token；預估滿額僅作等比例參考（不同模型與快取換算權重不同）。',
      panelInlineReconnecting:'內嵌狀態列正在自動重新連線；此面板仍可檢視統計資料。',
      panelRemoteHub:'遠端 SSH/WSL 環境：內嵌狀態列不可用，此面板仍可檢視完整統計資料。',
      panelDebugPortReady:'宿主未開啟偵錯連接埠（已自動設定啟動捷徑）；請完全退出並由捷徑重開 Antigravity 以恢復內嵌狀態列，目前可在此面板檢視統計資料。',
      panelDebugPortManual:'Antigravity 2.33+ 需帶 --remote-debugging-port=0 --remote-debugging-address=127.0.0.1（或執行 python3 manage.py launch）啟動以顯示內嵌狀態列；此面板仍可檢視統計資料。',
    },
  };
  let language=initialLanguage==='zh-CN'||initialLanguage==='zh-TW'?initialLanguage:'en';
  let lastZh=initialLanguage==='zh-TW'?'zh-TW':'zh-CN';
  const t=(key,args={})=>(dictionary[language]?.[key]||dictionary.en[key]||key).replace(/\{(\w+)\}/g,(_,name)=>String(args[name]??''));
  function countdown(at,now=Date.now()){
    const end=Date.parse(at);if(!Number.isFinite(end))return '—';if(end<=now)return t('waiting');
    const left=Math.ceil((end-now)/1000);
    if(left<60)return '<1m';
    const days=Math.floor(left/86400),hours=Math.floor(left%86400/3600),mins=Math.floor(left%3600/60);
    if(days>0)return `${days}d ${hours}h ${mins}m`;
    if(hours>0)return `${hours}h ${mins}m`;
    return `${mins}m`;
  }
  function elapsed(value){
    if(typeof value!=='number'||!Number.isFinite(value))return '—';if(value<60)return `${value.toFixed(2)}${language==='en'?'s':' 秒'}`;
    const whole=Math.round(value),h=Math.floor(whole/3600),m=Math.floor(whole%3600/60),s=whole%60;
    if(language==='en')return `${h?`${h}h `:''}${m}m ${s}s`;
    if(language==='zh-TW')return `${h?`${h} 小時 `:''}${m} 分 ${s} 秒`;
    return `${h?`${h}小时`:''}${m}分${s}秒`;
  }
  function resetDate(value){
    const localZone=(()=>{try{return Intl.DateTimeFormat().resolvedOptions().timeZone||'UTC';}catch{return 'UTC';}})();
    const date=new Date(value);return Number.isFinite(date.getTime())?new Intl.DateTimeFormat(language==='en'?'en-GB':(language==='zh-TW'?'zh-TW':'zh-CN'),{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false,timeZone:localZone}).format(date):'—';
  }
  function errorMessage(value){
    if(!value)return '';
    const text=String(value);
    const key=Object.keys(dictionary.en).find(k=>dictionary.en[k]===text||dictionary['zh-CN'][k]===text||dictionary['zh-TW'][k]===text);
    if(key)return t(key);
    const known={
      '请先打开 Antigravity':{tw:'請先開啟 Antigravity',en:'Open Antigravity to connect.'},
      '当前采集适配器支持 Windows':{tw:'目前收集配接器僅支援 Windows',en:'This collector requires Windows.'},
      '检测到多个 Antigravity 实例，请保留一个':{tw:'偵測到多個 Antigravity 執行個體，請保留一個',en:'Multiple Antigravity instances detected. Keep one open.'},
      '未找到 Antigravity 桌面后台':{tw:'找不到 Antigravity 桌面背景程式',en:'Antigravity desktop backend was not found.'},
      '读取 Antigravity 进程信息超时':{tw:'讀取 Antigravity 處理程序資訊逾時',en:'Timed out reading Antigravity process information.'},
      '无法读取 Antigravity 进程信息':{tw:'無法讀取 Antigravity 處理程序資訊',en:'Unable to read Antigravity process information.'},
      '当前版本未提供可用的本地检测凭据':{tw:'目前版本未提供可用的本機檢測憑證',en:'Local metrics credentials are unavailable in this version.'},
      '等待 Antigravity 本地接口启动':{tw:'等待 Antigravity 本機 API 啟動',en:'Waiting for the local Antigravity API.'},
      '未找到 Antigravity 语言服务日志，请检查日志路径':{tw:'找不到 Antigravity 語言伺服器記錄，請檢查記錄路徑',en:'Antigravity language-server log was not found. Check the log path.'},
      '后台已重新连接，请等待刷新':{tw:'背景程式已重新連線，請等待重新整理',en:'Backend reconnected; waiting for refresh.'},
      '会话暂时没有可用统计':{tw:'此對話暫無可用統計資料',en:'No statistics are available for this conversation yet.'},
      '完整会话统计分页暂不可用':{tw:'完整對話統計分頁暫時無法取得',en:'Complete conversation statistics are temporarily unavailable.'},
      '会话统计数据超过内存预算':{tw:'對話統計資料超出記憶體預算',en:'Conversation statistics exceed the memory budget.'},
      '会话统计数据超过采集上限':{tw:'對話統計資料超出收集上限',en:'Retained conversation statistics exceed the collection budget.'},
      '会话统计字段超过采集上限':{tw:'對話統計欄位超出收集上限',en:'A statistics field exceeds the collection budget.'},
      '会话统计分页读取超时':{tw:'對話統計分頁讀取逾時',en:'Conversation statistics pagination timed out.'},
      '会话统计分页数量无效':{tw:'對話統計分頁數量無效',en:'Invalid conversation statistics page count.'},
      '会话统计分页格式无效':{tw:'對話統計分頁格式無效',en:'Invalid conversation statistics page format.'},
      '会话仍在更新，请等待下一次刷新':{tw:'對話仍在更新中，請等待下一次重新整理',en:'The conversation is updating; waiting for the next refresh.'},
      '接口响应超过采集上限':{tw:'API 回應超出收集上限',en:'The API response exceeds the collection budget.'},
      'Antigravity 接口返回了无法解析的数据':{tw:'Antigravity API 回傳了無法解析的資料',en:'Antigravity returned an invalid response.'},
      'Antigravity 本地接口超时':{tw:'Antigravity 本機 API 連線逾時',en:'The local Antigravity API timed out.'},
      '会话标识无效':{tw:'對話識別碼無效',en:'Invalid conversation identifier.'},
      '等待 Antigrative Dashboard 后台启动':{tw:'等待 Antigrative Dashboard 背景程式啟動',en:'Waiting for the dashboard background process.'},
      '等待 Antigrative Dashboard 重新连接':{tw:'等待 Antigrative Dashboard 重新連線',en:'Waiting for the dashboard to reconnect.'},
      '等待 AG Pulse 后台启动':{tw:'等待 AG Pulse 背景程式啟動',en:'Waiting for the dashboard background process.'},
      '等待 AG Pulse 重新连接':{tw:'等待 AG Pulse 重新連線',en:'Waiting for the dashboard to reconnect.'},
    };
    const ideKnown={
      'Timed out reading Antigravity IDE processes':{zh:'读取 Antigravity IDE 进程信息超时',tw:'讀取 Antigravity IDE 處理程序資訊逾時',en:'Timed out reading Antigravity IDE processes.'},
      'Unable to read Antigravity IDE processes':{zh:'无法读取 Antigravity IDE 进程信息',tw:'無法讀取 Antigravity IDE 處理程序資訊',en:'Unable to read Antigravity IDE processes.'},
      'Waiting for Antigravity IDE processes':{zh:'等待 Antigravity IDE 进程启动',tw:'等待 Antigravity IDE 處理程序啟動',en:'Waiting for Antigravity IDE processes.'},
      'Waiting for the IDE main language server':{zh:'等待 Antigravity IDE 语言服务启动',tw:'等待 Antigravity IDE 語言伺服器啟動',en:'Waiting for the IDE main language server.'},
      'Waiting for the IDE local API port':{zh:'等待 Antigravity IDE 本地接口启动',tw:'等待 Antigravity IDE 本機 API 啟動',en:'Waiting for the IDE local API port.'},
      'IDE local API credential unavailable':{zh:'当前 IDE 版本未提供可用的本地检测凭据',tw:'目前 IDE 版本未提供可用的本機檢測憑證',en:'IDE local API credential unavailable.'},
      'IDE renderer port does not belong to Antigravity IDE':{zh:'当前调试端口不属于 Antigravity IDE',tw:'目前偵錯連接埠不屬於 Antigravity IDE',en:'IDE renderer port does not belong to Antigravity IDE.'},
      'Multiple Antigravity IDE instances own the renderer port':{zh:'检测到多个 Antigravity IDE 实例共用同一端口',tw:'偵測到多個 Antigravity IDE 執行個體共用同一連接埠',en:'Multiple Antigravity IDE instances own the renderer port.'},
    };
    if(known[text])return language==='zh-CN'?text:language==='zh-TW'?known[text].tw:known[text].en;
    if(ideKnown[text])return language==='zh-CN'?ideKnown[text].zh:language==='zh-TW'?ideKnown[text].tw:ideKnown[text].en;
    const match=text.match(/^Antigravity 接口 (\w+) 返回 (\d+)$/);
    if(match){
      if(match[2]==='403')return language==='zh-CN'?`Antigravity 当前版本限制访问 ${match[1]} 接口（HTTP 403）`:language==='zh-TW'?`Antigravity 目前版本限制存取 ${match[1]} API（HTTP 403）`:`Antigravity restricted access to ${match[1]} (HTTP 403).`;
      return language==='zh-CN'?text:language==='zh-TW'?`Antigravity API ${match[1]} 回傳 HTTP ${match[2]}`:`Antigravity ${match[1]} returned HTTP ${match[2]}.`;
    }
    return language==='en'?'Statistics are temporarily unavailable.':t('panelUnavailable');
  }
  function connectPreferences({read,write,cache=()=>{},changed=()=>{}}) {
    let epoch=0,writes=0,revision=-1,disposed=false,error=false,queue=Promise.resolve();
    const valid=value=>value==='en'||value==='zh-CN'||value==='zh-TW';
    const notify=()=>{if(!disposed)changed();};
    const remember=()=>{try{cache(language);}catch{}};
    const check=value=>{if(!value||value.error||!Object.hasOwn(value,'language')||value.language!==null&&!valid(value.language))throw new Error('Invalid preference response');return value;};
    function sync(value) {
      if(disposed||writes)return;
      try {
        check(value);const next=Number.isSafeInteger(value.revision)?value.revision:0;
        if(next<revision)return;
        if(error&&epoch>0&&value.language!==language)return; // retain an unsaved choice and its warning
        if(value.language===null&&epoch===0&&valid(initialLanguage)){void choose(initialLanguage);return;}
        revision=next;error=false;
        if(valid(value.language)&&language!==value.language){language=value.language;if(value.language!=='en')lastZh=value.language;remember();}
        notify();
      } catch {error=true;notify();}
    }
    function choose(value) {
      if(disposed||!valid(value))return Promise.resolve();
      const choice=++epoch;language=value;if(value!=='en')lastZh=value;writes++;error=false;remember();notify();
      const pending=queue.then(async()=>{
        try {
          const saved=check(await write({language:value}));
          if(saved.language!==value)throw new Error('Preference acknowledgement differs');
          revision=Math.max(revision,Number.isSafeInteger(saved.revision)?saved.revision:0);
          if(choice===epoch)error=false;
        } catch {if(choice===epoch)error=true;}
        finally {writes--;notify();}
      });
      queue=pending;return pending;
    }
    const ready=(async()=>{
      const started=epoch;
      try {
        const saved=check(await read());
        if(disposed||epoch!==started)return;
        if(saved.language===null&&valid(initialLanguage))await choose(initialLanguage); // migrate an existing browser choice once
        else sync(saved);
      }catch{if(!disposed&&epoch===started){error=true;notify();}}
    })();
    return {ready,sync,choose,toggle:()=>choose(language==='en'?(lastZh||'zh-TW'):'en'),get error(){return error;},get pending(){return writes>0;},dispose(){disposed=true;}};
  }
  function connectChoicePreference({key,allowed,fallback,write,initial=null,cache=()=>{},changed=()=>{}}){
    const normalize=value=>allowed.includes(value)?value:fallback;
    let current=normalize(initial),epoch=0,writes=0,revision=-1,error=false,disposed=false,queue=Promise.resolve();
    const notify=()=>{if(!disposed)changed(current);};
    const remember=()=>{try{cache(current);}catch{}};
    function sync(value){
      if(disposed||writes||!value||typeof value!=='object'||value.error)return;
      const next=Number.isSafeInteger(value.revision)?value.revision:0;
      if(next<revision)return;
      const incoming=normalize(value[key]);
      if(error&&epoch>0&&incoming!==current)return; // retain an unsaved choice and its warning
      revision=next;
      const dirty=incoming!==current||error;error=false;
      if(incoming!==current){current=incoming;remember();}
      if(dirty)notify();
    }
    function choose(value){
      if(disposed||!allowed.includes(value))return Promise.resolve();
      const choice=++epoch;current=value;writes++;error=false;remember();notify();
      const pending=queue.then(async()=>{
        try{
          const saved=await write({[key]:value});
          if(!saved||saved.error||saved[key]!==value)throw new Error('Preference acknowledgement differs');
          revision=Math.max(revision,Number.isSafeInteger(saved.revision)?saved.revision:0);
          if(choice===epoch)error=false;
        }catch{if(choice===epoch)error=true;}
        finally{writes--;notify();}
      });
      queue=pending;return pending;
    }
    return {normalize,sync,choose,get value(){return current;},get error(){return error;},dispose(){disposed=true;}};
  }
  const SPEED_STYLES=['minimal','cat'];
  const USAGE_SCOPES=['local','account'];
  const STRIP_MODES=['full','minimal'];
  const HIDEABLE_BAR_CHIPS=['speed','cache'];
  const BAR_PLACEMENTS=['inline','footer'];
  const CACHE_RATE_MODES=['avg','latest'];
  function normalizeSpeedStyle(value){return SPEED_STYLES.includes(value)?value:'minimal';}
  function normalizeUsageScope(value){return USAGE_SCOPES.includes(value)?value:'account';}
  function normalizeStripMode(value){return STRIP_MODES.includes(value)?value:'full';}
  function normalizeBarHidden(value,legacyStripMode=null){
    if(typeof value==='string'){try{value=JSON.parse(value);}catch{value=null;}}
    if(Array.isArray(value))return HIDEABLE_BAR_CHIPS.filter(k=>value.includes(k));
    if(legacyStripMode==='minimal')return [...HIDEABLE_BAR_CHIPS];
    return [];
  }
  function normalizeBarPlacement(value){return BAR_PLACEMENTS.includes(value)?value:'inline';}
  function normalizeCacheRateMode(value){return CACHE_RATE_MODES.includes(value)?value:'avg';}
  function connectSpeedStyle(options){
    const ctrl=connectChoicePreference({key:'speedStyle',allowed:SPEED_STYLES,fallback:'minimal',...options});
    return {sync:ctrl.sync,choose:ctrl.choose,get style(){return ctrl.value;},get error(){return ctrl.error;},dispose:ctrl.dispose};
  }
  function connectUsageScope(options){
    const ctrl=connectChoicePreference({key:'usageScope',allowed:USAGE_SCOPES,fallback:'account',...options});
    return {sync:ctrl.sync,choose:ctrl.choose,get scope(){return ctrl.value;},get error(){return ctrl.error;},dispose:ctrl.dispose};
  }
  function connectStripMode(options){
    const ctrl=connectChoicePreference({key:'stripMode',allowed:STRIP_MODES,fallback:'full',...options});
    return {sync:ctrl.sync,choose:ctrl.choose,get mode(){return ctrl.value;},get error(){return ctrl.error;},dispose:ctrl.dispose};
  }
  function connectBarHidden({write,initial=null,legacyStripMode=null,cache=()=>{},changed=()=>{}}){
    let current=normalizeBarHidden(initial,legacyStripMode),epoch=0,writes=0,revision=-1,error=false,disposed=false,queue=Promise.resolve();
    const same=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i]);
    const notify=()=>{if(!disposed)changed([...current]);};
    const remember=()=>{try{cache(JSON.stringify(current));}catch{}};
    function sync(value){
      if(disposed||writes||!value||typeof value!=='object'||value.error)return;
      const next=Number.isSafeInteger(value.revision)?value.revision:0;
      if(next<revision)return;
      const incoming=Object.hasOwn(value,'barHidden')
        ? normalizeBarHidden(value.barHidden)
        : Object.hasOwn(value,'stripMode')
          ? normalizeBarHidden(null,value.stripMode)
          : [];
      if(error&&epoch>0&&!same(incoming,current))return;
      revision=next;
      const dirty=!same(incoming,current)||error;error=false;
      if(!same(incoming,current)){current=incoming;remember();}
      if(dirty)notify();
    }
    function set(nextList){
      if(disposed)return Promise.resolve();
      const value=normalizeBarHidden(Array.isArray(nextList)?nextList:[]);
      const choice=++epoch;current=value;writes++;error=false;remember();notify();
      const pending=queue.then(async()=>{
        try{
          const saved=await write({barHidden:value});
          if(!saved||saved.error||!Array.isArray(saved.barHidden)||!same(normalizeBarHidden(saved.barHidden),value))throw new Error('Preference acknowledgement differs');
          revision=Math.max(revision,Number.isSafeInteger(saved.revision)?saved.revision:0);
          if(choice===epoch)error=false;
        }catch{if(choice===epoch)error=true;}
        finally{writes--;notify();}
      });
      queue=pending;return pending;
    }
    function toggle(chip){
      if(!HIDEABLE_BAR_CHIPS.includes(chip))return Promise.resolve();
      const next=current.includes(chip)?current.filter(k=>k!==chip):[...current,chip];
      return set(next);
    }
    return {sync,set,toggle,isHidden:chip=>current.includes(chip),get hidden(){return [...current];},get error(){return error;},dispose(){disposed=true;}};
  }
  function connectBarPlacement(options){
    const ctrl=connectChoicePreference({key:'barPlacement',allowed:BAR_PLACEMENTS,fallback:'inline',...options});
    return {sync:ctrl.sync,choose:ctrl.choose,get placement(){return ctrl.value;},get error(){return ctrl.error;},dispose:ctrl.dispose};
  }
  function connectCacheRateMode(options){
    const ctrl=connectChoicePreference({key:'cacheRateMode',allowed:CACHE_RATE_MODES,fallback:'avg',...options});
    return {sync:ctrl.sync,choose:ctrl.choose,get mode(){return ctrl.value;},get error(){return ctrl.error;},dispose:ctrl.dispose};
  }
  // Straight-segment sparkline with an end point for the minimal style. Pure
  // geometry so every renderer draws the same shape.
  function minimalTrail(samples,{width,height,top=6,bottom=2,right=4}={}){
    const list=(Array.isArray(samples)?samples:[]).filter(v=>typeof v==='number'&&Number.isFinite(v)&&v>=0);
    if(!list.length||!(width>0)||!(height>0))return null;
    const slots=Math.max(list.length,12),last=list.length-1,end=width-right,span=height-top-bottom;
    const hi=Math.max(...list),lo=Math.min(...list),flat=hi===lo,max=hi*1.08,min=lo*0.7;
    const r=v=>Math.round(v*10)/10;
    const x=i=>r(end-((last-i)*end)/(slots-1));
    const y=v=>r(flat?top+span*0.45:top+span*(1-(v-min)/((max-min)||1)));
    const points=list.map((v,i)=>[x(i),y(v)]);
    if(points.length===1)points.unshift([r(Math.max(0,end-end/(slots-1))),points[0][1]]);
    const line='M'+points.map(p=>p.join(' ')).join('L');
    return {line,area:`${line}V${height}H${points[0][0]}Z`,end:points[points.length-1]};
  }
  // The factory is serialized into both the sandboxed panel and IDE webviews.
  // Build the selector without HTML sinks, imports or host-specific APIs.
  function mountLanguagePicker({button,parent=button.parentNode,choose,label=button}) {
    const doc=button.ownerDocument,menu=doc.createElement('div');
    menu.setAttribute('popover','manual');menu.setAttribute('role','menu');
    menu.dataset.languageMenu='';
    menu.style.cssText='position:fixed;inset:auto;margin:0;padding:5px;min-width:140px;box-sizing:border-box;border:1px solid var(--pulse-border);border-radius:9px;background:var(--pulse-card,var(--pulse-background));color:var(--pulse-foreground);box-shadow:0 8px 24px var(--pulse-shadow);font:12px var(--pulse-font,system-ui);z-index:2147483647';
    const options=[['en','English'],['zh-CN','简体中文'],['zh-TW','繁體中文']].map(([code,name])=>{
      const item=doc.createElement('button');item.type='button';item.textContent=name;item.lang=code;item.dataset.language=code;item.setAttribute('role','menuitemradio');
      item.style.cssText='display:block;width:100%;min-height:32px;padding:7px 12px;border:0;border-radius:5px;text-align:left;font:inherit;color:inherit;background:transparent;cursor:pointer';
      item.addEventListener('click',()=>{close();void choose(code);});
      item.addEventListener('focus',()=>item.style.background='var(--pulse-hover)');item.addEventListener('blur',()=>update());
      menu.append(item);return item;
    });
    parent.append(menu);button.setAttribute('aria-haspopup','menu');button.setAttribute('aria-expanded','false');
    const isOpen=()=>menu.matches(':popover-open');
    function close(restore=true){if(isOpen())menu.hidePopover();button.setAttribute('aria-expanded','false');if(restore)button.focus({preventScroll:true});}
    function position(){if(!isOpen())return;const r=button.getBoundingClientRect(),m=menu.getBoundingClientRect(),win=doc.defaultView;menu.style.left=Math.max(6,Math.min(r.right-m.width,win.innerWidth-m.width-6))+'px';menu.style.top=(r.bottom+m.height+6<win.innerHeight?r.bottom+5:Math.max(6,r.top-m.height-5))+'px';}
    function update(){label.textContent=language==='en'?'EN':language==='zh-TW'?'繁':'中';menu.setAttribute('aria-label',t('language'));button.setAttribute('aria-label',t('language'));button.title=t('language');for(const item of options){const selected=item.dataset.language===language;item.setAttribute('aria-checked',String(selected));item.style.background=selected?'var(--pulse-selected,var(--pulse-hover))':'transparent';}position();}
    function open(){update();menu.showPopover();button.setAttribute('aria-expanded','true');position();options.find(item=>item.dataset.language===language).focus({preventScroll:true});}
    function toggle(){if(isOpen())close();else open();}
    function keys(event){if(!isOpen())return;const path=event.composedPath(),index=options.findIndex(item=>path.includes(item));
      if(event.key==='Escape'){event.preventDefault();event.stopImmediatePropagation();close();return;}
      if(event.key==='Tab'){close(false);return;}
      if(index<0)return;let next;if(event.key==='ArrowDown')next=(index+1)%3;else if(event.key==='ArrowUp')next=(index+2)%3;else if(event.key==='Home')next=0;else if(event.key==='End')next=2;else return;
      event.preventDefault();event.stopImmediatePropagation();options[next].focus({preventScroll:true});
    }
    function outside(event){const path=event.composedPath();if(isOpen()&&!path.includes(menu)&&!path.includes(button))close(false);}
    button.addEventListener('click',toggle);doc.addEventListener('keydown',keys,true);doc.addEventListener('pointerdown',outside,true);doc.defaultView.addEventListener('resize',position);
    update();return {update,close,isOpen,dispose(){close(false);button.removeEventListener('click',toggle);doc.removeEventListener('keydown',keys,true);doc.removeEventListener('pointerdown',outside,true);doc.defaultView.removeEventListener('resize',position);menu.remove();}};
  }
  function rateNote(speed) {
    if (!speed) return t('waitingRequest');
    if (speed.latestRateStatus === 'legacy') return t('ratePending');
    return t(speed.rateBasis==='all-output'?'allBasis':'responseBasis');
  }
  // Shared serializable quota presentation policy for App, IDE and sidecar.
  // Bucket IDs can be opaque; labels and automatic selection must agree on
  // the host display name as well. Keep unrelated future groups intact.
  function quotaGroupKind(group) {
    const id=String(group?.id||''),name=String(group?.name||''),value=id+' '+name;
    if(/(?:^|[^a-z])argon(?:$|[^a-z])/i.test(value))return 'gemini-argon';
    if(/gemini|hydrogen|carbon|neon|helium|orchestrator/i.test(value))return 'gemini';
    if(/claude|sonnet|opus|haiku|anthropic|gpt|openai/i.test(value)||/(?:^|[^a-z0-9])o[134](?:$|[^a-z0-9])/i.test(value)||/^3p(?:$|[-_])/i.test(id))return '3p';
    return null;
  }
  function quotaGroupLabel(group) {
    if(!group)return '—';
    return ({'gemini-argon':'Gemini (Argon)',gemini:'Gemini','3p':'Claude / GPT'})[quotaGroupKind(group)]||group.name||group.id||t('group');
  }
  function chooseQuotaGroup(groups,models,selected) {
    const list=Array.isArray(groups)?groups.filter(g=>g&&typeof g.id==='string'):[];
    const manual=list.find(g=>g.id===selected);if(manual)return manual;
    const candidates=Array.isArray(models)?models:[models];
    const kind=candidates.map(model=>quotaGroupKind({name:typeof model==='string'?model:''})).find(Boolean);
    const specific=kind&&list.find(g=>quotaGroupKind(g)===kind);
    if(specific)return specific;
    // Ultra can expose Argon within the original shared Gemini bucket. Keep
    // that bucket's own name/windows; never relabel it as a separate Argon
    // allowance. Prefer a dedicated host-reported group whenever it exists.
    if(kind==='gemini-argon')return list.find(g=>g.id==='gemini'&&quotaGroupKind(g)==='gemini')||null;
    return kind?null:list[0]||null;
  }
  function quotaWindows(group){
    const windows=['5h','weekly'],present=windows.filter(key=>group?.windows?.[key]?.available===true);
    return present.length?present:windows;
  }
  function quotaRemaining(bucket){
    const value=bucket?.remaining;
    return bucket?.disabled===true||bucket?.available===false||typeof value!=='number'||!Number.isFinite(value)||value<0||value>2?null:Math.min(1,value);
  }
  function shortEta(ms){
    if(typeof ms!=='number'||!Number.isFinite(ms)||ms<=0)return '—';
    const totalMin=Math.max(1,Math.round(ms/60000));
    if(totalMin<60)return `${totalMin}m`;
    if(totalMin<1440){const h=Math.floor(totalMin/60),m=totalMin%60;return `${h}h${m?` ${m}m`:''}`;}
    const totalH=Math.round(ms/3600000),d=Math.floor(totalH/24),h=totalH%24;
    return `${d}d${h?` ${h}h`:''}`;
  }
  function quotaForecast(bucket,windowKey,now=Date.now(),winUsage=null){
    const remaining=quotaRemaining(bucket);
    if(remaining===null)return null;
    const used=Math.max(0,Math.min(1,1-remaining));
    const resetMs=Date.parse(bucket?.resetAt);
    if(!Number.isFinite(resetMs)||resetMs<=now){
      return used===0?{remaining:1,used:0,timeRemaining:null,pace:'idle',paceDelta:0,forecastReady:false,warmingUp:false,projectedUsed:0,projectedRemaining:1,willExhaust:false,exhaustInMs:null,earlyByMs:null,outlook:'idle'}:null;
    }
    const durationMs=windowKey==='5h'?18000000:604800000;
    const leftMs=Math.max(0,Math.min(durationMs,resetMs-now)),elapsedMs=durationMs-leftMs;
    const timeRemaining=leftMs/durationMs,elapsed=elapsedMs/durationMs,paceDelta=remaining-timeRemaining;
    // After a mid-cycle quota reset without resetting resetAt, 1-remaining only
    // reflects post-reset burn while elapsed covers the whole window. Use the
    // window's cumulative observed spend/full ratio so the pace projection stays realistic.
    let paceUsed=used;
    if(winUsage?.midCycleReset===true){
      const costFrac=typeof winUsage.observedCostUsd==='number'&&Number.isFinite(winUsage.observedCostUsd)&&winUsage.observedCostUsd>0&&typeof winUsage.estimatedFullUsd==='number'&&Number.isFinite(winUsage.estimatedFullUsd)&&winUsage.estimatedFullUsd>0?winUsage.observedCostUsd/winUsage.estimatedFullUsd:null;
      const tokFrac=typeof winUsage.observedTokens==='number'&&Number.isFinite(winUsage.observedTokens)&&winUsage.observedTokens>0&&typeof winUsage.estimatedFullTokens==='number'&&Number.isFinite(winUsage.estimatedFullTokens)&&winUsage.estimatedFullTokens>0?winUsage.observedTokens/winUsage.estimatedFullTokens:null;
      const historicalUsed=costFrac??tokFrac;
      if(historicalUsed!==null&&Number.isFinite(historicalUsed)&&historicalUsed>paceUsed)paceUsed=historicalUsed;
    }
    let pace=paceUsed<0.0005?'idle':paceDelta<-0.05?'fast':paceDelta>0.08?'slow':'steady';
    const minSampleMs=windowKey==='5h'?300000:3600000;
    let forecastReady=false,warmingUp=false,projectedUsed=null,projectedRemaining=null,willExhaust=false,exhaustInMs=null;
    if(paceUsed<0.0005){
      forecastReady=true;projectedUsed=0;projectedRemaining=1;
    }else if(elapsedMs<minSampleMs&&paceUsed<0.1){
      warmingUp=true;
    }else{
      const burnRate=elapsed>0?paceUsed/elapsed:Infinity;
      const futureBurn=burnRate*timeRemaining;
      projectedRemaining=Math.max(0,remaining-futureBurn);
      projectedUsed=Math.min(1,1-projectedRemaining);
      willExhaust=futureBurn>remaining+0.005;
      exhaustInMs=willExhaust&&futureBurn>0?Math.max(60000,Math.round(leftMs*(remaining/futureBurn))):null;
      forecastReady=true;
      if(willExhaust)pace='fast';
    }
    // How far ahead of the reset the quota runs out; only meaningful when it does.
    const earlyByMs=willExhaust&&exhaustInMs!==null?Math.max(60000,leftMs-exhaustInMs):null;
    // The conclusion users act on: will this window last until it resets?
    const outlook=paceUsed<0.0005?'idle':!forecastReady?null:willExhaust?'exhaust':projectedRemaining<0.2?'tight':'ok';
    return {remaining,used,timeRemaining,pace,paceDelta,forecastReady,warmingUp,projectedUsed,projectedRemaining,willExhaust,exhaustInMs,earlyByMs,outlook};
  }
  function groupQuotaPace(group,now=Date.now(),windowUsageMap=null){
    const items=quotaWindows(group).map(w=>({w,f:quotaForecast(group?.windows?.[w],w,now,group?.id?windowUsageMap?.[group.id+':'+w]||null:null)})).filter(x=>x.f&&typeof x.f.timeRemaining==='number');
    if(!items.length)return null;
    if(items.every(x=>x.f.outlook==='idle'))return {pace:'idle',delta:0,window:items[0].w,critical:false,label:t('paceIdle'),title:t('paceIdle')};
    // Report the window most at risk of running out before it resets.
    const rank={exhaust:0,tight:1,ok:2};
    const ready=items.filter(x=>x.f.outlook in rank).sort((a,b)=>rank[a.f.outlook]-rank[b.f.outlook]||a.f.projectedRemaining-b.f.projectedRemaining);
    if(!ready.length)return null;
    const chosen=ready[0],f=chosen.f;
    const label=t(f.outlook==='exhaust'?'outlookExhaust':f.outlook==='tight'?'outlookTight':'outlookOk');
    const winLabel=t(chosen.w==='5h'?'five':quotaGroupKind(group)==='gemini-argon'?'argonWeek':'week');
    const critical=f.remaining<0.1||(f.willExhaust&&f.exhaustInMs!==null&&f.exhaustInMs<(chosen.w==='5h'?3600000:86400000));
    return {pace:f.outlook,delta:f.paceDelta,window:chosen.w,critical,label,title:`${winLabel} · ${label}`};
  }
  return {mountLanguagePicker,normalizeSpeedStyle,connectSpeedStyle,normalizeUsageScope,connectUsageScope,normalizeStripMode,connectStripMode,normalizeBarHidden,connectBarHidden,normalizeBarPlacement,connectBarPlacement,normalizeCacheRateMode,connectCacheRateMode,minimalTrail,t,rateNote,quotaGroupKind,quotaGroupLabel,chooseQuotaGroup,quotaWindows,quotaRemaining,shortEta,quotaForecast,groupQuotaPace,countdown,elapsed,resetDate,errorMessage,connectPreferences,get language(){return language;},setLanguage(value){language=value==='zh-CN'||value==='zh-TW'?value:'en';if(language!=='en')lastZh=language;},toggle(){language=language==='en'?(lastZh||'zh-TW'):'en';return language;}};
};
