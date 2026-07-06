import type { PriceBreakdown, PriceRuleCondition, PriceRuleType } from "@/db/schema";

/**
 * Motor de regras de precificação.
 * Funções puras: recebem as regras ativas e o contexto do produto,
 * escolhem a regra vencedora e calculam o preço com breakdown transparente.
 */

export type PricingRule = {
  id: number;
  name: string;
  type: PriceRuleType;
  condition: PriceRuleCondition | null;
  markupPercent: number;
  priority: number;
  rounding: "nenhum" | "x90" | "x99" | "inteiro";
  minMarginPercent: number | null;
  active: boolean;
};

export type PricingContext = {
  cost: number;
  supplierId?: number | null;
  category?: string | null;
  subcategory?: string | null;
  brand?: string | null;
  collection?: string | null;
  reference?: string | null;
};

/** Especificidade por tipo — desempate quando prioridades são iguais */
const TYPE_SPECIFICITY: Record<PriceRuleType, number> = {
  produto: 0,
  colecao: 1,
  marca: 2,
  subcategoria: 3,
  categoria: 4,
  fornecedor: 5,
  faixa_custo: 6,
  global: 7,
};

export function ruleMatches(rule: PricingRule, ctx: PricingContext): boolean {
  if (!rule.active) return false;
  const c = rule.condition ?? {};
  switch (rule.type) {
    case "produto":
      return Boolean(c.productReference && ctx.reference && eq(c.productReference, ctx.reference));
    case "colecao":
      return Boolean(c.collection && ctx.collection && eq(c.collection, ctx.collection));
    case "marca":
      return Boolean(c.brand && ctx.brand && eq(c.brand, ctx.brand));
    case "subcategoria":
      return Boolean(c.subcategory && ctx.subcategory && eq(c.subcategory, ctx.subcategory));
    case "categoria":
      return Boolean(c.category && ctx.category && eq(c.category, ctx.category));
    case "fornecedor":
      return Boolean(c.supplierId != null && ctx.supplierId != null && c.supplierId === ctx.supplierId);
    case "faixa_custo":
      return (
        (c.minCost == null || ctx.cost >= c.minCost) && (c.maxCost == null || ctx.cost <= c.maxCost)
      );
    case "global":
      return true;
  }
}

function eq(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

export function pickPriceRule(rules: PricingRule[], ctx: PricingContext): PricingRule | null {
  const matching = rules.filter((r) => ruleMatches(r, ctx));
  if (matching.length === 0) return null;
  matching.sort(
    (a, b) => a.priority - b.priority || TYPE_SPECIFICITY[a.type] - TYPE_SPECIFICITY[b.type]
  );
  return matching[0];
}

export function applyRounding(price: number, rounding: PricingRule["rounding"]): number {
  switch (rounding) {
    case "x90":
      return Math.max(Math.round(price) - 0.1, 0.9);
    case "x99":
      return Math.max(Math.round(price) - 0.01, 0.99);
    case "inteiro":
      return Math.max(Math.round(price), 1);
    default:
      return Math.round(price * 100) / 100;
  }
}

export function computePrice(rules: PricingRule[], ctx: PricingContext): PriceBreakdown {
  const rule = pickPriceRule(rules, ctx);
  if (!rule) {
    return {
      cost: ctx.cost,
      ruleId: null,
      ruleName: "Nenhuma regra aplicável",
      markupPercent: 0,
      computedPrice: ctx.cost,
      roundingAdjustment: 0,
      finalPrice: round2(ctx.cost),
      marginPercent: 0,
      compliant: false,
      complianceMessage: "Nenhuma regra de markup configurada para este produto",
    };
  }

  const computed = ctx.cost * (1 + rule.markupPercent / 100);
  const final = applyRounding(computed, rule.rounding);
  const margin = final > 0 ? ((final - ctx.cost) / final) * 100 : 0;

  let compliant = true;
  let complianceMessage: string | undefined;
  if (rule.minMarginPercent != null && margin < rule.minMarginPercent) {
    compliant = false;
    complianceMessage = `Margem de ${margin.toFixed(1)}% abaixo da mínima de ${rule.minMarginPercent}% exigida pela política comercial`;
  }
  if (ctx.cost <= 0) {
    compliant = false;
    complianceMessage = "Custo de entrada zerado ou inválido — preço não pode ser calculado";
  }

  return {
    cost: ctx.cost,
    ruleId: rule.id,
    ruleName: rule.name,
    markupPercent: rule.markupPercent,
    computedPrice: round2(computed),
    roundingAdjustment: round2(final - computed),
    finalPrice: round2(final),
    marginPercent: round2(margin),
    compliant,
    complianceMessage,
  };
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
