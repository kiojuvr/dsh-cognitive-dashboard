/**
 * Host projection test (D97 / D98).
 *
 * These tests drive the Host through a fake projection registry and read
 * `wire.view`.
 */
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test from 'node:test'

import { apply } from '../index.js'

function workspace() {
  const dir = mkdtempSync(path.join(tmpdir(), 'cd-host-'))
  mkdirSync(path.join(dir, '.git'))
  return dir
}

function fakeHost(service) {
  const host = { definition: null, tools: [], sections: [] }
  host.ctx = {
    sessionProjections: {
      register(definition) {
        host.definition = definition
        return Promise.resolve({ dispose: async () => {} })
      },
    },
    tools: {
      register(definition) {
        host.tools.push(definition)
        return () => {}
      },
    },
    systemPrompt: {
      section(section) {
        host.sections.push(section)
        return () => {}
      },
    },
    get(name) {
      return name === 'cognitiveGraph' ? service : undefined
    },
  }
  return host
}

const AT = '2026-01-01T00:00:00.000Z'

function graphNode(id, type, label, extra = {}) {
  return {
    id,
    type,
    label,
    paths: [],
    docs: [],
    acceptance: { done: 0, total: 0 },
    milestones: [],
    confidence: 'observed',
    updatedAt: AT,
    ...extra,
  }
}

function graphSnapshot(cwd, nodes, edges) {
  return {
    state: 'ready',
    generatedAt: AT,
    workspace: cwd,
    events: nodes.length + edges.length,
    counts: {
      nodes: nodes.length,
      edges: edges.length,
      byType: nodes.reduce((counts, node) => {
        counts[node.type] = (counts[node.type] ?? 0) + 1
        return counts
      }, {}),
      byEdge: edges.reduce((counts, edge) => {
        counts[edge.type] = (counts[edge.type] ?? 0) + 1
        return counts
      }, {}),
    },
    nodes,
    edges,
    conflicts: [],
    inference: [],
    truncated: { nodes: false, edges: false, inference: false },
  }
}

function findingsFile(cwd, findings) {
  const dir = path.join(cwd, '.dsh', 'cognitive-findings')
  mkdirSync(dir, { recursive: true })
  writeFileSync(path.join(dir, 'findings.json'), JSON.stringify({ findings, decisions: [] }))
}

async function viewOf(service, cwd) {
  const host = fakeHost(service)
  await apply(host.ctx)
  assert.ok(host.definition, 'the dashboard projection is registered')
  return host.definition.wire.view({ root: cwd, version: 0 })
}

const GRAPH_NODES = [
  graphNode('objective', 'objective', 'Port', {
    value: 'the goal',
    acceptance: { done: 1, total: 2 },
    milestones: [{ text: 'graph', done: true }, { text: 'query', done: false }],
    confidence: 'verified',
  }),
  graphNode('objective/model', 'objective', 'Model', {
    acceptance: { done: 1, total: 1 },
    milestones: [{ text: 'graph', done: true }],
  }),
  graphNode('component/graph', 'component', 'Graph', {
    acceptance: { done: 0, total: 1 },
    milestones: [{ text: 'recall', done: false }],
  }),
  graphNode('task/current', 'task', 'Build', {
    value: 'build the graph',
    confidence: 'verified',
  }),
  graphNode('task/other', 'task', 'Next', { value: 'draw the tree' }),
]

const GRAPH_EDGES = [
  { from: 'objective/model', type: 'serves', to: 'objective' },
  { from: 'component/graph', type: 'serves', to: 'objective/model' },
  { from: 'task/current', type: 'serves', to: 'component/graph' },
  { from: 'task/other', type: 'serves', to: 'objective/model' },
]

test('the tree is drawn from the graph when the model service is present', async () => {
  const cwd = workspace()
  findingsFile(cwd, [
    {
      id: 'f1',
      title: 'a bug',
      status: 'open',
      priority: 'P2',
      kind: 'bug',
      node: 'component/graph',
      createdAt: AT,
      updatedAt: AT,
    },
  ])
  const view = await viewOf({ snapshot: () => graphSnapshot(cwd, GRAPH_NODES, GRAPH_EDGES) }, cwd)

  assert.equal(view.readState.tree, 'graph')
  assert.equal(view.readState.graph, 'ready')
  assert.equal(view.objective.root.subject, 'objective')

  const bySubject = new Map(view.objective.nodes.map((node) => [node.subject, node]))
  assert.deepEqual([...bySubject.keys()].sort(), ['component/graph', 'objective', 'objective/model'])
  assert.equal(bySubject.get('objective/model').depth, 1)
  assert.equal(bySubject.get('component/graph').depth, 2)
  assert.equal(bySubject.get('component/graph').parent, 'objective/model')

  // Branch sums: the objective carries what its means carry (D89).
  assert.deepEqual(bySubject.get('objective').acceptance, { done: 2, total: 4 })
  assert.deepEqual(bySubject.get('objective/model').acceptance, { done: 1, total: 2 })
  assert.deepEqual(bySubject.get('component/graph').acceptance, { done: 0, total: 1 })
  assert.equal(bySubject.get('objective').tasks, 2)
  assert.equal(bySubject.get('component/graph').tasks, 1)
  assert.equal(bySubject.get('component/graph').findings, 1)
  assert.equal(bySubject.get('component/graph').milestones[0].text, 'recall')
  assert.equal(bySubject.get('objective').current, true)
  assert.equal(bySubject.get('component/graph').current, true)

  // The label names the node; the graph's sentence stays in the detail.
  assert.equal(bySubject.get('objective').value, 'Port')
  assert.equal(bySubject.get('objective').description, 'the goal')

  assert.equal(view.currentTask.id, 'task/current')
  assert.equal(view.currentTask.value, 'Build')
  assert.equal(view.currentTask.description, 'build the graph')
  assert.equal(view.currentTask.serves, 'component/graph')
  assert.deepEqual(view.remaining.map((task) => task.id), ['task/other'])
  assert.equal(view.unlinkedTasks, 0)
})

test('an unavailable model service draws no tree and says so', async () => {
  const view = await viewOf(undefined, workspace())
  assert.equal(view.readState.tree, 'none')
  assert.equal(view.readState.graph, 'unavailable')
  assert.equal(view.objective.root, null)
  assert.deepEqual(view.objective.nodes, [])
  assert.equal(view.currentTask, null)
  assert.deepEqual(view.remaining, [])
})

test('a missing graph draws no tree and says so', async () => {
  const cwd = workspace()
  const view = await viewOf({ snapshot: () => ({ state: 'missing', nodes: [], edges: [] }) }, cwd)

  assert.equal(view.readState.tree, 'none')
  assert.equal(view.readState.graph, 'missing')
  assert.equal(view.objective.root, null)
})

test('a graph that cannot be read is reported as an error, not an empty tree', async () => {
  const cwd = workspace()
  const view = await viewOf(
    {
      snapshot: () => {
        throw new Error('broken projection')
      },
    },
    cwd,
  )

  assert.equal(view.readState.tree, 'none')
  assert.equal(view.readState.graph, 'error')
  assert.equal(view.objective.root, null)
})

test('a repository git cannot read is a lower bound, not 0 commits (D105)', async () => {
  const cwd = workspace()
  // A `.git` git cannot use: the spawn fails, so the history is unreadable.
  mkdirSync(path.join(cwd, 'broken', '.git'), { recursive: true })
  const nodes = [
    graphNode('objective', 'objective', 'Goal'),
    graphNode('component/broken', 'component', 'Broken', { paths: ['broken'] }),
    graphNode('component/plain', 'component', 'Plain'),
  ]
  const edges = [
    { from: 'component/broken', type: 'serves', to: 'objective' },
    { from: 'component/plain', type: 'serves', to: 'objective' },
  ]
  const view = await viewOf({ snapshot: () => graphSnapshot(cwd, nodes, edges) }, cwd)
  const bySubject = new Map(view.objective.nodes.map((node) => [node.subject, node]))

  // The count stays 0 because nothing was read, but it is a lower bound and the
  // link that failed is named, so it cannot be mistaken for a real 0.
  assert.equal(bySubject.get('component/broken').investment.commits, 0)
  assert.equal(bySubject.get('component/broken').investment.commitState, 'unavailable')
  assert.deepEqual(bySubject.get('component/broken').commitErrors, ['broken'])

  // A node with no paths has an exact 0; the branch carries the lower bound.
  assert.equal(bySubject.get('component/plain').investment.commitState, 'ready')
  assert.deepEqual(bySubject.get('component/plain').commitErrors, [])
  assert.equal(bySubject.get('objective').investment.commitState, 'unavailable')
})

// The recall block is the card's content (D108): the Host carries the model's
// text through the projection, and the four absences stay apart.
const RECALL_TEXT =
  'Working memory for this workspace, projected from the event log — build on it instead of re-deriving it:\n' +
  'Objective: Port [tasks: 2]\n' +
  'Path: objective → component/graph\n' +
  'Now: Build the graph'

test('the recall block is carried from the model service', async () => {
  const cwd = workspace()
  const service = {
    snapshot: () => graphSnapshot(cwd, GRAPH_NODES, GRAPH_EDGES),
    recall: () => ({ state: 'ready', generatedAt: AT, workspace: cwd, events: 10, text: RECALL_TEXT }),
  }
  const view = await viewOf(service, cwd)

  assert.equal(view.recall.state, 'ready')
  assert.equal(view.recall.text, RECALL_TEXT)
  assert.equal(view.recall.workspace, cwd)
  // The tree is still drawn from the same service in the same pass.
  assert.equal(view.objective.root.subject, 'objective')
})

test('a missing block, a missing service and a failed read stay apart', async () => {
  const cwd = workspace()
  const snapshot = () => graphSnapshot(cwd, GRAPH_NODES, GRAPH_EDGES)

  const missing = await viewOf(
    { snapshot, recall: () => ({ state: 'missing', text: '' }) },
    cwd,
  )
  assert.equal(missing.recall.state, 'missing')

  // A model plugin too old to publish the block is not "nothing recorded".
  const unavailable = await viewOf({ snapshot }, cwd)
  assert.equal(unavailable.recall.state, 'unavailable')

  const broken = await viewOf(
    {
      snapshot,
      recall: () => {
        throw new Error('broken recall')
      },
    },
    cwd,
  )
  assert.equal(broken.recall.state, 'error')
})


// D114: the presentation belongs to the response that published it. The tool
// call is the record; the projection folds the latest admitted one for this
// session. There is no side file and no presentationMeta.

const PRESENTATION_INPUT = {
  title: 'Where should the presentation live?',
  problem: 'The response needs a summary the human can understand and question.',
  proposal: 'Let the call itself be the record, folded out of the session log.',
  assumptions: ['The session log is the response record'],
  consequences: ['The tab shows only this session'],
  uncertainties: ['Whether a fork should inherit it'],
  evidence: [{ kind: 'file', ref: 'presentation.js', excerpt: 'The tool writes nothing.' }],
  suggestions: [
    { text: 'Should the chat card carry the interaction too?', kind: 'scope' },
    { text: 'Would a separate store be simpler?', kind: 'alternative' },
    { text: 'Who is the presentation for — this response or the issue?', kind: 'framing' },
  ],
}

let nextSeq = 1

function callEvent(callId, input, turn = 1) {
  return {
    type: 'tool/call',
    seq: nextSeq++,
    data: { name: 'presentation_publish', callId, arguments: JSON.stringify(input), turn },
  }
}

function resultEvent(callId, isError = false) {
  return {
    type: 'tool/result',
    seq: nextSeq++,
    data: { message: { toolCallId: callId, isError } },
  }
}

async function hostWith(service) {
  const host = fakeHost(service)
  await apply(host.ctx)
  const tool = host.tools.find((definition) => definition.name === 'presentation_publish')
  assert.ok(tool, 'presentation_publish is registered')
  return { host, tool }
}

function initState(host, cwd, inheritedEventCount = 0) {
  return host.definition.init({ cwd }, inheritedEventCount)
}

function viewAfter(host, state, events) {
  const next = events.reduce((current, event) => host.definition.apply(current, event), state)
  return host.definition.wire.view(next)
}

test('a successful publish becomes this session latest presentation', async () => {
  const cwd = workspace()
  const { host, tool } = await hostWith(undefined)

  const result = await tool.execute(PRESENTATION_INPUT, {})
  assert.equal(result.ok, true)
  assert.deepEqual(result.suggestions.map((suggestion) => suggestion.id), ['s1', 's2', 's3'])
  assert.equal(result.revision, undefined, 'the projection owns the revision')

  const view = viewAfter(host, initState(host, cwd), [
    callEvent('c1', PRESENTATION_INPUT),
    resultEvent('c1'),
  ])
  assert.equal(view.readState.presentation, 'ready')
  assert.equal(view.presentation.state, 'ready')
  assert.equal(view.presentation.value.title, PRESENTATION_INPUT.title)
  assert.equal(view.presentation.value.problem, PRESENTATION_INPUT.problem)
  assert.equal(view.presentation.value.revision, 1)
  assert.equal(view.presentation.value.turn, 1)
  assert.deepEqual(view.presentation.value.assumptions, PRESENTATION_INPUT.assumptions)
  assert.deepEqual(view.presentation.value.evidence, [
    { kind: 'file', ref: 'presentation.js', excerpt: 'The tool writes nothing.' },
  ])
  assert.equal(view.presentation.value.suggestions[0].kind, 'scope')
  assert.equal(view.presentation.value.status, 'open')
  // The chat's turn tail reads the entry for its own turn (D114).
  assert.equal(view.presentations['1'].title, PRESENTATION_INPUT.title)
  assert.equal(view.presentations['1'].revision, 1)
})

test('a later response replaces the latest and counts the revision', async () => {
  const cwd = workspace()
  const { host } = await hostWith(undefined)
  const second = {
    title: 'The revised question',
    problem: PRESENTATION_INPUT.problem,
    status: 'settled',
    suggestions: [
      { text: 'Is the premise still right?', kind: 'assumption' },
      { text: 'What would make this moot?', kind: 'scope' },
    ],
  }
  const view = viewAfter(host, initState(host, cwd), [
    callEvent('c1', PRESENTATION_INPUT, 1),
    resultEvent('c1'),
    callEvent('c2', second, 2),
    resultEvent('c2'),
  ])
  assert.equal(view.presentation.value.revision, 2)
  assert.equal(view.presentation.value.turn, 2)
  assert.equal(view.presentation.value.title, 'The revised question')
  assert.equal(view.presentation.value.status, 'settled')
  assert.equal(view.presentation.value.suggestions.length, 2)
  // The replaced response's assumptions are gone: latest is one response, not a merge.
  assert.deepEqual(view.presentation.value.assumptions, [])
  // Both turns keep their own presentation for the chat's tails.
  assert.equal(view.presentations['1'].title, PRESENTATION_INPUT.title)
  assert.equal(view.presentations['1'].revision, 1)
  assert.equal(view.presentations['2'].title, 'The revised question')
  assert.equal(view.presentations['2'].revision, 2)
  assert.equal(view.presentations['2'].status, 'settled')
})

test('a failed call, a malformed call, and a call whose turn ended never present', async () => {
  const cwd = workspace()
  const { host } = await hostWith(undefined)

  const failed = viewAfter(host, initState(host, cwd), [
    callEvent('c1', PRESENTATION_INPUT),
    resultEvent('c1', true),
  ])
  assert.equal(failed.presentation.state, 'missing')

  const malformed = viewAfter(host, initState(host, cwd), [
    {
      type: 'tool/call',
      seq: nextSeq++,
      data: {
        name: 'presentation_publish',
        callId: 'c2',
        arguments: JSON.stringify({ title: 'only a title' }),
        turn: 1,
      },
    },
    resultEvent('c2'),
  ])
  assert.equal(malformed.presentation.state, 'missing')

  const interrupted = viewAfter(host, initState(host, cwd), [
    callEvent('c3', PRESENTATION_INPUT),
    { type: 'turn/start', seq: nextSeq++, data: {} },
    resultEvent('c3'),
  ])
  assert.equal(interrupted.presentation.state, 'missing')
})

test('a fork does not inherit its parent presentation', async () => {
  const cwd = workspace()
  const { host } = await hostWith(undefined)
  const view = viewAfter(host, initState(host, cwd, nextSeq + 100), [
    callEvent('c1', PRESENTATION_INPUT),
    resultEvent('c1'),
  ])
  assert.equal(view.presentation.state, 'missing')
})

test('the tool refuses fewer than two directions and names a duplicate', async () => {
  const { tool } = await hostWith(undefined)

  await assert.rejects(
    tool.execute({ ...PRESENTATION_INPUT, suggestions: [{ text: 'only one' }] }, {}),
    /2-5 distinct directions/,
  )
  await assert.rejects(
    tool.execute(
      { ...PRESENTATION_INPUT, suggestions: [{ text: 'same' }, { text: 'same' }] },
      {},
    ),
    /duplicate direction/,
  )
  await assert.rejects(
    tool.execute(
      {
        ...PRESENTATION_INPUT,
        suggestions: [1, 2, 3, 4, 5, 6].map((n) => ({ text: `direction ${n}` })),
      },
      {},
    ),
    /at most 5 directions/,
  )
  await assert.rejects(
    tool.execute({ ...PRESENTATION_INPUT, title: ' ' }, {}),
    /title must be a non-empty string/,
  )
})

test('one evaluation axis produces a warning, not a rejection', async () => {
  const { tool } = await hostWith(undefined)
  const result = await tool.execute(
    {
      ...PRESENTATION_INPUT,
      suggestions: [
        { text: 'A?', kind: 'scope' },
        { text: 'B?', kind: 'scope' },
        { text: 'C?', kind: 'scope' },
      ],
    },
    {},
  )
  assert.equal(result.ok, true)
  assert.equal(result.warnings.length, 1)
  assert.match(result.warnings[0], /same kind/)
})

test('the presentation instruction is registered once', async () => {
  const { host } = await hostWith(undefined)
  const sections = host.sections.filter((section) => section.name === 'cognitive-dashboard:presentation')
  assert.equal(sections.length, 1)
  assert.match(sections[0].text, /presentation_publish/)
})
