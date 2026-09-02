"use client";

import * as React from "react";
import { ArrowUpIcon, ChevronDownIcon, SlidersHorizontalIcon } from "lucide-react";

import { useCollection } from "@/components/collection-provider";
import { MarkdownBody } from "@/components/markdown-body";
import { SourceCard } from "@/components/source-card";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupTextarea,
} from "@/components/ui/input-group";
import {
  Message,
  MessageContent,
} from "@/components/ui/message";
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
} from "@/components/ui/message-scroller";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Bubble, BubbleContent } from "@/components/ui/bubble";
import { Marker, MarkerContent } from "@/components/ui/marker";
import { generateAnswer } from "@/lib/api";
import { formatMs } from "@/lib/format";
import type { ChatTurn } from "@/lib/types";
import { MessageSquareIcon } from "lucide-react";

const MODALITIES = [
  { value: "all", label: "All" },
  { value: "text", label: "Text" },
  { value: "image", label: "Image" },
  { value: "table", label: "Table" },
  { value: "formula", label: "Formula" },
];

export function AskStudio() {
  const { collection } = useCollection();
  const [query, setQuery] = React.useState("");
  const [turns, setTurns] = React.useState<ChatTurn[]>([]);
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = React.useState(false);
  const [modality, setModality] = React.useState("all");
  const [rerank, setRerank] = React.useState(true);
  const [topK, setTopK] = React.useState(20);
  const [topN, setTopN] = React.useState(5);
  const errorRef = React.useRef<HTMLDivElement>(null);

  async function onSubmit(event?: React.FormEvent) {
    event?.preventDefault();
    const text = query.trim();
    if (!text || pending) return;
    setPending(true);
    setError(null);
    setQuery("");
    try {
      const result = await generateAnswer({
        query: text,
        collection,
        rerank,
        top_k: topK,
        top_n: topN,
        filter_modality: modality === "all" ? null : modality,
      });
      setTurns((current) => [
        ...current,
        {
          id: crypto.randomUUID(),
          query: result.query,
          answer: result.answer,
          sources: result.sources,
          latencyMs: result.latency_ms,
          candidates: result.total_candidates,
        },
      ]);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Generation failed";
      setError(message);
      setTurns((current) => [
        ...current,
        {
          id: crypto.randomUUID(),
          query: text,
          answer: "",
          sources: [],
          latencyMs: 0,
          candidates: 0,
          error: message,
        },
      ]);
      requestAnimationFrame(() => errorRef.current?.focus());
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <MessageScrollerProvider autoScroll>
        <MessageScroller className="min-h-0 flex-1">
          <MessageScrollerViewport>
            <MessageScrollerContent className="mx-auto w-full max-w-3xl gap-10 px-4 py-8 sm:px-6">
              {turns.length === 0 && !pending ? (
                <Empty className="min-h-[50vh] border-0">
                  <EmptyHeader>
                    <EmptyMedia variant="icon">
                      <MessageSquareIcon />
                    </EmptyMedia>
                    <EmptyTitle>Ask across every modality</EmptyTitle>
                    <EmptyDescription>
                      Tessera retrieves text, tables, formulas, and figures, then answers only from
                      that context. Citations stay attached to the turn.
                    </EmptyDescription>
                  </EmptyHeader>
                </Empty>
              ) : null}

              {turns.map((turn) => (
                <React.Fragment key={turn.id}>
                  <MessageScrollerItem messageId={`${turn.id}-q`} scrollAnchor>
                    <Message align="end">
                      <MessageContent className="items-end">
                        <Bubble variant="default" align="end" className="max-w-[min(100%,36rem)]">
                          <BubbleContent className="px-4 py-2.5 text-[15px] leading-6">
                            {turn.query}
                          </BubbleContent>
                        </Bubble>
                      </MessageContent>
                    </Message>
                  </MessageScrollerItem>
                  <MessageScrollerItem messageId={`${turn.id}-a`}>
                    <Message align="start">
                      <MessageContent>
                        <Bubble
                          variant={turn.error ? "destructive" : "ghost"}
                          align="start"
                          className="w-full max-w-none"
                        >
                          <BubbleContent className="w-full px-0 py-0">
                            {turn.error ? (
                              <p className="text-[15px] leading-7">{turn.error}</p>
                            ) : (
                              <MarkdownBody content={turn.answer} />
                            )}
                          </BubbleContent>
                        </Bubble>
                        {!turn.error && turn.sources.length ? (
                          <Collapsible className="group mt-4">
                            <CollapsibleTrigger className="flex items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-foreground">
                              <ChevronDownIcon className="size-4 transition-transform group-data-open:rotate-180" />
                              {turn.sources.length} sources
                              <span className="text-xs">· {formatMs(turn.latencyMs)}</span>
                            </CollapsibleTrigger>
                            <CollapsibleContent className="mt-3 flex flex-col gap-2">
                              {turn.sources.map((chunk, index) => (
                                <SourceCard
                                  key={chunk.chunk_id}
                                  chunk={chunk}
                                  index={index}
                                  compact
                                />
                              ))}
                            </CollapsibleContent>
                          </Collapsible>
                        ) : null}
                      </MessageContent>
                    </Message>
                  </MessageScrollerItem>
                </React.Fragment>
              ))}

              {pending ? (
                <MessageScrollerItem messageId="pending">
                  <Marker>
                    <MarkerContent>
                      <span className="shimmer">Retrieving and composing an answer…</span>
                    </MarkerContent>
                  </Marker>
                </MessageScrollerItem>
              ) : null}
            </MessageScrollerContent>
          </MessageScrollerViewport>
          <MessageScrollerButton />
        </MessageScroller>
      </MessageScrollerProvider>

      <div className="shrink-0 border-t bg-background/90 px-4 py-4 backdrop-blur-md">
        <form className="mx-auto flex w-full max-w-3xl flex-col gap-2" onSubmit={onSubmit}>
          {error ? (
            <Alert variant="destructive" ref={errorRef} tabIndex={-1}>
              <AlertTitle>There is a problem</AlertTitle>
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          ) : null}
          <InputGroup className="h-auto min-h-16 items-end rounded-3xl py-1 shadow-sm">
            <InputGroupTextarea
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  void onSubmit();
                }
              }}
              placeholder="Ask a question grounded in the active collection"
              aria-label="Question"
              rows={2}
              disabled={pending}
            />
            <InputGroupAddon align="block-end" className="justify-between">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setSettingsOpen(true)}
              >
                <SlidersHorizontalIcon data-icon="inline-start" />
                Retrieval
              </Button>
              <InputGroupButton
                type="submit"
                variant="default"
                size="sm"
                disabled={pending || !query.trim()}
                aria-label="Send question"
              >
                {pending ? <Spinner data-icon="inline-start" /> : <ArrowUpIcon data-icon="inline-start" />}
                Ask
              </InputGroupButton>
            </InputGroupAddon>
          </InputGroup>
          <p className="text-xs text-muted-foreground">
            Collection <span className="text-foreground">{collection}</span> · Shift+Enter for a new
            line
          </p>
        </form>
      </div>

      <Sheet open={settingsOpen} onOpenChange={setSettingsOpen}>
        <SheetContent side="right" className="flex flex-col gap-6">
          <SheetHeader>
            <SheetTitle>Retrieval</SheetTitle>
            <SheetDescription>
              These settings apply to the next question. Keyboard shortcuts stay instant.
            </SheetDescription>
          </SheetHeader>
          <FieldGroup className="px-4 pb-4">
            <Field>
              <FieldLabel>Modality</FieldLabel>
              <ToggleGroup
                value={[modality]}
                onValueChange={(value) => {
                  if (value[0]) setModality(value[0]);
                }}
                spacing={0}
                className="flex-wrap"
              >
                {MODALITIES.map((item) => (
                  <ToggleGroupItem key={item.value} value={item.value}>
                    {item.label}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            </Field>
            <Field orientation="horizontal">
              <FieldLabel htmlFor="rerank">Rerank</FieldLabel>
              <Switch id="rerank" checked={rerank} onCheckedChange={setRerank} />
            </Field>
            <Field>
              <FieldLabel htmlFor="top-k">Candidates (top-k)</FieldLabel>
              <Input
                id="top-k"
                type="number"
                min={1}
                max={200}
                value={topK}
                onChange={(event) => setTopK(Number(event.target.value))}
              />
              <FieldDescription>Hybrid search pool before reranking.</FieldDescription>
            </Field>
            <Field>
              <FieldLabel htmlFor="top-n">Context chunks (top-n)</FieldLabel>
              <Input
                id="top-n"
                type="number"
                min={1}
                max={50}
                value={topN}
                onChange={(event) => setTopN(Number(event.target.value))}
              />
            </Field>
          </FieldGroup>
        </SheetContent>
      </Sheet>
    </div>
  );
}
