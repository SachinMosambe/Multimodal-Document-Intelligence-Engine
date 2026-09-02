import { Badge } from "@/components/ui/badge";
import { prettyLabel } from "@/lib/format";

const VARIANT: Record<string, "default" | "secondary" | "outline"> = {
  text: "secondary",
  image: "default",
  table: "outline",
  formula: "secondary",
};

export function ModalityBadge({ modality }: { modality: string }) {
  return <Badge variant={VARIANT[modality] ?? "outline"}>{prettyLabel(modality)}</Badge>;
}
