import { db } from "@/db";
import { brands, knowledgeEntries, fieldCorrections, products, suppliers } from "@/db/schema";
import { eq, and, desc, sql } from "drizzle-orm";
import { normalize, tokenOverlap, diceSimilarity } from "@/core/text";
import { nowIso } from "@/lib/format";
import type { EnrichmentContext, SimilarProductRef } from "@/core/enrichment/types";

/**
 * Banco de conhecimento: memória da empresa.
 * Correções humanas, marcas, padrões e produtos já cadastrados
 * alimentam os próximos enriquecimentos.
 */

export function getEnrichmentContext(input: {
  supplierId?: number | null;
  description: string;
  reference?: string;
}): EnrichmentContext {
  const brandRows = db.select({ name: brands.name }).from(brands).where(eq(brands.active, true)).all();

  let supplierRules: EnrichmentContext["supplierRules"];
  if (input.supplierId) {
    const supplier = db.select().from(suppliers).where(eq(suppliers.id, input.supplierId)).get();
    if (supplier?.rules) supplierRules = supplier.rules as EnrichmentContext["supplierRules"];
  }

  return {
    brands: brandRows.map((b) => b.name),
    supplierRules,
    corrections: lookupCorrections(input.reference, input.description),
    similarProducts: findSimilarProducts(input.description, input.reference),
  };
}

/** Correções humanas aprendidas, indexadas pela referência do produto */
export function lookupCorrections(
  reference: string | undefined,
  description: string
): Record<string, { value: string; confidence: number }> {
  const result: Record<string, { value: string; confidence: number }> = {};
  const keys: string[] = [];
  if (reference) keys.push(normalize(reference));
  keys.push(normalize(description).slice(0, 60));

  for (const key of keys) {
    const entries = db
      .select()
      .from(knowledgeEntries)
      .where(and(eq(knowledgeEntries.type, "correcao"), eq(knowledgeEntries.key, key)))
      .all();
    for (const entry of entries) {
      const content = entry.content as { field?: string; value?: string };
      if (content.field && content.value && !result[content.field]) {
        result[content.field] = { value: content.value, confidence: Math.min(98, entry.confidence + 5) };
        db.update(knowledgeEntries)
          .set({ usageCount: entry.usageCount + 1 })
          .where(eq(knowledgeEntries.id, entry.id))
          .run();
      }
    }
  }
  return result;
}

/** Produtos similares já cadastrados (para reaproveitar dados e detectar duplicidade) */
export function findSimilarProducts(
  description: string,
  reference?: string,
  excludeId?: number
): SimilarProductRef[] {
  const candidates = db
    .select({
      id: products.id,
      name: products.name,
      brand: products.brand,
      category: products.category,
      subcategory: products.subcategory,
      description: products.description,
      reference: products.reference,
    })
    .from(products)
    .where(sql`${products.status} IN ('cadastrado', 'pronto_marketplace', 'aprovado')`)
    .all();

  const scored: SimilarProductRef[] = [];
  for (const candidate of candidates) {
    if (excludeId && candidate.id === excludeId) continue;
    let score = tokenOverlap(description, candidate.name) * 0.7 + diceSimilarity(description, candidate.name) * 0.3;
    if (reference && candidate.reference && normalize(reference) === normalize(candidate.reference)) {
      score = Math.max(score, 0.95);
    }
    if (score >= 0.35) {
      scored.push({
        id: candidate.id,
        name: candidate.name,
        brand: candidate.brand,
        category: candidate.category,
        subcategory: candidate.subcategory,
        description: candidate.description,
        score: Math.round(score * 100) / 100,
      });
    }
  }
  return scored.sort((a, b) => b.score - a.score).slice(0, 5);
}

/** Registra uma correção humana e alimenta o banco de conhecimento */
export function learnFromCorrection(input: {
  productId: number;
  userId?: number;
  field: string;
  oldValue: string | null;
  newValue: string;
  applyToSimilar?: boolean;
}): { correctionId: number; appliedTo: number[] } {
  const product = db.select().from(products).where(eq(products.id, input.productId)).get();

  const correction = db
    .insert(fieldCorrections)
    .values({
      productId: input.productId,
      userId: input.userId ?? null,
      field: input.field,
      oldValue: input.oldValue,
      newValue: input.newValue,
      appliedToSimilar: input.applyToSimilar ?? false,
      createdAt: nowIso(),
    })
    .returning({ id: fieldCorrections.id })
    .get();

  // chave de aprendizado: referência do produto (mais específica disponível)
  const key = product?.reference ? normalize(product.reference) : normalize(product?.name ?? "").slice(0, 60);
  if (key) {
    db.insert(knowledgeEntries)
      .values({
        type: "correcao",
        key,
        content: { field: input.field, value: input.newValue, previousValue: input.oldValue },
        source: "correcao_humana",
        productId: input.productId,
        correctionId: correction.id,
        confidence: 92,
        usageCount: 0,
        createdAt: nowIso(),
      })
      .run();
  }

  // aplicar a produtos semelhantes ainda não cadastrados
  const appliedTo: number[] = [];
  if (input.applyToSimilar && product) {
    const pending = db
      .select()
      .from(products)
      .where(sql`${products.status} IN ('enriquecido', 'aguardando_revisao') AND ${products.id} != ${product.id}`)
      .all();
    for (const other of pending) {
      const score = tokenOverlap(product.name, other.name);
      if (score >= 0.55) {
        db.update(products)
          .set({ [input.field]: input.newValue, updatedAt: nowIso() } as Record<string, unknown>)
          .where(eq(products.id, other.id))
          .run();
        appliedTo.push(other.id);
      }
    }
  }

  return { correctionId: correction.id, appliedTo };
}

export function listKnowledge(type?: string) {
  const query = db.select().from(knowledgeEntries).orderBy(desc(knowledgeEntries.createdAt));
  if (type) {
    return db
      .select()
      .from(knowledgeEntries)
      .where(eq(knowledgeEntries.type, type as never))
      .orderBy(desc(knowledgeEntries.createdAt))
      .all();
  }
  return query.all();
}
