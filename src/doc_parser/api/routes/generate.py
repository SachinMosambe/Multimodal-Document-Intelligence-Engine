"""POST /generate endpoint — full RAG in one call."""
from __future__ import annotations

import time

from fastapi import APIRouter, HTTPException
from loguru import logger

from doc_parser.api.dependencies import (
    get_embedder_dep,
    get_llm_client,
    get_reranker_dep,
    get_store,
)
from doc_parser.api.schemas import ChunkResult, GenerateRequest, GenerateResponse
from doc_parser.config import DEFAULT_LLM_NUM_CTX, get_settings
from doc_parser.llm import get_llm_provider, llm_chat

router = APIRouter()

_DEFAULT_SYSTEM_PROMPT = (
    "You are a precise document assistant. Answer the question using ONLY the provided context. "
    "If the answer is not in the context, say \"I don't have enough information to answer this.\" "
    "Cite the source page numbers when possible."
)

_CHARS_PER_TOKEN = 4
_IMAGE_TOKEN_ESTIMATE = 1280
_MAX_CHUNK_CHARS = 4000
_MAX_IMAGES = 4
_PROMPT_OVERHEAD_TOKENS = 96


def _chunk_context_text(chunk: dict) -> str:
    """Modality-aware text for one retrieved chunk."""
    modality = chunk.get("modality", "text")
    if modality == "table":
        caption = chunk.get("caption") or ""
        summary = chunk.get("text") or ""
        if caption and summary:
            text = f"{summary}\n\nFull table data:\n{caption}"
        else:
            text = caption or summary
    else:
        text = chunk.get("text", "") or chunk.get("caption") or ""
    return text[:_MAX_CHUNK_CHARS]


def _wrap_user_text(context: str, query: str) -> str:
    return f"Context:\n{context}\n\nQuestion: {query}"


def estimate_prompt_tokens(text: str, n_images: int) -> int:
    """Rough token count: ~4 chars/token plus a conservative VL image cost."""
    return (len(text) + _CHARS_PER_TOKEN - 1) // _CHARS_PER_TOKEN + n_images * _IMAGE_TOKEN_ESTIMATE


def prompt_token_budget(settings: object, max_completion_tokens: int) -> int:
    """Tokens available for the user prompt (context + question + images)."""
    if get_llm_provider(settings) == "ollama":  # type: ignore[arg-type]
        ctx = int(getattr(settings, "llm_num_ctx", 0) or DEFAULT_LLM_NUM_CTX)
        return max(512, ctx - max_completion_tokens - _PROMPT_OVERHEAD_TOKENS)
    return 24_000


def pack_generation_inputs(
    query: str,
    candidates: list[dict],
    budget: int,
) -> tuple[str, list[dict]]:
    """Fit retrieved chunks into a token budget.

    Drops extra images first (each crop can cost ~1k VL tokens), then drops
    the lowest-ranked text chunks, then truncates remaining text.
    """
    parts = [f"[page {c.get('page', '?')}] {_chunk_context_text(c)}" for c in candidates]
    visuals = [c for c in candidates if c.get("image_base64")][:_MAX_IMAGES]

    def _fits(ctx: str, n_images: int) -> bool:
        return estimate_prompt_tokens(_wrap_user_text(ctx, query), n_images) <= budget

    context = "\n\n".join(parts)
    while visuals and not _fits(context, len(visuals)):
        visuals.pop()

    while len(parts) > 1 and not _fits(context, len(visuals)):
        parts.pop()
        context = "\n\n".join(parts)

    if not _fits(context, len(visuals)):
        allowed_chars = max(
            200,
            (budget - len(visuals) * _IMAGE_TOKEN_ESTIMATE) * _CHARS_PER_TOKEN,
        )
        overhead = len("Context:\n") + len(f"\n\nQuestion: {query}")
        context = context[: max(0, allowed_chars - overhead)]

    return context, visuals


def _build_user_content(
    context: str,
    query: str,
    visual_chunks: list[dict],
) -> "str | list[dict]":
    """Build the user message content for the generation LLM.

    Returns a plain string when no visual crops are included. Otherwise
    interleaves the text context with inline base64 image blocks.
    """
    user_text = _wrap_user_text(context, query)
    if not visual_chunks:
        return user_text

    content: list[dict] = [{"type": "text", "text": user_text}]
    for c in visual_chunks:
        b64 = c["image_base64"]
        modality = c.get("modality", "visual")
        page = c.get("page", "?")
        content.append({"type": "text", "text": f"[page {page}] {modality.capitalize()} visual:"})
        content.append({
            "type": "image_url",
            "image_url": {"url": f"data:image/png;base64,{b64}"},
        })
    return content


@router.post("", response_model=GenerateResponse)
async def generate(req: GenerateRequest) -> GenerateResponse:
    """Retrieve relevant chunks and generate an answer with the configured LLM.

    1. Embed query → hybrid search in Qdrant.
    2. Optionally rerank candidates.
    3. Build context string from top-n chunks.
    4. Call the LLM and return answer + source chunks.
    """
    settings = get_settings()
    store = get_store()
    embedder = get_embedder_dep()
    reranker = get_reranker_dep()
    client = get_llm_client()

    top_n = req.top_n if req.top_n is not None else settings.reranker_top_n

    t0 = time.perf_counter()

    try:
        candidates = await store.search(
            query_text=req.query,
            embedder=embedder,
            settings=settings,
            top_k=req.top_k,
            filter_modality=req.filter_modality,
            collection_name=req.collection,
        )
    except Exception as exc:
        logger.exception("Search failed: {}", exc)
        raise HTTPException(status_code=502, detail=f"Vector store search failed: {exc}") from exc

    total_candidates = len(candidates)

    if req.rerank and candidates:
        try:
            candidates = await reranker.rerank(req.query, candidates, top_n=top_n)
        except Exception as exc:
            logger.exception("Reranking failed: {}", exc)
            raise HTTPException(status_code=502, detail=f"Reranking failed: {exc}") from exc
    else:
        for c in candidates:
            c.setdefault("rerank_score", None)
        candidates = candidates[:top_n]

    budget = prompt_token_budget(settings, req.max_completion_tokens)
    context, visual_chunks = pack_generation_inputs(req.query, candidates, budget)
    if visual_chunks:
        logger.info(
            "Generation prompt packed: {} text chunks, {} images, budget={} tokens",
            len(candidates),
            len(visual_chunks),
            budget,
        )

    system_prompt = req.system_prompt or _DEFAULT_SYSTEM_PROMPT

    try:
        completion = await llm_chat(
            client,
            settings,
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": _build_user_content(context, req.query, visual_chunks)},
            ],
            max_completion_tokens=req.max_completion_tokens,
            temperature=0.0,
        )
        answer = completion.choices[0].message.content or ""
    except Exception as exc:
        logger.exception("LLM generation failed: {}", exc)
        raise HTTPException(status_code=502, detail=f"LLM generation failed: {exc}") from exc

    latency_ms = (time.perf_counter() - t0) * 1000

    sources = [
        ChunkResult(
            chunk_id=c.get("chunk_id", ""),
            text=c.get("text", ""),
            source_file=c.get("source_file", ""),
            page=c.get("page", 0),
            modality=c.get("modality", "text"),
            element_types=c.get("element_types", []),
            bbox=c.get("bbox"),
            is_atomic=c.get("is_atomic", False),
            caption=c.get("caption"),
            rerank_score=c.get("rerank_score"),
            image_base64=c.get("image_base64"),
        )
        for c in candidates
    ]

    return GenerateResponse(
        query=req.query,
        answer=answer,
        sources=sources,
        total_candidates=total_candidates,
        latency_ms=round(latency_ms, 2),
    )
