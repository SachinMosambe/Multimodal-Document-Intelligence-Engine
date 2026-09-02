"use client";

import * as React from "react";
import { ChevronLeftIcon, ChevronRightIcon, ScanSearchIcon } from "lucide-react";

import { MarkdownBody } from "@/components/markdown-body";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Spinner } from "@/components/ui/spinner";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { parseFile } from "@/lib/api";
import { formatMs, prettyLabel } from "@/lib/format";
import { labelColor } from "@/lib/labels";
import type { ParseResponse, ParsedElement } from "@/lib/types";
import { cn } from "@/lib/utils";

function bboxRect(bbox: number[]) {
  const [x1, y1, x2, y2] = bbox;
  return { x: x1, y: y1, width: Math.max(0, x2 - x1), height: Math.max(0, y2 - y1) };
}

export function InspectStudio() {
  const [file, setFile] = React.useState<File | null>(null);
  const [result, setResult] = React.useState<ParseResponse | null>(null);
  const [pageIndex, setPageIndex] = React.useState(0);
  const [selected, setSelected] = React.useState<number | null>(null);
  const [pending, setPending] = React.useState(false);
  const [elapsed, setElapsed] = React.useState(0);
  const [error, setError] = React.useState<string | null>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const errorRef = React.useRef<HTMLDivElement>(null);

  const page = result?.pages[pageIndex];
  const labels = new Set(page?.elements.map((el) => el.label) ?? []);

  React.useEffect(() => {
    if (!pending) return;
    const started = Date.now();
    const id = window.setInterval(() => setElapsed(Date.now() - started), 250);
    return () => window.clearInterval(id);
  }, [pending]);

  React.useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (!result) return;
      if (event.key === "ArrowRight") {
        setPageIndex((index) => Math.min(result.pages.length - 1, index + 1));
        setSelected(null);
      }
      if (event.key === "ArrowLeft") {
        setPageIndex((index) => Math.max(0, index - 1));
        setSelected(null);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [result]);

  async function onParse(nextFile: File) {
    setFile(nextFile);
    setPending(true);
    setElapsed(0);
    setError(null);
    setSelected(null);
    setPageIndex(0);
    try {
      const parsed = await parseFile(nextFile);
      setResult(parsed);
    } catch (err) {
      setResult(null);
      setError(err instanceof Error ? err.message : "Parse failed");
      requestAnimationFrame(() => errorRef.current?.focus());
    } finally {
      setPending(false);
    }
  }

  const selectedElement: ParsedElement | undefined =
    selected != null ? page?.elements[selected] : undefined;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Button type="button" variant="outline" onClick={() => inputRef.current?.click()}>
            {pending ? <Spinner data-icon="inline-start" /> : <ScanSearchIcon data-icon="inline-start" />}
            {file ? file.name : "Open document"}
          </Button>
          <input
            ref={inputRef}
            className="sr-only"
            type="file"
            accept=".pdf,.png,.jpg,.jpeg,.tiff,.bmp"
            onChange={(event) => {
              const next = event.target.files?.[0];
              if (next) void onParse(next);
            }}
          />
          {pending ? (
            <span className="text-sm text-muted-foreground">Parsing · {formatMs(elapsed)}</span>
          ) : null}
        </div>
        {result ? (
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="icon-sm"
              aria-label="Previous page"
              disabled={pageIndex === 0}
              onClick={() => {
                setPageIndex((index) => Math.max(0, index - 1));
                setSelected(null);
              }}
            >
              <ChevronLeftIcon />
            </Button>
            <span className="text-sm tabular-nums text-muted-foreground">
              {pageIndex + 1} / {result.total_pages}
            </span>
            <Button
              variant="outline"
              size="icon-sm"
              aria-label="Next page"
              disabled={pageIndex >= result.total_pages - 1}
              onClick={() => {
                setPageIndex((index) => Math.min(result.total_pages - 1, index + 1));
                setSelected(null);
              }}
            >
              <ChevronRightIcon />
            </Button>
          </div>
        ) : null}
      </div>

      {error ? (
        <Alert variant="destructive" ref={errorRef} tabIndex={-1}>
          <AlertTitle>There is a problem</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      {!result && !pending ? (
        <Empty className="min-h-[50vh] border-0">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <ScanSearchIcon />
            </EmptyMedia>
            <EmptyTitle>Layout inspector</EmptyTitle>
            <EmptyDescription>
              Parse a PDF to see PP-DocLayout-V3 regions, reading order, and assembled Markdown —
              without writing to Qdrant.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : null}

      {result && page ? (
        <div className="grid min-h-0 flex-1 gap-4 xl:grid-cols-[minmax(0,1.4fr)_minmax(20rem,0.8fr)]">
          <div className="flex min-w-0 flex-col gap-3">
            <div className="relative overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10">
              {page.image_base64 ? (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={`data:image/jpeg;base64,${page.image_base64}`}
                    alt={`Page ${page.page_num} of ${result.source_file}`}
                    className="block h-auto w-full"
                  />
                  <svg
                    viewBox="0 0 1000 1000"
                    preserveAspectRatio="none"
                    className="absolute inset-0 size-full"
                    aria-hidden="true"
                  >
                    {page.elements.map((element, index) => {
                      if (element.bbox.length !== 4) return null;
                      const rect = bboxRect(element.bbox);
                      const color = labelColor(element.label);
                      const active = selected === index;
                      return (
                        <rect
                          key={`${element.reading_order}-${index}`}
                          x={rect.x}
                          y={rect.y}
                          width={rect.width}
                          height={rect.height}
                          fill={color}
                          fillOpacity={active ? 0.28 : 0.12}
                          stroke={color}
                          strokeWidth={active ? 14 : 8}
                          className="cursor-pointer"
                          onClick={() => setSelected(index)}
                        />
                      );
                    })}
                  </svg>
                </>
              ) : (
                <p className="p-8 text-sm text-muted-foreground">No preview image for this page.</p>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {[...labels].sort().map((label) => (
                <Badge key={label} variant="outline" style={{ borderColor: labelColor(label) }}>
                  {prettyLabel(label)}
                </Badge>
              ))}
            </div>
          </div>

          <Tabs defaultValue="elements" className="min-h-0">
            <TabsList>
              <TabsTrigger value="elements">Elements</TabsTrigger>
              <TabsTrigger value="markdown">Markdown</TabsTrigger>
            </TabsList>
            <TabsContent value="elements" className="min-h-0">
              <ScrollArea className="h-[min(70vh,40rem)] rounded-xl border">
                <div className="flex flex-col gap-1 p-2">
                  {page.elements
                    .slice()
                    .sort((a, b) => a.reading_order - b.reading_order)
                    .map((element) => {
                      const index = page.elements.indexOf(element);
                      return (
                        <button
                          key={`${element.reading_order}-${element.label}`}
                          type="button"
                          className={cn(
                            "flex flex-col gap-1 rounded-lg px-3 py-2 text-left transition-colors duration-150",
                            selected === index ? "bg-muted" : "hover:bg-muted/60"
                          )}
                          onClick={() => setSelected(index)}
                        >
                          <span className="flex items-center gap-2 text-xs font-medium">
                            <span
                              className="size-2 rounded-full"
                              style={{ background: labelColor(element.label) }}
                            />
                            {prettyLabel(element.label)}
                            <span className="text-muted-foreground">#{element.reading_order}</span>
                          </span>
                          <span className="line-clamp-3 text-sm text-muted-foreground">
                            {element.text || "—"}
                          </span>
                        </button>
                      );
                    })}
                </div>
              </ScrollArea>
              {selectedElement ? (
                <div className="mt-3 rounded-xl border bg-card p-3 text-sm">
                  <p className="font-medium">{prettyLabel(selectedElement.label)}</p>
                  <p className="mt-2 whitespace-pre-wrap text-muted-foreground">
                    {selectedElement.text || "No text."}
                  </p>
                </div>
              ) : null}
            </TabsContent>
            <TabsContent value="markdown">
              <ScrollArea className="h-[min(70vh,40rem)] rounded-xl border p-4">
                <MarkdownBody content={page.markdown || result.full_markdown || "_No markdown._"} />
              </ScrollArea>
            </TabsContent>
          </Tabs>
        </div>
      ) : null}
    </div>
  );
}
