/**
 * Central store — event-driven, with targeted DOM updates (no full re-render).
 */

import type { Persona, GameState, Message } from './types'

export interface AppState {
  view: 'welcome' | 'game' | 'history' | 'status'
  loading: boolean
  selectedPersona: Persona | null
  personas: Persona[]
  apiKey: string
  selectedProvider: string
  messages: Message[]
  lastScene: string
  state: GameState | null
  error: string | null
}

function persist<T>(key: string, fallback: T): T {
  try { const r = localStorage.getItem(`lag.${key}`); return r ? JSON.parse(r) : fallback }
  catch { return fallback }
}
function save(key: string, val: unknown) {
  try { localStorage.setItem(`lag.${key}`, JSON.stringify(val)) } catch {}
}

function defaultState(): AppState {
  const gs = persist<GameState | null>('gameState', null)
  return {
    view: gs ? 'game' : 'welcome',
    loading: false,
    selectedPersona: persist<Persona | null>('persona', null),
    personas: [],
    apiKey: persist<string>('apiKey', ''),
    selectedProvider: persist<string>('provider', 'opencode-zen'),
    messages: [],
    lastScene: '',
    state: gs,
    error: null,
  }
}

type Listener = (s: AppState) => void

class Store {
  private s: AppState = defaultState()
  private ls: Set<Listener> = new Set()

  get = (): AppState => this.s

  set = (p: Partial<AppState>) => {
    this.s = { ...this.s, ...p }
    this.ls.forEach(fn => fn(this.s))
  }

  sub = (fn: Listener): (() => void) => { this.ls.add(fn); return () => this.ls.delete(fn) }

  // ── Actions ──
  async loadPersonas() {
    const { fetchPersonas } = await import('./personas')
    try {
      const pp = await fetchPersonas()
      this.set({ personas: pp })
    } catch {}
  }

  setApiKey(v: string) { save('apiKey', v); this.set({ apiKey: v }) }
  setProvider(v: string) { save('provider', v); this.set({ selectedProvider: v }) }
  selectPersona(p: Persona | null) { save('persona', p); this.set({ selectedPersona: p }) }

  async startGame() {
    const { compileSystemPrompt } = await import('./templates')
    const persona = this.s.selectedPersona
    if (!persona) return

    const gs: GameState = {
      runId: Date.now().toString(36),
      personaId: persona.id,
      personaName: persona.name,
      chapter: 1, scene: 0,
      credits: persona.profile.starting_resources === 'substantial' ? 50000
             : persona.profile.starting_resources === 'some' ? 5000 : 1000,
      factionRep: { ...persona.faction_bias },
      crew: { operator: { loyalty: 70, trauma: 0, name: 'Riya' }, pilot: { loyalty: 50, trauma: 0, name: null }, engi: null, suit: null, muscle: null },
      flags: {}, totalTokensInput: 0, totalTokensOutput: 0, costEstimateUsd: 0, completedAt: null, ending: null,
    }
    save('gameState', gs)

    const prompt = await compileSystemPrompt(persona, gs)
    this.set({ view: 'game', state: gs, messages: [{ role: 'system', content: prompt }], lastScene: '', error: null })
    await this.generateScene()
  }

  async generateScene() {
    const { callLlm } = await import('./llm')
    const { PROVIDERS } = await import('./types')
    const prov = PROVIDERS[this.s.selectedProvider]
    const key = this.s.apiKey

    if (!key) { this.set({ error: 'Enter an API key', view: 'welcome' }); return }
    this.set({ loading: true, error: null })

    try {
      const [content, inp, out] = await callLlm(this.s.messages, key, prov)
      const st = this.s.state!
      st.totalTokensInput += inp; st.totalTokensOutput += out

      const m = content.match(/---STATE---\n(.*?)\n(?:---|$)/s)
      if (m) try { Object.assign(st, JSON.parse(m[1])) } catch {}

      const msgs = [...this.s.messages, { role: 'assistant' as const, content }]
      this.set({ messages: msgs, lastScene: content, state: st, loading: false })
      save('gameState', st)
    } catch (e: any) {
      this.set({ error: e.message || 'LLM call failed', loading: false })
    }
  }

  async submitChoice(text: string) {
    if (!text.trim() || this.s.loading) return
    const msgs = [...this.s.messages, { role: 'user' as const, content: text.trim() }]
    const st = this.s.state!; st.scene = (st.scene || 0) + 1
    this.set({ messages: msgs, state: st })
    save('gameState', st)
    await this.generateScene()
  }

  setView(v: AppState['view']) { this.set({ view: v }) }
}

export const store = new Store()
if (typeof window !== 'undefined') store.loadPersonas()
