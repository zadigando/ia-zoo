// Utilitários de texto compartilhados por extração, enriquecimento e validação

export function stripAccents(s: string): string {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

export function normalize(s: string): string {
  return stripAccents(s).toUpperCase().replace(/\s+/g, " ").trim();
}

export function tokenize(s: string): string[] {
  return normalize(s)
    .split(/[^A-Z0-9]+/)
    .filter(Boolean);
}

export function titleCase(s: string): string {
  const small = new Set(["de", "da", "do", "das", "dos", "e", "com", "para", "em"]);
  return s
    .toLowerCase()
    .split(" ")
    .map((w, i) => (i > 0 && small.has(w) ? w : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(" ");
}

export function slugify(s: string): string {
  return stripAccents(s)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** Similaridade Dice sobre bigramas — usada em detecção de duplicidade e similares */
export function diceSimilarity(a: string, b: string): number {
  const na = normalize(a);
  const nb = normalize(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  const bigrams = (s: string) => {
    const map = new Map<string, number>();
    for (let i = 0; i < s.length - 1; i++) {
      const bg = s.slice(i, i + 2);
      map.set(bg, (map.get(bg) ?? 0) + 1);
    }
    return map;
  };
  const ba = bigrams(na);
  const bb = bigrams(nb);
  let overlap = 0;
  for (const [bg, count] of ba) overlap += Math.min(count, bb.get(bg) ?? 0);
  const total = (na.length - 1) + (nb.length - 1);
  return total === 0 ? 0 : (2 * overlap) / total;
}

/** Sobreposição de tokens (Jaccard) — mais robusta para descrições fiscais abreviadas */
export function tokenOverlap(a: string, b: string): number {
  const ta = new Set(tokenize(a));
  const tb = new Set(tokenize(b));
  if (ta.size === 0 || tb.size === 0) return 0;
  let inter = 0;
  for (const t of ta) if (tb.has(t)) inter++;
  return inter / (ta.size + tb.size - inter);
}

export function onlyDigits(s: string | null | undefined): string {
  return (s ?? "").replace(/\D/g, "");
}
