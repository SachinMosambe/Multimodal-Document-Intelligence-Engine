export function formatMs(ms: number): string {
  if (ms < 1000) return `${Math.round(ms)} ms`;
  return `${(ms / 1000).toFixed(1)} s`;
}

export function formatScore(score: number | null | undefined): string {
  if (score == null || Number.isNaN(score)) return "—";
  return score.toFixed(2);
}

export function prettyLabel(value: string): string {
  return value.replaceAll("_", " ");
}

export function fileStem(path: string): string {
  const name = path.split(/[/\\]/).pop() ?? path;
  return name;
}
