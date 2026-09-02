import type {
  CollectionOverview,
  CollectionsResponse,
  GenerateResponse,
  HealthResponse,
  IngestResponse,
  ParseResponse,
  SearchResponse,
} from "@/lib/types";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

function detailMessage(payload: unknown, fallback: string): string {
  if (typeof payload === "object" && payload !== null && "detail" in payload) {
    const detail = (payload as { detail: unknown }).detail;
    if (typeof detail === "string") return detail;
    if (Array.isArray(detail)) {
      return detail
        .map((item) =>
          typeof item === "object" && item && "msg" in item
            ? String((item as { msg: unknown }).msg)
            : String(item)
        )
        .join(" ");
    }
  }
  return fallback;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_URL}${path}`, init);
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    throw new ApiError(
      detailMessage(payload, response.statusText || "Request failed"),
      response.status
    );
  }
  return payload as T;
}

export async function getHealth(): Promise<HealthResponse> {
  return request<HealthResponse>("/health");
}

export async function listCollections(): Promise<string[]> {
  const data = await request<CollectionsResponse>("/collections");
  return data.collections;
}

export async function getCollectionOverview(name: string): Promise<CollectionOverview> {
  return request<CollectionOverview>(`/collections/${encodeURIComponent(name)}`);
}

export async function deleteCollection(name: string): Promise<void> {
  await request(`/collections/${encodeURIComponent(name)}`, { method: "DELETE" });
}

export async function searchDocuments(body: {
  query: string;
  top_k?: number;
  top_n?: number;
  filter_modality?: string | null;
  rerank?: boolean;
  collection?: string | null;
  include_images?: boolean;
}): Promise<SearchResponse> {
  return request<SearchResponse>("/search", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export async function generateAnswer(body: {
  query: string;
  top_k?: number;
  top_n?: number;
  filter_modality?: string | null;
  rerank?: boolean;
  collection?: string | null;
  max_completion_tokens?: number;
}): Promise<GenerateResponse> {
  return request<GenerateResponse>("/generate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export async function ingestFile(params: {
  file: File;
  collection?: string;
  overwrite?: boolean;
  maxChunkTokens?: number;
  caption?: boolean;
}): Promise<IngestResponse> {
  const form = new FormData();
  form.append("file", params.file);
  if (params.collection) form.append("collection", params.collection);
  form.append("overwrite", String(Boolean(params.overwrite)));
  form.append("max_chunk_tokens", String(params.maxChunkTokens ?? 512));
  form.append("caption", String(params.caption ?? true));
  return request<IngestResponse>("/ingest/file", {
    method: "POST",
    body: form,
  });
}

export async function parseFile(file: File): Promise<ParseResponse> {
  const form = new FormData();
  form.append("file", file);
  return request<ParseResponse>("/parse/file", {
    method: "POST",
    body: form,
  });
}
