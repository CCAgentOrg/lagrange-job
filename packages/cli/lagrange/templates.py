"""Template loading and prompt compilation."""

from pathlib import Path

_SEARCH_PATHS = [
    Path(".lagrange/templates"),
    Path.cwd() / "templates",
    Path(__file__).parent / "templates",
    Path(__file__).parent.parent.parent.parent / "templates",  # monorepo root
]


def load_template(name: str) -> str | None:
    """Load a template file (system-core.md or chXX-*.md) from search paths."""
    for base in _SEARCH_PATHS:
        tp = base / name
        if tp.exists():
            with open(tp) as f:
                return f.read()
        # Try glob for chXX-* if exact name not found
        if name.startswith("ch") and not tp.exists():
            matches = list(base.glob(f"{name}*.md"))
            if matches:
                with open(matches[0]) as f:
                    return f.read()
    return None


def compile_system_prompt(persona: dict, state: dict) -> str:
    """Build the full system prompt for the LLM."""
    core = load_template("system-core.md") or "# Core rules missing"
    chapter_tpl = load_template(f"ch{state['chapter']:02d}")
    if not chapter_tpl:
        chapter_tpl = f"# Chapter {state['chapter']}\n\n(Chapter template not found — the LLM will improvise.)"

    profile = persona.get("profile", {})
    persona_block = f"""
## Active Persona

**{persona.get('name', 'Unknown')}** — {persona.get('tagline', '')}

- Age: {profile.get('age', '?')} · Region: {profile.get('region', '?')}
- Background: {profile.get('socioeconomic', '?')} · Worldview: {profile.get('worldview', '?')}
- Tech literacy: {profile.get('tech_literacy', 'medium')}
- Voice: {persona.get('voice_style', 'first-person')}

Backstory: {persona.get('backstory', '')}

Blind spots: {', '.join(persona.get('blind_spots', []))}
"""

    state_block = f"""
## Current Game State

- Chapter {state['chapter']} · Scene {state['scene']}
- Credits: {state['credits']}
- Faction Rep: xAI={state['faction_rep']['xai']} · USSC={state['faction_rep']['us_space_command']} · China={state['faction_rep']['china_aerospace']} · Free Orbitals={state['faction_rep']['free_orbitals']}
- Crew: {sum(1 for c in state['crew'].values() if c is not None)} active
- Key flags: {state['flags']}
"""

    return f"{core}\n\n{persona_block}\n\n## Current Chapter\n\n{chapter_tpl}\n\n{state_block}\n\n## Begin\n\nGenerate Scene {state['scene'] + 1} of Chapter {state['chapter']} now. Output the ---STATE--- block with updated JSON."
