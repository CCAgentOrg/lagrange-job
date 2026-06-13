"""Core game loop — runs the interactive session."""

import datetime
from pathlib import Path

from . import state as st
from . import templates as tpl
from . import llm
from .persona import load_persona

LAGRANGE_DIR = Path(".lagrange")
HISTORY_FILE = "history.md"


def _strip_state_block(text: str) -> str:
    """Remove the ---STATE--- block from displayed text."""
    import re
    return re.sub(r'\n---STATE---\n.*?(?:\n---|$)', '', text, flags=re.DOTALL).strip()


def _append_history(lagrange_path: Path, role: str, content: str) -> None:
    """Append to the markdown history file."""
    hp = lagrange_path / HISTORY_FILE
    ts = datetime.datetime.now(datetime.UTC).strftime("%H:%M:%S")
    if role == "assistant":
        display = _strip_state_block(content)
        entry = f"\n## Scene — {ts}\n\n{display}\n"
    elif role == "user":
        entry = f"\n**You** ({ts}): {content}\n"
    elif role == "system":
        entry = f"\n---\n*{content}*\n"
    else:
        entry = f"\n**{role}** ({ts}): {content}\n"
    with open(hp, "a") as f:
        f.write(entry)


def run(lagrange_path: Path, api_key: str, provider: str = "openai", model: str | None = None, auto: bool = False) -> None:
    """Run the interactive game loop."""
    state = st.load(lagrange_path)
    persona = load_persona(state["persona_id"] if state else None, lagrange_path)

    if not state or not persona:
        print("❌ No active game found. Run `lagrange init` first.")
        return

    if state.get("completed_at"):
        print("🏁 This run is already completed. Start a new game with `lagrange init`.")
        return

    messages: list[dict] = []
    last_chapter = -1
    hp = lagrange_path / HISTORY_FILE

    print(f"\n{'='*60}")
    print(f"  THE LAGRANGE JOB — {persona['name']}")
    print(f"  Chapter {state['chapter']} · Credits: {state['credits']}")
    print(f"{'='*60}\n")

    while not state.get("completed_at"):
        # Recompile system prompt if chapter changed
        if state["chapter"] != last_chapter:
            system_prompt = tpl.compile_system_prompt(persona, state)
            messages = [{"role": "system", "content": system_prompt}]
            last_chapter = state["chapter"]

            if hp.exists():
                scene_count = hp.read_text().count("## Scene —")
                if scene_count > 0:
                    messages.append({
                        "role": "system",
                        "content": f"[Previous scenes: {scene_count} | Full transcript in history.md]"
                    })

        # Generate scene
        scene_text, inp_tok, out_tok = llm.call(messages, api_key, provider, model)
        if scene_text is None:
            print("\n❌ LLM call failed. Check your API key and network.")
            break

        # Track tokens
        state["total_tokens_input"] += inp_tok
        state["total_tokens_output"] += out_tok
        state["cost_estimate_usd"] = llm.estimate_cost(
            state["total_tokens_input"], state["total_tokens_output"], provider, model
        )

        # Parse state from response
        new_state = st.parse_from_llm_output(scene_text)
        if new_state:
            new_state["total_tokens_input"] = state["total_tokens_input"]
            new_state["total_tokens_output"] = state["total_tokens_output"]
            new_state["cost_estimate_usd"] = state["cost_estimate_usd"]
            state.update(new_state)
            st.save(state, lagrange_path)

        # Display
        display = _strip_state_block(scene_text)
        print(display)
        _append_history(lagrange_path, "assistant", scene_text)

        if state.get("completed_at"):
            print(f"\n{'='*60}")
            print(f"  🏁 GAME COMPLETE — {state.get('ending', 'Unknown ending')}")
            print(f"{'='*60}")
            st.save(state, lagrange_path)
            break

        # Player input
        if auto:
            player_input = "1"
            print("\n[Auto: 1]")
        else:
            try:
                player_input = input("\n→ Your choice (1-4, or type freely): ").strip()
            except (EOFError, KeyboardInterrupt):
                print("\n\n📀 Game saved. Come back anytime.")
                break

        if not player_input:
            continue

        if player_input.lower() in ("save", "quit", "exit"):
            print("📀 Game saved. Run `lagrange play` to resume.")
            st.save(state, lagrange_path)
            break

        messages.append({"role": "assistant", "content": scene_text})
        messages.append({"role": "user", "content": player_input})
        _append_history(lagrange_path, "user", player_input)

        state["scene"] = state.get("scene", 0) + 1
        st.save(state, lagrange_path)
