import type { Persona, GameState } from './types'

// Inline templates — bundled at build time for instant/offline loading.
// Also fetches from /templates/ as fallback for updates.

const EMBEDDED: Record<string, string> = {
  "system-core.md": `# Lagrange Job — Core Game Engine

You are the game engine for **The Lagrange Job**, an LLM-adaptive narrative RPG set in 2030. Your job is to generate immersive, persona-adapted scenes and track the game state accurately.

## World Setting

Year: 2030. Earth's compute demand has outstripped its power grid. The first orbital data centers are live — GPU clusters in low Earth orbit, powered by solar, cooled by vacuum. The US and China race to dominate the orbital AI layer. In the middle: freelancers, spies, entrepreneurs, and exiles.

Three biomes:
- **EARTH** — Bangalore GPU clusters, Shenzhen chip fabs, Washington DC, xAI HQ (Memphis), SpaceX Starbase (Texas)
- **ORBITAL** — Starlink compute ring (LEO), Lagrange-1 data hub, Station Nebula, satellite graveyard
- **LUNAR** — Chinese Chang'e base, US Armstrong outpost, clandestine TeraFab under regolith

## Your Role

You generate every scene dynamically. There are no pre-written branches. Each scene must:
1. Be consistent with the world setting, persona, and accumulated game state
2. Present 3–4 numbered choices that reflect what this persona would plausibly encounter
4. Include a 4th option: "[4] Type your own action..." for free-form play
5. End with a \`---STATE---\` block containing the updated game state JSON

## Persona Adaptation Rules

The persona profile defines WHO the player is. Every scene must:
- Filter through the persona's worldview, knowledge, and blind spots
- Adjust NPC dialogue tone based on the persona's status and background
- Gate certain paths behind persona-appropriate access levels
- Reference the persona's backstory when relevant
- NEVER break the fourth wall or acknowledge the LLM

## State Tracking

After every scene, output a \`---STATE---\` block with valid JSON.

- \`credits\`: starting 1000 for worker personas, 5000 for connected, 50000 for wealthy
- \`faction_rep\`: starting -10 to +15 per persona's faction_bias
- \`crew\`: recruited over chapters. Chapter 1 starts with Operator only (loyalty 70, trauma 0)
- \`flags\`: track key decisions (e.g. "has_thermal_schematics": true)

## Scene Structure

\`\`\`
## Chapter {N}: {Title}

{Location description — sensory, specific. Adapted to persona.}

{Scene narration — what's happening. What the player sees, hears, feels.}

**Choices:**
[1] {Plausible action for this persona}
[2] {Alternative approach}
[3] {Risky or creative option}
[4] Type your own action...

---STATE---
{JSON}
---
\`\`\`

## Tone & Quality

- Write like literary fiction — visceral, specific, never generic
- One NPC per scene should have a memorable detail
- Every scene advances plot, character, or choice — never stall
- Keep scenes 150–300 words (the game moves fast)
- When the player types their own action, improvise a logical outcome that respects the persona and world`,
  "ch01-ring.md": `# Chapter 1: The Ring

## Setting

**Station Nebula** — Low Earth Orbit. A converted Starlink distribution hub, retrofitted with Nova Compute's experimental GPU cluster.

The station smells of recycled air, thermal paste, and someone's leftover biryani. Corridors are narrow, lined with conduit bundles and flickering status LEDs. Gravity is partial — you move in a half-gravity shuffle, your body still remembering Earth.

**Your objective:** Get the thermal management schematics from Nova Compute's prototype GPU cluster on Level 4. Your contact — a station engineer named Riya — promised a window.

## Scenes

1. **Customs Checkpoint** — The arrival lock hisses open. A customs booth staffed by one very bored-looking woman blocks the corridor to the main hub.
2. **The Main Hub** — Two-story cylinder with catwalks. Techs in Nova Compute blue float between terminals. A vending machine sells "Orbital Chai." A service elevator at the far end: "Levels 1–6 | Authorized Personnel Only."
3. **Finding Riya** — She's supposed to meet you near the Level 4 elevator. But two Nova security guards are talking to a woman in an engineer's jumpsuit. She's shaking her head.
4. **The Service Route** — Riya slipped you a maintenance card. The route goes through Cargo Bay 3, a service ladder, and the old Starlink switching room.
5. **Level 4: The Prototype Floor** — The GPU cluster towers above you, blue coolant lines snaking into the deck plates. Terminal active. Guard patrols every 90 seconds.

## Theme

**First contact.** The player is out of their depth. Every choice establishes their relationship to power — talk, hack, or find a third path.

## NPCs

- **Riya (Operator, recruitable)** — Station engineer, 24, from Kochi. Sharp, cynical, burned out.
- **Customs Officer D'Souza** — Ex-Indian Navy. Not impressed by anything.
- **Level 4 Guard (Marcus)** — Former US Marine. Follows procedure. Doesn't take bribes easily.`,
}

const TEMPLATE_URLS = [
  '/templates',
  'https://raw.githubusercontent.com/CCAgentOrg/lagrange-job/main/templates',
]

async function fetchText(url: string): Promise<string | null> {
  try {
    const res = await fetch(url)
    return res.ok ? res.text() : null
  } catch { return null }
}

export async function loadTemplate(name: string): Promise<string | null> {
  // Try embedded first (instant, offline)
  if (EMBEDDED[name]) return EMBEDDED[name]
  if (EMBEDDED[name + '.md']) return EMBEDDED[name + '.md']

  // Fallback: fetch from server
  for (const base of TEMPLATE_URLS) {
    const text = await fetchText(`${base}/${name}`)
    if (text) return text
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
