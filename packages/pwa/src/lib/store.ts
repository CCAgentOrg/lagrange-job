/**
 * Central application store — simple event-driven state.
 * No framework needed. Subscribers get notified on change.
 */

import type { Persona, GameState, Message, ProviderConfig } from './types'
import { PROVIDERS } from './types'

// ─── State Shape ──────────────────────────────────────────────

export interface AppState {
  view: 'welcome' | 'game' | 'history' | 'status'
  loading: boolean

  // Setup
  selectedPersona: Persona | null
  personas: Persona[]
  apiKey: string
  selectedProvider: string

  // Game
  messages: Message[]
  lastScene: string
  state: GameState | null

  // Errors
  error: string | null
}

// ─── Default State ────────────────────────────────────────────

function loadPersisted<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(`lagrange.${key}`)
    return raw ? JSON.parse(raw) : fallback
  } catch { return fallback }
}

function defaultState(): AppState {
  return {
    view: 'welcome',
    loading: false,
    selectedPersona: null,
    personas: [],
    apiKey: loadPersisted('apiKey', ''),
    selectedProvider: loadPersisted('provider', 'opencode-zen'),
    messages: [],
    lastScene: '',
    state: loadPersisted<GameState | null>('gameState', null),
    error: null,
  }
}

// ─── Store ────────────────────────────────────────────────────

type Listener = (state: AppState) => void

class Store {
  private state: AppState = defaultState()
  private listeners: Set<Listener> = new Set()

  get(): AppState { return this.state }

  set(partial: Partial<AppState>) {
    this.state = { ...this.state, ...partial }
    this.listeners.forEach(fn => fn(this.state))
  }

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }

  // ─── Persistence helpers ──────────────────────────────────

  persistKey(key: string) {
    const v = (this.state as any)[key]
    if (v !== undefined) {
      localStorage.setItem(`lagrange.${key}`, JSON.stringify(v))
    }
  }

  persistGameState() {
    if (this.state.state) {
      localStorage.setItem('lagrange.gameState', JSON.stringify(this.state.state))
    }
  }

  // ─── Actions ──────────────────────────────────────────────

  async loadPersonas() {
    const { fetchPersonas } = await import('./personas')
    try {
      const personas = await fetchPersonas()
      this.set({ personas })
    } catch {
      // Loaded nothing — user can still play with their own persona.json
    }
  }

  async startGame() {
    const { loadTemplate, compileSystemPrompt } = await import('./templates')

    const persona = this.state.selectedPersona
    if (!persona) return

    const initial: GameState = {
      runId: Date.now().toString(36),
      personaId: persona.id,
      personaName: persona.name,
      chapter: 1,
      scene: 0,
      credits: persona.profile.starting_resources === 'substantial' ? 50000
             : persona.profile.starting_resources === 'some' ? 5000 : 1000,
      factionRep: { ...persona.faction_bias },
      crew: {
        operator: { loyalty: 70, trauma: 0, name: 'Riya' },
        pilot: { loyalty: 50, trauma: 0, name: null },
        engi: null, suit: null, muscle: null,
      },
      flags: {},
      totalTokensInput: 0,
      totalTokensOutput: 0,
      costEstimateUsd: 0,
      completedAt: null,
      ending: null,
    }

    const systemPrompt = await compileSystemPrompt(persona, initial)

    this.set({
      view: 'game',
      state: initial,
      messages: [{ role: 'system', content: systemPrompt }],
      lastScene: '',
      error: null,
    })
    this.persistGameState()

    // Generate first scene
    await this.generateScene()
  }

  async generateScene() {
    const { callLlm } = await import('./llm')
    const provider = PROVIDERS[this.state.selectedProvider] || PROVIDERS['opencode-zen']
    const key = this.state.apiKey

    if (!key) {
      this.set({ error: 'Enter an API key first', view: 'welcome' })
      return
    }

    this.set({ loading: true, error: null })

    try {
      const [content, inpTok, outTok] = await callLlm(this.state.messages, key, provider)
      const s = this.state.state!
      s.totalTokensInput += inpTok
      s.totalTokensOutput += outTok

      // Parse state from response
      const stateMatch = content.match(/---STATE---\n(.*?)\n(?:---|$)/s)
      if (stateMatch) {
        try {
          const parsed = JSON.parse(stateMatch[1])
          Object.assign(s, parsed)
        } catch { /* keep existing state */ }
      }

      // Add assistant response to messages
      const msgs = [...this.state.messages, { role: 'assistant' as const, content }]
      this.set({ messages: msgs, lastScene: content, state: s, loading: false })
      this.persistGameState()
    } catch (err: any) {
      this.set({ error: err.message || 'LLM call failed', loading: false })
    }
  }

  async submitChoice(choice: string) {
    if (!choice.trim() || this.state.loading) return

    const msgs = [...this.state.messages, { role: 'user' as const, content: choice.trim() }]
    const s = this.state.state!
    s.scene = (s.scene || 0) + 1
    this.set({ messages: msgs, state: s })
    this.persistGameState()

    await this.generateScene()
  }

  setView(view: AppState['view']) {
    this.set({ view })
  }
}

export const store = new Store()

// Auto-initialize
if (typeof window !== 'undefined') {
  store.loadPersonas()
}
