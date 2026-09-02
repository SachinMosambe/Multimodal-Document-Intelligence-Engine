"""Shared FastAPI dependency providers."""
from __future__ import annotations

from functools import lru_cache

from openai import AsyncOpenAI

from doc_parser.config import get_settings
from doc_parser.ingestion.embedder import BaseEmbedder, get_embedder
from doc_parser.ingestion.vector_store import QdrantDocumentStore
from doc_parser.llm import build_llm_client
from doc_parser.retrieval.reranker import BaseReranker, get_reranker


@lru_cache
def get_llm_client() -> AsyncOpenAI:
    """Return a cached OpenAI-compatible LLM client (OpenRouter by default)."""
    return build_llm_client(get_settings())


def get_openai_client() -> AsyncOpenAI:
    """Backward-compatible alias for :func:`get_llm_client`."""
    return get_llm_client()


@lru_cache
def get_store() -> QdrantDocumentStore:
    """Return a cached QdrantDocumentStore."""
    return QdrantDocumentStore(get_settings())


@lru_cache
def get_reranker_dep() -> BaseReranker:
    """Return a cached BaseReranker for the configured backend."""
    return get_reranker(get_settings())


@lru_cache
def get_embedder_dep() -> BaseEmbedder:
    """Return a cached BaseEmbedder for the configured provider."""
    return get_embedder(get_settings())
