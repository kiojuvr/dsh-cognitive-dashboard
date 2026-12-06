/**
 * The presentation mode setting (D116).
 *
 * The mode is a workspace setting, not a build-time constant: the Cognition tab
 * changes it through the `/presentation` command, and the prompt instruction
 * reads it per assembly. The value lives in
 * `<projectRoot>/.dsh/cognitive-dashboard/settings.json`, written atomically by
 * the command and read lazily before each prompt. A workspace without the file
 * uses the bundle config's mode (default `on`).
 *
 * The mode only shapes the instruction; the projection always folds whatever
 * blocks are present, so switching to `off` hides nothing that was already
 * written.
 */
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { JsonStore, findProjectRoot } from '@kioju/dsh-cognitive-core'
import {
  PRESENTATION_MODES,
  normalizePresentationMode,
  presentationInstruction,
} from './presentation.js'

export const SETTINGS_FILE = '.dsh/cognitive-dashboard/settings.json'
const SCHEMA_VERSION = 1
const DEFAULT_MODE = 'on'

export function isPresentationMode(value) {
  return PRESENTATION_MODES.includes(value)
}

const stores = new Map()

function storeFor(root, defaultMode) {
  let store = stores.get(root)
  if (store === undefined) {
    store = new JsonStore({
      file: path.join(root, SETTINGS_FILE),
      schemaVersion: SCHEMA_VERSION,
      workspace: root,
      empty: (workspace) => ({ schemaVersion: SCHEMA_VERSION, workspace, presentationMode: defaultMode }),
      validate: (value) => value !== null && typeof value === 'object' && !Array.isArray(value),
    })
    stores.set(root, store)
  }
  return store
}

/**
 * The in-memory mode per workspace, read from the settings file on first use
 * and updated by the command. The prompt text function and the projection are
 * synchronous, so the read is synchronous; the file is small and only read
 * once per workspace.
 */
export function createModeCache(defaultMode = DEFAULT_MODE) {
  const modes = new Map()
  const fallback = normalizePresentationMode(defaultMode) ?? DEFAULT_MODE
  const read = (root) => {
    if (root === undefined) return fallback
    const cached = modes.get(root)
    if (cached !== undefined) return cached
    try {
      const document = JSON.parse(readFileSync(path.join(root, SETTINGS_FILE), 'utf8'))
      const mode = normalizePresentationMode(document.presentationMode) ?? fallback
      modes.set(root, mode)
      return mode
    } catch {
      modes.set(root, fallback)
      return fallback
    }
  }
  return {
    defaultMode: fallback,
    get: read,
    async save(root, mode) {
      if (!isPresentationMode(mode)) {
        throw new Error(`presentationMode must be one of ${PRESENTATION_MODES.join(', ')}`)
      }
      await storeFor(root, fallback).mutate((document) => ({
        doc: { ...document, presentationMode: mode },
        result: mode,
      }))
      modes.set(root, mode)
      return mode
    },
  }
}

/** The project root a command or prompt assembly is working in. */
export function rootOf(directoryOf, agent) {
  const cwd = directoryOf(agent)
  return typeof cwd === 'string' && cwd !== '' ? findProjectRoot(cwd) : undefined
}

/**
 * `/presentation [on | off]`.
 *
 * The command is the UI's one host entry point: the tab calls it through
 * `remote.commands.execute`, so the setting and its display cannot disagree.
 * `status` (or no argument) reports the current mode without writing. The old
 * `always` / `auto` names are accepted and normalized to `on` (D117).
 */
export function registerPresentationCommand(ctx, directoryOf, cache) {
  if (typeof ctx.inject !== 'function') return
  ctx.inject(['commands'], (child) => {
    if (child.commands === undefined) return
    child.commands.register({
      name: 'presentation',
      description: 'Enable or disable the presentation for this workspace, or show it.',
      input: { hint: '[on | off]' },
      handler: async (invocation) => {
        const root = rootOf(directoryOf, invocation.agent)
        if (root === undefined) {
          return { kind: 'error', text: 'no working directory is bound to this session' }
        }
        const argument = invocation.rawInput.trim().toLowerCase()
        if (argument === '' || argument === 'status') {
          return { kind: 'success', text: `presentation: ${cache.get(root)}` }
        }
        const mode = normalizePresentationMode(argument)
        if (mode === undefined) {
          return { kind: 'error', text: `usage: /presentation ${PRESENTATION_MODES.join(' | ')}` }
        }
        await cache.save(root, mode)
        return { kind: 'success', text: `presentation: ${mode}` }
      },
    })
  })
}

/**
 * The prompt contribution: render the instruction for the current workspace's
 * mode. The cache reads the settings file on first use, so no warm-up pass is
 * needed.
 */
export function registerPresentationPrompt(ctx, directoryOf, cache) {
  ctx.systemPrompt.context({
    name: 'cognitive-dashboard:presentation',
    order: 902,
    required: true,
    text: (assembly) => {
      const root = rootOf(directoryOf, assembly?.agent)
      return presentationInstruction(cache.get(root))
    },
  })
}
