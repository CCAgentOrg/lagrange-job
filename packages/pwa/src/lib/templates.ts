import type { Persona, GameState } from './types'

const TEMPLATE_URLS = [
  'https://raw.githubusercontent.com/lagrange-job/lagrange-job/main/templates',
  '/templates',
]

async function fetchText(url: string): Promise<string | null> {
  try {
    const res = await fetch(url)
    return res.ok ? res.text() : null
  } catch { return null }
}

export async function loadTemplate(name: string): Promise<string | null> {
  for (const base of TEMPLATE_URLS) {
    const text = await fetchText(`${base}/${name}`)
    if (text) return text
    // Try with .md extension
    if (!name.endsWith('.md')) {
      const text2 = await fetchText(`${base}/${name}.md`)
      if (text2) return text2
    }
  }
  return null
}

export async function compileSystemPrompt(persona: Persona, state: GameState): Promise<string> {
  const core = await loadTemplate('system-core.md') || '# Core rules missing'
  const chapterTpl = await loadTemplate(`ch${String(state.chapter).padStart(2, '0')}`)
    || `# Chapter ${state.chapter}\n\n(The chapter template is loading — the LLM will improvise.)`

  const profile = persona.profile

  const personaBlock = `
## Active Persona

**${persona.name}** — ${persona.tagline}

- Age: ${profile.age} · Region: ${profile.region}
- Background: ${profile.socioeconomic} · Worldview: ${profile.worldview}
- Tech literacy: ${profile.tech_literacy}
- Voice: ${persona.voice_style}

Backstory: ${persona.backstory}

Blind spots: ${persona.blind_spots.join(', ')}
`

  const stateBlock = `
## Current Game State

- Chapter ${state.chapter} · Scene ${state.scene}
- Credits: ${state.credits}
- Faction Rep: xAI=${state.factionRep.xai ?? 0} · USSC=${state.factionRep.us_space_command ?? 0} · China=${state.factionRep.china_aerospace ?? 0} · Free Orbitals=${state.factionRep.free_orbitals ?? 0}
- Crew: ${Object.values(state.crew).filter(Boolean).length} active
- Key flags: ${JSON.stringify(state.flags)}
`

  return `${core}\n\n${personaBlock}\n\n## Current Chapter\n\n${chapterTpl}\n\n${stateBlock}\n\n## Begin\n\nGenerate Scene ${state.scene + 1} of Chapter ${state.chapter} now. Output the ---STATE--- block with updated JSON.`
}
