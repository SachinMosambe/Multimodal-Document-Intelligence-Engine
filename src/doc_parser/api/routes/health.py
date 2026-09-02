"""GET /health and GET /collections endpoints."""
from __future__ import annotations

from fastapi import APIRouter, HTTPException
from loguru import logger

from doc_parser.api.dependencies import get_llm_client, get_store
from doc_parser.api.schemas import (
    CollectionOverview,
    CollectionsResponse,
    DeleteCollectionResponse,
    DocumentSummary,
    HealthResponse,
)
from doc_parser.config import get_settings
from doc_parser.llm import get_llm_model, get_llm_provider

router = APIRouter()


@router.get("/health", response_model=HealthResponse)
async def health() -> HealthResponse:
    """Ping Qdrant and the configured LLM provider to verify connectivity."""
    settings = get_settings()
    store = get_store()
    client = get_llm_client()
    reranker_backend = settings.reranker_backend

    qdrant_status: str
    try:
        await store._client.get_collections()
        qdrant_status = "ok"
    except Exception as exc:
        logger.warning("Qdrant health check failed: {}", exc)
        qdrant_status = f"error: {exc}"

    openai_status: str
    try:
        await client.models.list()
        openai_status = "ok"
    except Exception as exc:
        logger.warning("LLM health check failed: {}", exc)
        openai_status = f"error: {exc}"

    overall = "ok" if qdrant_status == "ok" and openai_status == "ok" else "degraded"
    return HealthResponse(
        status=overall,
        qdrant=qdrant_status,
        openai=openai_status,
        reranker_backend=reranker_backend,
        llm_provider=get_llm_provider(settings),
        llm_model=get_llm_model(settings),
        parser_backend=settings.parser_backend,
        embedding_provider=settings.embedding_provider,
        embedding_model=settings.embedding_model,
        collection=settings.qdrant_collection_name,
    )


@router.get("/collections", response_model=CollectionsResponse)
async def list_collections() -> CollectionsResponse:
    """List all Qdrant collection names."""
    store = get_store()
    response = await store._client.get_collections()
    names = [c.name for c in response.collections]
    return CollectionsResponse(collections=names)


@router.delete("/collections/{collection_name}", response_model=DeleteCollectionResponse)
async def delete_collection(collection_name: str) -> DeleteCollectionResponse:
    """Permanently delete a Qdrant collection by name.

    This is irreversible — re-ingestion is required to rebuild.
    Returns 200 with deleted=False if the collection does not exist.
    """
    store = get_store()
    deleted = await store.delete_collection(collection_name)
    return DeleteCollectionResponse(
        collection=collection_name,
        deleted=deleted,
        message="Collection deleted." if deleted else "Collection not found.",
    )


@router.get("/collections/{collection_name}", response_model=CollectionOverview)
async def collection_overview(collection_name: str) -> CollectionOverview:
    """Return document-level stats for a collection."""
    store = get_store()
    try:
        data = await store.collection_overview(collection_name)
    except Exception as exc:
        logger.warning("Collection overview failed for {}: {}", collection_name, exc)
        raise HTTPException(status_code=404, detail=f"Collection not found: {collection_name}") from exc
    return CollectionOverview(
        name=data["name"],
        points_count=data["points_count"],
        documents=[DocumentSummary(**doc) for doc in data["documents"]],
        modality_counts=data["modality_counts"],
    )
