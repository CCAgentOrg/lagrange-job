"""LLM provider abstraction — supports OpenAI, Anthropic, Gemini, OpenCode Zen."""

from __future__ import annotations

import json
import os
import urllib.error
import urllib.request

# ─── Cost Estimation ─────────────────────────────────────────────────────────

_RATES: dict[str, dict[str, tuple[float, float]]] = {
    "openai": {
        "gpt-4o": (2.50, 10.00),
        "gpt-4o-mini": (0.15, 0.60),
    },
    "anthropic": {
        "claude-sonnet-4-20250514": (3.00, 15.00),
        "claude-haiku-3-20240307": (0.25, 1.25),
    },
    "gemini": {
        "gemini-2.5-pro-exp-03-25": (1.25, 5.00),
        "gemini-2.0-flash": (0.10, 0.40),
    },
    "opencode-zen": {
        "deepseek-v4-flash": (0.15, 0.60),
        "nemotron-3-ultra-free": (0.0, 0.0),
    },
}


def estimate_cost(inp: int, out: int, provider: str = "openai", model: str | None = None) -> float:
    """Rough cost estimate in USD. Accurate enough for the leaderboard."""
    model_name = model or os.environ.get("LAGRANGE_MODEL", "gpt-4o")
    prov = _RATES.get(provider, _RATES["openai"])
    in_rate, out_rate = prov.get(model_name, (3.00, 15.00))
    return round((inp / 1_000_000 * in_rate) + (out / 1_000_000 * out_rate), 4)


# ─── OpenAI-Compatible (base) ────────────────────────────────────────────────

def _call_openai_like(
    messages: list[dict],
    api_key: str,
    model: str,
    base_url: str,
    extra_headers: dict | None = None,
    timeout: int = 120,
) -> tuple[str | None, int, int]:
    """Generic OpenAI-compatible chat completions call."""
    headers = {
        "Content-Type": "application/json",
        "Authorization": f"Bearer {api_key}",
    }
    if extra_headers:
        headers.update(extra_headers)

    data = json.dumps({
        "model": model,
        "messages": messages,
        "max_tokens": 4096,
        "temperature": 0.9,
    }).encode()

    req = urllib.request.Request(
        f"{base_url}/chat/completions",
        data=data,
        headers=headers,
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            result = json.loads(resp.read())
            content = result["choices"][0]["message"]["content"]
            usage = result.get("usage", {})
            return content, usage.get("prompt_tokens", 0), usage.get("completion_tokens", 0)
    except urllib.error.HTTPError as e:
        print(f"\n⚠️  API Error ({e.code}): {e.read().decode()[:200]}")
        return None, 0, 0


# ─── Provider Implementations ────────────────────────────────────────────────

def openai(messages: list[dict], api_key: str, model: str = "gpt-4o") -> tuple[str | None, int, int]:
    base = os.environ.get("LAGRANGE_OPENAI_BASE_URL", "https://api.openai.com/v1")
    return _call_openai_like(messages, api_key, model, base)


def anthropic(messages: list[dict], api_key: str, model: str = "claude-sonnet-4-20250514") -> tuple[str | None, int, int]:
    """Call Anthropic API."""
    system = ""
    api_messages = []
    for m in messages:
        if m["role"] == "system":
            system = m["content"]
        else:
            api_messages.append({"role": m["role"], "content": m["content"]})

    data = json.dumps({
        "model": model,
        "system": system,
        "messages": api_messages,
        "max_tokens": 4096,
        "temperature": 0.9,
    }).encode()

    req = urllib.request.Request(
        "https://api.anthropic.com/v1/messages",
        data=data,
        headers={
            "Content-Type": "application/json",
            "x-api-key": api_key,
            "anthropic-version": "2023-06-01",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=120) as resp:
            result = json.loads(resp.read())
            content = "".join(b["text"] for b in result["content"] if b["type"] == "text")
            usage = result.get("usage", {})
            return content, usage.get("input_tokens", 0), usage.get("output_tokens", 0)
    except urllib.error.HTTPError as e:
        print(f"\n⚠️  Anthropic Error ({e.code}): {e.read().decode()[:200]}")
        return None, 0, 0


def gemini(messages: list[dict], api_key: str, model: str = "gemini-2.5-pro-exp-03-25") -> tuple[str | None, int, int]:
    """Call Google Gemini via OpenAI-compatible endpoint."""
    return _call_openai_like(
        messages, api_key, model,
        base_url="https://generativelanguage.googleapis.com/v1beta/openai",
        timeout=180,
    )


def opencode_zen(messages: list[dict], api_key: str, model: str = "deepseek-v4-flash") -> tuple[str | None, int, int]:
    """Call OpenCode Zen with browser-grade headers (Cloudflare bypass)."""
    return _call_openai_like(
        messages, api_key, model,
        base_url="https://opencode.ai/zen/v1",
        extra_headers={
            "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36",
            "Origin": "https://opencode.ai",
            "Referer": "https://opencode.ai/",
        },
        timeout=180,
    )


# ─── Router ──────────────────────────────────────────────────────────────────

PROVIDERS = {
    "openai": openai,
    "anthropic": anthropic,
    "gemini": gemini,
    "opencode-zen": opencode_zen,
}

DEFAULT_MODELS = {
    "openai": "gpt-4o",
    "anthropic": "claude-sonnet-4-20250514",
    "gemini": "gemini-2.5-pro-exp-03-25",
    "opencode-zen": "deepseek-v4-flash",
}

ENV_KEY_MAP = {
    "openai": "OPENAI_API_KEY",
    "anthropic": "ANTHROPIC_API_KEY",
    "gemini": "GEMINI_API_KEY",
    "opencode-zen": "OPENCODE_ZEN_API_KEY",
}


def detect_key(provider: str) -> str | None:
    """Find API key for a provider from env vars."""
    key = os.environ.get("LAGRANGE_API_KEY")
    if key:
        return key
    env_var = ENV_KEY_MAP.get(provider)
    if env_var:
        return os.environ.get(env_var)
    return None


def call(messages: list[dict], api_key: str, provider: str = "openai", model: str | None = None) -> tuple[str | None, int, int]:
    """Route to the right LLM provider."""
    fn = PROVIDERS.get(provider)
    if not fn:
        print(f"\n⚠️  Unknown provider '{provider}'. Available: {', '.join(PROVIDERS)}")
        return None, 0, 0
    model = model or os.environ.get("LAGRANGE_MODEL") or DEFAULT_MODELS.get(provider, "gpt-4o")
    return fn(messages, api_key, model)
