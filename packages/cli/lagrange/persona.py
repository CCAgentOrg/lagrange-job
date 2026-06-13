"""Persona loading and registry."""

import json
from pathlib import Path

# Lookup: personas in current dir → package bundled → shared root
_SEARCH_PATHS = [
    Path(".lagrange/personas"),
    Path.cwd() / "personas",
    Path(__file__).parent / "personas",
    Path(__file__).parent.parent.parent.parent / "personas",  # monorepo root
]


def _find_persona_file(persona_id: str) -> Path | None:
    """Find a persona JSON file across all search paths."""
    for base in _SEARCH_PATHS:
        # Try IDs: 001 → 001-indian-dropout.json, 001.json
        for pattern in [f"{persona_id}-*.json", f"{persona_id}.json"]:
            if not base.exists():
                continue
            matches = list(base.glob(pattern))
            if matches:
                return matches[0]
    return None


def load_persona(persona_id: str, lagrange_path: Path = None) -> dict | None:
    """Load a persona by ID. Checks .lagrange/ first, then bundled, then root."""
    # Check .lagrange/persona.json first (saved during init)
    if lagrange_path:
        pp = lagrange_path / "persona.json"
        if pp.exists():
            with open(pp) as f:
                return json.load(f)

    # Search paths
    pfile = _find_persona_file(persona_id)
    if pfile:
        with open(pfile) as f:
            return json.load(f)
    return None


def list_personas() -> dict[str, str]:
    """Return {id: name} for all available personas."""
    result = {}
    for base in _SEARCH_PATHS:
        if not base.exists():
            continue
        for f in sorted(base.glob("*.json")):
            if f.name == "schema.json" or f.name == "index.json":
                continue
            try:
                with open(f) as fh:
                    data = json.load(fh)
                result[data["id"]] = data.get("name", f.stem)
            except (json.JSONDecodeError, KeyError):
                continue
    return result


def get_persona_id(name: str) -> str | None:
    """Look up persona ID by name (case-insensitive, partial match)."""
    name_lower = name.lower()
    for pid, pname in list_personas().items():
        if name_lower in pname.lower() or name_lower == pid:
            return pid
    return None
