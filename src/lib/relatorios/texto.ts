/**
 * As fontes padrão do PDF (Helvetica, codificação WinAnsi) não têm alguns símbolos
 * usados na interface. Esta função troca esses símbolos por equivalentes legíveis,
 * em profundidade, antes de renderizar.
 */
const TROCAS: [RegExp, string][] = [
  [/≥/g, ">="],
  [/≤/g, "<="],
  [/→/g, "->"],
  [/←/g, "<-"],
  [/▲/g, "+"],
  [/▼/g, "-"],
  [/✓/g, "OK"],
  [/[✕✗]/g, "X"],
  [/⚠/g, "!"],
  [/…/g, "..."],
  [/[“”]/g, '"'],
  [/µ/g, "u"],
  [/₂/g, "2"],
  [/[^\u0000-ÿ–—‘’•€]/g, ""],
];

export function textoPdf(s: string): string {
  return TROCAS.reduce((acc, [re, por]) => acc.replace(re, por), s);
}

export function sanitizarPdf<T>(v: T): T {
  if (typeof v === "string") return textoPdf(v) as T;
  if (Array.isArray(v)) return v.map(sanitizarPdf) as T;
  if (v && typeof v === "object" && !(v instanceof Date)) return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, sanitizarPdf(x)])) as T;
  return v;
}

export const dataBr = (d: Date) => d.toLocaleDateString("pt-BR", { timeZone: "UTC" });
export const num = (v: number | null | undefined, casas = 2) => (v == null ? "—" : v.toLocaleString("pt-BR", { maximumFractionDigits: casas }));
