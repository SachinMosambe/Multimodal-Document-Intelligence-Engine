"""Unit tests for generate prompt packing — no API keys required."""
from __future__ import annotations

from types import SimpleNamespace

from doc_parser.api.routes.generate import (
    _IMAGE_TOKEN_ESTIMATE,
    _build_user_content,
    estimate_prompt_tokens,
    pack_generation_inputs,
    prompt_token_budget,
)


def _chunk(page: int, text: str, *, image: bool = False) -> dict:
    return {
        "page": page,
        "modality": "image" if image else "text",
        "text": text,
        "caption": "figure caption" if image else None,
        "image_base64": "abc123==" if image else None,
    }


def test_text_only_user_content_is_plain_string() -> None:
    content = _build_user_content("hello", "what?", [])
    assert content == "Context:\nhello\n\nQuestion: what?"


def test_visual_user_content_interleaves_images() -> None:
    content = _build_user_content("ctx", "q", [_chunk(2, "fig", image=True)])
    assert isinstance(content, list)
    assert content[0]["type"] == "text"
    assert content[-1]["type"] == "image_url"


def test_ollama_budget_leaves_room_for_completion() -> None:
    settings = SimpleNamespace(llm_provider="ollama", llm_num_ctx=32768)
    budget = prompt_token_budget(settings, max_completion_tokens=1024)
    assert budget == 32768 - 1024 - 96


def test_pack_drops_images_before_text() -> None:
    query = "What is attention?"
    candidates = [
        _chunk(1, "The Transformer uses multi-head self-attention."),
        _chunk(2, "A diagram of QKV projections.", image=True),
        _chunk(3, "Another figure of the encoder stack.", image=True),
        _chunk(4, "A third figure of residual connections.", image=True),
    ]
    # Tiny budget: even one image (1280) will not fit with the wrapped prompt.
    budget = _IMAGE_TOKEN_ESTIMATE - 1
    context, visuals = pack_generation_inputs(query, candidates, budget)
    assert visuals == []
    assert "Transformer" in context
    assert estimate_prompt_tokens(f"Context:\n{context}\n\nQuestion: {query}", 0) <= budget


def test_pack_keeps_one_image_when_budget_allows() -> None:
    query = "q"
    candidates = [_chunk(1, "short", image=True), _chunk(2, "also short", image=True)]
    budget = _IMAGE_TOKEN_ESTIMATE + 200
    _context, visuals = pack_generation_inputs(query, candidates, budget)
    assert len(visuals) == 1
