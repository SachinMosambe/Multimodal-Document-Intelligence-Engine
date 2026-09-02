"""Unit tests for the OpenRouter / OpenAI-compatible LLM client helpers."""
from __future__ import annotations

import sys
from pathlib import Path
from unittest.mock import MagicMock, patch

sys.path.insert(0, str(Path(__file__).parent.parent.parent / "src"))

from doc_parser.llm import (  # noqa: E402
    DEFAULT_FREE_MODEL,
    OPENROUTER_BASE_URL,
    build_llm_client,
    build_ollama_chat_payload,
    get_llm_model,
    get_llm_provider,
    llm_request_extras,
    ollama_chat_url,
    openai_messages_to_ollama,
)


def _settings(**overrides: object) -> MagicMock:
    settings = MagicMock()
    settings.llm_provider = "openrouter"
    settings.llm_model = DEFAULT_FREE_MODEL
    settings.openai_llm_model = DEFAULT_FREE_MODEL
    settings.openrouter_api_key = MagicMock()
    settings.openrouter_api_key.get_secret_value.return_value = "sk-or-test"
    settings.openai_api_key = None
    settings.openrouter_base_url = OPENROUTER_BASE_URL
    settings.openrouter_http_referer = "http://localhost"
    settings.openrouter_app_title = "AskDocs"
    settings.openrouter_fallback_models = (
        "google/gemma-4-31b-it:free,minimax/minimax-m3:free"
    )
    for key, value in overrides.items():
        setattr(settings, key, value)
    return settings


def test_default_provider_and_model() -> None:
    settings = _settings()
    assert get_llm_provider(settings) == "openrouter"
    assert get_llm_model(settings) == "openrouter/free"


def test_openrouter_client_uses_openrouter_base_url() -> None:
    settings = _settings()
    with patch("doc_parser.llm.AsyncOpenAI") as mock_cls:
        build_llm_client(settings)
    kwargs = mock_cls.call_args.kwargs
    assert kwargs["base_url"] == OPENROUTER_BASE_URL
    assert kwargs["api_key"] == "sk-or-test"
    assert kwargs["default_headers"]["X-Title"] == "AskDocs"


def test_openai_provider_skips_openrouter_base_url() -> None:
    openai_key = MagicMock()
    openai_key.get_secret_value.return_value = "sk-openai"
    settings = _settings(llm_provider="openai", openai_api_key=openai_key)
    with patch("doc_parser.llm.AsyncOpenAI") as mock_cls:
        build_llm_client(settings)
    kwargs = mock_cls.call_args.kwargs
    assert kwargs["api_key"] == "sk-openai"
    assert "base_url" not in kwargs


def test_ollama_client_uses_local_base_url() -> None:
    settings = _settings(
        llm_provider="ollama",
        llm_model="qwen2.5vl:3b",
        ollama_base_url="http://localhost:11434/v1",
    )
    with patch("doc_parser.llm.AsyncOpenAI") as mock_cls:
        build_llm_client(settings)
    kwargs = mock_cls.call_args.kwargs
    assert kwargs["api_key"] == "ollama"
    assert kwargs["base_url"] == "http://localhost:11434/v1"


def test_openrouter_extras_include_fallbacks() -> None:
    extras = llm_request_extras(_settings())
    assert extras["extra_body"]["provider"]["allow_fallbacks"] is True
    assert "google/gemma-4-31b-it:free" in extras["extra_body"]["models"]
    assert DEFAULT_FREE_MODEL not in extras["extra_body"]["models"]


def test_ollama_extras_set_num_ctx() -> None:
    extras = llm_request_extras(
        _settings(llm_provider="ollama", llm_model="qwen2.5vl:7b", llm_num_ctx=32768)
    )
    assert extras["extra_body"]["options"]["num_ctx"] == 32768


def test_ollama_extras_default_num_ctx_when_unset() -> None:
    extras = llm_request_extras(
        _settings(llm_provider="ollama", llm_model="qwen2.5vl:7b", llm_num_ctx=0)
    )
    assert extras["extra_body"]["options"]["num_ctx"] == 32768


def test_ollama_chat_url_strips_v1() -> None:
    assert ollama_chat_url("http://localhost:11434/v1") == "http://localhost:11434/api/chat"
    assert ollama_chat_url("http://localhost:11434/v1/") == "http://localhost:11434/api/chat"


def test_openai_messages_to_ollama_extracts_images() -> None:
    converted = openai_messages_to_ollama(
        [
            {
                "role": "user",
                "content": [
                    {"type": "text", "text": "see this"},
                    {"type": "image_url", "image_url": {"url": "data:image/png;base64,abc"}},
                ],
            }
        ]
    )
    assert converted[0]["content"] == "see this"
    assert converted[0]["images"] == ["abc"]


def test_build_ollama_payload_sets_32k_ctx() -> None:
    settings = _settings(llm_provider="ollama", llm_model="qwen2.5vl:7b", llm_num_ctx=32768)
    payload = build_ollama_chat_payload(
        settings,
        messages=[{"role": "user", "content": "hi"}],
        max_completion_tokens=1024,
        temperature=0.0,
    )
    assert payload["model"] == "qwen2.5vl:7b"
    assert payload["options"]["num_ctx"] == 32768
    assert payload["options"]["num_predict"] == 1024
    assert payload["options"]["temperature"] == 0.0
