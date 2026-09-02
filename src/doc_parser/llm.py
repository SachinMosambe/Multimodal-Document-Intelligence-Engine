"""OpenAI-compatible LLM client. Defaults to OpenRouter's free-model router."""
from __future__ import annotations

from types import SimpleNamespace
from typing import TYPE_CHECKING, Any

import httpx
from openai import AsyncOpenAI

from doc_parser.config import DEFAULT_LLM_NUM_CTX

if TYPE_CHECKING:
    from doc_parser.config import Settings

OPENROUTER_BASE_URL = "https://openrouter.ai/api/v1"
OLLAMA_BASE_URL = "http://localhost:11434/v1"
DEFAULT_FREE_MODEL = "openrouter/free"
DEFAULT_FALLBACK_MODELS = (
    "google/gemma-4-31b-it:free",
    "minimax/minimax-m3:free",
    "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free",
)


def _secret_value(value: Any) -> str | None:
    if value is None:
        return None
    getter = getattr(value, "get_secret_value", None)
    if callable(getter):
        secret = getter()
        return secret if secret else None
    if isinstance(value, str) and value:
        return value
    return None


def get_llm_provider(settings: Settings) -> str:
    return str(getattr(settings, "llm_provider", "openrouter") or "openrouter").lower()


def get_llm_model(settings: Settings) -> str:
    return (
        getattr(settings, "llm_model", None)
        or getattr(settings, "openai_llm_model", None)
        or DEFAULT_FREE_MODEL
    )


def _fallback_models(settings: Settings) -> list[str]:
    raw = getattr(settings, "openrouter_fallback_models", None)
    if raw is None:
        return list(DEFAULT_FALLBACK_MODELS)
    if isinstance(raw, str):
        return [item.strip() for item in raw.split(",") if item.strip()]
    return [str(item) for item in raw if str(item).strip()]


def llm_request_extras(settings: Settings) -> dict[str, Any]:
    """Provider extras: OpenRouter failover, or Ollama num_ctx."""
    provider = get_llm_provider(settings)
    if provider == "ollama":
        return {"extra_body": {"options": ollama_options(settings)}}
    if provider != "openrouter":
        return {}
    primary = get_llm_model(settings)
    extras = [model for model in _fallback_models(settings) if model != primary]
    extra_body: dict[str, Any] = {"provider": {"allow_fallbacks": True}}
    if extras:
        extra_body["models"] = extras
    return {"extra_body": extra_body}


def ollama_options(settings: Settings, **kwargs: Any) -> dict[str, Any]:
    """Native Ollama generation options, including context length."""
    options: dict[str, Any] = {
        "num_ctx": int(getattr(settings, "llm_num_ctx", 0) or DEFAULT_LLM_NUM_CTX),
    }
    if "temperature" in kwargs and kwargs["temperature"] is not None:
        options["temperature"] = kwargs["temperature"]
    predict = kwargs.get("max_completion_tokens") or kwargs.get("max_tokens")
    if predict is not None:
        options["num_predict"] = int(predict)
    return options


def ollama_chat_url(base_url: str) -> str:
    """Map OpenAI-compat base (…/v1) to Ollama's native /api/chat."""
    root = (base_url or OLLAMA_BASE_URL).rstrip("/")
    if root.endswith("/v1"):
        root = root[:-3]
    return f"{root.rstrip('/')}/api/chat"


def openai_messages_to_ollama(messages: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Convert OpenAI chat messages (including image_url parts) to Ollama's format."""
    converted: list[dict[str, Any]] = []
    for message in messages:
        role = message.get("role") or "user"
        content = message.get("content")
        if isinstance(content, str) or content is None:
            converted.append({"role": role, "content": content or ""})
            continue
        texts: list[str] = []
        images: list[str] = []
        for part in content:
            if not isinstance(part, dict):
                continue
            if part.get("type") == "text":
                texts.append(str(part.get("text") or ""))
            elif part.get("type") == "image_url":
                url = str((part.get("image_url") or {}).get("url") or "")
                if "base64," in url:
                    images.append(url.split("base64,", 1)[1])
                elif url:
                    images.append(url)
        item: dict[str, Any] = {"role": role, "content": "\n".join(texts)}
        if images:
            item["images"] = images
        converted.append(item)
    return converted


def build_ollama_chat_payload(settings: Settings, **kwargs: Any) -> dict[str, Any]:
    """JSON body for POST /api/chat with a real num_ctx."""
    kwargs.pop("extra_body", None)
    payload: dict[str, Any] = {
        "model": kwargs.get("model") or get_llm_model(settings),
        "messages": openai_messages_to_ollama(list(kwargs.get("messages") or [])),
        "stream": False,
        "options": ollama_options(settings, **kwargs),
    }
    return payload


async def _ollama_native_chat(settings: Settings, **kwargs: Any) -> Any:
    """Call Ollama /api/chat so num_ctx is honored (OpenAI /v1 ignores it)."""
    base_url = getattr(settings, "ollama_base_url", None) or OLLAMA_BASE_URL
    payload = build_ollama_chat_payload(settings, **kwargs)
    async with httpx.AsyncClient(timeout=httpx.Timeout(300.0)) as http:
        response = await http.post(ollama_chat_url(base_url), json=payload)
        try:
            response.raise_for_status()
        except httpx.HTTPStatusError as exc:
            detail = (exc.response.text or str(exc)).strip()
            raise RuntimeError(f"Ollama chat failed: {detail}") from exc
        data = response.json()
    content = ((data.get("message") or {}).get("content")) or ""
    return SimpleNamespace(choices=[SimpleNamespace(message=SimpleNamespace(content=content))])


def build_llm_client(settings: Settings) -> AsyncOpenAI:
    """Return an AsyncOpenAI client pointed at Ollama, OpenRouter, or OpenAI."""
    provider = get_llm_provider(settings)
    if provider == "ollama":
        base_url = getattr(settings, "ollama_base_url", None) or OLLAMA_BASE_URL
        return AsyncOpenAI(api_key="ollama", base_url=base_url)

    if provider == "openrouter":
        api_key = _secret_value(getattr(settings, "openrouter_api_key", None)) or _secret_value(
            getattr(settings, "openai_api_key", None)
        )
        base_url = getattr(settings, "openrouter_base_url", None) or OPENROUTER_BASE_URL
        referer = getattr(settings, "openrouter_http_referer", None) or (
            "https://github.com/SachinMosambe/Multimodal-Document-Intelligence-Engine"
        )
        title = getattr(settings, "openrouter_app_title", None) or "AskDocs"
        return AsyncOpenAI(
            api_key=api_key,
            base_url=base_url,
            default_headers={
                "HTTP-Referer": referer,
                "X-Title": title,
            },
        )

    api_key = _secret_value(getattr(settings, "openai_api_key", None))
    return AsyncOpenAI(api_key=api_key)


async def llm_chat(
    client: AsyncOpenAI,
    settings: Settings | None = None,
    **kwargs: Any,
) -> Any:
    """chat.completions.create with OpenRouter failover extras when configured.

    Ollama uses the native /api/chat endpoint so ``num_ctx`` is actually applied.
    The OpenAI-compatible /v1 route silently keeps the 4096 default.
    """
    if settings is not None and get_llm_provider(settings) == "ollama":
        kwargs.setdefault("model", get_llm_model(settings))
        return await _ollama_native_chat(settings, **kwargs)

    if settings is not None:
        kwargs.setdefault("model", get_llm_model(settings))
        extras = llm_request_extras(settings)
        extra_body = {**extras.get("extra_body", {}), **(kwargs.pop("extra_body", None) or {})}
        if extra_body:
            kwargs["extra_body"] = extra_body
    return await client.chat.completions.create(**kwargs)
