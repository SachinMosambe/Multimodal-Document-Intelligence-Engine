export type Modality = "text" | "image" | "table" | "formula";

export type ChunkResult = {
  chunk_id: string;
  text: string;
  source_file: string;
  page: number;
  modality: string;
  element_types: string[];
  bbox: number[] | null;
  is_atomic: boolean;
  caption: string | null;
  rerank_score: number | null;
  image_base64: string | null;
};

export type SearchResponse = {
  query: string;
  backend: string;
  total_candidates: number;
  results: ChunkResult[];
  latency_ms: number;
};

export type GenerateResponse = {
  query: string;
  answer: string;
  sources: ChunkResult[];
  total_candidates: number;
  latency_ms: number;
};

export type IngestResponse = {
  source_file: string;
  collection: string;
  chunks_upserted: number;
  modality_counts: Record<string, number>;
  latency_ms: number;
};

export type HealthResponse = {
  status: string;
  qdrant: string;
  openai: string;
  reranker_backend: string;
  llm_provider: string | null;
  llm_model: string | null;
  parser_backend: string | null;
  embedding_provider: string | null;
  embedding_model: string | null;
  collection: string | null;
};

export type CollectionsResponse = {
  collections: string[];
};

export type DocumentSummary = {
  source_file: string;
  chunks: number;
  pages: number;
  modalities: Record<string, number>;
};

export type CollectionOverview = {
  name: string;
  points_count: number;
  documents: DocumentSummary[];
  modality_counts: Record<string, number>;
};

export type ParsedElement = {
  label: string;
  text: string;
  bbox: number[];
  score: number;
  reading_order: number;
};

export type ParsedPage = {
  page_num: number;
  markdown: string;
  width: number;
  height: number;
  image_base64: string | null;
  elements: ParsedElement[];
};

export type ParseResponse = {
  source_file: string;
  total_pages: number;
  total_elements: number;
  full_markdown: string;
  pages: ParsedPage[];
  latency_ms: number;
};

export type ChatTurn = {
  id: string;
  query: string;
  answer: string;
  sources: ChunkResult[];
  latencyMs: number;
  candidates: number;
  error?: string;
};
