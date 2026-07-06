import { NextRequest, NextResponse } from "next/server";
import { requirePermission, AuthError } from "@/lib/auth";
import { db } from "@/db";
import { products, priceRules } from "@/db/schema";
import { eq } from "drizzle-orm";
import { learnFromCorrection } from "@/core/knowledge";
import { computePrice, type PricingRule } from "@/core/pricing";
import { audit } from "@/core/audit";
import { nowIso } from "@/lib/format";

const EDITABLE_FIELDS = new Set([
  "name", "shortTitle", "title", "description", "techDescription", "brand", "model",
  "category", "subcategory", "gender", "ageGroup", "collection", "season", "color",
  "size", "material", "targetAudience", "reference", "barcode", "ncm", "cost",
  "price", "stock", "weight",
]);

const PRICING_FIELDS = new Set(["cost", "category", "subcategory", "brand", "collection", "reference"]);
const NUMERIC_FIELDS = new Set(["cost", "price", "stock", "weight"]);

/**
 * Edição de campo na revisão: registra a correção, alimenta o banco de
 * conhecimento e recalcula o preço quando o campo afeta a precificação.
 */
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await requirePermission("produtos.revisar");
    const { id } = await params;
    const productId = Number(id);
    const { field, value, applyToSimilar, learn } = (await request.json()) as {
      field: string;
      value: string | number;
      applyToSimilar?: boolean;
      learn?: boolean;
    };

    if (!EDITABLE_FIELDS.has(field)) {
      return NextResponse.json({ error: `Campo não editável: ${field}` }, { status: 400 });
    }
    const product = db.select().from(products).where(eq(products.id, productId)).get();
    if (!product) return NextResponse.json({ error: "Produto não encontrado" }, { status: 404 });

    const oldValue = (product as Record<string, unknown>)[field];
    const newValue = NUMERIC_FIELDS.has(field) ? Number(value) : String(value);

    const updates: Record<string, unknown> = {
      [field]: newValue,
      updatedAt: nowIso(),
      fieldConfidence: { ...(product.fieldConfidence ?? {}), [field]: 100 },
    };

    // recalcula preço quando o campo afeta a regra de markup
    let priceInfo: unknown = null;
    if (PRICING_FIELDS.has(field)) {
      const rules: PricingRule[] = db
        .select()
        .from(priceRules)
        .where(eq(priceRules.active, true))
        .all()
        .map((r) => ({ ...r, condition: r.condition ?? null }));
      const merged = { ...product, [field]: newValue } as typeof product;
      const breakdown = computePrice(rules, {
        cost: merged.cost,
        supplierId: merged.supplierId,
        category: merged.category,
        subcategory: merged.subcategory,
        brand: merged.brand,
        collection: merged.collection,
        reference: merged.reference,
      });
      updates.price = breakdown.finalPrice;
      updates.priceBreakdown = breakdown;
      priceInfo = breakdown;
    }

    db.update(products).set(updates).where(eq(products.id, productId)).run();

    let appliedTo: number[] = [];
    if (learn !== false) {
      const result = learnFromCorrection({
        productId,
        userId: session.userId,
        field,
        oldValue: oldValue == null ? null : String(oldValue),
        newValue: String(newValue),
        applyToSimilar,
      });
      appliedTo = result.appliedTo;
    }

    audit({
      userId: session.userId,
      userName: session.name,
      action: "produto.correcao",
      entityType: "produto",
      entityId: productId,
      before: { [field]: oldValue },
      after: { [field]: newValue },
      detail: `Campo "${field}" corrigido na revisão${applyToSimilar ? ` (aplicado a ${appliedTo.length} similares)` : ""}`,
    });

    return NextResponse.json({ ok: true, appliedTo, priceBreakdown: priceInfo });
  } catch (error) {
    if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status });
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}
