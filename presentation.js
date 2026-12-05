/**
 * Cognitive presentation: the dashboard's own document (D113).
 *
 * A presentation is the agent's answer to "what should the human judge here?" —
 * the current problem, the proposal, the assumptions behind it, the expected
 * consequences, the open uncertainties, the evidence, and a small set of
 * directions that lead *out* of the current line of thought. The human reads it
 * in the Cognition tab, selects a direction (or writes a question), and the
 * selection is sent to the main chat as an ordinary user turn.
 *
 * Why this file is owned by the dashboard, not by the model or the findings
 * ledger:
 *
 *   - The graph is long-term knowledge with supersession and valid-time
 *     semantics. A presentation is the *current* understanding of one
 *     deliberation; it is replaced as the discussion changes it. Storing it as
 *     a graph node would either pollute the knowledge store with transient
 *     state or force the graph to grow a second temporal model.
 *   - The findings ledger is a deferral queue. A presentation is not a problem
 *     parked for later; it is material the human is being asked to judge now.
 *   - The dashboard already owns the presentation surface. This is the one
 *     document it writes, and it writes it through one tool. It still never
 *     writes the model graph or the findings ledger.
 *
 * One file, one owner, no duplication: the presentation references evidence by
 * kind/ref (as a finding does) instead of copying graph nodes or ledger rows.
 * Deleting `<projectRoot>/.dsh/cognitive-dashboard` is the reset story, exactly
 * as it is for the other areas under `.dsh`.
 */
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { JsonStore, findProjectRoot } from '@kioju/dsh-cognitive-core'

export const PRESENTATION_FILE = '.dsh/cognitive-dashboard/presentation.json'
export const SCHEMA_VERSION = 1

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
 * a republished presentation replaces the whole set: a stale id simply resolves
 * to no text, so it cannot send an outdated direction.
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
 * The document the store keeps. `presentation` is null until the first publish;
 * `revision` counts publishes, so the reader can tell an update from the first
 * version without a history store.
 */
function isDocument(value) {
  return (
    value !== null &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    (value.presentation === null ||
      value.presentation === undefined ||
      (typeof value.presentation === 'object' && !Array.isArray(value.presentation)))
  )
}

const emptyDocument = (workspace) => ({
  schemaVersion: SCHEMA_VERSION,
  workspace,
  revision: 0,
  presentation: null,
})

const stores = new Map()

function storeFor(root) {
  let store = stores.get(root)
  if (store === undefined) {
    store = new JsonStore({
      file: path.join(root, PRESENTATION_FILE),
      schemaVersion: SCHEMA_VERSION,
      workspace: root,
      empty: emptyDocument,
      validate: isDocument,
    })
    stores.set(root, store)
  }
  return store
}

/** The presentation as the browser draws it, or null when none is recorded. */
export function presentationView(document) {
  const stored = document !== null && typeof document === 'object' ? document.presentation : undefined
  if (stored === null || stored === undefined || typeof stored !== 'object') return null
  const title = clean(stored.title, 200)
  const problem = clean(stored.problem, 4000)
  if (title === undefined || problem === undefined) return null
  const proposal = clean(stored.proposal, 4000)
  const notes = clean(stored.notes, 4000)
  return {
    revision: Number.isInteger(stored.revision) && stored.revision > 0 ? stored.revision : 1,
    updatedAt: typeof stored.updatedAt === 'string' ? stored.updatedAt : '',
    status: STATUSES.includes(stored.status) ? stored.status : 'open',
    title,
    problem,
    ...(proposal === undefined ? {} : { proposal }),
    assumptions: cleanList(stored.assumptions, MAX_LIST_ITEMS, 400),
    consequences: cleanList(stored.consequences, MAX_LIST_ITEMS, 400),
    uncertainties: cleanList(stored.uncertainties, MAX_LIST_ITEMS, 400),
    evidence: cleanEvidence(stored.evidence),
    suggestions: cleanSuggestions(stored.suggestions),
    ...(notes === undefined ? {} : { notes }),
  }
}

/**
 * Read the document for the projection.
 *
 * A missing file and an unreadable one stay apart (F4): the view says "not
 * recorded" for one and "could not read" for the other, and neither is a
 * success. The read is synchronous and the document is small; the projection
 * already reads the findings ledger the same way.
 */
export function readPresentation(root) {
  const file = path.join(root, PRESENTATION_FILE)
  if (!existsSync(file)) return { state: 'missing', value: null }
  try {
    const document = JSON.parse(readFileSync(file, 'utf8'))
    if (!isDocument(document)) return { state: 'error', value: null }
    const value = presentationView(document)
    if (value === null) return { state: 'missing', value: null }
    return { state: 'ready', value }
  } catch {
    return { state: 'error', value: null }
  }
}

/**
 * Validate one publish request.
 *
 * The only hard rules are the ones that keep the document usable: a title, the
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

/**
 * Replace the workspace presentation with one revision.
 *
 * The store serializes read-modify-write and replaces the file atomically. The
 * presentation is replaced as a whole on purpose: it is the current
 * understanding, not a stream of edits, and the chat keeps the discussion that
 * produced it.
 */
export async function publishPresentation(root, input, site = {}) {
  const store = storeFor(root)
  const updatedAt = new Date().toISOString()
  return store.mutate((document) => {
    const revision = (Number.isInteger(document.revision) ? document.revision : 0) + 1
    const presentation = {
      revision,
      updatedAt,
      ...input,
      ...(typeof site.sessionId === 'string' && site.sessionId !== '' ? { sessionId: site.sessionId } : {}),
      ...(typeof site.cwd === 'string' && site.cwd !== '' ? { cwd: site.cwd } : {}),
    }
    return { doc: { ...document, revision, presentation }, result: presentation }
  })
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
    revision: { type: 'number' },
    title: { type: 'string' },
    status: { type: 'string' },
    updatedAt: { type: 'string' },
    suggestions: { type: 'array', items: { type: 'object' } },
    warnings: { type: 'array', items: { type: 'string' } },
  },
  required: ['ok'],
}

function sessionIdOf(exec) {
  const agent = exec?.agent
  const direct = agent?.sessionId
  if (typeof direct === 'string' && direct !== '') return direct
  const mirrored = agent?.session?.header?.id
  return typeof mirrored === 'string' && mirrored !== '' ? mirrored : undefined
}

/**
 * Register `presentation_publish`.
 *
 * The tool returns the stored revision, not a copy of the document: the browser
 * reads the same file through the projection, so there is one source of truth.
 * The warnings are part of the result because they are the only feedback that
 * can make the model reconsider its directions before the human sees them.
 */
export function registerPresentationTool(ctx, directoryOf) {
  return ctx.tools.register({
    name: 'presentation_publish',
    description:
      'Publish or update the deliberation presentation in the Cognition dashboard. Use it when a ' +
      'decision, an assumption, or the framing of the problem deserves the human\'s judgment — not ' +
      'for routine progress reports. The presentation states the problem, the proposal, the ' +
      'assumptions, the expected consequences, the open uncertainties and the evidence, and carries ' +
      'two to five directions that differ in scope, criterion, or problem formulation. The human ' +
      'selects directions (or writes a question) and replies in the main chat; publish again when ' +
      'the discussion changes the understanding.',
    parameters: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'Short name for the issue, shown as the card title.' },
        problem: {
          type: 'string',
          description:
            'What the human is being asked to judge, in plain language. State the current problem ' +
            'or question, not a summary of work already done.',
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
          `published "${result.title}" (revision ${result.revision}, ${result.suggestions.length} ` +
            `directions: ${kinds}). The Cognition tab shows it; the human can select directions or ` +
            `write a question and reply in the chat.${warnings}`,
        )
      },
      // The chat card reads this projection rather than the model-facing text,
      // so a replayed session draws the same card (the findings card does the same).
      presentationMeta: (_args, value) => {
        const result = value
        if (result === null || typeof result !== 'object' || result.ok !== true) {
          return { v: 1, ok: false, error: result?.error ?? 'unknown reason' }
        }
        return {
          v: 1,
          ok: true,
          title: result.title,
          revision: result.revision,
          status: result.status,
          problem: result.problem,
          suggestions: result.suggestions,
          warnings: result.warnings,
        }
      },
    },
    async execute(rawArgs, exec) {
      const parsed = parsePresentationInput(rawArgs)
      if (!parsed.ok) throw new Error(parsed.error)
      const cwd = directoryOf(exec?.agent)
      if (typeof cwd !== 'string' || cwd === '') {
        throw new Error('no working directory is bound to this session')
      }
      const root = findProjectRoot(cwd)
      const sessionId = sessionIdOf(exec)
      const presentation = await publishPresentation(root, parsed.input, {
        ...(sessionId === undefined ? {} : { sessionId }),
        cwd,
      })
      return {
        ok: true,
        revision: presentation.revision,
        title: presentation.title,
        status: presentation.status,
        updatedAt: presentation.updatedAt,
        problem: presentation.problem,
        suggestions: presentation.suggestions,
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
  'When a decision, an assumption, or the framing of the problem deserves the human\'s judgment, publish it with presentation_publish.',
  'A presentation states the problem, proposal, assumptions, consequences, uncertainties and evidence, and carries two to five directions that differ in scope, criterion, or problem formulation.',
  'Do not use it for routine progress reports, and do not treat it as an approval gate: the human may ignore it, answer in the chat, or redirect the work.',
  'Publish again when the discussion changes the understanding, so the dashboard keeps showing the current one.',
].join(' ')
