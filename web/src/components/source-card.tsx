import { FileTextIcon } from "lucide-react";

import { Attachment, AttachmentContent, AttachmentDescription, AttachmentMedia, AttachmentTitle } from "@/components/ui/attachment";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ModalityBadge } from "@/components/modality-badge";
import { fileStem, formatScore } from "@/lib/format";
import type { ChunkResult } from "@/lib/types";
import { cn } from "@/lib/utils";

export function SourceCard({
  chunk,
  index,
  compact = false,
}: {
  chunk: ChunkResult;
  index: number;
  compact?: boolean;
}) {
  return (
    <Card
      size="sm"
      className={cn("tessera-enter min-w-0")}
      style={{ animationDelay: `${Math.min(index, 8) * 40}ms` }}
    >
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <span className="text-muted-foreground tabular-nums">#{index + 1}</span>
          <span className="truncate">{fileStem(chunk.source_file)}</span>
        </CardTitle>
        <CardDescription>
          Page {chunk.page} · score {formatScore(chunk.rerank_score)}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <div className="flex flex-wrap gap-1.5">
          <ModalityBadge modality={chunk.modality} />
        </div>
        {chunk.image_base64 ? (
          <Attachment state="done" orientation="vertical">
            <AttachmentMedia variant="image">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`data:image/png;base64,${chunk.image_base64}`}
                alt={chunk.caption || `Visual chunk from page ${chunk.page}`}
              />
            </AttachmentMedia>
            <AttachmentContent>
              <AttachmentTitle>{chunk.caption || "Visual evidence"}</AttachmentTitle>
              <AttachmentDescription>Page {chunk.page}</AttachmentDescription>
            </AttachmentContent>
          </Attachment>
        ) : (
          <p className={cn("text-muted-foreground", compact ? "line-clamp-4" : "line-clamp-8")}>
            {chunk.caption || chunk.text || "No text in this chunk."}
          </p>
        )}
        {!chunk.image_base64 && chunk.caption && chunk.text && !compact ? (
          <p className="line-clamp-3 text-xs text-muted-foreground">{chunk.text}</p>
        ) : null}
        {compact ? (
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <FileTextIcon />
            {chunk.element_types.slice(0, 3).join(" · ") || chunk.modality}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
