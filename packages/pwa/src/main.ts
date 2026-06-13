/**
 * Main app rendering — vanilla DOM, reactive via store subscriptions.
 */
import { store, type AppState } from './lib/store'
import { PROVIDERS } from './lib/types'

function el(tag: string, attrs: Record<string, string> = {}, ...children: (string | HTMLElement)[]): HTMLElement {
  const e = document.createElement(tag)
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v)
  for (const c of children) {
    if (typeof c === 'string') e.appendChild(document.createTextNode(c))
    else e.appendChild(c)
  }
  return e
}

// ─── Welcome View ─────────────────────────────────────────────

function renderWelcome(s: AppState): HTMLElement {
  const container = el('div', { class: 'view welcome' })

  container.appendChild(el('h1', {}, 'The Lagrange Job'))
  container.appendChild(el('p', { class: 'tagline' },
    '2030. Orbital data centers. AGI labs. Humanoid factories.\nYou decide who gets there first — and what they find.'
  ))

  // API Key Input
  const keyGroup = el('div', { class: 'key-input' })
  keyGroup.appendChild(el('label', {}, 'API Key'))
  const keyInput = el('input', {
    type: 'password',
    placeholder: 'sk-... or paste your key',
    value: s.apiKey,
  }) as HTMLInputElement
  keyInput.oninput = () => {
    store.set({ apiKey: keyInput.value })
    store.persistKey('apiKey')
  }
  keyGroup.appendChild(keyInput)
  container.appendChild(keyGroup)

  // Provider selector
  const provGroup = el('div', { class: 'provider-select' })
  for (const [id, p] of Object.entries(PROVIDERS)) {
    const btn = el('button', {
      class: `provider-btn ${s.selectedProvider === id ? 'active' : ''}`,
    }, p.name)
    btn.onclick = () => {
      store.set({ selectedProvider: id })
      store.persistKey('provider')
    }
    provGroup.appendChild(btn)
  }
  keyGroup.appendChild(provGroup)

  // Persona grid
  if (s.personas.length > 0) {
    container.appendChild(el('h2', { style: 'font-size:16px;margin-top:8px;' }, 'Choose Your Persona'))

    const grid = el('div', { class: 'persona-grid' })
    for (const p of s.personas) {
      const card = el('div', {
        class: `persona-card ${s.selectedPersona?.id === p.id ? 'selected' : ''}`,
      })
      card.appendChild(el('div', { class: 'name' }, p.name))
      card.appendChild(el('div', { class: 'desc' }, p.tagline))
      card.onclick = () => store.set({ selectedPersona: p })
      grid.appendChild(card)
    }
    container.appendChild(grid)
  } else {
    container.appendChild(el('p', { style: 'color:var(--text-dim);font-size:13px;margin-top:12px;' },
      'Loading personas... (or play with a local .lagrange/persona.json)'
    ))
  }

  // Start button
  const startBtn = el('button', {
    class: 'start-btn',
    disabled: !s.selectedPersona || !s.apiKey ? 'true' : undefined,
  }, '▶  BEGIN')
  startBtn.onclick = () => store.startGame()
  container.appendChild(startBtn)

  // Error
  if (s.error) {
    container.appendChild(el('p', { style: 'color:var(--danger);font-size:13px;margin-top:8px;' }, s.error))
  }

  return container
}

// ─── Game View ────────────────────────────────────────────────

function renderGame(s: AppState): HTMLElement {
  const container = el('div', { class: 'view' })

  // Header
  const header = el('div', { class: 'game-header' })
  header.appendChild(el('span', { class: 'title' },
    `Ch.${s.state?.chapter} · ${s.state?.personaName || ''}`
  ))
  const meta = el('span', { class: 'meta' },
    `Scene ${s.state?.scene || 0}`
  )
  header.appendChild(meta)
  container.appendChild(header)

  // Scene content
  const scene = el('div', { class: 'scene' })
  if (s.lastScene) {
    // Strip state block and render
    const clean = s.lastScene.replace(/---STATE---[\s\S]*?(?:---|$)/, '').trim()
    scene.appendChild(el('p', {}, clean))
  } else if (s.loading) {
    const loading = el('div', { class: 'loading' })
    loading.appendChild(el('div', { class: 'spinner' }))
    loading.appendChild(el('span', {}, 'Generating scene...'))
    scene.appendChild(loading)
  }
  container.appendChild(scene)

  // Status bar
  const status = el('div', { class: 'status-bar' })
  if (s.state) {
    status.appendChild(el('span', { class: 'credits' }, `₡${s.state.credits}`))
    status.appendChild(el('span', { class: 'tokens' },
      `${s.state.totalTokensInput + s.state.totalTokensOutput} tokens · $${s.state.costEstimateUsd.toFixed(4)}`
    ))
  }
  container.appendChild(status)

  // Choices
  const choices = el('div', { class: 'choices' })

  if (s.loading) {
    // Show spinner inline
    const loading = el('div', { class: 'loading' })
    loading.appendChild(el('div', { class: 'spinner' }))
    loading.appendChild(el('span', {}, 'Thinking...'))
    choices.appendChild(loading)
  } else if (s.lastScene) {
    // Extract numbered choices from the scene text
    const choiceMatch = s.lastScene.match(/\[\d+\].*?(?=\n---STATE|---|\n\n|$)/gs)
    const foundChoices: string[] = []
    if (choiceMatch) {
      for (const c of choiceMatch) {
        const trimmed = c.trim()
        if (trimmed && trimmed.match(/^\[\d\]/)) {
          foundChoices.push(trimmed)
        }
      }
    }

    if (foundChoices.length > 0) {
      for (const choice of foundChoices.slice(0, 4)) {
        const btn = el('button', { class: 'choice-btn' }, choice)
        btn.onclick = () => store.submitChoice(choice)
        choices.appendChild(btn)
      }
    }

    // Free-form input
    const freeRow = el('div', { class: 'free-input' })
    const freeInput = el('input', {
      type: 'text',
      placeholder: 'Type your own action...',
    }) as HTMLInputElement
    const goBtn = el('button', {}, '→')
    goBtn.onclick = () => {
      if (freeInput.value.trim()) {
        store.submitChoice(freeInput.value.trim())
        freeInput.value = ''
      }
    }
    freeInput.onkeydown = (e: KeyboardEvent) => {
      if (e.key === 'Enter') goBtn.click()
    }
    freeRow.appendChild(freeInput)
    freeRow.appendChild(goBtn)
    choices.appendChild(freeRow)
  }

  container.appendChild(choices)

  // Bottom nav
  const nav = el('div', { class: 'bottom-nav' })
  const navItems = [
    { icon: '🎮', label: 'Game', view: 'game' as const },
    { icon: '📜', label: 'History', view: 'history' as const },
    { icon: '📊', label: 'Status', view: 'status' as const },
    { icon: '⚙️', label: 'Setup', view: 'welcome' as const },
  ]
  for (const item of navItems) {
    const btn = el('button', {
      class: `nav-btn ${s.view === item.view ? 'active' : ''}`,
    })
    btn.appendChild(el('span', { class: 'icon' }, item.icon))
    btn.appendChild(el('span', {}, item.label))
    btn.onclick = () => store.setView(item.view)
    nav.appendChild(btn)
  }
  container.appendChild(nav)

  return container
}

// ─── History View ─────────────────────────────────────────────

function renderHistory(s: AppState): HTMLElement {
  const container = el('div', { class: 'view history-view' })

  const header = el('div', { class: 'game-header' })
  header.appendChild(el('span', { class: 'title' }, '📜 Transcript'))
  header.appendChild(el('span', { class: 'meta' }, `${s.messages.length} messages`))
  container.appendChild(header)

  const scene = el('div', { class: 'scene' })
  for (const msg of s.messages) {
    if (msg.role === 'system') continue // skip system prompts
    const entry = el('div', { class: 'entry' })
    const label = msg.role === 'user' ? 'You' : 'Scene'
    entry.appendChild(el('div', { class: `role-${msg.role}` },
      `[${label}]`
    ))
    const clean = msg.content.replace(/---STATE---[\s\S]*?(?:---|$)/, '').trim()
    entry.appendChild(el('div', {}, clean.slice(0, 500)))
    scene.appendChild(entry)
  }
  container.appendChild(scene)

  // Close button
  const btn = el('button', {
    style: 'margin-top:12px;background:var(--surface2);color:var(--text);',
  }, '← Back to Game')
  btn.onclick = () => store.setView('game')
  container.appendChild(btn)

  return container
}

// ─── Status View ──────────────────────────────────────────────

function renderStatus(s: AppState): HTMLElement {
  const container = el('div', { class: 'view' })
  container.appendChild(el('h2', { style: 'margin-bottom:12px;' }, '📊 Status'))

  if (!s.state) {
    container.appendChild(el('p', { style: 'color:var(--text-dim);' }, 'No active game.'))
    return container
  }

  const st = s.state

  const lines = [
    `Persona: ${st.personaName}`,
    `Chapter: ${st.chapter} · Scene: ${st.scene}`,
    `Credits: ₡${st.credits}`,
    `Tokens: ${st.totalTokensInput.toLocaleString()} in / ${st.totalTokensOutput.toLocaleString()} out`,
    `Cost: $${st.costEstimateUsd.toFixed(4)}`,
    '',
    'Faction Rep:',
    ...Object.entries(st.factionRep).map(([k, v]) => `  ${k}: ${v}`),
    '',
    'Crew:',
    ...Object.entries(st.crew)
      .filter(([_, v]) => v)
      .map(([k, v]) => `  ${k}: ${v!.name || '?'} (L:${v!.loyalty} T:${v!.trauma})`),
  ]

  for (const line of lines) {
    container.appendChild(el('p', { style: line.startsWith('  ') ? 'font-family:var(--font-mono);font-size:13px;padding-left:16px;color:var(--text-dim);margin:2px 0;' : 'margin:4px 0;font-size:14px;' }, line))
  }

  const btn = el('button', {
    style: 'margin-top:16px;background:var(--surface2);color:var(--text);',
  }, '← Back to Game')
  btn.onclick = () => store.setView('game')
  container.appendChild(btn)

  return container
}

// ─── Router ───────────────────────────────────────────────────

const RENDERERS: Record<string, (s: AppState) => HTMLElement> = {
  welcome: renderWelcome,
  game: renderGame,
  history: renderHistory,
  status: renderStatus,
}

function render(s: AppState) {
  const root = document.getElementById('app')
  if (!root) return
  const fn = RENDERERS[s.view] || renderWelcome
  root.innerHTML = ''
  root.appendChild(fn(s))
}

// ─── Mount ────────────────────────────────────────────────────

store.subscribe(render)

// Initial render
render(store.get())
