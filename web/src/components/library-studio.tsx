"use client";

import * as React from "react";
import { FolderOpenIcon, UploadIcon } from "lucide-react";
import { toast } from "sonner";

import { useCollection } from "@/components/collection-provider";
import { ModalityBadge } from "@/components/modality-badge";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { deleteCollection, getCollectionOverview, ingestFile } from "@/lib/api";
import { fileStem, formatMs } from "@/lib/format";
import type { CollectionOverview, IngestResponse } from "@/lib/types";
import { cn } from "@/lib/utils";

export function LibraryStudio() {
  const { collection, collections, setCollection, refresh } = useCollection();
  const [overview, setOverview] = React.useState<CollectionOverview | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [file, setFile] = React.useState<File | null>(null);
  const [dragging, setDragging] = React.useState(false);
  const [caption, setCaption] = React.useState(true);
  const [overwrite, setOverwrite] = React.useState(false);
  const [maxTokens, setMaxTokens] = React.useState(512);
  const [collectionDraft, setCollectionDraft] = React.useState<string | null>(null);
  const [ingesting, setIngesting] = React.useState(false);
  const [elapsed, setElapsed] = React.useState(0);
  const [lastIngest, setLastIngest] = React.useState<IngestResponse | null>(null);
  const [deleteOpen, setDeleteOpen] = React.useState(false);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const errorRef = React.useRef<HTMLDivElement>(null);
  const targetCollection = collectionDraft ?? collection;

  const loadOverview = React.useCallback(async () => {
    try {
      const next = await getCollectionOverview(collection);
      setOverview(next);
      setError(null);
      setLoading(false);
    } catch (err) {
      setOverview(null);
      setError(err instanceof Error ? err.message : "Could not load collection");
      setLoading(false);
    }
  }, [collection]);

  React.useEffect(() => {
    let cancelled = false;
    getCollectionOverview(collection)
      .then((next) => {
        if (cancelled) return;
        setOverview(next);
        setError(null);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setOverview(null);
        setError(err instanceof Error ? err.message : "Could not load collection");
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [collection]);

  React.useEffect(() => {
    if (!ingesting) return;
    const started = Date.now();
    const id = window.setInterval(() => setElapsed(Date.now() - started), 250);
    return () => window.clearInterval(id);
  }, [ingesting]);

  function acceptFile(next: File | undefined) {
    if (!next) return;
    setFile(next);
  }

  async function onIngest(event: React.FormEvent) {
    event.preventDefault();
    if (!file) {
      setError("Choose a PDF or image before ingesting.");
      requestAnimationFrame(() => errorRef.current?.focus());
      return;
    }
    setIngesting(true);
    setElapsed(0);
    setError(null);
    try {
      const result = await ingestFile({
        file,
        collection: targetCollection || collection,
        overwrite,
        caption,
        maxChunkTokens: maxTokens,
      });
      setLastIngest(result);
      setCollection(result.collection);
      setCollectionDraft(null);
      setFile(null);
      toast.success(`Ingested ${result.chunks_upserted} chunks into ${result.collection}`);
      await refresh();
      await loadOverview();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Ingest failed";
      setError(message);
      toast.error(message);
      requestAnimationFrame(() => errorRef.current?.focus());
    } finally {
      setIngesting(false);
    }
  }

  async function onDelete() {
    try {
      await deleteCollection(collection);
      toast.success(`Deleted ${collection}`);
      await refresh();
      setDeleteOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Delete failed");
    }
  }

  return (
    <div className="mx-auto grid w-full max-w-6xl flex-1 gap-6 p-4 md:grid-cols-[minmax(0,22rem)_1fr] md:p-6">
      <form className="flex flex-col gap-4" onSubmit={onIngest} aria-busy={ingesting}>
        {error ? (
          <Alert variant="destructive" ref={errorRef} tabIndex={-1}>
            <AlertTitle>There is a problem</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}
        <button
          type="button"
          className={cn(
            "flex min-h-44 flex-col items-center justify-center gap-2 rounded-xl border border-dashed p-6 text-center transition-colors duration-200",
            dragging ? "border-primary bg-primary/5" : "border-border bg-card"
          )}
          onClick={() => inputRef.current?.click()}
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(event) => {
            event.preventDefault();
            setDragging(false);
            acceptFile(event.dataTransfer.files[0]);
          }}
        >
          <UploadIcon className="text-muted-foreground" />
          <div>
            <p className="font-medium">Drop a PDF or image</p>
            <p className="text-sm text-muted-foreground">
              {file ? file.name : "PDF, PNG, JPG, TIFF, or BMP"}
            </p>
          </div>
        </button>
        <input
          ref={inputRef}
          className="sr-only"
          type="file"
          accept=".pdf,.png,.jpg,.jpeg,.tiff,.bmp"
          onChange={(event) => acceptFile(event.target.files?.[0])}
        />
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="ingest-collection">Collection</FieldLabel>
            <Input
              id="ingest-collection"
              value={targetCollection}
              onChange={(event) => setCollectionDraft(event.target.value)}
            />
            <FieldDescription>Existing: {collections.join(", ") || "none yet"}</FieldDescription>
          </Field>
          <Field>
            <FieldLabel htmlFor="ingest-tokens">Max chunk tokens</FieldLabel>
            <Input
              id="ingest-tokens"
              type="number"
              min={64}
              max={4096}
              value={maxTokens}
              onChange={(event) => setMaxTokens(Number(event.target.value))}
            />
          </Field>
          <Field orientation="horizontal">
            <FieldLabel htmlFor="ingest-caption">Caption figures</FieldLabel>
            <Switch id="ingest-caption" checked={caption} onCheckedChange={setCaption} />
          </Field>
          <Field orientation="horizontal">
            <FieldLabel htmlFor="ingest-overwrite">Recreate collection</FieldLabel>
            <Switch id="ingest-overwrite" checked={overwrite} onCheckedChange={setOverwrite} />
          </Field>
        </FieldGroup>
        <Button type="submit" disabled={ingesting || !file}>
          {ingesting ? <Spinner data-icon="inline-start" /> : <UploadIcon data-icon="inline-start" />}
          {ingesting ? `Ingesting · ${formatMs(elapsed)}` : "Parse and ingest"}
        </Button>
        <p className="text-xs text-muted-foreground">
          Parse, caption, embed, then upsert. Large papers often take a few minutes.
        </p>
        {lastIngest ? (
          <Card size="sm">
            <CardHeader>
              <CardTitle>Last ingest</CardTitle>
              <CardDescription>
                {lastIngest.chunks_upserted} chunks · {formatMs(lastIngest.latency_ms)}
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-1.5">
              {Object.entries(lastIngest.modality_counts).map(([key, count]) => (
                <span key={key} className="flex items-center gap-1 text-xs text-muted-foreground">
                  <ModalityBadge modality={key} />
                  ×{count}
                </span>
              ))}
            </CardContent>
          </Card>
        ) : null}
      </form>

      <div className="flex min-w-0 flex-col gap-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="font-heading text-base font-semibold">{collection}</h2>
            <p className="text-sm text-muted-foreground">
              {overview ? `${overview.points_count} chunks · ${overview.documents.length} documents` : "—"}
            </p>
          </div>
          <Button variant="destructive" size="sm" onClick={() => setDeleteOpen(true)}>
            Delete collection
          </Button>
        </div>
        {loading ? (
          <p className="text-sm text-muted-foreground">Loading documents…</p>
        ) : overview?.documents.length ? (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Document</TableHead>
                <TableHead>Pages</TableHead>
                <TableHead>Chunks</TableHead>
                <TableHead>Modalities</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {overview.documents.map((doc) => (
                <TableRow key={doc.source_file}>
                  <TableCell className="font-medium">{fileStem(doc.source_file)}</TableCell>
                  <TableCell>{doc.pages}</TableCell>
                  <TableCell>{doc.chunks}</TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-1">
                      {Object.entries(doc.modalities).map(([key, count]) => (
                        <span key={key} className="text-xs text-muted-foreground">
                          {key} {count}
                        </span>
                      ))}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : (
          <Empty className="border">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <FolderOpenIcon />
              </EmptyMedia>
              <EmptyTitle>No documents yet</EmptyTitle>
              <EmptyDescription>Ingest a PDF to populate this collection.</EmptyDescription>
            </EmptyHeader>
          </Empty>
        )}
      </div>

      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {collection}?</AlertDialogTitle>
            <AlertDialogDescription>
              This removes every vector in the collection. You will need to ingest again to restore
              it.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={() => void onDelete()}>
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
