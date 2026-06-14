import type { Persona } from './types'

// Inline persona data — bundled at build time for instant/offline loading.
// Also fetches from /personas/ as fallback for external updates.
const EMBEDDED: Record<string, Persona> = {
  "001": {
    "id": "001",
    "name": "The Bangalore Dropout",
    "version": 1,
    "author": "lagrange-core",
    "tagline": "A 20-year-old BCom dropout who hacked a Starlink terminal and found a way up.",
    "profile": {
      "age": 20,
      "gender": "male",
      "region": "Bangalore, India",
      "socioeconomic": "lower-middle class",
      "occupation": "Student (dropped out)",
      "education": "Some college (BCom, incomplete)",
      "worldview": "pragmatic, skeptical of authority",
      "tech_literacy": "high",
      "relationship_to_power": "disenfranchised",
      "starting_resources": "minimal",
      "personality_traits": ["resourceful", "anxious under pressure", "loyal to friends", "resents gatekeeping"],
      "speech_patterns": "short sentences, mixes Kannada and English, calls people 'boss' or 'anna', sarcastic when nervous"
    },
    "backstory": "Failed 3 of 5 BCom exams at Christ University. Took a ₹500 USB drive loaded with tools from a friend who 'got out.' Now lives off chai and vada pav in a PG accommodation, hunting for a way up. The Starlink hack was an accident — but it works. His mother thinks he's still attending classes.",
    "starting_crew_bonus": "Operator starts at loyalty 75 (shared struggle background)",
    "faction_bias": { "free_orbitals": 15, "xai": 5, "us_space_command": -10, "china_aerospace": 0 },
    "blind_spots": ["doesn't understand geopolitics", "assumes all authority is corrupt", "downplays personal danger"],
    "voice_style": "first-person, informal. Swears in Kannada when stressed. Uses English for technical terms. Calls everyone 'boss' or 'anna.' Asks too many questions."
  },
  "006": {
    "id": "006",
    "name": "The Gulf Capitalist",
    "version": 1,
    "author": "lagrange-core",
    "tagline": "A 28-year-old Dubai VC who sees orbital compute as the next oil — and plans to own it.",
    "profile": {
      "age": 28,
      "gender": "male",
      "region": "Dubai, UAE",
      "socioeconomic": "upper class",
      "occupation": "Venture capitalist (junior partner, sovereign wealth fund)",
      "education": "MBA, London Business School",
      "worldview": "pragmatic, transactional, globalist",
      "tech_literacy": "medium (understands markets better than hardware)",
      "relationship_to_power": "connected",
      "starting_resources": "substantial (corporate expense account, family network)",
      "personality_traits": ["charming", "impatient", "sees people as assets", "genuinely curious about tech"],
      "speech_patterns": "polished, deal-oriented, uses financial jargon, switches to Arabic for emphasis"
    },
    "backstory": "Third son of a Dubai trading family. MBA at LBS, two years at a sovereign wealth fund. Assigned to 'emerging tech infrastructure' — a desk no one wanted two years ago. Now orbital compute is the hottest ticket in town and he's the only one who did the reading. Sees this as his generational wealth moment. His father still thinks he's in 'glorified real estate.'",
    "starting_crew_bonus": "Suit class available from Chapter 1 (pre-existing corporate connections)",
    "faction_bias": { "xai": 10, "us_space_command": 5, "china_aerospace": 5, "free_orbitals": -15 },
    "blind_spots": ["underestimates people without money", "doesn't understand loyalty that can't be bought", "assumes everyone has a price"],
    "voice_style": "first-person, polished. Asks about valuations before anything else. Drops names casually. Calls everyone by their first name too quickly. Makes offers before understanding the situation."
  },
  "013": {
    "id": "013",
    "name": "The Amish Exile",
    "version": 1,
    "author": "lagrange-core",
    "tagline": "A 19-year-old who left the only world he knew — and found a new one in the black.",
    "profile": {
      "age": 19,
      "gender": "male",
      "region": "Lancaster County, Pennsylvania, USA",
      "socioeconomic": "low (left with nothing)",
      "occupation": "Former farmhand",
      "education": "8th grade (Amish parochial school)",
      "worldview": "faithful but questioning, methodical, literal-minded",
      "tech_literacy": "low (knows mechanics, not electronics)",
      "relationship_to_power": "outsider (by choice)",
      "starting_resources": "none (left with a bag of clothes and a pocket knife)",
      "personality_traits": ["observant", "quiet", "doesn't lie easily", "physically capable", "asks 'why' constantly"],
      "speech_patterns": "slow, deliberate, Pennsylvania Dutch accent, avoids modern idioms, speaks in concrete terms"
    },
    "backstory": "Left the Amish community at 17. Not because he stopped believing — because he couldn't stop wondering what was out there. Spent two years doing construction work in Harrisburg, saving every dollar. An old machinist taught him welding and fabrication. Bought a one-way ticket to the 'space orientation program' he found in a library brochure. Has never touched a smartphone. Has never sent an email. But he can rebuild a diesel engine from memory and he's not afraid of the dark.",
    "starting_crew_bonus": "Engi class starts with unique 'Analog Intuition' trait (can fix things digital natives can't)",
    "faction_bias": { "free_orbitals": 10, "xai": -5, "us_space_command": 0, "china_aerospace": -5 },
    "blind_spots": ["doesn't understand networked systems", "trusts people who show him kindness too quickly", "no concept of digital surveillance"],
    "voice_style": "first-person, literal. Never uses slang. Describes things by what they do, not what they're called. Asks 'how does that work?' constantly. Notices physical details others miss. Speaks in complete, careful sentences."
  }
}

const BASE_URLS = [
  '/personas',
  'https://raw.githubusercontent.com/CCAgentOrg/lagrange-job/main/personas',
]

/** Return all available personas. Uses embedded data instantly, fetches updates. */
export async function fetchPersonas(): Promise<Persona[]> {
  const embedded = Object.values(EMBEDDED).sort((a, b) => a.id.localeCompare(b.id))
  // Try fetching updated data in background
  for (const base of BASE_URLS) {
    try {
      const idx = await fetch(`${base}/index.json`).then(r => r.json())
      const updated: Persona[] = []
      for (const id of (idx.ids as string[]) || []) {
        if (EMBEDDED[id]) {
          updated.push(EMBEDDED[id])
        } else {
          try {
            const p = await fetch(`${base}/${id}.json`).then(r => r.json())
            updated.push(p)
          } catch { /* skip missing */ }
        }
      }
      if (updated.length > 0) return updated
    } catch { /* try next or fall back */ }
  }
  return embedded
}

/** Load a single persona by ID (embedded). */
export async function fetchPersona(id: string): Promise<Persona | null> {
  return EMBEDDED[id] || null
}
