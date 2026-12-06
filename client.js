/**
 * Browser half of dsh-cognitive-dashboard.
 *
 * Registers one Conversation view tab (Cognition) in the view ring. It reads the
 * Host's `dashboard` session projection through the standard `useProjection` prop;
 * it calls no command, so opening the view adds no command rows to the log.
 *
 * The layout follows the dashboard design guide: the objective tree comes first
 * as the whole picture, then the current task and the other open work as
 * context, with the findings beside them, and the recall block last. There is no
 * score or verdict: the view reports what the ledgers record, and absence is
 * shown as "not recorded", never as success. Status is carried by a glyph and a
 * word as well as color.
 *
 * The checks card was removed in D94: it was self-diagnosis fed by a report
 * produced outside this repository, so it made the view a relay dependency.
 * The objective tree, the current task, the other open work, and the findings
 * are read from the workspace ledgers only. The last card shows the recall block
 * the model hands a session, verbatim (D108).
 *
 * This file is the built client artifact the `dsh.client` scan serves; it is
 * plain JS on purpose and needs no bundler. React comes from the browser module
 * table. All copy goes through the Client locale service.
 */
window.__ModuleLoader__.load({
  id: '@kioju/dsh-cognitive-dashboard',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    const NS = 'cognitive-dashboard'

    // The Client `sessions` service, captured at apply. The Conversation service
    // is scope-addressed, so the view needs the session's own scope before it
    // can queue a message into that session's chat.
    let rootSessions
    // The client command service, resolved lazily at click time. Declaring it
    // in `inject` made the whole plugin fail to load when the service was not
    // ready, so it is looked up only when the settings change (D116).
    let rootCommandsOf = () => undefined

    const en = {
      'view.dashboard': 'Cognition',
      'dash.title': 'Cognition',
      'dash.objective': 'Objective',
      'dash.currentTask': 'Current task',
      'dash.findings': 'Open findings',
      'dash.stale': 'stale',
      'dash.noOpen': 'No open findings',
      'dash.noObjective': 'No objective is recorded yet',
      'dash.noCurrentTask': 'No current task is recorded yet',
      'dash.remaining': 'Other open work',
      'dash.noRemaining': 'not recorded',
      'dash.noRemaining.hint': 'not recorded — this does not mean nothing else remains',
      'dash.noOtherTasks': 'No other task is recorded',
      'dash.tasks': 'tasks',
      'dash.nodeFindings': 'findings',
      'dash.currentPath': 'current path',
      'dash.unlinked': 'unlinked',
      'dash.notRecorded': 'not recorded',
      'dash.readError': 'could not read',
      'dash.noFindingsRecorded': 'No findings recorded',
      'dash.noWorkspace': 'No workspace is bound to this session.',
      'dash.loading': 'Loading the cognition snapshot…',
      'dash.days': 'd',
      'dash.confidence.reported': 'reported',
      'dash.confidence.verified': 'verified',
      'dash.confidence.observed': 'observed',
      'dash.confidence.reported.hint': 'reported by the user, not yet verified',
      'dash.confidence.verified.hint': 'confirmed by a command or file',
      'dash.confidence.observed.hint': 'seen as a tool or command result',
      'dash.updated': 'updated',
      'dash.ago.justNow': 'just now',
      'dash.ago.minutes': '{n} min ago',
      'dash.ago.hours': '{n} h ago',
      'dash.ago.days': '{n} d ago',
      'kind.bug': 'bug',
      'kind.risk': 'risk',
      'kind.tech-debt': 'tech debt',
      'kind.design-question': 'design question',
      'kind.doc-gap': 'doc gap',
      'kind.dependency': 'dependency',
      'kind.security': 'security',
      'kind.other': 'other',
      'kind.constraint': 'constraint',
      'kind.decision': 'decision',
      'kind.task_state': 'task state',
      'kind.repo_fact': 'repo fact',
      'kind.user_preference': 'preference',
      'find.status.open': 'open',
      'find.status.triaged': 'triaged',
      'find.status.in_progress': 'in progress',
      'find.status.resolved': 'resolved',
      'find.status.wontfix': 'wontfix',
      'find.status.duplicate': 'duplicate',
      'dash.tree.size': 'size = investment (tasks + findings + commits) · ring = acceptance (n/m)',
      'dash.tree.search': 'Search nodes',
      'dash.tree.searchCount': '{n} of {total}',
      'dash.tree.zoomIn': 'Zoom in',
      'dash.tree.zoomOut': 'Zoom out',
      'dash.tree.zoomReset': 'Reset view',
      'dash.tree.noMatch': 'no node matches',
      'dash.tree.collapsed': '{n} hidden',
      'dash.nodes': 'nodes',
      'dash.kind.objective': 'objective',
      'dash.kind.component': 'means',
      'dash.edge.serves': 'Serves',
      'dash.edge.requires': 'Needs',
      'dash.edge.breaks': 'Breaks if removed',
      'dash.edge.verifies': 'Verified by',
      'dash.edge.targets': 'Checks',
      'dash.node.current': 'current',
      'dash.node.tasks': 'Tasks',
      'dash.node.findings': 'Open findings',
      'dash.node.paths': 'Implementation',
      'dash.node.docs': 'Docs',
      'dash.node.close': 'Close',
      'dash.node.empty': 'Nothing is recorded under this node',
      'dash.node.acceptance': 'Acceptance',
      'dash.node.investment': 'Investment',
      'dash.node.commits': 'commits',
      'dash.node.commitsUnreadable': 'commits could not be read',
      'dash.node.commitsLowerBound': 'some histories could not be read',
      'dash.node.lastActivity': 'Last activity',
      'dash.node.noAcceptance': 'No acceptance is recorded',
      'dash.node.branchAcceptance': 'Branch acceptance',
      'dash.node.stale': 'missing',
      'dash.model.unavailable': 'The model plugin is not in this profile',
      'dash.recall': 'Recall block',
      'dash.recall.definition':
        'The block the model hands a session, verbatim. The once-per-session bird’s-eye prompt (BIRDSEYE) is not included.',
      'dash.recall.empty': 'No recall block is recorded yet',
      'dash.presentation': 'Cognitive frame',
      'dash.presentation.definition':
        'The cognitive frame of the latest response in this session. Each response keeps its own card in the chat.',
      'dash.card.title': 'Cognitive frame',
      'dash.presentation.none': 'No cognitive frame is published',
      'dash.presentation.none.hint':
        'The agent ends each response with one. If it is missing, ask for it here.',
      'dash.presentation.request': 'Request',
      'dash.presentation.requesting': 'Requesting…',
      'dash.presentation.requested': 'Requested',
      'dash.presentation.request.message': 'Please include the cognitive frame for this response.',
      'dash.settings.definition': 'The card belongs to each response in the chat. These are its settings.',
      'dash.settings.mode': 'Mode',
      'dash.settings.on': 'Enabled',
      'dash.settings.on.hint': 'Every response ends with a card.',
      'dash.settings.off': 'Disabled',
      'dash.settings.off.hint': 'No cognitive-frame block.',
      'dash.settings.saving': 'Saving…',
      'dash.settings.latest': 'latest: revision {revision} · turn {turn}',
      'dash.settings.none': 'none yet',
      'dash.settings.requestHint': 'If the current response has none, request one here.',
      'dash.presentation.revision': 'rev {n}',
      'dash.presentation.settled': 'settled',
      'dash.presentation.problem': 'Problem',
      'dash.presentation.criterion': 'Implicit criterion',
      'dash.presentation.underOtherCriterion': 'Under another criterion',
      'dash.presentation.proposal': 'Proposal',
      'dash.presentation.assumptions': 'Assumptions',
      'dash.presentation.consequences': 'Consequences',
      'dash.presentation.uncertainties': 'Uncertainties',
      'dash.presentation.evidence': 'Evidence',
      'dash.presentation.notes': 'Notes',
      'dash.presentation.directions': 'Directions to explore',
      'dash.presentation.directionCount': '{n} directions',
      'dash.presentation.directions.hint':
        'Select one or more, or write your own question. Your message goes to the main chat, so the agent can answer in the discussion.',
      'dash.presentation.question': 'Your question or observation',
      'dash.presentation.question.placeholder':
        'Ask about an assumption, a different criterion, or the framing itself…',
      'dash.presentation.send': 'Send',
      'dash.presentation.sending': 'Sending…',
      'dash.presentation.sent': 'Sent',
      'dash.presentation.failed': 'Could not send: {message}',
      'dash.presentation.nosession': 'This view is not attached to a session, so it cannot send.',
      'dash.suggestion.scope': 'scope',
      'dash.suggestion.criterion': 'criterion',
      'dash.suggestion.framing': 'framing',
      'dash.suggestion.assumption': 'assumption',
      'dash.suggestion.alternative': 'alternative',
      'dash.suggestion.other': 'direction',
    }

    const zh = {
      'view.dashboard': '认知',
      'dash.title': '认知',
      'dash.objective': '目标',
      'dash.currentTask': '当前任务',
      'dash.findings': '未处理发现',
      'dash.stale': '滞留',
      'dash.noOpen': '没有未处理的发现',
      'dash.noObjective': '尚未记录目标',
      'dash.noCurrentTask': '尚未记录当前任务',
      'dash.remaining': '其他未完成工作',
      'dash.noRemaining': '未记录',
      'dash.noRemaining.hint': '未记录——并不表示没有其他剩余工作',
      'dash.noOtherTasks': '没有记录其他任务',
      'dash.tasks': '任务',
      'dash.nodeFindings': '发现',
      'dash.currentPath': '当前路径',
      'dash.unlinked': '未链接',
      'dash.notRecorded': '未记录',
      'dash.readError': '无法读取',
      'dash.noFindingsRecorded': '没有记录发现',
      'dash.noWorkspace': '此会话没有绑定工作区。',
      'dash.loading': '正在加载认知快照…',
      'dash.days': '天',
      'dash.confidence.reported': '申报',
      'dash.confidence.verified': '已验证',
      'dash.confidence.observed': '已观测',
      'dash.confidence.reported.hint': '用户申报，尚未验证',
      'dash.confidence.verified.hint': '已由命令或文件确认',
      'dash.confidence.observed.hint': '作为工具或命令结果观测',
      'dash.updated': '更新',
      'dash.ago.justNow': '刚刚',
      'dash.ago.minutes': '{n} 分钟前',
      'dash.ago.hours': '{n} 小时前',
      'dash.ago.days': '{n} 天前',
      'kind.bug': '缺陷',
      'kind.risk': '风险',
      'kind.tech-debt': '技术债',
      'kind.design-question': '设计问题',
      'kind.doc-gap': '文档缺失',
      'kind.dependency': '依赖',
      'kind.security': '安全',
      'kind.other': '其他',
      'kind.constraint': '约束',
      'kind.decision': '决定',
      'kind.task_state': '任务状态',
      'kind.repo_fact': '仓库事实',
      'kind.user_preference': '用户偏好',
      'find.status.open': '未处理',
      'find.status.triaged': '已分诊',
      'find.status.in_progress': '进行中',
      'find.status.resolved': '已解决',
      'find.status.wontfix': '不修复',
      'find.status.duplicate': '重复',
      'dash.tree.size': '大小 = 投入（任务 + findings + 提交）· 环 = 验收（n/m）',
      'dash.tree.search': '搜索节点',
      'dash.tree.searchCount': '{total} 中的 {n}',
      'dash.tree.zoomIn': '放大',
      'dash.tree.zoomOut': '缩小',
      'dash.tree.zoomReset': '恢复视图',
      'dash.tree.noMatch': '没有匹配的节点',
      'dash.tree.collapsed': '隐藏 {n} 个',
      'dash.nodes': '节点',
      'dash.kind.objective': '目标',
      'dash.kind.component': '手段',
      'dash.edge.serves': '服务目标',
      'dash.edge.requires': '依赖',
      'dash.edge.breaks': '移除后受影响',
      'dash.edge.verifies': '由此验证',
      'dash.edge.targets': '验证对象',
      'dash.node.current': '当前',
      'dash.node.tasks': '任务',
      'dash.node.findings': '未解决 findings',
      'dash.node.paths': '实现',
      'dash.node.docs': '文档',
      'dash.node.close': '关闭',
      'dash.node.empty': '该节点下还没有记录',
      'dash.node.acceptance': '验收',
      'dash.node.investment': '投入',
      'dash.node.commits': '提交',
      'dash.node.commitsUnreadable': '无法读取提交',
      'dash.node.commitsLowerBound': '部分历史无法读取',
      'dash.node.lastActivity': '最近活动',
      'dash.node.noAcceptance': '尚未记录验收',
      'dash.node.branchAcceptance': '该分支验收',
      'dash.node.stale': '不存在',
      'dash.model.unavailable': '此配置未安装 model 插件',
      'dash.recall': '召回块',
      'dash.recall.definition': 'model 交给会话的召回块原文。不含每个会话只添加一次的俯瞰提示（BIRDSEYE）。',
      'dash.recall.empty': '尚未记录召回块',
      'dash.presentation': '认知框架',
      'dash.presentation.definition': '本会话最近一次回复的认知框架。每次回复的卡片仍留在对话中。',
      'dash.card.title': '认知框架',
      'dash.presentation.none': '尚未发布认知框架',
      'dash.presentation.none.hint': 'agent 会在每次回复末尾附上认知框架。没有出现时，可以在这里请求。',
      'dash.presentation.request': '请求',
      'dash.presentation.requesting': '请求中…',
      'dash.presentation.requested': '已请求',
      'dash.presentation.request.message': '请给出这次回复的认知框架。',
      'dash.settings.definition': '卡片出现在对话中每次回复的末尾。这里是它的设置。',
      'dash.settings.mode': '模式',
      'dash.settings.on': '开启',
      'dash.settings.on.hint': '每次回复末尾给出卡片。',
      'dash.settings.off': '关闭',
      'dash.settings.off.hint': '不附加认知框架块。',
      'dash.settings.saving': '保存中…',
      'dash.settings.latest': '最新：第 {revision} 版 · 第 {turn} 轮',
      'dash.settings.none': '还没有',
      'dash.settings.requestHint': '当前回复没有时，可以在这里请求。',
      'dash.presentation.revision': '第 {n} 版',
      'dash.presentation.settled': '已结',
      'dash.presentation.problem': '问题',
      'dash.presentation.criterion': '隐含标准',
      'dash.presentation.underOtherCriterion': '换一个标准',
      'dash.presentation.proposal': '提案',
      'dash.presentation.assumptions': '前提',
      'dash.presentation.consequences': '后果',
      'dash.presentation.uncertainties': '不确定',
      'dash.presentation.evidence': '证据',
      'dash.presentation.notes': '备注',
      'dash.presentation.directions': '可探索的方向',
      'dash.presentation.directionCount': '{n} 个方向',
      'dash.presentation.directions.hint': '选择一个或多个，或写下自己的问题。消息会发送到主对话，agent 可以在讨论中回答。',
      'dash.presentation.question': '你的问题或观察',
      'dash.presentation.question.placeholder': '可以质疑前提、换一个评价标准，或质疑问题框架本身…',
      'dash.presentation.send': '发送',
      'dash.presentation.sending': '发送中…',
      'dash.presentation.sent': '已发送',
      'dash.presentation.failed': '发送失败：{message}',
      'dash.presentation.nosession': '此视图未绑定会话，无法发送。',
      'dash.suggestion.scope': '范围',
      'dash.suggestion.criterion': '标准',
      'dash.suggestion.framing': '框架',
      'dash.suggestion.assumption': '前提',
      'dash.suggestion.alternative': '替代方案',
      'dash.suggestion.other': '方向',
    }

    const ja = {
      'view.dashboard': '認知',
      'dash.title': '認知',
      'dash.objective': '目的',
      'dash.currentTask': '現在のタスク',
      'dash.findings': '未対応 findings',
      'dash.stale': '滞留',
      'dash.noOpen': '未対応の finding はありません',
      'dash.noObjective': '目的がまだ記録されていません',
      'dash.noCurrentTask': '現在のタスクがまだ記録されていません',
      'dash.remaining': '他に残っていること',
      'dash.noRemaining': '未記録',
      'dash.noRemaining.hint': '未記録 — 他に残りが無いという意味ではありません',
      'dash.noOtherTasks': '他に記録されたタスクはありません',
      'dash.tasks': 'タスク',
      'dash.nodeFindings': 'findings',
      'dash.currentPath': '現在のパス',
      'dash.unlinked': '未リンク',
      'dash.notRecorded': '未記録',
      'dash.readError': '読み取れません',
      'dash.noFindingsRecorded': 'findings は記録されていません',
      'dash.noWorkspace': 'このセッションにはワークスペースがありません。',
      'dash.loading': '認知のスナップショットを読み込み中…',
      'dash.days': '日',
      'dash.confidence.reported': '申告',
      'dash.confidence.verified': '検証済み',
      'dash.confidence.observed': '観測',
      'dash.confidence.reported.hint': '本人の申告で、まだ検証されていない',
      'dash.confidence.verified.hint': 'コマンドやファイルで確認済み',
      'dash.confidence.observed.hint': 'ツールやコマンドの結果として観測',
      'dash.updated': '更新',
      'dash.ago.justNow': 'たった今',
      'dash.ago.minutes': '{n}分前',
      'dash.ago.hours': '{n}時間前',
      'dash.ago.days': '{n}日前',
      'kind.bug': '不具合',
      'kind.risk': 'リスク',
      'kind.tech-debt': '技術的負債',
      'kind.design-question': '設計課題',
      'kind.doc-gap': '文書の欠落',
      'kind.dependency': '依存',
      'kind.security': 'セキュリティ',
      'kind.other': 'その他',
      'kind.constraint': '制約',
      'kind.decision': '決定',
      'kind.task_state': 'タスク状態',
      'kind.repo_fact': 'リポジトリ事実',
      'kind.user_preference': 'ユーザー選好',
      'find.status.open': '未対応',
      'find.status.triaged': 'トリアージ済み',
      'find.status.in_progress': '進行中',
      'find.status.resolved': '解決',
      'find.status.wontfix': '対応しない',
      'find.status.duplicate': '重複',
      'dash.tree.size': '大きさ = 投資（タスク＋findings＋commits）· 輪 = 受入（n/m）',
      'dash.tree.search': 'ノードを検索',
      'dash.tree.searchCount': '{total} 中 {n}',
      'dash.tree.zoomIn': '拡大',
      'dash.tree.zoomOut': '縮小',
      'dash.tree.zoomReset': '表示を戻す',
      'dash.tree.noMatch': '一致するノードがない',
      'dash.tree.collapsed': '{n} 件を隠す',
      'dash.nodes': 'ノード',
      'dash.kind.objective': '目的',
      'dash.kind.component': '手段',
      'dash.edge.serves': '仕える目的',
      'dash.edge.requires': '必要とする',
      'dash.edge.breaks': 'これを消すと壊れる',
      'dash.edge.verifies': 'これを確かめる',
      'dash.edge.targets': '確かめる対象',
      'dash.node.current': '現在',
      'dash.node.tasks': 'タスク',
      'dash.node.findings': '未対応 findings',
      'dash.node.paths': '実装',
      'dash.node.docs': 'ドキュメント',
      'dash.node.close': '閉じる',
      'dash.node.empty': 'このノードにはまだ何も記録されていない',
      'dash.node.acceptance': '受入',
      'dash.node.investment': '投資',
      'dash.node.commits': 'commits',
      'dash.node.commitsUnreadable': 'commits を読み取れません',
      'dash.node.commitsLowerBound': '一部の履歴を読み取れません',
      'dash.node.lastActivity': '最終活動',
      'dash.node.noAcceptance': '受入は未記録',
      'dash.node.branchAcceptance': 'この枝の受入',
      'dash.node.stale': '見つかりません',
      'dash.model.unavailable': 'model プラグインがこのプロファイルに無い',
      'dash.recall': '想起ブロック',
      'dash.recall.definition':
        'model がセッションに渡す想起ブロックの原文。セッションごとに一度だけ添える俯瞰の促し（BIRDSEYE）は含まない。',
      'dash.recall.empty': '想起ブロックはまだ記録されていない',
      'dash.presentation': '認知フレーム',
      'dash.presentation.definition':
        'このセッションで最後に公開された応答の認知フレーム。応答ごとのカードはチャットに残ります。',
      'dash.card.title': '認知フレーム',
      'dash.presentation.none': '認知フレームはまだ公開されていない',
      'dash.presentation.none.hint':
        'agent は応答の最後に認知フレームを添えます。出てこないときは、ここから依頼できます。',
      'dash.presentation.request': '依頼',
      'dash.presentation.requesting': '依頼中…',
      'dash.presentation.requested': '依頼しました',
      'dash.presentation.request.message': 'この応答の認知フレームを出してください。',
      'dash.settings.definition': 'カードはチャットの各応答の末尾に出ます。ここはその設定です。',
      'dash.settings.mode': 'モード',
      'dash.settings.on': '有効',
      'dash.settings.on.hint': '毎応答の末尾にカードを出します。',
      'dash.settings.off': '無効',
      'dash.settings.off.hint': '認知フレームのブロックを付けません。',
      'dash.settings.saving': '保存中…',
      'dash.settings.latest': '最新: 第{revision}版 · ターン{turn}',
      'dash.settings.none': 'まだありません',
      'dash.settings.requestHint': 'いまの応答に無いときは、ここから依頼できます。',
      'dash.presentation.revision': '第 {n} 版',
      'dash.presentation.settled': '決着',
      'dash.presentation.problem': '問題',
      'dash.presentation.criterion': '暗黙の基準',
      'dash.presentation.underOtherCriterion': '別の基準では',
      'dash.presentation.proposal': '提案',
      'dash.presentation.assumptions': '前提',
      'dash.presentation.consequences': '帰結',
      'dash.presentation.uncertainties': '不確かさ',
      'dash.presentation.evidence': '根拠',
      'dash.presentation.notes': '補足',
      'dash.presentation.directions': '探索できる方向',
      'dash.presentation.directionCount': '{n} 方向',
      'dash.presentation.directions.hint':
        '1つ以上を選ぶか、自分の問いを書いてください。メッセージはメインのチャットへ送られ、agent が議論の中で答えます。',
      'dash.presentation.question': 'あなたの問い・気づき',
      'dash.presentation.question.placeholder': '前提を疑う、別の評価基準を出す、問題の枠組み自体を問う…',
      'dash.presentation.send': '送信',
      'dash.presentation.sending': '送信中…',
      'dash.presentation.sent': '送信しました',
      'dash.presentation.failed': '送れませんでした: {message}',
      'dash.presentation.nosession': 'このビューはセッションに紐づいていないため送信できません。',
      'dash.suggestion.scope': '範囲',
      'dash.suggestion.criterion': '基準',
      'dash.suggestion.framing': '枠組み',
      'dash.suggestion.assumption': '前提',
      'dash.suggestion.alternative': '代替案',
      'dash.suggestion.other': '方向',
    }

    const T = {
      text: 'var(--dsw-alias-label-primary)',
      text2: 'var(--dsw-alias-label-secondary)',
      text3: 'var(--dsw-alias-label-tertiary)',
      border: 'var(--dsw-alias-border-l2)',
      borderSoft: 'var(--dsw-alias-border-l1)',
      surface: 'color-mix(in srgb, var(--dsw-alias-label-primary) 3%, transparent)',
      track: 'color-mix(in srgb, var(--dsw-alias-label-primary) 10%, transparent)',
      success: 'var(--dsw-alias-state-success-primary)',
      warn: 'var(--dsw-alias-state-warn-primary)',
      warnText: 'var(--dsw-alias-state-warn-label)',
      error: 'var(--dsw-alias-state-error-primary)',
      business: 'var(--dsw-alias-state-business-primary)',
      radius: 'var(--dsw-radius-md)',
    }

    const TONE = {
      success: T.success,
      warn: T.warn,
      error: T.error,
      business: T.business,
      neutral: T.text3,
    }

    const TONE_BG = {
      success: 'color-mix(in srgb, var(--dsw-alias-state-success-primary) 12%, transparent)',
      warn: 'color-mix(in srgb, var(--dsw-alias-state-warn-primary) 14%, transparent)',
      error: 'color-mix(in srgb, var(--dsw-alias-state-error-primary) 12%, transparent)',
      business: 'color-mix(in srgb, var(--dsw-alias-state-business-primary) 12%, transparent)',
      neutral: 'color-mix(in srgb, var(--dsw-alias-label-primary) 6%, transparent)',
    }

    const TONE_BORDER = {
      success: 'color-mix(in srgb, var(--dsw-alias-state-success-primary) 40%, transparent)',
      warn: 'color-mix(in srgb, var(--dsw-alias-state-warn-primary) 45%, transparent)',
      error: 'color-mix(in srgb, var(--dsw-alias-state-error-primary) 40%, transparent)',
      business: 'color-mix(in srgb, var(--dsw-alias-state-business-primary) 40%, transparent)',
      neutral: T.border,
    }

    const PRIORITY_TONE = { P0: 'error', P1: 'warn', P2: 'neutral', P3: 'neutral' }
    const PRIORITY_COLOR = {
      P0: T.error,
      P1: T.warnText,
      P2: T.text2,
      P3: T.text2,
    }

    // The tree uses state colour only for the current path (D85): no semantic
    // colours, no size legend beyond the one caption line.
    const NODE_FILL = 'color-mix(in srgb, var(--dsw-alias-label-primary) 7%, transparent)'
    const NODE_FILL_COMPONENT = 'color-mix(in srgb, var(--dsw-alias-label-primary) 3%, transparent)'
    const NODE_FILL_CURRENT = 'color-mix(in srgb, var(--dsw-alias-state-business-primary) 22%, transparent)'
    const NODE_STROKE = T.border
    const NODE_STROKE_CURRENT = T.business

    const STALE_DAYS = 14

    const styles = {
      view: {
        display: 'flex',
        flexDirection: 'column',
        gap: '14px',
        padding: '20px 24px',
        paddingBottom: 'calc(var(--dsh-composer-height, 152px) + 24px)',
        minHeight: '100%',
        boxSizing: 'border-box',
        overflow: 'auto',
        color: T.text,
        fontSize: '13px',
        lineHeight: 1.5,
        background: 'transparent',
      },
      card: {
        display: 'flex',
        flexDirection: 'column',
        gap: '10px',
        minWidth: 0,
        padding: '12px 14px',
        border: '0.5px solid ' + T.border,
        borderRadius: T.radius,
        background: T.surface,
      },
      sectionHead: { display: 'flex', alignItems: 'baseline', gap: '8px', flexWrap: 'wrap' },
      sectionTitle: {
        margin: 0,
        fontSize: '12px',
        lineHeight: '18px',
        fontWeight: 600,
        color: T.text,
      },
      sectionCount: { fontSize: '11px', lineHeight: '16px', color: T.text2 },
      statusGlyph: { flex: 'none', width: '12px', fontWeight: 700, textAlign: 'center' },
      definition: {
        marginTop: '1px',
        color: T.text2,
        fontSize: '11px',
        lineHeight: '16px',
      },
      findingsList: { display: 'flex', flexDirection: 'column', margin: 0, padding: 0, listStyle: 'none' },
      findingRow: {
        display: 'flex',
        gap: '8px',
        alignItems: 'flex-start',
        padding: '8px 0',
        borderTop: '1px solid ' + T.borderSoft,
        minWidth: 0,
      },
      priority: {
        flex: 'none',
        width: '26px',
        marginTop: '1px',
        padding: '0 2px',
        borderRadius: '4px',
        fontSize: '10px',
        lineHeight: '16px',
        fontWeight: 700,
        textAlign: 'center',
      },
      findingBody: { minWidth: 0, flex: '1 1 auto' },
      findingTitle: { color: T.text, fontSize: '12px', lineHeight: '17px', overflowWrap: 'anywhere' },
      findingMeta: {
        display: 'flex',
        gap: '6px',
        flexWrap: 'wrap',
        marginTop: '2px',
        color: T.text2,
        fontSize: '11px',
        lineHeight: '15px',
      },
      empty: { color: T.text2, fontSize: '12px', lineHeight: '18px' },
      treeRow: { display: 'flex', gap: '14px', alignItems: 'flex-start', flexWrap: 'wrap' },
      treeColumn: {
        display: 'flex',
        flexDirection: 'column',
        gap: '8px',
        flex: '1.6 1 500px',
        minWidth: 0,
      },
      nodeColumn: { flex: '1 1 260px', minWidth: 0 },
      objectiveRoot: {
        display: 'flex',
        flexDirection: 'column',
        gap: '3px',
        paddingLeft: '10px',
        borderLeft: '2px solid ' + T.business,
      },
      objectiveValue: { color: T.text, fontSize: '13px', lineHeight: '20px', overflowWrap: 'anywhere' },
      // The radial tree (D85): the shape carries the plan — depth is the ring,
      // weightMin is the node radius, and the current path is drawn. No score,
      // no threshold, no verdict word (D86 keeps it that way).
      treeWrap: {
        position: 'relative',
        width: '100%',
        aspectRatio: '600 / 520',
        maxHeight: '520px',
        overflow: 'hidden',
        touchAction: 'none',
        cursor: 'grab',
        border: '0.5px solid ' + T.borderSoft,
        borderRadius: T.radius,
      },
      treeCanvas: { position: 'absolute', inset: 0, transformOrigin: 'center' },
      treeSvg: { display: 'block', width: '100%', height: '100%' },
      treeEdge: { stroke: T.border, strokeWidth: 1 },
      treeEdgeCurrent: { stroke: T.business, strokeWidth: 2 },
      // `requires` is structure, not status: a neutral dashed arc (D88).
      treeEdgeRequires: {
        fill: 'none',
        stroke: T.text3,
        strokeWidth: 1,
        strokeDasharray: '4 3',
        opacity: 0.85,
      },
      treeLabel: { fill: T.text2, fontSize: '11px', pointerEvents: 'none' },
      treeLabelCurrent: { fill: T.text, fontWeight: 600 },
      treeCount: { fill: T.text3, fontSize: '9px', pointerEvents: 'none' },
      treeToolbar: { display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' },
      treeSearch: {
        flex: '1 1 120px',
        minWidth: 0,
        padding: '3px 7px',
        border: '0.5px solid ' + T.border,
        borderRadius: '4px',
        background: 'transparent',
        color: T.text,
        fontSize: '11px',
        lineHeight: '16px',
        fontFamily: 'inherit',
      },
      treeButton: {
        flex: 'none',
        padding: '2px 7px',
        border: '0.5px solid ' + T.border,
        borderRadius: '4px',
        background: 'transparent',
        color: T.text2,
        fontSize: '11px',
        lineHeight: '16px',
        cursor: 'pointer',
        fontFamily: 'inherit',
      },
      treeHint: { color: T.text3, fontSize: '10px', lineHeight: '15px' },
      nodePanel: {
        display: 'flex',
        flexDirection: 'column',
        gap: '8px',
        paddingTop: '8px',
        borderTop: '1px solid ' + T.borderSoft,
      },
      nodePanelHead: { display: 'flex', gap: '6px', alignItems: 'baseline', flexWrap: 'wrap' },
      nodeKey: {
        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
        fontSize: '11px',
        lineHeight: '15px',
        color: T.text3,
        overflowWrap: 'anywhere',
      },
      nodeValue: { color: T.text, fontSize: '12px', lineHeight: '18px', overflowWrap: 'anywhere' },
      nodeEdgeLine: {
        color: T.text2,
        fontSize: '11px',
        lineHeight: '16px',
        overflowWrap: 'anywhere',
      },
      nodeSection: { display: 'flex', flexDirection: 'column', gap: '3px' },
      nodeSectionTitle: { color: T.text2, fontSize: '10px', lineHeight: '14px', fontWeight: 600 },
      nodeList: { display: 'flex', flexDirection: 'column', gap: '3px', margin: 0, padding: 0, listStyle: 'none' },
      nodeItem: {
        display: 'flex',
        gap: '6px',
        alignItems: 'baseline',
        fontSize: '11px',
        lineHeight: '16px',
        color: T.text2,
        overflowWrap: 'anywhere',
      },
      nodeCode: {
        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
        fontSize: '10px',
        lineHeight: '15px',
        color: T.text2,
        overflowWrap: 'anywhere',
      },
      taskValue: {
        display: '-webkit-box',
        WebkitLineClamp: 3,
        WebkitBoxOrient: 'vertical',
        overflow: 'hidden',
        color: T.text,
        fontSize: '12px',
        lineHeight: '18px',
        overflowWrap: 'anywhere',
      },
      // The other open work is a second line of the same "where the work stands"
      // card: the current task alone cannot show whether it is the whole
      // objective or one part of it (D79).
      remainingLabel: {
        paddingTop: '6px',
        borderTop: '0.5px solid ' + T.borderSoft,
        color: T.text2,
        fontSize: '11px',
        lineHeight: '15px',
      },
      remainingList: {
        display: 'flex',
        flexDirection: 'column',
        gap: '2px',
        margin: 0,
        padding: 0,
        listStyle: 'none',
      },
      remainingItem: { display: 'flex', gap: '6px', alignItems: 'baseline' },
      remainingServes: { flex: 'none', color: T.text3, fontSize: '10px' },
      taskServes: { color: T.text3, fontSize: '11px', lineHeight: '15px', overflowWrap: 'anywhere' },
      unlinkedNote: { color: T.warnText, fontSize: '11px', lineHeight: '15px' },
      confidence: {
        flex: 'none',
        display: 'inline-flex',
        alignItems: 'center',
        padding: '0 5px',
        border: '0.5px solid ' + T.border,
        borderRadius: '4px',
        color: T.text2,
        fontSize: '10px',
        lineHeight: '14px',
        whiteSpace: 'nowrap',
      },
      emptyState: {
        display: 'flex',
        flexDirection: 'column',
        gap: '6px',
        padding: '40px 24px',
        alignItems: 'center',
        textAlign: 'center',
        color: T.text2,
      },
      emptyTitle: { color: T.text, fontSize: '14px', lineHeight: '20px', fontWeight: 600 },
      // The presentation (D113). It is the one card that asks the reader for
      // something, so it leads the view and its directions are controls, not
      // prose: a checkbox row per direction and a free-text field for anything
      // the directions miss. The rest of the view stays read-only.
      presentationTitle: {
        color: T.text,
        fontSize: '14px',
        lineHeight: '21px',
        fontWeight: 600,
        overflowWrap: 'anywhere',
      },
      presentationMeta: {
        display: 'flex',
        gap: '6px',
        flexWrap: 'wrap',
        alignItems: 'baseline',
        color: T.text3,
        fontSize: '10px',
        lineHeight: '15px',
      },
      presentationStatus: {
        flex: 'none',
        padding: '0 5px',
        border: '0.5px solid ' + T.border,
        borderRadius: '4px',
        color: T.text2,
        fontSize: '10px',
        lineHeight: '14px',
      },
      presentationBody: { display: 'flex', flexDirection: 'column', gap: '8px' },
      // The fields use the card's horizontal space: two columns when the card
      // is wide, one when it is not (auto-fit).
      presentationFields: {
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
        gap: '8px 14px',
        alignItems: 'start',
      },
      presentationCompact: { display: 'flex', flexDirection: 'column', gap: '8px', minWidth: 0 },
      presentationTextClamped: {
        display: '-webkit-box',
        WebkitLineClamp: 3,
        WebkitBoxOrient: 'vertical',
        overflow: 'hidden',
      },
      toolCardHead: {
        display: 'flex',
        alignItems: 'center',
        gap: '6px',
        color: T.text2,
        fontSize: '12px',
      },
      toolIcon: { flex: 'none', opacity: 0.85 },
      tailCard: {
        display: 'flex',
        flexDirection: 'column',
        gap: '8px',
        minWidth: 0,
        margin: '10px 0 2px',
        padding: '10px 12px',
        border: '1px solid var(--dsw-alias-border-l2)',
        borderRadius: '10px',
        background: 'var(--dsw-alias-card-fill)',
        color: T.text,
        fontSize: '13px',
        lineHeight: 1.45,
      },
      presentationBlock: { display: 'flex', flexDirection: 'column', gap: '2px', minWidth: 0 },
      presentationLabel: { color: T.text2, fontSize: '10px', lineHeight: '15px', fontWeight: 600 },
      presentationText: {
        margin: 0,
        color: T.text,
        fontSize: '12px',
        lineHeight: '18px',
        overflowWrap: 'anywhere',
        whiteSpace: 'pre-wrap',
      },
      presentationList: {
        margin: 0,
        paddingLeft: '18px',
        color: T.text,
        fontSize: '12px',
        lineHeight: '18px',
      },
      presentationItem: { overflowWrap: 'anywhere' },
      presentationHint: { color: T.text3, fontSize: '10px', lineHeight: '15px' },
      suggestionList: {
        display: 'flex',
        flexDirection: 'column',
        gap: '6px',
        margin: 0,
        padding: 0,
        listStyle: 'none',
      },
      suggestionRow: {
        display: 'flex',
        gap: '8px',
        alignItems: 'flex-start',
        padding: '7px 9px',
        border: '0.5px solid ' + T.borderSoft,
        borderRadius: T.radius,
        background: T.surface,
        cursor: 'pointer',
        minWidth: 0,
      },
      suggestionRowChecked: {
        border: '0.5px solid ' + T.business,
        background: TONE_BG.business,
      },
      suggestionCheck: { flex: 'none', marginTop: '2px', accentColor: T.business },
      settingsRow: {
        display: 'flex',
        gap: '8px',
        alignItems: 'flex-start',
        padding: '4px 0',
        cursor: 'pointer',
        minWidth: 0,
      },
      // The mode and the request button share one row: the setting is a single
      // binary choice, so a vertical list would waste the tab's width.
      settingsBar: {
        display: 'flex',
        gap: '12px',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
      },
      settingsModes: { display: 'flex', gap: '14px', alignItems: 'center', flexWrap: 'wrap' },
      settingsChoice: { display: 'flex', gap: '6px', alignItems: 'center', cursor: 'pointer' },
      suggestionBody: { minWidth: 0, display: 'flex', flexDirection: 'column', gap: '2px' },
      suggestionHead: { display: 'flex', gap: '6px', alignItems: 'baseline', minWidth: 0 },
      suggestionText: {
        color: T.text,
        fontSize: '12px',
        lineHeight: '18px',
        overflowWrap: 'anywhere',
      },
      suggestionKind: {
        flex: 'none',
        padding: '0 5px',
        border: '0.5px solid ' + T.border,
        borderRadius: '4px',
        color: T.text2,
        fontSize: '10px',
        lineHeight: '14px',
        whiteSpace: 'nowrap',
      },
      suggestionWhy: { color: T.text2, fontSize: '10px', lineHeight: '15px', overflowWrap: 'anywhere' },
      questionLabel: { color: T.text2, fontSize: '10px', lineHeight: '15px', fontWeight: 600 },
      questionInput: {
        width: '100%',
        boxSizing: 'border-box',
        minHeight: '54px',
        resize: 'vertical',
        padding: '6px 8px',
        border: '0.5px solid ' + T.border,
        borderRadius: '4px',
        background: 'transparent',
        color: T.text,
        fontSize: '12px',
        lineHeight: '18px',
        fontFamily: 'inherit',
      },
      presentationFooter: { display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' },
      sendButton: {
        flex: 'none',
        padding: '4px 12px',
        border: '0.5px solid ' + T.business,
        borderRadius: '4px',
        background: TONE_BG.business,
        color: T.text,
        fontSize: '12px',
        lineHeight: '18px',
        cursor: 'pointer',
        fontFamily: 'inherit',
      },
      sendButtonDisabled: { opacity: 0.5, cursor: 'default' },
      sendStatus: { color: T.text2, fontSize: '11px', lineHeight: '16px' },
      sendError: { color: T.error, fontSize: '11px', lineHeight: '16px', overflowWrap: 'anywhere' },
      evidenceItem: { color: T.text2, fontSize: '11px', lineHeight: '16px', overflowWrap: 'anywhere' },
      evidenceRef: {
        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
        fontSize: '10px',
        overflowWrap: 'anywhere',
      },
      // The recall block (D108). It is shown verbatim: the indentation and the
      // line breaks carry the structure (tree depth, sections), so it is a
      // wrapping `pre`, not a list. No height cap — a cap would hide the
      // material the reader opened the tab for; the view itself scrolls.
      recallText: {
        margin: 0,
        padding: '8px 10px',
        border: '0.5px solid ' + T.borderSoft,
        borderRadius: '4px',
        background: 'color-mix(in srgb, var(--dsw-alias-label-primary) 3%, transparent)',
        color: T.text,
        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
        fontSize: '11px',
        lineHeight: '18px',
        whiteSpace: 'pre-wrap',
        overflowWrap: 'anywhere',
      },
    }

    const visuallyHidden = {
      position: 'absolute',
      width: '1px',
      height: '1px',
      margin: '-1px',
      padding: 0,
      overflow: 'hidden',
      clip: 'rect(0 0 0 0)',
      whiteSpace: 'nowrap',
      border: 0,
    }
    function translate(props) {
      return typeof props.t === 'function' ? props.t : (key) => key
    }

    /**
     * The session this view is drawn for. It is the standard Session prop the
     * Conversation shell supplies to every session-scoped slot; the fallback
     * keeps the view renderable in tests and in an embedded position that only
     * carries the snapshot.
     */
    function sessionIdOf(props) {
      if (typeof props.sessionId === 'string' && props.sessionId !== '') return props.sessionId
      const session = props.session
      if (session !== null && typeof session === 'object' && typeof session.sessionId === 'string') {
        return session.sessionId
      }
      return undefined
    }

    function phrase(t, key, replacements) {
      let value = t(key)
      if (typeof value !== 'string') return key
      for (const [name, replacement] of Object.entries(replacements)) {
        value = value.replaceAll(`{${name}}`, String(replacement))
      }
      return value
    }

    function labelOr(t, key, fallback) {
      const value = t(key)
      return typeof value === 'string' && value !== key ? value : fallback
    }

    function formatAgo(value, t) {
      if (typeof value !== 'string') return ''
      const at = Date.parse(value)
      if (!Number.isFinite(at)) return ''
      const minutes = Math.floor(Math.max(0, Date.now() - at) / 60_000)
      if (minutes < 1) return t('dash.ago.justNow')
      if (minutes < 60) return phrase(t, 'dash.ago.minutes', { n: minutes })
      const hours = Math.floor(minutes / 60)
      if (hours < 24) return phrase(t, 'dash.ago.hours', { n: hours })
      return phrase(t, 'dash.ago.days', { n: Math.floor(hours / 24) })
    }

    /**
     * The commit count as a reader should see it (F1 / D105).
     *
     * `commitState: 'unavailable'` means at least one repository in the branch
     * could not be read, so the number is a lower bound. A lower bound of zero
     * is not "0 commits": it says the count could not be read, because "could
     * not read" and "none" are different facts (D79 / F4).
     */
    function commitText(investment, t) {
      const commits = typeof investment?.commits === 'number' ? investment.commits : 0
      if (investment?.commitState !== 'unavailable') return `${commits} ${t('dash.node.commits')}`
      if (commits === 0) return t('dash.node.commitsUnreadable')
      return `${commits}+ ${t('dash.node.commits')} (${t('dash.node.commitsLowerBound')})`
    }

    function kindLabel(kind, t) {
      return labelOr(t, `kind.${kind}`, kind ?? '—')
    }

    function findStatusLabel(status, t) {
      return labelOr(t, `find.status.${status}`, status ?? '—')
    }

    function confidenceLabel(confidence, t) {
      if (typeof confidence !== 'string' || confidence === '') return null
      return {
        label: labelOr(t, `dash.confidence.${confidence}`, confidence),
        hint: labelOr(t, `dash.confidence.${confidence}.hint`, ''),
      }
    }

    function StatusGlyph({ tone, glyph, size }) {
      return h(
        'span',
        {
          style: {
            ...styles.statusGlyph,
            color: TONE[tone] ?? TONE.neutral,
            fontSize: size === 'large' ? '13px' : '11px',
          },
          'aria-hidden': 'true',
        },
        glyph,
      )
    }

    function Confidence({ value, t }) {
      const info = confidenceLabel(value, t)
      if (info === null) return null
      return h(
        'span',
        { style: styles.confidence, title: info.hint === '' ? info.label : info.hint },
        info.label,
        info.hint === '' ? null : h('span', { style: visuallyHidden }, ` (${info.hint})`),
      )
    }

    function suggestionKindLabel(kind, t) {
      return labelOr(t, `dash.suggestion.${kind}`, t('dash.suggestion.other'))
    }

    /**
     * The message a selection becomes.
     *
     * It is self-contained on purpose: the agent receives it as an ordinary user
     * turn in the main chat, with no dashboard context attached, so the title and
     * revision say what is being discussed and each chosen direction is copied
     * verbatim. Nothing is paraphrased here — the words the human picked are the
     * words the agent answers.
     */
    function composeDeliberation(presentation, chosen, question) {
      const revision =
        Number.isInteger(presentation.revision) && presentation.revision > 0
          ? ` (revision ${presentation.revision})`
          : ''
      const lines = [
        `Deliberation on the presentation “${presentation.title}”${revision}.`,
      ]
      if (chosen.length > 0) {
        lines.push('', chosen.length === 1 ? 'Selected direction:' : 'Selected directions:')
        for (const suggestion of chosen) lines.push(`- ${suggestion.text}`)
      }
      if (question !== '') lines.push('', 'My question:', question)
      return lines.join('\n')
    }

    function PresentationBlock({ label, children }) {
      return h(
        'div',
        { style: styles.presentationBlock },
        h('div', { style: styles.presentationLabel }, label),
        ...children,
      )
    }

    function PresentationTextList({ items }) {
      return h(
        'ul',
        { style: styles.presentationList },
        items.map((item, index) => h('li', { key: `${index}`, style: styles.presentationItem }, item)),
      )
    }

    /**
     * The tab's presentation section is settings, not a second card (D116).
     *
     * The card belongs to the response in the chat. Here the human chooses the
     * mode, requests a presentation when one is missing, and sees the latest
     * state. The mode is changed through the host `/presentation` command, so
     * the setting and its display cannot disagree.
     */
    function PresentationSettings({ presentation, mode, t, sessionId, commandsOf }) {
      const [current, setCurrent] = React.useState(mode)
      const [saving, setSaving] = React.useState(false)
      const [requested, setRequested] = React.useState(false)
      const [error, setError] = React.useState('')

      React.useEffect(() => {
        setCurrent(mode)
      }, [mode])

      const value = presentation !== null && typeof presentation === 'object' ? presentation.value : undefined

      const change = async (next) => {
        if (saving || next === current) return
        const previous = current
        setCurrent(next)
        setSaving(true)
        setError('')
        try {
          const commands = typeof commandsOf === 'function' ? commandsOf() : undefined
          if (typeof sessionId !== 'string' || sessionId === '' || commands === undefined) {
            throw new Error(t('dash.presentation.nosession'))
          }
          const result = await commands.execute(sessionId, `/presentation ${next}`, [])
          if (result === null || typeof result !== 'object' || result.ok !== true) {
            throw new Error(result?.error?.message ?? 'command failed')
          }
          if (result.value === undefined) throw new Error('unknown or malformed command')
          if (result.value.result?.kind === 'error') throw new Error(result.value.result.text ?? 'command failed')
        } catch (cause) {
          setCurrent(previous)
          const message = cause instanceof Error ? cause.message : String(cause)
          setError(
            message === t('dash.presentation.nosession')
              ? message
              : phrase(t, 'dash.presentation.failed', { message }),
          )
        } finally {
          setSaving(false)
        }
      }

      const request = async () => {
        if (saving) return
        setSaving(true)
        setError('')
        setRequested(false)
        try {
          if (typeof sessionId !== 'string' || sessionId === '' || rootSessions === undefined) {
            throw new Error(t('dash.presentation.nosession'))
          }
          const scope = rootSessions.scope(sessionId)
          const conversation = scope === undefined ? undefined : scope.get('conversation')
          if (conversation === null || conversation === undefined || typeof conversation.send !== 'function') {
            throw new Error(t('dash.presentation.nosession'))
          }
          await conversation.send(t('dash.presentation.request.message'))
          setRequested(true)
        } catch (cause) {
          const message = cause instanceof Error ? cause.message : String(cause)
          setError(
            message === t('dash.presentation.nosession')
              ? message
              : phrase(t, 'dash.presentation.failed', { message }),
          )
        } finally {
          setSaving(false)
        }
      }

      const modes = [
        ['on', 'dash.settings.on', 'dash.settings.on.hint'],
        ['off', 'dash.settings.off', 'dash.settings.off.hint'],
      ]
      const latest =
        value === undefined || value === null
          ? t('dash.settings.none')
          : phrase(t, 'dash.settings.latest', {
              revision: value.revision,
              turn: value.turn,
            })

      const currentHint = modes.find(([id]) => id === current)?.[2]

      return h(
        'section',
        { style: styles.card, 'aria-labelledby': 'presentation-settings-heading' },
        h(
          'div',
          { style: styles.sectionHead },
          h('h2', { id: 'presentation-settings-heading', style: styles.sectionTitle }, t('dash.presentation')),
          h('span', { style: styles.sectionCount }, latest),
        ),
        h('div', { style: styles.presentationHint }, t('dash.settings.definition')),
        h(
          'div',
          { style: styles.settingsBar },
          h(
            'div',
            { style: styles.settingsModes, role: 'radiogroup', 'aria-label': t('dash.settings.mode') },
            h('span', { style: styles.presentationLabel }, t('dash.settings.mode')),
            ...modes.map(([id, label]) =>
              h(
                'label',
                { key: id, style: styles.settingsChoice },
                h('input', {
                  type: 'radio',
                  name: 'presentation-mode',
                  checked: current === id,
                  disabled: saving,
                  onChange: () => {
                    void change(id)
                  },
                  style: styles.suggestionCheck,
                }),
                h('span', { style: styles.suggestionText }, t(label)),
              ),
            ),
          ),
          h(
            'button',
            {
              type: 'button',
              onClick: request,
              disabled: saving,
              style: saving
                ? { ...styles.sendButton, ...styles.sendButtonDisabled }
                : styles.sendButton,
            },
            t('dash.presentation.request'),
          ),
        ),
        currentHint === undefined ? null : h('div', { style: styles.presentationHint }, t(currentHint)),
        saving ? h('div', { style: styles.sendStatus, role: 'status' }, t('dash.settings.saving')) : null,
        requested ? h('div', { style: styles.sendStatus, role: 'status' }, t('dash.presentation.requested')) : null,
        error !== '' ? h('div', { style: styles.sendError, role: 'alert' }, error) : null,
        h('div', { style: styles.presentationHint }, t('dash.settings.requestHint')),
      )
    }

    /**
     * The presentation and its directions (D113/D114).
     *
     * The same component draws the tab's latest presentation and each chat
     * card, so the two surfaces cannot drift apart. The human selects one or
     * more directions, may add a question of their own, and sends the result to
     * the main chat as their own message. The view keeps no copy of the
     * discussion — the chat does that.
     */
    function PresentationSection({ presentation, readState, t, sessions, sessionId, compact = false }) {
      const uid = React.useId()
      const [selected, setSelected] = React.useState([])
      const [question, setQuestion] = React.useState('')
      const [sending, setSending] = React.useState(false)
      const [sent, setSent] = React.useState(false)
      const [requested, setRequested] = React.useState(false)
      const [error, setError] = React.useState('')

      const value = presentation !== null && typeof presentation === 'object' ? presentation.value : undefined
      const state =
        (typeof readState?.presentation === 'string' ? readState.presentation : undefined) ??
        (presentation !== null && typeof presentation === 'object' ? presentation.state : undefined) ??
        'missing'
      const suggestions = Array.isArray(value?.suggestions) ? value.suggestions : []
      const chosen = suggestions.filter((suggestion) => selected.includes(suggestion.id))
      const canSend = !sending && (chosen.length > 0 || question.trim() !== '')

      const toggle = (id) => {
        setSent(false)
        setError('')
        setSelected((current) =>
          current.includes(id) ? current.filter((entry) => entry !== id) : [...current, id],
        )
      }

      const sendMessage = async (message, onSent) => {
        setSending(true)
        setError('')
        setSent(false)
        setRequested(false)
        try {
          // The conversation service is scope-addressed: the session's own scope
          // is what tells `send` which chat to queue the message into. Without a
          // scope the view says so instead of guessing another session.
          if (typeof sessionId !== 'string' || sessionId === '' || sessions === undefined) {
            throw new Error(t('dash.presentation.nosession'))
          }
          const scope = sessions.scope(sessionId)
          const conversation = scope === undefined ? undefined : scope.get('conversation')
          if (conversation === null || conversation === undefined || typeof conversation.send !== 'function') {
            throw new Error(t('dash.presentation.nosession'))
          }
          await conversation.send(message)
          onSent()
        } catch (cause) {
          const message = cause instanceof Error ? cause.message : String(cause)
          setError(
            message === t('dash.presentation.nosession')
              ? message
              : phrase(t, 'dash.presentation.failed', { message }),
          )
        } finally {
          setSending(false)
        }
      }

      const send = async () => {
        if (!canSend) return
        await sendMessage(composeDeliberation(value, chosen, question.trim()), () => {
          setSelected([])
          setQuestion('')
          setSent(true)
        })
      }

      // The manual path when the presentation is not in the response: ask the
      // agent for one. The request is an ordinary user turn (D115).
      const request = async () => {
        if (sending) return
        await sendMessage(t('dash.presentation.request.message'), () => setRequested(true))
      }

      const emptyRow = (text) => h('div', { style: styles.empty }, text)
      let body
      if (state === 'error') {
        body = emptyRow(t('dash.readError'))
      } else if (value === undefined || value === null) {
        body = h(
          React.Fragment,
          null,
          emptyRow(t('dash.presentation.none')),
          h('div', { style: styles.presentationHint }, t('dash.presentation.none.hint')),
          h(
            'div',
            { style: styles.presentationFooter },
            h(
              'button',
              {
                type: 'button',
                onClick: request,
                disabled: sending,
                style: sending
                  ? { ...styles.sendButton, ...styles.sendButtonDisabled }
                  : styles.sendButton,
              },
              sending ? t('dash.presentation.requesting') : t('dash.presentation.request'),
            ),
            requested
              ? h('span', { style: styles.sendStatus, role: 'status' }, t('dash.presentation.requested'))
              : null,
            error !== '' ? h('span', { style: styles.sendError, role: 'alert' }, error) : null,
          ),
        )
      } else {
        // Header lines, then the fields in a responsive grid (the card is wide
        // in the chat, so a vertical stack wastes the horizontal space), then
        // the controls that span the full width.
        const blocks = []
        const fields = []
        const controls = []
        blocks.push(
          h(
            'div',
            { key: 'meta', style: styles.presentationMeta },
            value.status === 'settled'
              ? h('span', { style: styles.presentationStatus }, t('dash.presentation.settled'))
              : null,
            Number.isInteger(value.revision) && value.revision > 0
              ? h('span', null, phrase(t, 'dash.presentation.revision', { n: value.revision }))
              : null,
          ),
        )
        blocks.push(h('div', { key: 'title', style: styles.presentationTitle }, value.title))
        fields.push(
          h(PresentationBlock, { key: 'problem', label: t('dash.presentation.problem') }, [
            h(
              'p',
              {
                key: 'p',
                style: compact
                  ? { ...styles.presentationText, ...styles.presentationTextClamped }
                  : styles.presentationText,
                title: compact ? value.problem : undefined,
              },
              value.problem,
            ),
          ]),
        )
        if (typeof value.criterion === 'string' && value.criterion !== '') {
          fields.push(
            h(PresentationBlock, { key: 'criterion', label: t('dash.presentation.criterion') }, [
              h('p', { key: 'p', style: styles.presentationText }, value.criterion),
            ]),
          )
        }
        if (typeof value.proposal === 'string' && value.proposal !== '') {
          fields.push(
            h(PresentationBlock, { key: 'proposal', label: t('dash.presentation.proposal') }, [
              h('p', { key: 'p', style: styles.presentationText }, value.proposal),
            ]),
          )
        }
        if (typeof value.underOtherCriterion === 'string' && value.underOtherCriterion !== '') {
          fields.push(
            h(PresentationBlock, { key: 'underOtherCriterion', label: t('dash.presentation.underOtherCriterion') }, [
              h('p', { key: 'p', style: styles.presentationText }, value.underOtherCriterion),
            ]),
          )
        }
        for (const [key, label] of [
          ['assumptions', 'dash.presentation.assumptions'],
          ['consequences', 'dash.presentation.consequences'],
          ['uncertainties', 'dash.presentation.uncertainties'],
        ]) {
          const items = Array.isArray(value[key]) ? value[key] : []
          if (items.length === 0) continue
          fields.push(
            h(PresentationBlock, { key, label: t(label) }, [h(PresentationTextList, { key: 'l', items })]),
          )
        }
        const evidence = Array.isArray(value.evidence) ? value.evidence : []
        if (evidence.length > 0) {
          fields.push(
            h(PresentationBlock, { key: 'evidence', label: t('dash.presentation.evidence') }, [
              h(
                'ul',
                { key: 'l', style: styles.suggestionList },
                evidence.map((item, index) =>
                  h(
                    'li',
                    { key: `${index}`, style: styles.evidenceItem },
                    h('span', { style: styles.evidenceRef }, `${item.kind}: ${item.ref}`),
                    item.excerpt === undefined ? null : h('div', null, item.excerpt),
                  ),
                ),
              ),
            ]),
          )
        }
        if (typeof value.notes === 'string' && value.notes !== '') {
          fields.push(
            h(PresentationBlock, { key: 'notes', label: t('dash.presentation.notes') }, [
              h('p', { key: 'p', style: styles.presentationText }, value.notes),
            ]),
          )
        }

        const directionsId = `${uid}-directions`
        const questionId = `${uid}-question`
        controls.push(
          h(
            'div',
            { key: 'directions', style: styles.presentationBlock },
            h('div', { id: directionsId, style: styles.presentationLabel }, t('dash.presentation.directions')),
            h(
              'ul',
              { style: styles.suggestionList, role: 'group', 'aria-labelledby': directionsId },
              suggestions.map((suggestion) => {
                const checked = selected.includes(suggestion.id)
                return h(
                  'li',
                  { key: suggestion.id },
                  h(
                    'label',
                    {
                      style: checked
                        ? { ...styles.suggestionRow, ...styles.suggestionRowChecked }
                        : styles.suggestionRow,
                    },
                    h('input', {
                      type: 'checkbox',
                      checked,
                      onChange: () => toggle(suggestion.id),
                      style: styles.suggestionCheck,
                    }),
                    h(
                      'span',
                      { style: styles.suggestionBody },
                      h(
                        'span',
                        { style: styles.suggestionHead },
                        h('span', { style: styles.suggestionKind }, suggestionKindLabel(suggestion.kind, t)),
                        h('span', { style: styles.suggestionText }, suggestion.text),
                      ),
                      typeof suggestion.why === 'string' && suggestion.why !== ''
                        ? h('span', { style: styles.suggestionWhy }, suggestion.why)
                        : null,
                    ),
                  ),
                )
              }),
            ),
            h('div', { style: styles.presentationHint }, t('dash.presentation.directions.hint')),
          ),
          h(
            'div',
            { key: 'question', style: styles.presentationBlock },
            h('label', { htmlFor: questionId, style: styles.questionLabel }, t('dash.presentation.question')),
            h('textarea', {
              id: questionId,
              style: styles.questionInput,
              value: question,
              placeholder: t('dash.presentation.question.placeholder'),
              onChange: (event) => {
                setQuestion(event.target.value)
                setSent(false)
              },
            }),
          ),
          h(
            'div',
            { key: 'footer', style: styles.presentationFooter },
            h(
              'button',
              {
                type: 'button',
                onClick: send,
                disabled: !canSend,
                style: canSend
                  ? styles.sendButton
                  : { ...styles.sendButton, ...styles.sendButtonDisabled },
              },
              sending ? t('dash.presentation.sending') : t('dash.presentation.send'),
            ),
            sent ? h('span', { style: styles.sendStatus, role: 'status' }, t('dash.presentation.sent')) : null,
            error !== '' ? h('span', { style: styles.sendError, role: 'alert' }, error) : null,
          ),
        )
        body = h(
          'div',
          { style: styles.presentationBody },
          ...blocks,
          fields.length > 0 ? h('div', { style: styles.presentationFields }, fields) : null,
          ...controls,
        )
      }

      return h(
        compact ? 'div' : 'section',
        {
          style: compact ? styles.presentationCompact : styles.card,
          ...(compact ? {} : { 'aria-labelledby': `${uid}-heading` }),
        },
        compact
          ? null
          : h(
              'div',
              { style: styles.sectionHead },
              h('h2', { id: `${uid}-heading`, style: styles.sectionTitle }, t('dash.presentation')),
              value !== undefined && value !== null && suggestions.length > 0
                ? h(
                    'span',
                    { style: styles.sectionCount },
                    phrase(t, 'dash.presentation.directionCount', { n: suggestions.length }),
                  )
                : null,
            ),
        compact ? null : h('div', { style: styles.presentationHint }, t('dash.presentation.definition')),
        body,
      )
    }

    /**
     * One response's presentation, drawn after that response's final answer.
     *
     * The turn tail is the visible place: a tool row lives inside the collapsed
     * process group, where a card would not be seen. The projection keeps each
     * turn's presentation, so an older response keeps its card after a later one
     * publishes. It carries the same picker as the tab.
     */
    function PresentationTail({ turn, useProjection, t, sessionId }) {
      const data = useProjection('dashboard')
      if (turn === null || typeof turn !== 'object' || typeof turn.turn !== 'number') return null
      // The tail is the completed response's own place; a turn still running has
      // no card yet, and the tab keeps showing the latest one it already has.
      if (turn.end === undefined) return null
      const value = data?.presentations?.[String(turn.turn)]
      if (value === null || value === undefined) return null
      return h(
        'div',
        { style: styles.tailCard, 'data-presentation-turn': turn.turn },
        h(
          'div',
          { style: styles.toolCardHead },
          presentationIcon(),
          h('span', null, t('dash.card.title')),
          value.status === 'settled'
            ? h('span', { style: styles.presentationStatus }, t('dash.presentation.settled'))
            : null,
        ),
        h(PresentationSection, {
          presentation: { state: 'ready', value },
          readState: { presentation: 'ready' },
          t,
          sessions: rootSessions,
          sessionId: sessionIdOf({ sessionId }),
          compact: true,
        }),
      )
    }

    /**
     * The presentation block is data, not prose: the turn tail draws the card
     * from the projection, so the raw block is hidden in the message (D115).
     */
    function PresentationFence() {
      return null
    }

    function presentationIcon() {
      return h(
        'svg',
        {
          width: 14,
          height: 14,
          viewBox: '0 0 16 16',
          fill: 'none',
          'aria-hidden': true,
          style: styles.toolIcon,
        },
        h('rect', { x: 2.5, y: 2.5, width: 11, height: 11, rx: 2.5, stroke: 'currentColor', strokeWidth: 1.4 }),
        h('path', { d: 'M5 6h6M5 8.5h6M5 11h3.5', stroke: 'currentColor', strokeWidth: 1.4, strokeLinecap: 'round' }),
      )
    }

    function FindingsSection({ findings, readState, t }) {
      const state = readState?.findings ?? 'missing'
      const open = Array.isArray(findings?.open) ? findings.open : []
      const total = typeof findings?.total === 'number' ? findings.total : 0
      const stale = typeof findings?.stale === 'number' ? findings.stale : 0
      const count = state === 'ready' ? String(open.length) : '—'
      const emptyRow = (text) => h('div', { style: styles.empty }, text)
      let body
      if (state === 'error') {
        body = emptyRow(t('dash.readError'))
      } else if (state === 'missing') {
        body = emptyRow(t('dash.notRecorded'))
      } else if (open.length === 0 && total === 0) {
        body = emptyRow(t('dash.noFindingsRecorded'))
      } else if (open.length === 0) {
        body = h(
          'div',
          { style: styles.empty },
          h(StatusGlyph, { tone: 'success', glyph: '✓' }),
          ' ',
          t('dash.noOpen'),
        )
      } else {
        body = h(
          'ul',
          { style: styles.findingsList },
          open.map((finding) =>
            h(
              'li',
              { key: finding.id, style: styles.findingRow },
              h(
                'span',
                {
                  style: {
                    ...styles.priority,
                    color: PRIORITY_COLOR[finding.priority] ?? T.text2,
                    background: TONE_BG[PRIORITY_TONE[finding.priority] ?? 'neutral'],
                    border: `0.5px solid ${TONE_BORDER[PRIORITY_TONE[finding.priority] ?? 'neutral']}`,
                  },
                },
                finding.priority ?? '—',
              ),
              h(
                'div',
                { style: styles.findingBody },
                h('div', { style: styles.findingTitle }, finding.title ?? finding.id),
                h(
                  'div',
                  { style: styles.findingMeta },
                  h('span', null, kindLabel(finding.kind, t)),
                  h('span', null, '·'),
                  h('span', null, `${finding.ageDays ?? 0}${t('dash.days')}`),
                  finding.status === undefined || finding.status === 'open'
                    ? null
                    : h('span', null, `· ${findStatusLabel(finding.status, t)}`),
                  (finding.ageDays ?? 0) > STALE_DAYS
                    ? h('span', { style: { color: T.warnText } }, `· ${t('dash.stale')}`)
                    : null,
                ),
              ),
            ),
          ),
        )
      }
      return h(
        'section',
        { style: styles.card, 'aria-label': t('dash.findings') },
        h(
          'div',
          { style: styles.sectionHead },
          h('h2', { style: styles.sectionTitle }, t('dash.findings')),
          h('span', { style: styles.sectionCount }, count),
          state === 'ready' && stale > 0
            ? h(
                'span',
                { style: { ...styles.sectionCount, color: T.warnText, marginLeft: 'auto' } },
                `${t('dash.stale')} ${stale}`,
              )
            : null,
        ),
        body,
      )
    }

    // ---- Radial objective tree (D85 Stage 2) ------------------------------
    //
    // The root sits at the centre; each objective is placed on a ring by depth
    // and sized by `weightMin` (active tasks + open findings). The current path
    // is drawn, so the position is read from the shape instead of a label. A
    // click opens the node's work: its tasks, its open findings, the
    // implementation paths and the docs. Nothing here is a verdict: no score,
    // no threshold, no "this branch is wrong" (D85 / D86).

    /**
     * The recall block: the text a session starts from (D108).
     *
     * It is read from the model plugin's service, not assembled here: the block
     * is what the input actually received, so the card and the prompt cannot
     * disagree about the budget, the ordering or the wording. That is also why
     * the text is shown verbatim instead of being redrawn as chips or a tree —
     * a reader who checks this card is checking the injection itself.
     *
     * The per-session bird's-eye check is not part of this text: the prompt
     * spends it once per reader, and a read-only card must not spend it. The
     * definition line says so, because an absent section would otherwise read
     * as an absent check.
     *
     * "not installed", "nothing recorded" and "could not read" stay apart (F4):
     * the card names which one it is instead of showing an empty block.
     */
    function RecallSection({ recall, t }) {
      const state = recall?.state ?? 'unavailable'
      const text = typeof recall?.text === 'string' ? recall.text : ''
      const emptyRow = (message) => h('div', { style: styles.empty }, message)

      let body
      if (state === 'unavailable') {
        body = emptyRow(t('dash.model.unavailable'))
      } else if (state === 'error') {
        body = emptyRow(
          typeof recall?.message === 'string' && recall.message !== ''
            ? recall.message
            : t('dash.readError'),
        )
      } else if (state !== 'ready' || text === '') {
        body = emptyRow(t('dash.recall.empty'))
      } else {
        body = h('pre', { style: styles.recallText }, text)
      }

      return h(
        'section',
        { style: styles.card, 'aria-label': t('dash.recall') },
        h(
          'div',
          { style: styles.sectionHead },
          h('h2', { style: styles.sectionTitle }, t('dash.recall')),
        ),
        state === 'ready' && text !== ''
          ? h('div', { style: styles.definition }, t('dash.recall.definition'))
          : null,
        body,
      )
    }

    const TREE = { w: 600, h: 520, cx: 300, cy: 260, ring: 110, step: 80 }
    const TREE_ZOOM = { min: 0.6, max: 2.5 }

    function treeKey(subject) {
      return String(subject ?? '').toLowerCase()
    }

    function treeParentKey(subject) {
      const parts = String(subject ?? '').split('/')
      if (parts.length <= 1) return null
      parts.pop()
      return parts.join('/')
    }

    function treeShortKey(subject) {
      if (treeKey(subject) === 'objective') return 'objective'
      const parts = String(subject ?? '').split('/')
      return parts[parts.length - 1]
    }

    // The label is a key, not the objective sentence: the ring is read by shape,
    // and the full value is in the panel and the accessible name. Long keys are
    // cut so they stay inside the drawing (D85).
    function treeLabelText(subject, depth) {
      const key = treeShortKey(subject)
      // The outer ring has less horizontal room, so means nodes cut sooner.
      const max = (depth ?? 0) >= 2 ? 12 : 16
      return key.length > max ? `${key.slice(0, max - 1)}…` : key
    }

    // Size is investment, not open work: a finished branch keeps the size of what
    // it took, and a big branch is not called drift (D89). The scale is relative
    // and square-rooted, so the largest branch fills the drawing, a branch with
    // no recorded work stays small, and the middle keeps its differences.
    function treeWeight(node) {
      return node?.investment?.total ?? 0
    }

    function treeRadius(node, ceiling) {
      const weight = Math.max(0, treeWeight(node))
      const top = Math.max(1, ceiling)
      return Math.min(22, Math.max(7, 7 + 15 * Math.sqrt(weight / top)))
    }

    function polar(radius, angle) {
      return { x: TREE.cx + radius * Math.cos(angle), y: TREE.cy + radius * Math.sin(angle) }
    }

    function buildRadialTree(nodes, collapsed) {
      const byKey = new Map()
      for (const node of nodes) byKey.set(treeKey(node.subject), node)
      const children = new Map()
      let root = null
      for (const node of nodes) {
        const key = treeKey(node.subject)
        // The projection carries the parent in the drawn tree (D88): objectives
        // by subject path, means nodes by the objective they serve.
        const parent =
          typeof node.parent === 'string' && node.parent !== '' ? node.parent : treeParentKey(key)
        if (parent !== null && parent !== undefined && byKey.has(parent)) {
          if (!children.has(parent)) children.set(parent, [])
          children.get(parent).push(node)
        } else if ((node.depth ?? 0) === 0) {
          root = node
        }
      }
      const placed = []
      if (root === null) return { placed, byKey, children, root }
      const openChildren = (node) =>
        collapsed.has(treeKey(node.subject)) ? [] : children.get(treeKey(node.subject)) ?? []
      const leafCount = (node) => {
        const kids = openChildren(node)
        if (kids.length === 0) return 1
        return kids.reduce((sum, kid) => sum + leafCount(kid), 0)
      }
      const place = (node, depth, start, end) => {
        const angle = (start + end) / 2
        const radius = depth === 0 ? 0 : TREE.ring + (depth - 1) * TREE.step
        placed.push({ node, depth, angle, radius })
        const kids = openChildren(node)
        if (kids.length === 0) return
        const total = kids.reduce((sum, kid) => sum + leafCount(kid), 0)
        let from = start
        for (const kid of kids) {
          const span = ((end - start) * leafCount(kid)) / total
          place(kid, depth + 1, from, from + span)
          from += span
        }
      }
      place(root, 0, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2)
      return { placed, byKey, children, root }
    }

    function NodeDetail({ node, nodes, tasks, findings, t, onClose }) {
      const paths = Array.isArray(node.paths) ? node.paths : []
      const docs = Array.isArray(node.docs) ? node.docs : []
      const milestones = Array.isArray(node.milestones) ? node.milestones : []
      const acceptance = node.acceptance ?? { done: 0, total: 0 }
      const investment = node.investment ?? { tasks: 0, findings: 0, commits: 0, docs: 0, total: 0 }
      const stale = new Set(Array.isArray(node.stale) ? node.stale : [])
      const commitErrors = new Set(Array.isArray(node.commitErrors) ? node.commitErrors : [])
      const lastActivity = typeof node.lastActivity === 'string' ? node.lastActivity : null
      const key = treeKey(node.subject)
      const requires = Array.isArray(node.requires) ? node.requires : []
      const verifies = Array.isArray(node.verifies) ? node.verifies : []
      const serves = typeof node.serves === 'string' && node.serves !== '' ? node.serves : null
      // The reverse edges are the question a reader actually asks: if I remove
      // this, what stops working? (D88)
      const requiredBy = nodes
        .filter((candidate) =>
          (Array.isArray(candidate.requires) ? candidate.requires : []).some(
            (ref) => treeKey(ref) === key,
          ),
        )
        .map((candidate) => treeKey(candidate.subject))
      const verifiedBy = nodes
        .filter((candidate) =>
          (Array.isArray(candidate.verifies) ? candidate.verifies : []).some(
            (ref) => treeKey(ref) === key,
          ),
        )
        .map((candidate) => treeKey(candidate.subject))
      const edgeLine = (label, values) =>
        values.length === 0
          ? null
          : h('div', { style: styles.nodeEdgeLine }, `${label}: ${values.join(', ')}`)
      const hasAny =
        tasks.length > 0 ||
        findings.length > 0 ||
        paths.length > 0 ||
        docs.length > 0 ||
        milestones.length > 0 ||
        acceptance.total > 0 ||
        serves !== null ||
        requires.length > 0 ||
        verifies.length > 0 ||
        requiredBy.length > 0 ||
        verifiedBy.length > 0
      const list = (title, items) =>
        h(
          'div',
          { style: styles.nodeSection },
          h('div', { style: styles.nodeSectionTitle }, title),
          h('ul', { style: styles.nodeList }, items),
        )
      return h(
        'div',
        { style: styles.nodePanel, 'aria-label': node.subject },
        h(
          'div',
          { style: styles.nodePanelHead },
          h('span', { style: styles.nodeKey }, node.subject),
          h(Confidence, { value: node.confidence, t }),
          h(
            'button',
            {
              type: 'button',
              onClick: onClose,
              title: t('dash.node.close'),
              'aria-label': t('dash.node.close'),
              style: { ...styles.treeButton, marginLeft: 'auto' },
            },
            '×',
          ),
        ),
        h('div', { style: styles.nodeValue }, node.value),
        typeof node.description === 'string' && node.description !== ''
          ? h('div', { style: styles.findingMeta }, node.description)
          : null,
        edgeLine(t('dash.edge.serves'), serves === null ? [] : [serves]),
        edgeLine(t('dash.edge.breaks'), requiredBy),
        edgeLine(t('dash.edge.requires'), requires),
        edgeLine(t('dash.edge.verifies'), verifiedBy),
        edgeLine(t('dash.edge.targets'), verifies),
        // Investment and acceptance are two observations, never one score
        // (D89): what was poured in, and how much of the recorded acceptance is
        // met. The reader compares them.
        h(
          'div',
          { style: styles.nodeEdgeLine },
          `${t('dash.node.investment')}: ${investment.tasks} ${t('dash.tasks')} · ` +
            `${investment.findings} ${t('dash.nodeFindings')} · ` +
            `${commitText(investment, t)} · ${investment.docs} ${t('dash.node.docs')}`,
        ),
        lastActivity === null
          ? null
          : h(
              'div',
              { style: styles.nodeEdgeLine },
              `${t('dash.node.lastActivity')}: ${formatAgo(lastActivity, t)}`,
            ),
        h(
          'div',
          { style: styles.nodeSection },
          h(
            'div',
            { style: styles.nodeSectionTitle },
            `${t('dash.node.acceptance')} ${acceptance.done}/${acceptance.total}`,
          ),
          milestones.length > 0
            ? h(
                'ul',
                { style: styles.nodeList },
                milestones.map((milestone, index) =>
                  h(
                    'li',
                    { key: `milestone-${index}`, style: styles.nodeItem },
                    h(
                      'span',
                      {
                        style: {
                          flex: 'none',
                          color: milestone.done ? T.text2 : T.text3,
                        },
                      },
                      milestone.done ? '●' : '○',
                    ),
                    h('span', null, milestone.text),
                    milestone.at === undefined
                      ? null
                      : h('span', { style: styles.findingMeta }, milestone.at),
                  ),
                ),
              )
            : h(
                'div',
                { style: styles.empty },
                acceptance.total > 0
                  ? `${t('dash.node.branchAcceptance')}: ${acceptance.done}/${acceptance.total}`
                  : t('dash.node.noAcceptance'),
              ),
        ),
        tasks.length > 0
          ? list(
              t('dash.node.tasks'),
              tasks.map((task) =>
                h(
                  'li',
                  { key: task.id, style: styles.nodeItem },
                  h(
                    'span',
                    { style: { flex: 'none', color: task.current ? T.business : T.text3 } },
                    task.current ? '●' : '○',
                  ),
                  h('span', null, task.value),
                ),
              ),
            )
          : null,
        findings.length > 0
          ? list(
              t('dash.node.findings'),
              findings.map((finding) =>
                h(
                  'li',
                  { key: finding.id, style: styles.nodeItem },
                  h(
                    'span',
                    {
                      style: {
                        ...styles.priority,
                        color: PRIORITY_COLOR[finding.priority] ?? T.text2,
                        background: TONE_BG[PRIORITY_TONE[finding.priority] ?? 'neutral'],
                      },
                    },
                    finding.priority,
                  ),
                  h('span', null, finding.title),
                ),
              ),
            )
          : null,
        paths.length > 0
          ? list(
              t('dash.node.paths'),
              paths.map((path) =>
                h(
                  'li',
                  { key: path, style: styles.nodeItem },
                  h('code', { style: styles.nodeCode }, path),
                  stale.has(path)
                    ? h('span', { style: styles.findingMeta }, ` · ${t('dash.node.stale')}`)
                    : null,
                  commitErrors.has(path)
                    ? h(
                        'span',
                        { style: styles.findingMeta },
                        ` · ${t('dash.node.commitsUnreadable')}`,
                      )
                    : null,
                ),
              ),
            )
          : null,
        docs.length > 0
          ? list(
              t('dash.node.docs'),
              docs.map((path) =>
                h(
                  'li',
                  { key: path, style: styles.nodeItem },
                  h('code', { style: styles.nodeCode }, path),
                  stale.has(path)
                    ? h('span', { style: styles.findingMeta }, ` · ${t('dash.node.stale')}`)
                    : null,
                ),
              ),
            )
          : null,
        hasAny ? null : h('div', { style: styles.empty }, t('dash.node.empty')),
      )
    }

    function ObjectiveTree({ objective, currentTask, remaining, findings, t }) {
      const nodes = Array.isArray(objective?.nodes) ? objective.nodes : []
      const [selected, setSelected] = React.useState(null)
      const [focused, setFocused] = React.useState(null)
      const [collapsed, setCollapsed] = React.useState(() => new Set())
      const [query, setQuery] = React.useState('')
      const [zoom, setZoom] = React.useState(1)
      const [pan, setPan] = React.useState({ x: 0, y: 0 })
      const dragRef = React.useRef(null)
      const nodeRefs = React.useRef(new Map())

      const tree = buildRadialTree(nodes, collapsed)
      const currentKey = treeKey(currentTask?.serves)
      const needle = query.trim().toLowerCase()
      const matchKeys = new Set(
        needle === ''
          ? []
          : tree.placed
              .filter(({ node }) =>
                `${node.subject} ${node.value ?? ''}`.toLowerCase().includes(needle),
              )
              .map(({ node }) => treeKey(node.subject)),
      )
      const selectedNode =
        selected === null
          ? null
          : tree.placed.find(({ node }) => treeKey(node.subject) === selected)?.node ?? null
      const openFindings = Array.isArray(findings?.open) ? findings.open : []
      const otherTasks = Array.isArray(remaining) ? remaining : []

      const tasksOf = (subject) => {
        const key = treeKey(subject)
        const list = []
        if (
          currentTask !== null &&
          currentTask !== undefined &&
          treeKey(currentTask.serves) === key
        ) {
          list.push({ id: currentTask.id, value: currentTask.value, current: true })
        }
        for (const task of otherTasks) {
          if (treeKey(task.serves) === key) {
            list.push({ id: task.id, value: task.value, current: false })
          }
        }
        return list
      }
      const findingsOf = (subject) => {
        const key = treeKey(subject)
        return openFindings.filter((finding) => treeKey(finding.node) === key)
      }

      const parentOf = (key) => {
        const node = tree.byKey.get(key)
        if (node !== undefined && typeof node.parent === 'string' && node.parent !== '') {
          return node.parent
        }
        return treeParentKey(key)
      }

      const visibleChildren = (key) =>
        tree.placed
          .filter((item) => treeParentKey(treeKey(item.node.subject)) === key)
          .map((item) => treeKey(item.node.subject))

      const focusNode = (key) => {
        const element = nodeRefs.current.get(key)
        if (element !== undefined && element !== null && typeof element.focus === 'function') {
          element.focus()
        }
      }

      const moveFocus = (event, key) => {
        const parent = parentOf(key)
        let next = null
        if (event.key === 'ArrowUp') {
          next = parent
        } else if (event.key === 'ArrowDown') {
          next = visibleChildren(key)[0] ?? null
        } else if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
          const siblings = parent === null ? [key] : visibleChildren(parent)
          const index = siblings.indexOf(key)
          next =
            event.key === 'ArrowRight'
              ? siblings[index + 1] ?? null
              : index > 0
                ? siblings[index - 1]
                : null
        }
        if (next !== null && next !== undefined && next !== key) {
          event.preventDefault()
          focusNode(next)
        }
      }

      const toggleCollapsed = (key) => {
        setCollapsed((current) => {
          const next = new Set(current)
          if (next.has(key)) next.delete(key)
          else next.add(key)
          return next
        })
      }

      const zoomBy = (factor) =>
        setZoom((value) => {
          const next = Math.round(value * factor * 100) / 100
          return Math.min(TREE_ZOOM.max, Math.max(TREE_ZOOM.min, next))
        })

      const onPointerDown = (event) => {
        if (typeof event.button === 'number' && event.button !== 0) return
        // A drag that starts on a node would capture the pointer and retarget
        // the click to the canvas, so the node's click would never fire. Pan
        // only from the background.
        const target = event.target
        if (
          target !== null &&
          typeof target.closest === 'function' &&
          target.closest('[role="treeitem"]') !== null
        ) {
          return
        }
        dragRef.current = { x: event.clientX, y: event.clientY, panX: pan.x, panY: pan.y }
        if (typeof event.currentTarget.setPointerCapture === 'function') {
          try {
            event.currentTarget.setPointerCapture(event.pointerId)
          } catch {
            // A synthetic event has no pointer to capture; the drag still works
            // while the pointer stays over the tree.
          }
        }
      }
      const onPointerMove = (event) => {
        const drag = dragRef.current
        if (drag === null) return
        setPan({
          x: drag.panX + (event.clientX - drag.x),
          y: drag.panY + (event.clientY - drag.y),
        })
      }
      const onPointerUp = () => {
        dragRef.current = null
      }

      const edges = []
      const marks = []
      const maxWeight = tree.placed.reduce((max, item) => Math.max(max, treeWeight(item.node)), 0)
      for (const item of tree.placed) {
        const key = treeKey(item.node.subject)
        const point = polar(item.radius, item.angle)
        const parent = parentOf(key)
        if (parent !== null) {
          const parentItem = tree.placed.find(
            (candidate) => treeKey(candidate.node.subject) === parent,
          )
          if (parentItem !== undefined) {
            const from = polar(parentItem.radius, parentItem.angle)
            const onPath = item.node.current === true && parentItem.node.current === true
            edges.push(
              h('line', {
                key: `edge-${key}`,
                x1: from.x,
                y1: from.y,
                x2: point.x,
                y2: point.y,
                style: onPath ? styles.treeEdgeCurrent : styles.treeEdge,
              }),
            )
          }
        }
        const radius = treeRadius(item.node, maxWeight)
        const acceptance = item.node.acceptance ?? { done: 0, total: 0 }
        const investment = item.node.investment ?? { total: 0 }
        const circumference = 2 * Math.PI * (radius + 3)
        const cos = Math.cos(item.angle)
        const sin = Math.sin(item.angle)
        const labelRadius = item.radius + radius + 10
        const labelX = item.radius === 0 ? TREE.cx : TREE.cx + labelRadius * cos
        const labelY = item.radius === 0 ? TREE.cy + radius + 16 : TREE.cy + labelRadius * sin + 4
        const anchor = item.radius === 0 ? 'middle' : cos > 0.35 ? 'start' : cos < -0.35 ? 'end' : 'middle'
        const onPath = item.node.current === true
        const isCurrent = currentKey !== '' && key === currentKey
        const isSelected = selected === key
        const isMatch = matchKeys.has(key)
        const dim = needle !== '' && !isMatch
        const childCount = (tree.children.get(key) ?? []).length
        const label = treeShortKey(item.node.subject)
        const labelText = treeLabelText(item.node.subject, item.depth)
        marks.push(
          h(
            'g',
            {
              key,
              ref: (element) => {
                if (element === null || element === undefined) nodeRefs.current.delete(key)
                else nodeRefs.current.set(key, element)
              },
              role: 'treeitem',
              tabIndex: 0,
              'aria-level': item.depth + 1,
              'aria-selected': isSelected,
              'aria-expanded': childCount > 0 ? !collapsed.has(key) : undefined,
              'aria-label': `${label} (${item.node.kind === 'component' ? t('dash.kind.component') : t('dash.kind.objective')}): ${item.node.value ?? ''} — ${item.node.tasks ?? 0} ${t('dash.tasks')}, ${item.node.findings ?? 0} ${t('dash.nodeFindings')} · ${t('dash.node.investment')} ${investment.total}${investment.commitState === 'unavailable' ? ` (${t('dash.node.commitsLowerBound')})` : ''} · ${t('dash.node.acceptance')} ${acceptance.done}/${acceptance.total}${onPath ? ` · ${t('dash.currentPath')}` : ''}`,
              style: { cursor: 'pointer', opacity: dim ? 0.3 : 1 },
              onClick: () => setSelected(key),
              onDoubleClick: () => {
                if (childCount > 0) toggleCollapsed(key)
              },
              onFocus: () => setFocused(key),
              onBlur: () => setFocused((value) => (value === key ? null : value)),
              onKeyDown: (event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault()
                  setSelected(key)
                } else if (event.key === 'Escape') {
                  setSelected(null)
                } else {
                  moveFocus(event, key)
                }
              },
            },
            h('circle', { cx: point.x, cy: point.y, r: Math.max(radius + 6, 12), fill: 'transparent' }),
            focused === key
              ? h('circle', {
                  cx: point.x,
                  cy: point.y,
                  r: radius + 6,
                  fill: 'none',
                  stroke: T.business,
                  strokeWidth: 1,
                  strokeDasharray: '3 2',
                })
              : null,
            h('circle', {
              cx: point.x,
              cy: point.y,
              r: radius,
              fill: onPath
                ? NODE_FILL_CURRENT
                : item.node.kind === 'component'
                  ? NODE_FILL_COMPONENT
                  : NODE_FILL,
              stroke: isSelected || isMatch ? T.business : onPath ? NODE_STROKE_CURRENT : NODE_STROKE,
              strokeWidth: isSelected ? 2 : onPath ? 1.5 : 1,
            }),
            // Acceptance ring (D89): the share of the branch's recorded
            // acceptance items that are met. It is a record, not a status: the
            // colour is the neutral label colour, never a verdict colour.
            acceptance.total > 0
              ? h('circle', {
                  key: 'acceptance-track',
                  cx: point.x,
                  cy: point.y,
                  r: radius + 3,
                  fill: 'none',
                  stroke: T.track,
                  strokeWidth: 2,
                })
              : null,
            acceptance.total > 0
              ? h('circle', {
                  key: 'acceptance-done',
                  cx: point.x,
                  cy: point.y,
                  r: radius + 3,
                  fill: 'none',
                  stroke: T.text2,
                  strokeWidth: 2,
                  strokeDasharray: `${(acceptance.done / acceptance.total) * circumference} ${circumference}`,
                  transform: `rotate(-90 ${point.x} ${point.y})`,
                })
              : null,
            isCurrent
              ? h('circle', {
                  cx: point.x,
                  cy: point.y,
                  r: radius + 4,
                  fill: 'none',
                  stroke: T.business,
                  strokeWidth: 1,
                })
              : null,
            h(
              'text',
              {
                x: labelX,
                y: labelY,
                textAnchor: anchor,
                style: onPath ? { ...styles.treeLabel, ...styles.treeLabelCurrent } : styles.treeLabel,
              },
              labelText,
            ),
            treeWeight(item.node) > 0
              ? h(
                  'text',
                  { x: labelX, y: labelY + 11, textAnchor: anchor, style: styles.treeCount },
                  `${item.node.tasks ?? 0}·${item.node.findings ?? 0}`,
                )
              : null,
            collapsed.has(key) && childCount > 0
              ? h(
                  'text',
                  { x: labelX, y: labelY - 10, textAnchor: anchor, style: styles.treeCount },
                  phrase(t, 'dash.tree.collapsed', { n: childCount }),
                )
              : null,
          ),
        )
      }

      // `requires` edges (D88): dashed arcs between means nodes, drawn under
      // the hierarchy edges. They carry the "what breaks if this is removed"
      // structure that a tree cannot show.
      for (const item of tree.placed) {
        const key = treeKey(item.node.subject)
        const requires = Array.isArray(item.node.requires) ? item.node.requires : []
        for (const target of requires) {
          const targetItem = tree.placed.find(
            (candidate) => treeKey(candidate.node.subject) === treeKey(target),
          )
          if (targetItem === undefined) continue
          const from = polar(item.radius, item.angle)
          const to = polar(targetItem.radius, targetItem.angle)
          const midX = (from.x + to.x) / 2
          const midY = (from.y + to.y) / 2
          const bendX = TREE.cx + (midX - TREE.cx) * 0.55
          const bendY = TREE.cy + (midY - TREE.cy) * 0.55
          edges.push(
            h('path', {
              key: `requires-${key}-${treeKey(target)}`,
              d: `M${from.x},${from.y} Q${bendX},${bendY} ${to.x},${to.y}`,
              style: styles.treeEdgeRequires,
            }),
          )
        }
      }

      const currentPathText =
        currentKey === '' ? t('dash.noCurrentTask') : currentKey.split('/').join(' › ')
      const rootWeight = tree.root?.tasks ?? 0
      const rootFindings = tree.root?.findings ?? 0
      const rootAcceptance = tree.root?.acceptance ?? { done: 0, total: 0 }

      return h(
        'div',
        { style: styles.treeRow },
        h(
          'div',
          { style: styles.treeColumn },
          h(
            'div',
            { style: styles.treeToolbar },
          h('input', {
            type: 'search',
            value: query,
            placeholder: t('dash.tree.search'),
            'aria-label': t('dash.tree.search'),
            onChange: (event) => setQuery(event.target.value),
            onKeyDown: (event) => {
              if (event.key === 'Enter' && matchKeys.size > 0) {
                setSelected(matchKeys.values().next().value)
              }
            },
            style: styles.treeSearch,
          }),
          needle === ''
            ? null
            : h(
                'span',
                { style: styles.treeHint },
                matchKeys.size === 0
                  ? t('dash.tree.noMatch')
                  : phrase(t, 'dash.tree.searchCount', {
                      n: matchKeys.size,
                      total: tree.placed.length,
                    }),
              ),
          h(
            'button',
            {
              type: 'button',
              onClick: () => zoomBy(1.25),
              title: t('dash.tree.zoomIn'),
              'aria-label': t('dash.tree.zoomIn'),
              style: styles.treeButton,
            },
            '＋',
          ),
          h(
            'button',
            {
              type: 'button',
              onClick: () => zoomBy(0.8),
              title: t('dash.tree.zoomOut'),
              'aria-label': t('dash.tree.zoomOut'),
              style: styles.treeButton,
            },
            '−',
          ),
          h(
            'button',
            {
              type: 'button',
              onClick: () => {
                setZoom(1)
                setPan({ x: 0, y: 0 })
              },
              title: t('dash.tree.zoomReset'),
              'aria-label': t('dash.tree.zoomReset'),
              style: styles.treeButton,
            },
            '⟲',
          ),
        ),
        h(
          'div',
          {
            style: styles.treeWrap,
            onPointerDown,
            onPointerMove,
            onPointerUp,
            onPointerCancel: onPointerUp,
          },
          h(
            'div',
            {
              style: {
                ...styles.treeCanvas,
                transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
              },
            },
            h(
              'svg',
              {
                viewBox: `0 0 ${TREE.w} ${TREE.h}`,
                style: styles.treeSvg,
                role: 'tree',
                'aria-label': t('dash.objective'),
              },
              edges,
              marks,
            ),
          ),
        ),
          h('div', { style: styles.treeHint }, t('dash.tree.size')),
        ),
        h(
          'div',
          { style: styles.nodeColumn },
          selectedNode === null
            ? h(
                'div',
                { style: styles.nodePanel },
                h('div', { style: styles.nodeSectionTitle }, t('dash.currentPath')),
                // The breadcrumb is the same position the ring shows; it is the
                // text form for a reader who does not read the shape first (D85).
                h('div', { style: styles.nodeValue }, currentPathText),
                h(
                  'div',
                  { style: styles.findingMeta },
                  `${tree.placed.length} ${t('dash.nodes')} · ${rootWeight} ${t('dash.tasks')} · ${rootFindings} ${t('dash.nodeFindings')} · ` +
                    `${t('dash.node.acceptance')} ${rootAcceptance.done}/${rootAcceptance.total}`,
                ),
              )
            : h(NodeDetail, {
                node: selectedNode,
                nodes: tree.placed.map((item) => item.node),
                tasks: tasksOf(selectedNode.subject),
                findings: findingsOf(selectedNode.subject),
                t,
                onClose: () => setSelected(null),
              }),
        ),
      )
    }

    // The objective is the whole picture, so it gets the full width and its own
    // row: the tree on the left, the selected node's work on the right (D85).
    // The current task stays its own card below, because it is the one line the
    // reader needs even when no node is selected.
    function ObjectiveSection({ objective, currentTask, remaining, findings, readState, t }) {
      const root = objective?.root ?? null
      // The tree is drawn from the graph only (D97 / D98): the empty state
      // follows the graph's state, not a second ledger.
      const treeState =
        readState?.tree === 'graph' ? 'ready' : readState?.graph === 'error' ? 'error' : 'missing'
      const emptyText = (readyText) =>
        treeState === 'error'
          ? t('dash.readError')
          : treeState === 'missing'
            ? readState?.graph === 'unavailable'
              ? t('dash.model.unavailable')
              : t('dash.notRecorded')
            : t(readyText)
      return h(
        'section',
        { style: styles.card, 'aria-label': t('dash.objective') },
        h(
          'div',
          { style: styles.sectionHead },
          h('h2', { style: styles.sectionTitle }, t('dash.objective')),
          root === null ? null : h(Confidence, { value: root.confidence, t }),
        ),
        root === null
          ? h('div', { style: styles.empty }, emptyText('dash.noObjective'))
          : h(
              React.Fragment,
              null,
              h(
                'div',
                { style: styles.objectiveRoot },
                h('div', { style: styles.objectiveValue }, root.value),
                typeof root.description === 'string' && root.description !== ''
                  ? h('div', { style: styles.findingMeta }, root.description)
                  : null,
                // The root's own weight: how many active tasks and open
                // findings the whole objective carries (D84).
                h(
                  'div',
                  { style: styles.findingMeta },
                  `${root.tasks ?? 0} ${t('dash.tasks')} · ${root.findings ?? 0} ${t('dash.nodeFindings')} · ` +
                    `${t('dash.node.acceptance')} ${root.acceptance?.done ?? 0}/${root.acceptance?.total ?? 0}`,
                ),
              ),
              h(ObjectiveTree, { objective, currentTask, remaining, findings, t }),
            ),
      )
    }

    function CurrentTaskSection({ currentTask, remaining, unlinkedTasks, readState, t }) {
      const treeState =
        readState?.tree === 'graph' ? 'ready' : readState?.graph === 'error' ? 'error' : 'missing'
      const hasTask = currentTask !== null && currentTask !== undefined
      const tasks = Array.isArray(remaining) ? remaining : []
      const unlinked = typeof unlinkedTasks === 'number' ? unlinkedTasks : 0
      const emptyText = (readyText) =>
        treeState === 'error'
          ? t('dash.readError')
          : treeState === 'missing'
            ? readState?.graph === 'unavailable'
              ? t('dash.model.unavailable')
              : t('dash.notRecorded')
            : t(readyText)
      return h(
        'section',
        { style: styles.card, 'aria-label': t('dash.currentTask') },
        h(
          'div',
          { style: styles.sectionHead },
          h('h2', { style: styles.sectionTitle }, t('dash.currentTask')),
          hasTask ? h(Confidence, { value: currentTask.confidence, t }) : null,
        ),
        hasTask
          ? h(
              React.Fragment,
              null,
              h('div', { style: styles.taskValue, title: currentTask.value }, currentTask.value),
              typeof currentTask.description === 'string' && currentTask.description !== ''
                ? h('div', { style: styles.findingMeta }, currentTask.description)
                : null,
              // The explicit link replaces the reader's memory of why this
              // task is being done (D84).
              h(
                'div',
                {
                  style:
                    currentTask.serves === null || currentTask.serves === undefined
                      ? styles.unlinkedNote
                      : styles.taskServes,
                },
                currentTask.serves === null || currentTask.serves === undefined
                  ? t('dash.unlinked')
                  : `→ ${currentTask.serves}`,
              ),
              h(
                'div',
                { style: { ...styles.findingMeta, marginTop: '4px' } },
                typeof (currentTask.updatedAt ?? currentTask.createdAt) === 'string'
                  ? h(
                      'span',
                      null,
                      `${t('dash.updated')} ${formatAgo(currentTask.updatedAt ?? currentTask.createdAt, t)}`,
                    )
                  : null,
              ),
            )
          : h('div', { style: styles.empty }, emptyText('dash.noCurrentTask')),
        // The other open work is a set of tasks (D84). Absence is still not
        // evidence of completeness: an empty list says what is recorded, not
        // that nothing remains (D66 / D79).
        h(
          React.Fragment,
          null,
          h('div', { style: styles.remainingLabel }, t('dash.remaining')),
          tasks.length > 0
            ? h(
                'ul',
                { style: styles.remainingList },
                tasks.map((task) =>
                  h(
                    'li',
                    { key: task.id, style: styles.remainingItem },
                    h(
                      'span',
                      { style: task.serves == null ? styles.unlinkedNote : styles.remainingServes },
                      task.serves == null ? t('dash.unlinked') : task.serves,
                    ),
                    h('span', { style: styles.taskValue, title: task.value }, task.value),
                  ),
                ),
              )
            : h(
                'div',
                {
                  style: styles.empty,
                  title: treeState === 'ready' ? t('dash.noRemaining.hint') : undefined,
                },
                emptyText('dash.noOtherTasks'),
              ),
          unlinked > 0
            ? h('div', { style: styles.unlinkedNote }, `${t('dash.unlinked')} ${unlinked}`)
            : null,
        ),
      )
    }

    function DashboardView(props) {
      const t = translate(props)
      const data = props.useProjection('dashboard')
      const rootRef = React.useRef(null)
      React.useEffect(() => {
        // Start at the top of the dashboard. Only this element's own scroll is
        // reset: `scrollIntoView` also scrolled the ring that holds the view
        // tabs, which pushed the tab bar out of the window (2026-11-20).
        if (rootRef.current !== null) rootRef.current.scrollTop = 0
      }, [])
      if (data === undefined) {
        return h(
          'div',
          { ref: rootRef, style: styles.view },
          h(
            'div',
            { style: styles.emptyState },
            h('div', { style: styles.emptyTitle }, t('dash.title')),
            h('div', { style: styles.empty }, t('dash.loading')),
          ),
        )
      }
      if (data.workspace === null) {
        return h(
          'div',
          { ref: rootRef, style: styles.view },
          h(
            'div',
            { style: styles.emptyState },
            h('div', { style: styles.emptyTitle }, t('dash.title')),
            h('div', { style: styles.empty }, t('dash.noWorkspace')),
          ),
        )
      }

      const readState = data.readState
      const objective = data.objective
      const findings = data.findings
      const nodes = Array.isArray(objective?.nodes) ? objective.nodes : []
      const currentTask = data.currentTask
      const remaining = data.remaining
      const objectiveRoot = objective?.root

      return h(
        'div',
        { ref: rootRef, style: styles.view },
        h('h1', { style: visuallyHidden }, t('dash.title')),
        h(ObjectiveSection, {
          objective: { root: objectiveRoot, nodes },
          currentTask,
          remaining,
          readState,
          findings,
          t,
        }),
        h(CurrentTaskSection, {
          currentTask,
          remaining,
          unlinkedTasks: data.unlinkedTasks,
          readState,
          t,
        }),
        h(PresentationSettings, {
          presentation: data.presentation,
          mode: data.presentationMode ?? 'on',
          t,
          sessionId: sessionIdOf(props),
          commandsOf: rootCommandsOf,
        }),
        h(FindingsSection, { findings, readState, t }),
        h(RecallSection, { recall: data.recall, t }),
        h(
          'p',
          { style: visuallyHidden },
          `${t('dash.title')}: ${t('dash.objective')} ${nodes.length} ${t('dash.nodes')} · ${t('dash.findings')} ${findings?.open?.length ?? 0} · ${t('dash.presentation')} ${data.presentationMode ?? 'on'}`,
        ),
      )
    }

    class DashboardBuilder {
      constructor() {
        this.empty = {}
      }

      replace() {
        return this.empty
      }

      apply() {
        return this.empty
      }
    }

    return {
      inject: ['slots', 'locale', 'uiConversation', 'sessions', 'remote', 'remote.commands'],
      apply(ctx) {
        rootSessions = ctx.sessions ?? (typeof ctx.get === 'function' ? ctx.get('sessions') : undefined)
        // Declared in `inject`, so the property path resolves; the getter keeps
        // the lookup at click time rather than freezing it at apply (D116).
        rootCommandsOf = () => ctx.remote?.commands
        ctx.effect(
          () => ctx.locale.register(NS, { zh, en, ja }),
          'cognitive-dashboard: dictionaries',
        )
        const t = ctx.locale.bind(NS)
        ctx.uiConversation.views.register({
          target: 'dashboard',
          create: () => new DashboardBuilder(),
        })
        ctx.slots.inject('conversation.view', () =>
          ctx.slots.register(
            {
              name: 'conversation.view',
              id: 'dashboard',
              order: 20,
              locale: NS,
              label: () => t('view.dashboard'),
            },
            DashboardView,
          ),
        )
        // Each response's presentation card, drawn after the turn's final answer
        // (D114). A tool row lives in the collapsed process group; the turn tail
        // is where the card is actually seen. It carries the same picker as the tab.
        ctx.slots.inject('conversation.chat.turnTail', () =>
          ctx.slots.register(
            {
              name: 'conversation.chat.turnTail',
              id: 'cognitive-dashboard-presentation',
              order: 30,
              locale: NS,
            },
            PresentationTail,
          ),
        )
        // The block is part of the response text; hide the raw JSON so the card
        // is what the human sees (D115).
        ctx.slots.inject('conversation.chat.markdown.fence', () =>
          ctx.slots.register(
            {
              name: 'conversation.chat.markdown.fence',
              key: 'cognitive-presentation',
              id: 'cognitive-dashboard/fence/presentation',
            },
            PresentationFence,
          ),
        )
      },
    }
  },
})
