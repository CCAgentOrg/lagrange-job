# The Lagrange Job Monorepo

**LLM-Adaptive Narrative RPG** — 2030, orbital data centers, AGI labs, and humanoid factories. You decide who gets there first — and what they find.

## Structure

```
lagrange-job/
├── personas/               # Shared persona library (JSON)
├── templates/              # Shared prompt templates (markdown)
├── packages/
│   ├── cli/                # Python CLI (pip installable)
│   │   ├── lagrange/
│   │   │   ├── cli.py      # CLI entry point
│   │   │   ├── engine.py   # Game loop
│   │   │   ├── llm.py      # LLM providers (OpenAI, Anthropic, Gemini, OpenCode Zen)
│   │   │   ├── state.py    # State machine
│   │   │   ├── persona.py  # Persona loading
│   │   │   └── templates.py# Prompt compilation
│   │   └── pyproject.toml
│   └── pwa/                # Progressive Web App (TypeScript + Vite)
│       ├── src/
│       │   ├── main.ts     # App entry + rendering
│       │   └── lib/
│       │       ├── store.ts    # State management
│       │       ├── llm.ts      # Browser LLM client
│       │       ├── personas.ts # Persona fetching
│       │       ├── templates.ts# Template loading
│       │       └── types.ts    # Shared types
│       ├── index.html
│       └── vite.config.ts
└── .github/workflows/      # CI
```

## Quick Start (CLI)

```bash
# Install
pip install -e packages/cli

# List personas
lagrange list

# Start a game
lagrange init --persona 001

# Play (set OPENCODE_ZEN_API_KEY or LAGRANGE_API_KEY first)
lagrange play

# Check status
lagrange status
```

## Quick Start (PWA)

```bash
cd packages/pwa
npm install
npm run dev     # dev server at localhost:5173
npm run build   # production build to dist/
```

## The 1M Context Philosophy

The entire game — all 8 chapters, the persona profile, and the full history — is designed to fit in a single 1M-token context window. The LLM sees everything upfront, enabling foreshadowing, callbacks, and perfect consistency across a multi-hour playthrough.

## License

MIT
