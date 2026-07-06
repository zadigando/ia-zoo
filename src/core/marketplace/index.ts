import { db } from "@/db";
import { marketplaceReadiness, products, variations, images } from "@/db/schema";
import { eq, and } from "drizzle-orm";
import { nowIso } from "@/lib/format";
import type { Marketplace } from "@/db/schema";

/**
 * Preparação de dados para marketplaces.
 * Fase 1: gera título/descrição/atributos adaptados por canal e a lista
 * de pendências — a publicação automática é etapa futura, mas a estrutura
 * de dados já fica pronta.
 */

type MarketplaceRequirements = {
  titleMax: number;
  minImages: number;
  requiresBarcode: boolean;
  requiresBrand: boolean;
  requiresWeight: boolean;
  requiredAttributes: string[];
};

export const MARKETPLACE_REQUIREMENTS: Record<Marketplace, MarketplaceRequirements> = {
  shopee: { titleMax: 100, minImages: 1, requiresBarcode: false, requiresBrand: false, requiresWeight: true, requiredAttributes: [] },
  mercado_livre: { titleMax: 60, minImages: 1, requiresBarcode: true, requiresBrand: true, requiresWeight: false, requiredAttributes: ["Gênero"] },
  amazon: { titleMax: 200, minImages: 1, requiresBarcode: true, requiresBrand: true, requiresWeight: true, requiredAttributes: [] },
  magalu: { titleMax: 100, minImages: 1, requiresBarcode: true, requiresBrand: false, requiresWeight: true, requiredAttributes: [] },
  shein: { titleMax: 100, minImages: 2, requiresBarcode: false, requiresBrand: false, requiresWeight: false, requiredAttributes: ["Cor", "Tamanho"] },
  tray: { titleMax: 120, minImages: 1, requiresBarcode: false, requiresBrand: false, requiresWeight: true, requiredAttributes: [] },
};

export function generateMarketplaceReadiness(productId: number): void {
  const product = db.select().from(products).where(eq(products.id, productId)).get();
  if (!product) return;

  const productVariations = db.select().from(variations).where(eq(variations.productId, productId)).all();
  const productImages = db
    .select()
    .from(images)
    .where(and(eq(images.productId, productId), eq(images.isDuplicate, false)))
    .all();

  for (const [marketplace, req] of Object.entries(MARKETPLACE_REQUIREMENTS) as [Marketplace, MarketplaceRequirements][]) {
    const pending: string[] = [];

    if (req.requiresBarcode && !product.barcode) pending.push("Código de barras (GTIN) obrigatório");
    if (req.requiresBrand && !product.brand) pending.push("Marca obrigatória");
    if (req.requiresWeight && !product.weight) pending.push("Peso obrigatório para cálculo de frete");
    if (productImages.length < req.minImages) {
      pending.push(`Mínimo de ${req.minImages} imagem(ns) — produto tem ${productImages.length}`);
    }
    for (const attr of req.requiredAttributes) {
      const has =
        (attr === "Cor" && (product.color || productVariations.some((v) => v.color))) ||
        (attr === "Tamanho" && (product.size || productVariations.some((v) => v.size))) ||
        (attr === "Gênero" && product.gender) ||
        product.attributes?.[attr];
      if (!has) pending.push(`Atributo obrigatório ausente: ${attr}`);
    }
    if (!product.price || product.price <= 0) pending.push("Preço de venda não definido");

    const title = truncateSmart(product.title ?? product.name, req.titleMax);
    const attributes: Record<string, string> = {
      ...(product.attributes ?? {}),
      ...(product.color ? { Cor: product.color } : {}),
      ...(product.gender ? { Gênero: product.gender } : {}),
      ...(product.ageGroup ? { "Faixa etária": product.ageGroup } : {}),
    };

    const status = pending.length === 0 ? "pronto" : pending.length <= 2 ? "pendente" : "incompleto";

    const existing = db
      .select()
      .from(marketplaceReadiness)
      .where(and(eq(marketplaceReadiness.productId, productId), eq(marketplaceReadiness.marketplace, marketplace)))
      .get();

    const values = {
      status: status as "pronto" | "pendente" | "incompleto",
      title,
      description: product.description,
      category: [product.category, product.subcategory].filter(Boolean).join(" > "),
      attributes,
      pendingIssues: pending,
      updatedAt: nowIso(),
    };

    if (existing) {
      db.update(marketplaceReadiness).set(values).where(eq(marketplaceReadiness.id, existing.id)).run();
    } else {
      db.insert(marketplaceReadiness).values({ productId, marketplace, ...values }).run();
    }
  }
}

function truncateSmart(s: string, max: number): string {
  if (s.length <= max) return s;
  const cut = s.slice(0, max);
  const lastSpace = cut.lastIndexOf(" ");
  return (lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut).trimEnd();
}
