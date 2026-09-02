"use client";

import * as React from "react";
import { SearchIcon } from "lucide-react";

import { useCollection } from "@/components/collection-provider";
import { SourceCard } from "@/components/source-card";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group";
import { Switch } from "@/components/ui/switch";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { searchDocuments } from "@/lib/api";
import { formatMs } from "@/lib/format";
import type { SearchResponse } from "@/lib/types";
import { Spinner } from "@/components/ui/spinner";

const MODALITIES = [
  { value: "all", label: "All" },
  { value: "text", label: "Text" },
  { value: "image", label: "Image" },
  { value: "table", label: "Table" },
  { value: "formula", label: "Formula" },
];

export function SearchExplorer() {
  const { collection } = useCollection();
  const [query, setQuery] = React.useState("");
  const [modality, setModality] = React.useState("all");
  const [rerank, setRerank] = React.useState(true);
  const [includeImages, setIncludeImages] = React.useState(true);
  const [topK, setTopK] = React.useState(20);
  const [topN, setTopN] = React.useState(8);
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [result, setResult] = React.useState<SearchResponse | null>(null);
  const errorRef = React.useRef<HTMLDivElement>(null);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    const text = query.trim();
    if (!text || pending) return;
    setPending(true);
    setError(null);
    try {
      const next = await searchDocuments({
        query: text,
        collection,
        rerank,
        include_images: includeImages,
        top_k: topK,
        top_n: topN,
        filter_modality: modality === "all" ? null : modality,
      });
      setResult(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Search failed");
      requestAnimationFrame(() => errorRef.current?.focus());
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 p-4 md:p-6">
      <form className="flex flex-col gap-4" onSubmit={onSubmit}>
        {error ? (
          <Alert variant="destructive" ref={errorRef} tabIndex={-1}>
            <AlertTitle>There is a problem</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}
        <InputGroup className="h-11">
          <InputGroupAddon>
            <SearchIcon />
          </InputGroupAddon>
          <InputGroupInput
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search parsed chunks across the collection"
            aria-label="Search query"
            disabled={pending}
          />
          <InputGroupAddon align="inline-end">
            <InputGroupButton type="submit" variant="default" disabled={pending || !query.trim()}>
              {pending ? <Spinner data-icon="inline-start" /> : null}
              Search
            </InputGroupButton>
          </InputGroupAddon>
        </InputGroup>
        <FieldGroup className="gap-4 md:flex-row md:items-end">
          <Field>
            <FieldLabel>Modality</FieldLabel>
            <ToggleGroup
              value={[modality]}
              onValueChange={(value) => {
                if (value[0]) setModality(value[0]);
              }}
              spacing={0}
            >
              {MODALITIES.map((item) => (
                <ToggleGroupItem key={item.value} value={item.value}>
                  {item.label}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </Field>
          <Field orientation="horizontal">
            <FieldLabel htmlFor="search-rerank">Rerank</FieldLabel>
            <Switch id="search-rerank" checked={rerank} onCheckedChange={setRerank} />
          </Field>
          <Field orientation="horizontal">
            <FieldLabel htmlFor="search-images">Include images</FieldLabel>
            <Switch
              id="search-images"
              checked={includeImages}
              onCheckedChange={setIncludeImages}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="search-k">top-k</FieldLabel>
            <Input
              id="search-k"
              type="number"
              min={1}
              max={200}
              value={topK}
              onChange={(event) => setTopK(Number(event.target.value))}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="search-n">top-n</FieldLabel>
            <Input
              id="search-n"
              type="number"
              min={1}
              max={50}
              value={topN}
              onChange={(event) => setTopN(Number(event.target.value))}
            />
            <FieldDescription className="sr-only">Results after reranking</FieldDescription>
          </Field>
        </FieldGroup>
      </form>

      {result ? (
        <div className="flex flex-col gap-4">
          <p className="text-sm text-muted-foreground">
            {result.results.length} results · {result.total_candidates} candidates ·{" "}
            {result.backend} reranker · {formatMs(result.latency_ms)}
          </p>
          {result.results.length === 0 ? (
            <Empty className="border">
              <EmptyHeader>
                <EmptyTitle>No matching chunks</EmptyTitle>
                <EmptyDescription>
                  Try another query, disable the modality filter, or ingest a document first.
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            <div className="grid gap-4 lg:grid-cols-2">
              {result.results.map((chunk, index) => (
                <SourceCard key={chunk.chunk_id} chunk={chunk} index={index} />
              ))}
            </div>
          )}
        </div>
      ) : (
        <Empty className="min-h-[40vh] border-0">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <SearchIcon />
            </EmptyMedia>
            <EmptyTitle>Retrieval workbench</EmptyTitle>
            <EmptyDescription>
              Hybrid dense + sparse search with optional reranking. Use this view to inspect scores,
              modalities, and captions before generation.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      )}
    </div>
  );
}
