"""Configuration management using pydantic-settings."""
from __future__ import annotations

import logging

from pydantic import Field, SecretStr, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

# qwen2.5vl:7b supports 128k; 32k fits RAG + a few figure crops on a 16GB GPU
# without needing another bump. Higher values cost KV-cache VRAM.
DEFAULT_LLM_NUM_CTX = 32_768


class Settings(BaseSettings):
    """Application settings loaded from environment variables / .env file."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
    )

    # Parser backend
    parser_backend: str = "cloud"  # "cloud" | "ollama"
    z_ai_api_key: SecretStr | None = None
    log_level: str = "INFO"
    output_dir: str = "./output"
    config_yaml_path: str = "config.yaml"

    # LLM (OpenAI-compatible): "ollama" | "openrouter" | "openai"
    llm_provider: str = "openrouter"
    llm_model: str = "openrouter/free"
    openai_llm_model: str | None = None  # legacy alias for OPENAI_LLM_MODEL
    ollama_base_url: str = "http://localhost:11434/v1"
    llm_num_ctx: int = Field(
        default=DEFAULT_LLM_NUM_CTX,
        ge=4096,
        le=128_000,
        description="Ollama context window. OpenAI/OpenRouter ignore this.",
    )
    openrouter_api_key: SecretStr | None = None
    openrouter_base_url: str = "https://openrouter.ai/api/v1"
    openrouter_http_referer: str = (
        "https://github.com/SachinMosambe/Multimodal-Document-Intelligence-Engine"
    )
    openrouter_app_title: str = "AskDocs"
    openrouter_fallback_models: str = (
        "google/gemma-4-31b-it:free,"
        "minimax/minimax-m3:free,"
        "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free"
    )

    # OpenAI (embeddings, or LLM_PROVIDER=openai)
    openai_api_key: SecretStr | None = None

    # Embedding (provider-agnostic)
    embedding_provider: str = "openai"  # "openai" | "gemini" | "huggingface" | "ollama"
    embedding_model: str = "text-embedding-3-large"
    embedding_dimensions: int = 3072
    gemini_api_key: SecretStr | None = None

    # Qdrant
    qdrant_url: str = "http://localhost:6333"
    qdrant_api_key: SecretStr | None = None
    qdrant_collection_name: str = "documents"

    # Reranker
    reranker_backend: str = "openai"  # "openai" | "jina" | "bge" | "qwen" | "hf"
    reranker_top_n: int = 5
    jina_api_key: SecretStr | None = None

    # Feature flags
    image_caption_enabled: bool = True

    # Captioning tuning
    table_max_tokens: int = 2000
    table_max_input_chars: int = 12_000
    image_max_tokens: int = 800
    table_use_vision: bool = False

    # API server
    api_host: str = "0.0.0.0"
    api_port: int = 8000
    api_workers: int = 1
    cors_origins: str = "http://localhost:3000,http://127.0.0.1:3000"

    # Logging
    log_json: bool = False

    @model_validator(mode="after")
    def _validate_backend(self) -> Settings:
        """Enforce backend-specific constraints and auto-set config path."""
        if self.parser_backend == "cloud":
            if self.z_ai_api_key is None:
                raise ValueError(
                    "Z_AI_API_KEY is required when PARSER_BACKEND=cloud"
                )
        elif self.parser_backend == "ollama":
            if self.config_yaml_path == "config.yaml":
                self.config_yaml_path = "ollama/config.yaml"
        else:
            raise ValueError(
                f"PARSER_BACKEND must be 'cloud' or 'ollama', got: {self.parser_backend!r}"
            )

        provider = self.llm_provider.lower()
        if provider not in {"openrouter", "openai", "ollama"}:
            raise ValueError(
                "LLM_PROVIDER must be 'openrouter', 'openai', or 'ollama', "
                f"got: {self.llm_provider!r}"
            )
        self.llm_provider = provider
        if not self.openai_llm_model:
            self.openai_llm_model = self.llm_model

        embed_provider = self.embedding_provider.lower()
        if embed_provider not in {"openai", "gemini", "huggingface", "ollama"}:
            raise ValueError(
                "EMBEDDING_PROVIDER must be 'openai', 'gemini', 'huggingface', or 'ollama', "
                f"got: {self.embedding_provider!r}"
            )
        self.embedding_provider = embed_provider
        known_dims = {
            "BAAI/bge-small-en-v1.5": 384,
            "BAAI/bge-base-en-v1.5": 768,
            "BAAI/bge-large-en-v1.5": 1024,
            "sentence-transformers/all-MiniLM-L6-v2": 384,
            "nomic-embed-text": 768,
            "nomic-embed-text:latest": 768,
        }
        mapped = known_dims.get(self.embedding_model)
        if mapped and self.embedding_dimensions in {3072, 1536} and embed_provider in {
            "huggingface",
            "ollama",
        }:
            self.embedding_dimensions = mapped
        return self


_settings: Settings | None = None


def get_settings() -> Settings:
    """Return the singleton Settings instance."""
    global _settings
    if _settings is None:
        _settings = Settings()
    return _settings


def configure_logging(level: str = "INFO") -> None:
    """Configure root logger with the given level."""
    logging.basicConfig(
        level=getattr(logging, level.upper(), logging.INFO),
        format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
    )
