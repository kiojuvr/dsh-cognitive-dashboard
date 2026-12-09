/**
 * Cognitive presentation: the human-facing summary of one response (D115).
 *
 * A presentation belongs to the response that contains it. The agent ends its
 * response with one fenced `cognitive-presentation` block holding JSON; the
 * dashboard projection folds that block out of the session's assistant
 * messages, the chat draws it after the response's final answer (the turn
 * tail), and the tab shows the latest one. The block is hidden in the chat by a
 * fence layer, so the human sees the card rather than the JSON.
 *
 * Why the response text and not a tool call (the human's direction on
 * 2026-12-06): a separate `presentation_publish` call costs an extra model step
 * on every response, and the agent can silently skip it. A block in the final
 * answer is part of the response by construction — no extra step, and the
 * format is checked by the same parser. The tool call is still folded for
 * presentations recorded before this change.
 *
 * The fold keeps each turn's entry (last 20 turns) so an older response keeps
 * its card after a later one publishes. Inherited (forked) events create no
 * presentation.
 */
export const PRESENTATION_FENCE = 'cognitive-presentation'

/**
 * The modes the workspace setting can take (D117).
 *
 * There is no "when needed": deciding that a response deserves the review is
 * itself a judgment made inside the cognitive frame that may be drifting, so
 * the agent cannot reliably make it. The human decides only whether the review
 * exists, not when it fires.
 */
export const PRESENTATION_MODES = ['on', 'off']

/**
 * Normalize a stored or configured mode. `always` was the old name for `on`;
 * `auto` was the unrealizable judgment and is treated as `on` (the safer
 * default: the review exists). Anything else is undefined.
 */
export function normalizePresentationMode(value) {
  if (value === 'off') return 'off'
  if (value === 'on' || value === 'always' || value === 'auto') return 'on'
  if (value === undefined || value === null) return 'on'
  return undefined
}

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
  const warnings = []
  // `status` is optional. A value outside the vocabulary is a mistake in an
  // optional field, not a reason to drop the card: keep the card and say what
  // was ignored, the same treatment an unknown suggestion kind gets.
  let status = 'open'
  if (raw.status !== undefined) {
    if (STATUSES.includes(raw.status)) status = raw.status
    else warnings.push(`status must be one of ${STATUSES.join(', ')}; using "open"`)
  }
  const kinds = new Set(suggestions.map((suggestion) => suggestion.kind ?? 'other'))
  if (suggestions.length >= 3 && kinds.size === 1) {
    warnings.push(
      `all ${suggestions.length} directions use the same kind (${[...kinds][0]}); ` +
        'the point is a different evaluation axis, not more items on the same one',
    )
  }
  const proposal = clean(raw.proposal, 4000)
  const notes = clean(raw.notes, 4000)
  // The criterion the response optimized for — especially the implicit one it
  // did not question — and the proposal under a different criterion. These are
  // what lower the barrier to metacognitive intervention (D117).
  const criterion = clean(raw.criterion, 300)
  const underOtherCriterion = clean(raw.underOtherCriterion, 1000)
  return {
    ok: true,
    warnings,
    input: {
      title,
      problem,
      status,
      ...(criterion === undefined ? {} : { criterion }),
      ...(underOtherCriterion === undefined ? {} : { underOtherCriterion }),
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

/** The fenced block the agent ends a response with. */
const PRESENTATION_FENCE_PATTERN = new RegExp(
  '```' + PRESENTATION_FENCE + '[^\\n]*\\r?\\n([\\s\\S]*?)\\r?\\n```',
)

/**
 * The presentation carried by one assistant text, or undefined.
 *
 * The block is part of the response, so the parser is deliberately tolerant of
 * the surrounding prose and strict about the JSON inside: a malformed block
 * yields no presentation rather than a half card, and the raw block stays in
 * the session log for a later inspection.
 */
export function extractPresentationBlock(text) {
  if (typeof text !== 'string' || text === '') return undefined
  const match = PRESENTATION_FENCE_PATTERN.exec(text)
  if (match === null) return undefined
  let raw
  try {
    raw = JSON.parse(match[1])
  } catch {
    return undefined
  }
  const parsed = parsePresentationInput(raw)
  return parsed.ok ? parsed.input : undefined
}

/** The empty fold state for one session. */
export function emptyPresentationState(inheritedEventCount = 0) {
  return { inheritedEventCount, latest: null, count: 0, pending: {}, byTurn: {}, turns: [] }
}

/** Admit one presentation for its turn, keeping the latest for the tab. */
function admit(state, turn, input) {
  const revision = state.count + 1
  const presentation = { revision, turn, ...input }
  // The tab reads `latest`; the chat's turn tail reads the entry for its own
  // turn, so a response keeps its card after later responses publish.
  const byTurn = { ...(state.byTurn ?? {}), [turn]: presentation }
  const turns = [
    ...(Array.isArray(state.turns) ? state.turns : []).filter((entry) => entry !== turn),
    turn,
  ]
  while (turns.length > MAX_RETAINED_TURNS) delete byTurn[turns.shift()]
  return { ...state, count: revision, latest: presentation, byTurn, turns }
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

  if (event.type === 'assistant/message') {
    // The presentation is part of the response: the agent ends its answer with
    // one fenced block. Folding the text keeps it a response artifact, not a
    // separate tool call (D115).
    const data = event.data
    if (data === null || typeof data !== 'object' || !Number.isInteger(data.turn)) return state
    const content = data.message?.content
    if (!Array.isArray(content)) return state
    const text = content
      .filter(
        (block) =>
          block !== null &&
          typeof block === 'object' &&
          block.type === 'text' &&
          typeof block.text === 'string',
      )
      .map((block) => block.text)
      .join('')
    const input = extractPresentationBlock(text)
    if (input === undefined) return state
    return admit(state, data.turn, input)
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
    return admit({ ...state, pending }, call.turn, call.input)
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
  const criterion = clean(latest.criterion, 300)
  const underOtherCriterion = clean(latest.underOtherCriterion, 1000)
  return {
    revision: Number.isInteger(latest.revision) && latest.revision > 0 ? latest.revision : 1,
    turn: Number.isInteger(latest.turn) && latest.turn >= 0 ? latest.turn : 0,
    status: STATUSES.includes(latest.status) ? latest.status : 'open',
    title,
    problem,
    ...(criterion === undefined ? {} : { criterion }),
    ...(underOtherCriterion === undefined ? {} : { underOtherCriterion }),
    ...(proposal === undefined ? {} : { proposal }),
    assumptions: cleanList(latest.assumptions, MAX_LIST_ITEMS, 400),
    consequences: cleanList(latest.consequences, MAX_LIST_ITEMS, 400),
    uncertainties: cleanList(latest.uncertainties, MAX_LIST_ITEMS, 400),
    evidence: cleanEvidence(latest.evidence),
    suggestions: cleanSuggestions(latest.suggestions),
    ...(notes === undefined ? {} : { notes }),
  }
}

/**
 * The presentation instruction, shaped by the configured mode (D115/D117).
 *
 * `on` is the default: every response ends with the block, because the
 * presentation is part of the response rather than an extra call the agent may
 * skip. There is no "when needed": the agent cannot tell which responses would
 * benefit, since that judgment is made inside the same frame. `off` removes it.
 * The format is one JSON object inside a `cognitive-presentation` fence.
 */
export function presentationInstruction(mode = 'on') {
  if (normalizePresentationMode(mode) === 'off') {
    return 'Do not include a cognitive-presentation block in your responses.'
  }
  return [
    "End every response with the block below, so the human can read the response's presentation at a glance.",
    'It is part of the response, not a separate tool call: one fenced `cognitive-presentation` block holding a single JSON object.',
    'Aim the directions at changing the evaluation scope or axis — for the human and for you — rather than reinforcing the current objective; that is why the presentation is always on.',
    'Required: title, problem, and two to five suggestions that differ in evaluation scope, criterion, or problem formulation — not more options inside the current plan. Optional: criterion, underOtherCriterion, proposal, assumptions, consequences, uncertainties, evidence, status (`open` or `settled`, default `open`), notes.',
    'Name the criterion this response optimized for in `criterion`, including the implicit one you did not question; when another criterion is plausible, say what the proposal would be under it in `underOtherCriterion`. The card shows both, so the human can judge the premise without reading the whole response.',
    'Example:',
    '```cognitive-presentation',
    '{"title":"Short name","problem":"What the human is asked to judge","criterion":"The implicit criterion this response optimized for","underOtherCriterion":"What the proposal becomes under a different criterion, and which one","proposal":"The direction, and why","assumptions":["A premise the human can challenge"],"consequences":["What follows if taken"],"uncertainties":["What is unknown"],"evidence":[{"kind":"file","ref":"path"}],"suggestions":[{"text":"Should the scope be wider?","kind":"scope"},{"text":"Is another criterion better?","kind":"criterion"}]}',
    '```',
    'Do not treat it as an approval gate: the human may ignore it, answer in the chat, or redirect the work. Do not repeat the same presentation in a later response to refresh the tab; update it only when the understanding changes.',
  ].join('\n')
}
