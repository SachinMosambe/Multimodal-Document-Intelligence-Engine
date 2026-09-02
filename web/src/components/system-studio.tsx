"use client";

import * as React from "react";
import { ActivityIcon } from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { getHealth } from "@/lib/api";
import type { HealthResponse } from "@/lib/types";

function StatusBadge({ value }: { value: string }) {
  const ok = value === "ok";
  return <Badge variant={ok ? "secondary" : "destructive"}>{value}</Badge>;
}

export function SystemStudio() {
  const [health, setHealth] = React.useState<HealthResponse | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(true);

  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const next = await getHealth();
        if (!cancelled) {
          setHealth(next);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Health check failed");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const rows = health
    ? [
        ["API", health.status],
        ["Qdrant", health.qdrant],
        ["LLM provider ping", health.openai],
        ["Parser", health.parser_backend ?? "—"],
        ["LLM provider", health.llm_provider ?? "—"],
        ["LLM model", health.llm_model ?? "—"],
        ["Embeddings", health.embedding_provider ?? "—"],
        ["Embedding model", health.embedding_model ?? "—"],
        ["Reranker", health.reranker_backend],
        ["Default collection", health.collection ?? "—"],
      ]
    : [];

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-6 p-4 md:p-6">
      {error ? (
        <Alert variant="destructive">
          <AlertTitle>API unreachable</AlertTitle>
          <AlertDescription>
            {error}. Start the FastAPI server on port 8000, then refresh.
          </AlertDescription>
        </Alert>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ActivityIcon />
            Runtime
          </CardTitle>
          <CardDescription>
            Tessera talks to the local RAG API. These values come from GET /health.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3">
          {loading
            ? Array.from({ length: 6 }).map((_, index) => (
                <Skeleton key={index} className="h-8 w-full" />
              ))
            : rows.map(([label, value]) => (
                <div
                  key={label}
                  className="flex items-center justify-between gap-4 border-b border-border py-2 last:border-b-0"
                >
                  <span className="text-sm text-muted-foreground">{label}</span>
                  {label === "API" || label === "Qdrant" || label === "LLM provider ping" ? (
                    <StatusBadge value={String(value)} />
                  ) : (
                    <span className="truncate font-mono text-sm">{value}</span>
                  )}
                </div>
              ))}
        </CardContent>
      </Card>
    </div>
  );
}
