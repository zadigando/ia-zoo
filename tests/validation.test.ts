import { describe, it, expect } from "vitest";
import { validateProduct, type ValidationInput } from "@/core/validation";
import type { PriceBreakdown } from "@/db/schema";

const okBreakdown: PriceBreakdown = {
  cost: 20, ruleId: 1, ruleName: "Global", markupPercent: 120,
  computedPrice: 44, roundingAdjustment: -0.1, finalPrice: 43.9,
  marginPercent: 54, compliant: true,
};

const base: ValidationInput = {
  name: "Camiseta Infantil Menino Azul",
  category: "Camisetas",
  reference: "K1000",
  barcode: "7891234500999",
  ncm: "61091000",
  cost: 20,
  priceBreakdown: okBreakdown,
  fieldConfidence: { name: 90, category: 92, brand: 95, color: 88, size: 88, gender: 90, ageGroup: 90 },
  hasImages: true,
  existingProducts: [],
};

describe("validateProduct — roteamento por confiança", () => {
  it("produto completo e confiante segue automaticamente", () => {
    const r = validateProduct(base);
    expect(r.route).toBe("auto");
    expect(r.confidence).toBeGreaterThanOrEqual(90);
    expect(r.issues.filter((i) => i.severity === "critical")).toHaveLength(0);
  });

  it("confiança média segue com alerta", () => {
    const r = validateProduct({
      ...base,
      fieldConfidence: { name: 78, category: 75, brand: 70, color: 60, size: 70, gender: 70, ageGroup: 70 },
    });
    expect(r.route).toBe("alerta");
    expect(r.confidence).toBeGreaterThanOrEqual(70);
    expect(r.confidence).toBeLessThan(90);
  });

  it("confiança baixa exige revisão humana", () => {
    const r = validateProduct({
      ...base,
      hasImages: false,
      fieldConfidence: { name: 60, category: 0, brand: 0, color: 0, size: 0, gender: 55, ageGroup: 60 },
      category: "Diversos",
    });
    expect(r.route).toBe("revisao");
    expect(r.confidence).toBeLessThan(70);
  });
});

describe("validateProduct — campos obrigatórios", () => {
  it("NCM ausente bloqueia o envio", () => {
    const r = validateProduct({ ...base, ncm: null });
    expect(r.route).toBe("bloqueado");
    expect(r.issues.some((i) => i.severity === "critical" && i.field === "ncm")).toBe(true);
  });

  it("custo zerado bloqueia o envio", () => {
    const r = validateProduct({ ...base, cost: 0 });
    expect(r.route).toBe("bloqueado");
  });
});

describe("validateProduct — duplicidade", () => {
  it("código de barras repetido marca como duplicado", () => {
    const r = validateProduct({
      ...base,
      existingProducts: [{ id: 42, name: "Outro produto", barcode: "7891234500999", reference: "X1" }],
    });
    expect(r.route).toBe("duplicado");
    expect(r.duplicateOfId).toBe(42);
  });

  it("referência repetida gera revisão obrigatória", () => {
    const r = validateProduct({
      ...base,
      existingProducts: [{ id: 7, name: "Produto antigo", barcode: "0000000000000", reference: "K1000" }],
    });
    expect(r.route).toBe("revisao");
    expect(r.issues.some((i) => i.step === "duplicidade")).toBe(true);
  });

  it("nome quase idêntico gera alerta de possível duplicidade", () => {
    const r = validateProduct({
      ...base,
      existingProducts: [{ id: 9, name: "Camiseta Infantil Menino Azul Claro", barcode: null, reference: null }],
    });
    expect(r.issues.some((i) => i.step === "duplicidade" && i.severity === "warning")).toBe(true);
  });
});

describe("validateProduct — política de preço", () => {
  it("preço fora da política exige revisão", () => {
    const r = validateProduct({
      ...base,
      priceBreakdown: { ...okBreakdown, compliant: false, complianceMessage: "Margem abaixo da mínima" },
    });
    expect(r.route).toBe("revisao");
    expect(r.issues.some((i) => i.step === "precificacao")).toBe(true);
  });
});
