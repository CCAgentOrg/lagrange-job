/** Types for the PWA game. */

export interface Persona {
  id: string
  name: string
  version: number
  author: string
  tagline: string
  profile: {
    age: number
    gender: string
    region: string
    socioeconomic: string
    occupation: string
    education: string
    worldview: string
    tech_literacy: string
    relationship_to_power: string
    starting_resources: string
    personality_traits: string[]
    speech_patterns: string
  }
  backstory: string
  starting_crew_bonus: string
  faction_bias: { [key: string]: number }
  blind_spots: string[]
  voice_style: string
}

export interface CrewMember {
  loyalty: number
  trauma: number
  name: string | null
}

export interface GameState {
  runId: string
  personaId: string
  personaName: string
  chapter: number
  scene: number
  credits: number
  factionRep: { [key: string]: number }
  crew: {
    operator: CrewMember | null
    pilot: CrewMember | null
    engi: CrewMember | null
    suit: CrewMember | null
    muscle: CrewMember | null
  }
  flags: { [key: string]: boolean }
  totalTokensInput: number
  totalTokensOutput: number
  costEstimateUsd: number
  completedAt: string | null
  ending: string | null
}

export interface Message {
  role: 'system' | 'user' | 'assistant'
  content: string
}

export interface ProviderConfig {
  name: string
  model: string
  baseUrl: string
}

export const PROVIDERS: Record<string, ProviderConfig> = {
  'opencode-zen': { name: 'OpenCode Zen', model: 'deepseek-v4-flash', baseUrl: 'https://opencode.ai/zen/v1' },
  'openai': { name: 'OpenAI', model: 'gpt-4o', baseUrl: 'https://api.openai.com/v1' },
  'anthropic': { name: 'Anthropic', model: 'claude-sonnet-4-20250514', baseUrl: 'https://api.anthropic.com/v1' },
}
