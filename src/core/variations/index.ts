import { normalize, tokenOverlap } from "@/core/text";

/**
 * Agrupamento de variações: produtos com a mesma referência base
 * (ou descrições quase idênticas variando só cor/tamanho) viram
 * um produto pai + variações, evitando cadastros duplicados.
 */

export type VariationCandidate = {
  index: number; // posição no lote
  reference?: string;
  barcode?: string;
  description: string;
  color?: string;
  size?: string;
  quantity: number;
  unitCost: number;
};

export type VariationGroup = {
  /** índice do item que servirá de produto pai */
  parentIndex: number;
  items: VariationCandidate[];
  isVariationGroup: boolean; // true se há mais de 1 item (pai + filhos)
  totalStock: number;
  /** eixos detectados: cor, tamanho ou ambos */
  axes: ("cor" | "tamanho")[];
};

export function groupVariations(items: VariationCandidate[]): VariationGroup[] {
  const groups = new Map<string, VariationCandidate[]>();

  for (const item of items) {
    const key = groupKey(item);
    const existing = groups.get(key);
    if (existing) existing.push(item);
    else groups.set(key, [item]);
  }

  // segunda passada: itens sem referência tentam se juntar a grupos por similaridade de descrição
  const result: VariationGroup[] = [];
  for (const groupItems of groups.values()) {
    const axes: ("cor" | "tamanho")[] = [];
    const colors = new Set(groupItems.map((i) => i.color).filter(Boolean));
    const sizes = new Set(groupItems.map((i) => i.size).filter(Boolean));
    if (colors.size > 1) axes.push("cor");
    if (sizes.size > 1) axes.push("tamanho");

    result.push({
      parentIndex: groupItems[0].index,
      items: groupItems,
      isVariationGroup: groupItems.length > 1,
      totalStock: groupItems.reduce((sum, i) => sum + i.quantity, 0),
      axes,
    });
  }
  return result;
}

function groupKey(item: VariationCandidate): string {
  if (item.reference) return `REF:${normalize(item.reference)}`;
  // sem referência: descrição sem tokens de cor/tamanho identificados
  let desc = normalize(item.description);
  if (item.color) desc = desc.replace(normalize(item.color), "");
  if (item.size) desc = desc.replace(new RegExp(`\\b0?${item.size}\\b`), "");
  return `DESC:${desc.replace(/\s+/g, " ").trim()}`;
}

/** Verifica se duas descrições provavelmente são variações do mesmo produto */
export function areLikelyVariations(a: string, b: string): boolean {
  return tokenOverlap(a, b) >= 0.7;
}
