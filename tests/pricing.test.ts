import { describe, it, expect } from "vitest";
import { computePrice, pickPriceRule, applyRounding, type PricingRule } from "@/core/pricing";

const rules: PricingRule[] = [
  { id: 1, name: "Global 120%", type: "global", condition: {}, markupPercent: 120, priority: 100, rounding: "x90", minMarginPercent: 45, active: true },
  { id: 2, name: "Calçados 110%", type: "categoria", condition: { category: "Calçados" }, markupPercent: 110, priority: 50, rounding: "x90", minMarginPercent: 40, active: true },
  { id: 3, name: "Fornecedor 2 (150%)", type: "fornecedor", condition: { supplierId: 2 }, markupPercent: 150, priority: 40, rounding: "x90", minMarginPercent: 50, active: true },
  { id: 4, name: "Custo alto 90%", type: "faixa_custo", condition: { minCost: 80 }, markupPercent: 90, priority: 60, rounding: "x90", minMarginPercent: 35, active: true },
  { id: 5, name: "Exceção UZ-9012", type: "produto", condition: { productReference: "UZ-9012" }, markupPercent: 130, priority: 10, rounding: "x90", minMarginPercent: null, active: true },
];

describe("pickPriceRule (prioridade e especificidade)", () => {
  it("usa a regra global quando nada mais se aplica", () => {
    expect(pickPriceRule(rules, { cost: 20 })?.id).toBe(1);
  });

  it("regra de categoria vence a global", () => {
    expect(pickPriceRule(rules, { cost: 20, category: "Calçados" })?.id).toBe(2);
  });

  it("regra de fornecedor vence categoria quando tem prioridade menor", () => {
    expect(pickPriceRule(rules, { cost: 20, category: "Calçados", supplierId: 2 })?.id).toBe(3);
  });

  it("exceção por produto vence tudo", () => {
    expect(pickPriceRule(rules, { cost: 49, supplierId: 2, reference: "UZ-9012" })?.id).toBe(5);
  });

  it("faixa de custo se aplica apenas dentro da faixa", () => {
    expect(pickPriceRule(rules, { cost: 85 })?.id).toBe(4);
    expect(pickPriceRule(rules, { cost: 79 })?.id).toBe(1);
  });

  it("regras inativas são ignoradas", () => {
    const inactive = rules.map((r) => ({ ...r, active: r.id === 1 }));
    expect(pickPriceRule(inactive, { cost: 20, category: "Calçados" })?.id).toBe(1);
  });
});

describe("computePrice (cálculo transparente)", () => {
  it("markup de 120% sobre R$ 14,90 com arredondamento x90", () => {
    const b = computePrice(rules, { cost: 14.9 });
    // 14.90 * 2.2 = 32.78 → arredonda para 32.90
    expect(b.markupPercent).toBe(120);
    expect(b.computedPrice).toBeCloseTo(32.78);
    expect(b.finalPrice).toBeCloseTo(32.9);
    expect(b.compliant).toBe(true);
  });

  it("reporta margem e conformidade com a política", () => {
    const b = computePrice(rules, { cost: 14.9 });
    // margem = (32.90 - 14.90) / 32.90 ≈ 54.7% ≥ 45%
    expect(b.marginPercent).toBeGreaterThan(45);
    expect(b.compliant).toBe(true);
  });

  it("marca não-conformidade quando margem fica abaixo da mínima", () => {
    const tight: PricingRule[] = [
      { id: 9, name: "Baixa", type: "global", condition: {}, markupPercent: 20, priority: 1, rounding: "nenhum", minMarginPercent: 45, active: true },
    ];
    const b = computePrice(tight, { cost: 100 });
    expect(b.compliant).toBe(false);
    expect(b.complianceMessage).toMatch(/margem/i);
  });

  it("custo zerado nunca é conforme", () => {
    const b = computePrice(rules, { cost: 0 });
    expect(b.compliant).toBe(false);
  });

  it("sem regra aplicável retorna não-conforme com aviso", () => {
    const b = computePrice([], { cost: 10 });
    expect(b.ruleId).toBeNull();
    expect(b.compliant).toBe(false);
  });
});

describe("applyRounding", () => {
  it("x90 arredonda para o ,90 mais próximo", () => {
    expect(applyRounding(32.78, "x90")).toBeCloseTo(32.9);
    expect(applyRounding(57.4, "x90")).toBeCloseTo(56.9);
    expect(applyRounding(0.5, "x90")).toBeCloseTo(0.9);
  });
  it("x99 e inteiro", () => {
    expect(applyRounding(49.6, "x99")).toBeCloseTo(49.99);
    expect(applyRounding(49.6, "inteiro")).toBe(50);
  });
});
