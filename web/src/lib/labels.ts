export const LABEL_COLORS: Record<string, string> = {
  document_title: "oklch(0.62 0.21 25)",
  paragraph_title: "oklch(0.55 0.18 255)",
  abstract: "oklch(0.62 0.12 195)",
  paragraph: "oklch(0.58 0.15 145)",
  text: "oklch(0.58 0.15 145)",
  table: "oklch(0.68 0.16 55)",
  formula: "oklch(0.55 0.22 305)",
  inline_formula: "oklch(0.62 0.18 310)",
  figure_caption: "oklch(0.65 0.12 210)",
  caption: "oklch(0.65 0.12 210)",
  code_block: "oklch(0.75 0.14 95)",
  algorithm: "oklch(0.62 0.22 330)",
  footnotes: "oklch(0.62 0.14 350)",
  reference: "oklch(0.5 0.08 55)",
  header: "oklch(0.65 0.02 280)",
  footer: "oklch(0.65 0.02 280)",
  page_number: "oklch(0.55 0.02 280)",
  image: "oklch(0.5 0.02 280)",
  seal: "oklch(0.35 0.02 280)",
};

export const DEFAULT_LABEL_COLOR = "oklch(0.72 0.14 95)";

export function labelColor(label: string): string {
  return LABEL_COLORS[label] ?? DEFAULT_LABEL_COLOR;
}
