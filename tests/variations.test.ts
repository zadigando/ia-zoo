import { describe, it, expect } from "vitest";
import { groupVariations, type VariationCandidate } from "@/core/variations";

function item(index: number, partial: Partial<VariationCandidate>): VariationCandidate {
  return {
    index,
    description: partial.description ?? "PRODUTO",
    quantity: partial.quantity ?? 1,
    unitCost: partial.unitCost ?? 10,
    ...partial,
  };
}

describe("groupVariations", () => {
  it("agrupa itens da mesma referência como pai + variações", () => {
    const groups = groupVariations([
      item(0, { reference: "K2034", color: "Azul", size: "4", quantity: 6 }),
      item(1, { reference: "K2034", color: "Azul", size: "6", quantity: 6 }),
      item(2, { reference: "K2034", color: "Vermelho", size: "4", quantity: 6 }),
      item(3, { reference: "K2040", color: "Rosa", quantity: 24 }),
    ]);
    expect(groups).toHaveLength(2);

    const k2034 = groups.find((g) => g.items.length === 3)!;
    expect(k2034.isVariationGroup).toBe(true);
    expect(k2034.totalStock).toBe(18);
    expect(k2034.axes).toContain("cor");
    expect(k2034.axes).toContain("tamanho");

    const k2040 = groups.find((g) => g.items.length === 1)!;
    expect(k2040.isVariationGroup).toBe(false);
  });

  it("detecta eixo único (só tamanho)", () => {
    const groups = groupVariations([
      item(0, { reference: "VV-1", color: "Preto", size: "P", quantity: 5 }),
      item(1, { reference: "VV-1", color: "Preto", size: "M", quantity: 5 }),
    ]);
    expect(groups[0].axes).toEqual(["tamanho"]);
  });

  it("itens sem referência agrupam pela descrição sem cor/tamanho", () => {
    const groups = groupVariations([
      item(0, { description: "CAMISETA BASICA AZUL P", color: "Azul", size: "P" }),
      item(1, { description: "CAMISETA BASICA AZUL M", color: "Azul", size: "M" }),
      item(2, { description: "BERMUDA JEANS 42", size: "42" }),
    ]);
    expect(groups).toHaveLength(2);
    expect(groups.find((g) => g.items.length === 2)?.isVariationGroup).toBe(true);
  });

  it("referências diferentes nunca se misturam", () => {
    const groups = groupVariations([
      item(0, { reference: "A1", color: "Azul" }),
      item(1, { reference: "A2", color: "Azul" }),
    ]);
    expect(groups).toHaveLength(2);
  });
});
