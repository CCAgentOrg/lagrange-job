/** Persona type matching the CLI JSON schema. */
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
    worldview: string
    tech_literacy: string
    relationship_to_power: string
    starting_resources: string
    personality_traits: string[]
  }
  backstory: string
  faction_bias: Record<string, number>
  blind_spots: string[]
  voice_style: string
}

/** Game state (subset of CLI state.json). */
export interface GameState {
  runId: string
  personaId: string
  personaName: string
  chapter: number
  scene: number
  credits: number
  factionRep: Record<string, number>
  crew: Record<string, { loyalty: number; trauma: number; name: string | null } | null>
  flags: Record<string, boolean | string | number>
  totalTokensInput: number
  totalTokensOutput: number
  costEstimateUsd: number
  completedAt: string | null
  ending: string | null
}

/** Conversation message for the LLM. */
export interface Message {
  role: 'system' | 'user' | 'assistant'
  content: string
}

/** LLM provider configuration. */
export interface ProviderConfig {
  id: string
  name: string
  baseUrl: string
  envKey: string
  defaultModel: string
  extraHeaders?: Record<string, string>
}

export const PROVIDERS: Record<string, ProviderConfig> = {
  'opencode-zen': {
    id: 'opencode-zen',
    name: 'OpenCode Zen',
    baseUrl: 'https://opencode.ai/zen/v1',
    envKey: 'OPENCODE_ZEN_API_KEY',
    defaultModel: 'deepseek-v4-flash',
    extraHeaders: {
      'User-Agent': 'Mozilla/5.0 Lagrange-PWA/0.2',
      'Origin': 'https://lagrange-job.github.io',
      'Referer': 'https://lagrange-job.github.io/',
    },
  },
  openai: {
    id: 'openai',
    name: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    envKey: 'OPENAI_API_KEY',
    defaultModel: 'gpt-4o-mini',
  },
  anthropic: {
    id: 'anthropic',
    name: 'Anthropic',
    baseUrl: 'https://api.anthropic.com/v1',
    envKey: 'ANTHROPIC_API_KEY',
    defaultModel: 'claude-sonnet-4-20250514',
  },
}
