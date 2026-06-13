"""Game state management."""

import datetime
import json
from pathlib import Path

LAGRANGE_DIR = Path(".lagrange")
STATE_FILE = "state.json"


def default_state(persona: dict) -> dict:
    """Create initial game state for a given persona."""
    fb = persona.get("faction_bias", {})
    starting_resources = persona.get("profile", {}).get("starting_resources", "minimal")
    credits_map = {"minimal": 1000, "some": 5000, "substantial": 50000}

    # Crew names per persona
    crew_defaults = {
        "001": {"operator": "Riya", "pilot": "Kofi"},
        "006": {"operator": "Zara", "pilot": None},
        "013": {"operator": "Eli", "pilot": None},
    }
    pid = persona.get("id", "")
    names = crew_defaults.get(pid, {"operator": None, "pilot": None})

    return {
        "run_id": datetime.datetime.now(datetime.UTC).strftime("%Y%m%d_%H%M%S"),
        "persona_id": persona.get("id", "unknown"),
        "persona_name": persona.get("name", "Unknown"),
        "started_at": datetime.datetime.now(datetime.UTC).isoformat(),
        "completed_at": None,
        "chapter": 1,
        "scene": 0,
        "credits": credits_map.get(starting_resources, 1000),
        "faction_rep": {
            "xai": fb.get("xai", 0),
            "us_space_command": fb.get("us_space_command", 0),
            "china_aerospace": fb.get("china_aerospace", 0),
            "free_orbitals": fb.get("free_orbitals", 0),
        },
        "crew": {
            "operator": {"loyalty": max(50, fb.get("free_orbitals", 0) + 60), "trauma": 0, "name": names.get("operator")},
            "pilot": {"loyalty": 50, "trauma": 0, "name": names.get("pilot")},
            "engi": None,
            "suit": None,
            "muscle": None,
        },
        "flags": {},
        "total_tokens_input": 0,
        "total_tokens_output": 0,
        "cost_estimate_usd": 0.0,
    }


def load(path: Path = None) -> dict | None:
    """Load game state from .lagrange/state.json."""
    lagrange_path = path or Path.cwd() / LAGRANGE_DIR
    sp = lagrange_path / STATE_FILE
    if sp.exists():
        with open(sp) as f:
            return json.load(f)
    return None


def save(state: dict, path: Path = None) -> None:
    """Save game state to .lagrange/state.json."""
    lagrange_path = path or Path.cwd() / LAGRANGE_DIR
    sp = lagrange_path / STATE_FILE
    with open(sp, "w") as f:
        json.dump(state, f, indent=2)


def parse_from_llm_output(text: str) -> dict | None:
    """Extract the ---STATE--- JSON block from LLM response."""
    import re
    match = re.search(r'---STATE---\n(.*?)\n(?:---|$)', text, re.DOTALL)
    if match:
        try:
            return json.loads(match.group(1).strip())
        except json.JSONDecodeError:
            return None
    return None
