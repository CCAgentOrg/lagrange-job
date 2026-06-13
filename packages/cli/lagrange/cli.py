"""CLI entry point — argparse interface for The Lagrange Job."""

import json
import sys
import textwrap
from pathlib import Path

from . import state as st
from . import engine
from . import llm as llm_mod
from .persona import load_persona, list_personas, _find_persona_file

LAGRANGE_DIR = Path(".lagrange")


def cmd_init(args):
    """Initialize a new game."""
    lagrange_path = Path.cwd() / LAGRANGE_DIR

    if lagrange_path.exists():
        print("⚠️  .lagrange/ already exists. Delete it first: rm -rf .lagrange")
        return

    persona = load_persona(args.persona)
    if not persona:
        print(f"❌ Persona '{args.persona}' not found. Available:")
        for pid, pname in sorted(list_personas().items()):
            print(f"  {pid}: {pname}")
        return

    lagrange_path.mkdir(parents=True, exist_ok=True)

    # Save persona
    with open(lagrange_path / "persona.json", "w") as f:
        json.dump(persona, f, indent=2)

    # Create initial state
    state = st.default_state(persona)
    st.save(state, lagrange_path)

    # Init history
    hp = lagrange_path / "history.md"
    with open(hp, "w") as f:
        f.write(f"# The Lagrange Job — {persona['name']}\n")
        f.write(f"Persona: {persona['name']} ({persona['id']})\n")
        f.write(f"_{persona['tagline']}_\n\n---\n")

    print(f"\n✅ Game initialized: {persona['name']}")
    print(f"   Run `lagrange play` to begin.\n")


def cmd_play(args):
    """Play or resume a game."""
    lagrange_path = Path.cwd() / LAGRANGE_DIR
    if not lagrange_path.exists():
        print("❌ No .lagrange/ directory. Run `lagrange init --persona ID` first.")
        return

    provider = args.provider or "opencode-zen"
    api_key = args.key or llm_mod.detect_key(provider)
    if not api_key:
        print(f"\n🔑 No API key found for provider '{provider}'.")
        print(f"   Set one of:")
        print(f"     LAGRANGE_API_KEY, {llm_mod.ENV_KEY_MAP.get(provider, 'YOUR_KEY')}")
        print(f"   Or pass: --key YOUR_KEY")
        return

    engine.run(lagrange_path, api_key, provider, args.model, auto=args.auto)


def cmd_status(args):
    """Show current game state."""
    lagrange_path = Path.cwd() / LAGRANGE_DIR
    state = st.load(lagrange_path)
    persona = load_persona(None, lagrange_path)

    if not state:
        print("No active game.")
        return

    pname = persona["name"] if persona else "Unknown"
    print(f"\n{'='*50}")
    print(f"  {pname}")
    print(f"  Run: {state.get('run_id', '?')}")
    print(f"{'='*50}")
    print(f"  Chapter: {state['chapter']} · Scene: {state['scene']}")
    print(f"  Credits: {state['credits']}")
    print(f"  Tokens: {state['total_tokens_input']:,} in / {state['total_tokens_output']:,} out")
    print(f"  Cost: ${state['cost_estimate_usd']:.4f}")
    print()
    print("  Faction Reputation:")
    for faction, rep in state.get("faction_rep", {}).items():
        bar = "█" * max(0, min(20, (rep + 50) // 5))
        print(f"    {faction:20s} [{bar:20s}] {rep}")
    print()
    print("  Crew:")
    for role, member in state.get("crew", {}).items():
        if member:
            print(f"    {role:10s} — {member.get('name', '?'):15s}  Loyalty: {member['loyalty']:3d}  Trauma: {member['trauma']:3d}")
        else:
            print(f"    {role:10s} — vacant")
    print()
    if state.get("flags"):
        print("  Flags:", state["flags"])
    if state.get("completed_at"):
        print(f"  🏁 COMPLETED: {state.get('ending', '?')}")
    print()


def cmd_history(args):
    """Show full transcript."""
    lagrange_path = Path.cwd() / LAGRANGE_DIR
    hp = lagrange_path / "history.md"
    if hp.exists():
        print(hp.read_text())
    else:
        print("No history yet.")


def cmd_list(args):
    """List available personas."""
    personas = list_personas()
    if not personas:
        print("No personas found.")
        return
    print(f"\nAvailable personas ({len(personas)}):\n")
    for pid, pname in sorted(personas.items()):
        print(f"  {pid}: {pname}")
    print()


def cmd_summary(args):
    """Show run summary (if completed)."""
    lagrange_path = Path.cwd() / LAGRANGE_DIR
    sp = lagrange_path / "summary.json"
    if sp.exists():
        with open(sp) as f:
            print(json.dumps(json.load(f), indent=2))
    else:
        print("No summary yet. Complete a run first.")


def main():
    """Main entry point."""
    import argparse

    parser = argparse.ArgumentParser(
        prog="lagrange",
        description="The Lagrange Job — LLM-Adaptive Narrative RPG",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog=textwrap.dedent("""\
            Examples:
              lagrange list
              lagrange init --persona 001
              lagrange play
              lagrange play --provider anthropic --model claude-sonnet-4-20250514
              lagrange play --auto              # testing
              lagrange status
              lagrange history
        """),
    )
    sub = parser.add_subparsers(dest="command", help="Command")

    # list
    sub.add_parser("list", help="List available personas")

    # init
    p_init = sub.add_parser("init", help="Start a new game")
    p_init.add_argument("--persona", default="001", help="Persona ID (default: 001)")

    # play
    p_play = sub.add_parser("play", help="Play or resume")
    p_play.add_argument("--key", help="API key (env: LAGRANGE_API_KEY)")
    p_play.add_argument("--provider", choices=["openai", "anthropic", "gemini", "opencode-zen"], default="opencode-zen", help="LLM provider")
    p_play.add_argument("--model", help="Model name override")
    p_play.add_argument("--auto", action="store_true", help="Auto-play (testing)")

    # status
    sub.add_parser("status", help="Show current state")

    # history
    sub.add_parser("history", help="Show transcript")

    # summary
    sub.add_parser("summary", help="Show completed run summary")

    args = parser.parse_args()

    if not args.command:
        parser.print_help()
        print("\nTip: run `lagrange list` to see available personas")
        return

    cmds = {
        "list": cmd_list,
        "init": cmd_init,
        "play": cmd_play,
        "status": cmd_status,
        "history": cmd_history,
        "summary": cmd_summary,
    }
    cmds[args.command](args)


if __name__ == "__main__":
    main()
