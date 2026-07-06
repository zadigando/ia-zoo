import { diceSimilarity, normalize } from "@/core/text";
import { CONFIDENCE_THRESHOLDS } from "@/lib/constants";
import type { PendingIssue, PriceBreakdown } from "@/db/schema";

/**
 * Conferência automática antes do cadastro: duplicidade, campos
 * obrigatórios, conformidade de preço e pontuação geral de confiança.
 */

export type ExistingProductRef = {
  id: number;
  name: string;
  reference?: string | null;
  barcode?: string | null;
};

export type ValidationInput = {
  name: string;
  category?: string | null;
  reference?: string | null;
  barcode?: string | null;
  ncm?: string | null;
  cost: number;
  priceBreakdown: PriceBreakdown;
  fieldConfidence: Record<string, number>;
  hasImages: boolean;
  hasIncompleteVariations?: boolean;
  existingProducts: ExistingProductRef[];
};

export type ValidationRoute = "auto" | "alerta" | "revisao" | "bloqueado" | "duplicado";

export type ValidationOutcome = {
  issues: PendingIssue[];
  confidence: number;
  route: ValidationRoute;
  duplicateOfId?: number;
};

/** Pesos de cada campo na pontuação geral */
const CONFIDENCE_WEIGHTS: Record<string, number> = {
  name: 0.15,
  category: 0.15,
  price: 0.15,
  brand: 0.1,
  color: 0.1,
  size: 0.1,
  images: 0.1,
  gender: 0.05,
  ageGroup: 0.05,
  description: 0.05,
};

export const REQUIRED_FIELDS: { field: keyof ValidationInput; label: string }[] = [
  { field: "name", label: "Nome do produto" },
  { field: "category", label: "Categoria" },
  { field: "reference", label: "Referência" },
  { field: "ncm", label: "NCM" },
];

export function validateProduct(input: ValidationInput): ValidationOutcome {
  const issues: PendingIssue[] = [];

  // ── Campos obrigatórios ──────────────────────────────────
  for (const { field, label } of REQUIRED_FIELDS) {
    const value = input[field];
    if (value == null || String(value).trim() === "") {
      issues.push({
        field: String(field),
        severity: "critical",
        message: `Campo obrigatório ausente: ${label}`,
        suggestion: `Preencher ${label} antes do envio ao ERP`,
        step: "validacao",
      });
    }
  }
  if (input.cost <= 0) {
    issues.push({
      field: "cost",
      severity: "critical",
      message: "Custo de entrada zerado ou inválido",
      suggestion: "Verificar valor unitário na nota fiscal",
      step: "validacao",
    });
  }

  // ── Duplicidade ──────────────────────────────────────────
  let duplicateOfId: number | undefined;
  for (const existing of input.existingProducts) {
    if (input.barcode && existing.barcode && input.barcode === existing.barcode) {
      duplicateOfId = existing.id;
      issues.push({
        field: "barcode",
        severity: "critical",
        message: `Código de barras já cadastrado no produto #${existing.id} (${existing.name})`,
        suggestion: "Marcar como duplicado ou revisar o EAN",
        step: "duplicidade",
      });
      break;
    }
  }
  if (!duplicateOfId) {
    for (const existing of input.existingProducts) {
      if (
        input.reference &&
        existing.reference &&
        normalize(input.reference) === normalize(existing.reference)
      ) {
        issues.push({
          field: "reference",
          severity: "error",
          message: `Referência ${input.reference} já existe no produto #${existing.id} (${existing.name})`,
          suggestion: "Confirmar se é reposição de estoque ou produto novo",
          step: "duplicidade",
        });
        duplicateOfId = existing.id;
        break;
      }
      if (diceSimilarity(input.name, existing.name) >= 0.88) {
        issues.push({
          field: "name",
          severity: "warning",
          message: `Nome muito parecido com o produto #${existing.id} (${existing.name})`,
          suggestion: "Verificar possível duplicidade antes de aprovar",
          step: "duplicidade",
        });
        break;
      }
    }
  }

  // ── Política de preço ────────────────────────────────────
  if (!input.priceBreakdown.compliant) {
    issues.push({
      field: "price",
      severity: input.priceBreakdown.ruleId == null ? "critical" : "error",
      message: input.priceBreakdown.complianceMessage ?? "Preço fora da política comercial",
      suggestion: "Revisar regra de markup aplicada",
      step: "precificacao",
    });
  }

  // ── Imagens ──────────────────────────────────────────────
  if (!input.hasImages) {
    issues.push({
      field: "images",
      severity: "warning",
      message: "Produto sem imagens associadas",
      suggestion: "Enviar fotos do produto para o e-commerce",
      step: "imagens",
    });
  }

  // ── Variações ────────────────────────────────────────────
  if (input.hasIncompleteVariations) {
    issues.push({
      severity: "warning",
      message: "Há variações sem código de barras ou estoque definido",
      suggestion: "Completar dados das variações",
      step: "variacoes",
    });
  }

  // ── Pontuação geral ──────────────────────────────────────
  const confidence = computeOverallConfidence(input);

  // ── Roteamento ───────────────────────────────────────────
  const hasCritical = issues.some((i) => i.severity === "critical");
  const hasError = issues.some((i) => i.severity === "error");
  const isBarcodeDup = issues.some((i) => i.step === "duplicidade" && i.severity === "critical");

  let route: ValidationRoute;
  if (isBarcodeDup) route = "duplicado";
  else if (hasCritical) route = "bloqueado";
  else if (hasError) route = "revisao";
  else if (confidence >= CONFIDENCE_THRESHOLDS.high) route = "auto";
  else if (confidence >= CONFIDENCE_THRESHOLDS.medium) route = "alerta";
  else route = "revisao";

  return { issues, confidence, route, duplicateOfId };
}

export function computeOverallConfidence(input: ValidationInput): number {
  const fc = { ...input.fieldConfidence };
  fc.price = input.priceBreakdown.compliant && input.priceBreakdown.ruleId != null ? 100 : 40;
  fc.images = input.hasImages ? 85 : 40;
  fc.description = fc.description ?? 90; // conteúdo gerado por template segue padrão

  let total = 0;
  let weightSum = 0;
  for (const [field, weight] of Object.entries(CONFIDENCE_WEIGHTS)) {
    total += (fc[field] ?? 0) * weight;
    weightSum += weight;
  }
  return Math.round(total / weightSum);
}
