import './app.css'
import { store } from './lib/store'
import type { AppState, Persona } from './lib/types'
import { PROVIDERS } from './lib/types'

// ── Helpers ──
function $<T extends HTMLElement>(tag: string, cls = '', ...kids: (string | HTMLElement)[]): T {
  const e = document.createElement(tag) as T
  if (cls) e.className = cls
  for (const k of kids) typeof k === 'string' ? e.appendChild(document.createTextNode(k)) : e.appendChild(k)
  return e
}

// ── Build the UI once ──
const root = document.getElementById('app')!

// Panels (only one visible at a time)
const welcomeEl = $<HTMLDivElement>('div', 'view welcome')
const gameEl = $<HTMLDivElement>('div', 'view', $('p', '', 'Starting game...'))
const historyEl = $<HTMLDivElement>('div', 'view history-view')
const statusEl = $<HTMLDivElement>('div', 'view')
const allPanels = { welcome: welcomeEl, game: gameEl, history: historyEl, status: statusEl }

root.append(welcomeEl, gameEl, historyEl, statusEl)

// ── Welcome panel ──
welcomeEl.innerHTML = `
  <h1>The Lagrange Job</h1>
  <p class="tagline">2030. Orbital data centers. AGI labs. Humanoid factories.<br>You decide who gets there first — and what they find.</p>
  <div class="key-input">
    <label>API Key</label>
    <input type="password" id="apiKeyInput" placeholder="sk-... or paste your key">
  </div>
  <div class="provider-select" id="providerBtns"></div>
  <h2 id="personaHead" style="font-size:16px;margin-top:8px;display:none">Choose Your Persona</h2>
  <div class="persona-grid" id="personaGrid"></div>
  <div id="loadingPersonas" style="color:var(--text-dim);font-size:13px;margin-top:12px">Loading personas...</div>
  <button class="start-btn" id="startBtn" disabled>▶ BEGIN</button>
  <p id="errorMsg" style="color:var(--danger);font-size:13px;margin-top:8px;display:none"></p>
`

const apiInput = document.getElementById('apiKeyInput') as HTMLInputElement
const provBtns = document.getElementById('providerBtns')!
const personaGrid = document.getElementById('personaGrid')!
const personaHead = document.getElementById('personaHead')!
const loadingP = document.getElementById('loadingPersonas')!
const startBtn = document.getElementById('startBtn') as HTMLButtonElement
const errorEl = document.getElementById('errorMsg')!

// API key input: update store on blur/enter, not on every keystroke
apiInput.addEventListener('change', () => store.setApiKey(apiInput.value))
apiInput.value = store.get().apiKey

// Provider buttons
function buildProviderBtns() {
  provBtns.innerHTML = ''
  for (const [id, p] of Object.entries(PROVIDERS)) {
    const btn = $<HTMLButtonElement>('button', `provider-btn ${store.get().selectedProvider === id ? 'active' : ''}`, p.name)
    btn.onclick = () => { store.setProvider(id); buildProviderBtns() }
    provBtns.appendChild(btn)
  }
}
buildProviderBtns()

// Persona cards
let personaCards: HTMLElement[] = []
function buildPersonaCards(personas: Persona[]) {
  personaGrid.innerHTML = ''
  personaCards = []
  loadingP.style.display = 'none'
  if (personas.length === 0) return

  personaHead.style.display = 'block'
  for (const p of personas) {
    const card = $<HTMLDivElement>('div', `persona-card ${store.get().selectedPersona?.id === p.id ? 'selected' : ''}`)
    card.append($('div', 'name', p.name), $('div', 'desc', p.tagline))
    card.onclick = () => {
      store.selectPersona(p)
      personaCards.forEach(c => c.classList.remove('selected'))
      card.classList.add('selected')
      updateStartBtn()
    }
    personaCards.push(card)
    personaGrid.appendChild(card)
  }
}

function updateStartBtn() {
  const s = store.get()
  startBtn.disabled = !s.apiKey || !s.selectedPersona
}

// Persona loading
store.loadPersonas().then(() => buildPersonaCards(store.get().personas))

// Start button
startBtn.onclick = () => store.startGame()

// Error display
function showError(msg: string | null) {
  errorEl.textContent = msg
  errorEl.style.display = msg ? 'block' : 'none'
}

// ── Game panel ── (rebuilt each time we switch to game view)
function buildGame(s: AppState) {
  const ch = s.state?.chapter || 1
  const nm = s.state?.personaName || ''
  const sc = s.state?.scene || 0
  const cr = s.state?.credits || 0

  gameEl.innerHTML = `
    <div class="game-header">
      <span class="title">Ch.${ch} · ${nm}</span>
      <span class="meta">Scene ${sc}</span>
    </div>
    <div class="scene" id="sceneText"></div>
    <div class="status-bar">
      <span class="credits">₡${cr}</span>
      <span class="tokens" id="tokenCount">0 tokens · $0.0000</span>
    </div>
    <div class="choices" id="choicesArea"></div>
    <div class="bottom-nav">
      <button class="nav-btn active"><span class="icon">🎮</span><span>Game</span></button>
      <button class="nav-btn" id="histBtn"><span class="icon">📜</span><span>History</span></button>
      <button class="nav-btn" id="statBtn"><span class="icon">📊</span><span>Status</span></button>
      <button class="nav-btn" id="setupBtn"><span class="icon">⚙️</span><span>Setup</span></button>
    </div>
  `

  // Wire nav buttons
  gameEl.querySelector('#histBtn')!.addEventListener('click', () => store.setView('history'))
  gameEl.querySelector('#statBtn')!.addEventListener('click', () => store.setView('status'))
  gameEl.querySelector('#setupBtn')!.addEventListener('click', () => store.setView('welcome'))

  renderGameContent(s)
}

function renderGameContent(s: AppState) {
  const sceneEl = document.getElementById('sceneText')
  const choicesEl = document.getElementById('choicesArea')
  const tokenEl = document.getElementById('tokenCount')
  if (!sceneEl || !choicesEl) return

  // Scene text
  if (s.lastScene) {
    const clean = s.lastScene.replace(/---STATE---[\s\S]*?(?:---|$)/, '').trim()
    sceneEl.innerHTML = `<p>${escapeHtml(clean.replace(/\n/g, '<br>'))}</p>`
  } else if (s.loading) {
    sceneEl.innerHTML = '<div class="loading"><div class="spinner"></div><span>Generating scene...</span></div>'
  }

  // Token count
  if (tokenEl && s.state) {
    const tot = s.state.totalTokensInput + s.state.totalTokensOutput
    tokenEl.textContent = `${tot.toLocaleString()} tokens · $${s.state.costEstimateUsd.toFixed(4)}`
  }

  // Choices
  choicesEl.innerHTML = ''
  if (s.loading) {
    choicesEl.innerHTML = '<div class="loading"><div class="spinner"></div><span>Thinking...</span></div>'
  } else if (s.lastScene && s.state) {
    // Extract choices from scene text
    const lines = s.lastScene.split('\n')
    const choiceLines = lines.filter(l => /^\[\d\]/.test(l.trim())).slice(0, 4)
    for (const cl of choiceLines) {
      const btn = $<HTMLButtonElement>('button', 'choice-btn', cl.trim())
      btn.onclick = () => store.submitChoice(cl.trim())
      choicesEl.appendChild(btn)
    }

    // Free-form input
    const row = $<HTMLDivElement>('div', 'free-input')
    const inp = $<HTMLInputElement>('input', '')
    inp.type = 'text'; inp.placeholder = 'Type your own action...'
    const go = $<HTMLButtonElement>('button', '', '→')
    go.onclick = () => { if (inp.value.trim()) { store.submitChoice(inp.value.trim()); inp.value = '' } }
    inp.onkeydown = (e: KeyboardEvent) => { if (e.key === 'Enter') go.click() }
    row.append(inp, go)
    choicesEl.appendChild(row)
  }
}

// ── History panel ──
function buildHistory(s: AppState) {
  historyEl.innerHTML = `
    <div class="game-header">
      <span class="title">📜 Transcript</span>
      <span class="meta">${s.messages.length} messages</span>
    </div>
    <div class="scene" id="histContent"></div>
    <button id="backBtn1" style="margin-top:12px;background:var(--surface2);color:var(--text)">← Back to Game</button>
  `
  const content = document.getElementById('histContent')!
  content.innerHTML = ''
  for (const msg of s.messages) {
    if (msg.role === 'system') continue
    const entry = $('div', 'entry')
    entry.append(
      $('div', `role-${msg.role}`, `[${msg.role === 'user' ? 'You' : 'Scene'}]`),
      $('div', '', msg.content.replace(/---STATE---[\s\S]*?(?:---|$)/, '').trim().slice(0, 500))
    )
    content.appendChild(entry)
  }
  historyEl.querySelector('#backBtn1')!.addEventListener('click', () => store.setView('game'))
}

// ── Status panel ──
function buildStatus(s: AppState) {
  if (!s.state) {
    statusEl.innerHTML = '<h2>📊 Status</h2><p style="color:var(--text-dim)">No active game.</p>'
    return
  }
  const st = s.state
  statusEl.innerHTML = `
    <h2 style="margin-bottom:12px">📊 Status</h2>
    <p style="margin:4px 0;font-size:14px">Persona: ${st.personaName}</p>
    <p style="margin:4px 0;font-size:14px">Chapter: ${st.chapter} · Scene: ${st.scene}</p>
    <p style="margin:4px 0;font-size:14px">Credits: ₡${st.credits}</p>
    <p style="margin:4px 0;font-size:14px">Tokens: ${st.totalTokensInput.toLocaleString()} in / ${st.totalTokensOutput.toLocaleString()} out</p>
    <p style="margin:4px 0;font-size:14px">Cost: $${st.costEstimateUsd.toFixed(4)}</p>
    <p style="margin:8px 0 4px;font-size:14px">Faction Rep:</p>
    ${Object.entries(st.factionRep).map(([k, v]) => `<p style="font-family:monospace;font-size:13px;padding-left:16px;color:var(--text-dim);margin:2px 0">${k}: ${v}</p>`).join('')}
    <p style="margin:8px 0 4px;font-size:14px">Crew:</p>
    ${Object.entries(st.crew).filter(([_, v]) => v).map(([k, v]) => `<p style="font-family:monospace;font-size:13px;padding-left:16px;color:var(--text-dim);margin:2px 0">${k}: ${v!.name || '?'} (L:${v!.loyalty} T:${v!.trauma})</p>`).join('')}
    <button id="backBtn2" style="margin-top:16px;background:var(--surface2);color:var(--text)">← Back to Game</button>
  `
  statusEl.querySelector('#backBtn2')!.addEventListener('click', () => store.setView('game'))
}

// ── Router ──
function showPanel(name: string) {
  for (const [k, v] of Object.entries(allPanels)) {
    v.style.display = k === name ? '' : 'none'
  }
}

function escapeHtml(s: string): string {
  const d = document.createElement('div')
  d.textContent = s
  return d.innerHTML
}

// ── Subscribe to state changes ──
store.sub((s: AppState) => {
  // Show panel
  showPanel(s.view)

  // Always update error
  showError(s.error)

  // Welcome: update personas, key, start button
  if (s.view === 'welcome') {
    if (s.personas.length > 0 && personaGrid.children.length === 0) {
      buildPersonaCards(s.personas)
    }
    updateStartBtn()
  }

  // Game: build or update
  if (s.view === 'game') {
    if (!gameEl.querySelector('.game-header')) {
      buildGame(s)
    } else {
      renderGameContent(s)
    }
    // Update bottom nav active state
    gameEl.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'))
    const navBtns = gameEl.querySelectorAll('.nav-btn')
    if (navBtns.length > 0) navBtns[0].classList.add('active')
  }

  // History/Status: rebuild
  if (s.view === 'history') buildHistory(s)
  if (s.view === 'status') buildStatus(s)
})

// ── Initial render ──
const initState = store.get()
showPanel(initState.view)
if (initState.view === 'game') buildGame(initState)
