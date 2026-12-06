/**
 * Cognitive presentation: the human-facing summary of one response (D114).
 *
 * A presentation belongs to the response that published it, not to the
 * workspace. The tool call's arguments are the record, the session log is the
 * store, and the dashboard projection folds the latest admitted presentation
 * for this session's tab. The chat renders each response's own call as a card,
 * so there is one source and no copy: no side file, no presentationMeta, no
 * second history.
 *
 * That follows the human's direction on 2026-12-05: the presentation exists to
 * make a response understandable and to invite the human's metacognition. A
 * workspace document replaced on every publish could not say which response a
 * presentation belonged to, and would have outlived the discussion it described.
 *
 * The fold is the same shape `dsh-action-cards` uses: a `tool/call` puts a
 * validated candidate in `pending`, its `tool/result` admits it unless the call
 * failed, and `turn/start` drops a call that never got a result. Inherited
 * (forked) events create no presentation.
 */

export const PRESENTATION_TOOL = 'presentation_publish'

/**
 * The illustrative cognitive operations. This is an open vocabulary, not a
 * checklist: `other` exists so a genuinely different move is not forced into a
 * wrong label, and no combination of kinds is required.
 */
export const SUGGESTION_KINDS = ['scope', 'criterion', 'framing', 'assumption', 'alternative', 'other']
export const STATUSES = ['open', 'settled']

const MIN_SUGGESTIONS = 2
const MAX_SUGGESTIONS = 5
const MAX_LIST_ITEMS = 12
const MAX_EVIDENCE = 12
/**
 * Presentations kept for the chat's turn tails. The tab only needs the latest;
 * older turns keep their card while they are within this window, and the tool
 * call itself stays in the process log beyond it.
 */
const MAX_RETAINED_TURNS = 20

const text = (value) => [{ type: 'text', text: value }]

/** Trimmed, bounded, non-empty text, or undefined. */
function clean(value, limit) {
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim()
  if (trimmed === '') return undefined
  return trimmed.length > limit ? trimmed.slice(0, limit) : trimmed
}

function cleanList(value, limit, itemLimit) {
  if (!Array.isArray(value)) return []
  const out = []
  for (const item of value) {
    const text = clean(item, itemLimit)
    if (text === undefined) continue
    out.push(text)
    if (out.length >= limit) break
  }
  return out
}

function cleanEvidence(value) {
  if (!Array.isArray(value)) return []
  const out = []
  for (const item of value) {
    if (item === null || typeof item !== 'object') continue
    const ref = clean(item.ref, 400)
    if (ref === undefined) continue
    const kind = ['file', 'command', 'url', 'note'].includes(item.kind) ? item.kind : 'note'
    const excerpt = clean(item.excerpt, 240)
    out.push({ kind, ref, ...(excerpt === undefined ? {} : { excerpt }) })
    if (out.length >= MAX_EVIDENCE) break
  }
  return out
}

/**
 * Stored suggestions, normalized for the wire.
 *
 * The id is positional (`s1`…`s5`) because the browser keys selection by it and
 * a response carries one set: a stale id simply resolves to no text, so it
 * cannot send an outdated direction.
 */
function cleanSuggestions(value) {
  if (!Array.isArray(value)) return []
  const out = []
  const seen = new Set()
  for (const item of value) {
    if (item === null || typeof item !== 'object') continue
    const suggestion = clean(item.text, 300)
    if (suggestion === undefined) continue
    const key = suggestion.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    const kind = SUGGESTION_KINDS.includes(item.kind) ? item.kind : undefined
    const why = clean(item.why, 300)
    out.push({
      id: `s${out.length + 1}`,
      text: suggestion,
      ...(kind === undefined ? {} : { kind }),
      ...(why === undefined ? {} : { why }),
    })
    if (out.length >= MAX_SUGGESTIONS) break
  }
  return out
}

/**
 * Validate one publish request.
 *
 * The only hard rules are the ones that keep the record usable: a title, the
 * problem being judged, and two to five distinct directions. Everything else is
 * optional, because a rigid report template is the opposite of the point. The
 * warnings are advisory — they are returned to the model, never used to reject
 * a publish.
 */
export function parsePresentationInput(raw) {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: 'arguments must be an object' }
  }
  const title = clean(raw.title, 200)
  if (title === undefined) return { ok: false, error: 'title must be a non-empty string' }
  const problem = clean(raw.problem, 4000)
  if (problem === undefined) return { ok: false, error: 'problem must be a non-empty string' }
  if (!Array.isArray(raw.suggestions)) {
    return { ok: false, error: 'suggestions must be an array of two to five directions' }
  }
  if (raw.suggestions.length > MAX_SUGGESTIONS) {
    return {
      ok: false,
      error: `at most ${MAX_SUGGESTIONS} directions; keep the set small and diverse rather than long`,
    }
  }
  // A repeated direction is a mistake, not a second option: reject it instead of
  // silently collapsing it, so the model rewrites rather than assuming it landed.
  const seen = new Set()
  for (const item of raw.suggestions) {
    if (item === null || typeof item !== 'object') continue
    const suggestion = clean(item.text, 300)
    if (suggestion === undefined) continue
    const key = suggestion.toLowerCase()
    if (seen.has(key)) {
      return {
        ok: false,
        error: `duplicate direction: "${suggestion}"; directions should differ in scope, criterion, or framing`,
      }
    }
    seen.add(key)
  }
  const suggestions = cleanSuggestions(raw.suggestions)
  if (suggestions.length < MIN_SUGGESTIONS) {
    return {
      ok: false,
      error:
        `provide ${MIN_SUGGESTIONS}-${MAX_SUGGESTIONS} distinct directions; ` +
        'they should differ in evaluation scope, evaluation criterion, or problem formulation',
    }
  }
  if (raw.status !== undefined && !STATUSES.includes(raw.status)) {
    return { ok: false, error: `status must be one of ${STATUSES.join(', ')}` }
  }
  const warnings = []
  const kinds = new Set(suggestions.map((suggestion) => suggestion.kind ?? 'other'))
  if (suggestions.length >= 3 && kinds.size === 1) {
    warnings.push(
      `all ${suggestions.length} directions use the same kind (${[...kinds][0]}); ` +
        'the point is a different evaluation axis, not more items on the same one',
    )
  }
  const proposal = clean(raw.proposal, 4000)
  const notes = clean(raw.notes, 4000)
  return {
    ok: true,
    warnings,
    input: {
      title,
      problem,
      status: raw.status ?? 'open',
      ...(proposal === undefined ? {} : { proposal }),
      assumptions: cleanList(raw.assumptions, MAX_LIST_ITEMS, 400),
      consequences: cleanList(raw.consequences, MAX_LIST_ITEMS, 400),
      uncertainties: cleanList(raw.uncertainties, MAX_LIST_ITEMS, 400),
      evidence: cleanEvidence(raw.evidence),
      suggestions,
      ...(notes === undefined ? {} : { notes }),
    },
  }
}

/** The empty fold state for one session. */
export function emptyPresentationState(inheritedEventCount = 0) {
  return { inheritedEventCount, latest: null, count: 0, pending: {}, byTurn: {}, turns: [] }
}

/**
 * Fold one committed session event.
 *
 * Returns the same state reference when nothing changed, so the projection's
 * wire cache can skip an unchanged view. The function is synchronous and
 * deterministic: the same log always yields the same latest presentation.
 */
export function foldPresentation(state, event) {
  if (state === null || typeof state !== 'object') return emptyPresentationState()
  if (event === null || typeof event !== 'object') return state
  if (typeof event.seq === 'number' && event.seq < state.inheritedEventCount) return state

  if (event.type === 'tool/call') {
    const data = event.data
    if (data === null || typeof data !== 'object' || data.name !== PRESENTATION_TOOL) return state
    let raw
    try {
      raw = JSON.parse(data.arguments)
    } catch {
      return state
    }
    const parsed = parsePresentationInput(raw)
    if (!parsed.ok) return state
    return {
      ...state,
      pending: {
        ...state.pending,
        [data.callId]: { turn: typeof data.turn === 'number' ? data.turn : 0, input: parsed.input },
      },
    }
  }

  if (event.type === 'tool/result') {
    const message = event.data?.message
    if (message === null || typeof message !== 'object') return state
    const callId = message.toolCallId
    if (typeof callId !== 'string' || !Object.hasOwn(state.pending, callId)) return state
    const pending = { ...state.pending }
    const call = pending[callId]
    delete pending[callId]
    if (message.isError === true) return { ...state, pending }
    const revision = state.count + 1
    const presentation = { revision, turn: call.turn, ...call.input }
    // The tab reads `latest`; the chat's turn tail reads the entry for its own
    // turn, so a response keeps its card after later responses publish.
    const byTurn = { ...(state.byTurn ?? {}), [call.turn]: presentation }
    const turns = [
      ...(Array.isArray(state.turns) ? state.turns : []).filter((turn) => turn !== call.turn),
      call.turn,
    ]
    while (turns.length > MAX_RETAINED_TURNS) delete byTurn[turns.shift()]
    return {
      ...state,
      pending,
      count: revision,
      latest: presentation,
      byTurn,
      turns,
    }
  }

  if (event.type === 'turn/start') {
    // A call whose turn ended without a result never became a presentation.
    return Object.keys(state.pending).length === 0 ? state : { ...state, pending: {} }
  }

  return state
}

/** The presentation as the browser draws it, or null when none is recorded. */
export function presentationView(latest) {
  if (latest === null || latest === undefined || typeof latest !== 'object') return null
  const title = clean(latest.title, 200)
  const problem = clean(latest.problem, 4000)
  if (title === undefined || problem === undefined) return null
  const proposal = clean(latest.proposal, 4000)
  const notes = clean(latest.notes, 4000)
  return {
    revision: Number.isInteger(latest.revision) && latest.revision > 0 ? latest.revision : 1,
    turn: Number.isInteger(latest.turn) && latest.turn >= 0 ? latest.turn : 0,
    status: STATUSES.includes(latest.status) ? latest.status : 'open',
    title,
    problem,
    ...(proposal === undefined ? {} : { proposal }),
    assumptions: cleanList(latest.assumptions, MAX_LIST_ITEMS, 400),
    consequences: cleanList(latest.consequences, MAX_LIST_ITEMS, 400),
    uncertainties: cleanList(latest.uncertainties, MAX_LIST_ITEMS, 400),
    evidence: cleanEvidence(latest.evidence),
    suggestions: cleanSuggestions(latest.suggestions),
    ...(notes === undefined ? {} : { notes }),
  }
}

const SUGGESTION_SCHEMA = {
  type: 'array',
  minItems: MIN_SUGGESTIONS,
  maxItems: MAX_SUGGESTIONS,
  description:
    'Two to five directions that lead out of the current line of thought. Each should differ in ' +
    'evaluation scope, evaluation criterion, or problem formulation — not another item inside the ' +
    'same local optimization. Phrase them as short questions or directions the human can act on.',
  items: {
    type: 'object',
    properties: {
      text: {
        type: 'string',
        description: 'One concise question or direction, e.g. "Is the dashboard the right surface for this at all?"',
      },
      kind: {
        type: 'string',
        enum: [...SUGGESTION_KINDS],
        description:
          'Which cognitive move this is: broaden the scope, change the criterion, reframe the problem, ' +
          'challenge an assumption, or name a substantially different approach.',
      },
      why: {
        type: 'string',
        description: 'Optional one line on what this direction could change. Not shown as the main text.',
      },
    },
    required: ['text'],
  },
}

const EVIDENCE_SCHEMA = {
  type: 'array',
  description: 'Where the claims were observed: files, commands, urls, or a short note.',
  items: {
    type: 'object',
    properties: {
      kind: { type: 'string', enum: ['file', 'command', 'url', 'note'] },
      ref: { type: 'string', description: 'Path, command, url, or free text.' },
      excerpt: { type: 'string', description: 'Short quoted excerpt. Keep it brief.' },
    },
    required: ['kind', 'ref'],
  },
}

const OUTPUT_SCHEMA = {
  type: 'object',
  properties: {
    ok: { type: 'boolean' },
    title: { type: 'string' },
    status: { type: 'string' },
    suggestions: { type: 'array', items: { type: 'object' } },
    warnings: { type: 'array', items: { type: 'string' } },
  },
  required: ['ok'],
}

/**
 * Register `presentation_publish`.
 *
 * The tool does not write anything: the call's arguments are the record and the
 * projection admits it when the result succeeds. Execute only validates, so a
 * malformed presentation never reaches the tab or the chat card.
 */
export function registerPresentationTool(ctx) {
  return ctx.tools.register({
    name: PRESENTATION_TOOL,
    description:
      'Publish the presentation for this response: a short, human-facing summary of what the ' +
      'response asks the human to understand or judge. Use it when the response contains a ' +
      'decision, an assumption, a change of framing, or a consequence worth the human\'s ' +
      'attention — not for routine progress reports. The presentation states the problem, the ' +
      'proposal, the assumptions, the expected consequences, the open uncertainties and the ' +
      'evidence, and carries two to five directions that differ in scope, criterion, or problem ' +
      'formulation. It belongs to this response: the chat shows it as a card, and the Cognition ' +
      'tab shows the latest one. The human selects directions (or writes a question) and replies ' +
      'in the main chat.',
    parameters: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'Short name for this presentation, shown as the card title.' },
        problem: {
          type: 'string',
          description:
            'What the human is being asked to understand or judge, in plain language. State the ' +
            'question or tension, not a summary of work already done.',
        },
        proposal: { type: 'string', description: 'The direction you propose, and why.' },
        assumptions: {
          type: 'array',
          items: { type: 'string' },
          description: 'Premises the proposal depends on. These are what the human can best challenge.',
        },
        consequences: {
          type: 'array',
          items: { type: 'string' },
          description: 'What follows if the proposal is taken — including what gets harder or is given up.',
        },
        uncertainties: {
          type: 'array',
          items: { type: 'string' },
          description: 'What is not known, and would change the decision if it were known.',
        },
        evidence: EVIDENCE_SCHEMA,
        suggestions: SUGGESTION_SCHEMA,
        status: {
          type: 'string',
          enum: [...STATUSES],
          description: 'open (default) while the human\'s judgment is still wanted; settled once it is no longer.',
        },
        notes: { type: 'string', description: 'Anything else the human needs, in free text.' },
      },
      required: ['title', 'problem', 'suggestions'],
    },
    output: {
      schema: OUTPUT_SCHEMA,
      render: (_args, value) => {
        const result = value
        if (result === null || typeof result !== 'object' || result.ok !== true) {
          return text(`not published: ${result?.error ?? 'unknown reason'}`)
        }
        const kinds = result.suggestions.map((suggestion) => suggestion.kind ?? 'other').join(', ')
        const warnings = result.warnings.length > 0 ? ` Warning: ${result.warnings.join(' ')}` : ''
        return text(
          `published "${result.title}" for this response (${result.suggestions.length} directions: ` +
            `${kinds}). The chat shows the card; the Cognition tab shows the latest one, and the ` +
            `human can select directions or write a question there or in the chat.${warnings}`,
        )
      },
    },
    async execute(rawArgs) {
      const parsed = parsePresentationInput(rawArgs)
      if (!parsed.ok) throw new Error(parsed.error)
      return {
        ok: true,
        title: parsed.input.title,
        status: parsed.input.status,
        suggestions: parsed.input.suggestions,
        warnings: parsed.warnings,
      }
    },
  })
}

/**
 * One short paragraph, always present. It is the only thing that tells the model
 * the capability exists, so it names the tool and the situation; it deliberately
 * does not prescribe a template or a schedule.
 */
export const PRESENTATION_INSTRUCTION = [
  'When a response contains something the human should understand or judge — a decision, an assumption, a change of framing, a non-obvious consequence — publish it with presentation_publish.',
  'A presentation belongs to that response: the chat shows it as a card, and the Cognition tab shows the latest one.',
  'State the problem, proposal, assumptions, consequences, uncertainties and evidence, and carry two to five directions that differ in scope, criterion, or problem formulation.',
  'Do not use it for routine progress reports, and do not treat it as an approval gate: the human may ignore it, answer in the chat, or redirect the work.',
  'Publish again in a later response when the understanding changes; do not republish the same thing to refresh the tab.',
].join(' ')
