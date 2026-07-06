import { db } from "@/db";
import { erpRegistrations, products, variations, images, suppliers, batches } from "@/db/schema";
import { eq, and, desc } from "drizzle-orm";
import { nowIso } from "@/lib/format";
import { audit } from "@/core/audit";
import { MockConnectStoreConnector } from "./mock-connectstore";
import { generateMarketplaceReadiness } from "@/core/marketplace";
import type { ErpConnector, ErpProductPayload } from "./types";

export * from "./types";
export { MockConnectStoreConnector } from "./mock-connectstore";

let connector: ErpConnector | null = null;

export function getErpConnector(): ErpConnector {
  // ponto único de troca para um conector real (HTTP/RPA) no futuro
  if (!connector) connector = new MockConnectStoreConnector();
  return connector;
}

/**
 * Envia um produto aprovado ao ERP ConnectStore.
 * Resiliente: erro em um produto não afeta os demais; o resultado,
 * evidências e logs ficam registrados para reprocessamento.
 */
export async function sendProductToErp(
  productId: number,
  actor?: { userId?: number; userName?: string }
): Promise<{ success: boolean; message: string }> {
  const product = db.select().from(products).where(eq(products.id, productId)).get();
  if (!product) return { success: false, message: `Produto #${productId} não encontrado` };

  const supplier = product.supplierId
    ? db.select().from(suppliers).where(eq(suppliers.id, product.supplierId)).get()
    : undefined;
  const productVariations = db.select().from(variations).where(eq(variations.productId, productId)).all();
  const productImages = db
    .select()
    .from(images)
    .where(and(eq(images.productId, productId), eq(images.isDuplicate, false)))
    .all();

  // registro (reutiliza o existente em caso de retry)
  let registration = db
    .select()
    .from(erpRegistrations)
    .where(eq(erpRegistrations.productId, productId))
    .orderBy(desc(erpRegistrations.id))
    .get();
  if (!registration || registration.status === "sucesso") {
    registration = db
      .insert(erpRegistrations)
      .values({ productId, status: "na_fila", attempts: 0, createdAt: nowIso() })
      .returning()
      .get();
  }

  db.update(erpRegistrations)
    .set({ status: "enviando", sentAt: nowIso(), attempts: registration.attempts + 1 })
    .where(eq(erpRegistrations.id, registration.id))
    .run();
  db.update(products).set({ status: "em_cadastro_erp", updatedAt: nowIso() }).where(eq(products.id, productId)).run();

  const payload: ErpProductPayload = {
    name: product.name,
    description: product.description,
    brand: product.brand,
    category: product.category,
    subcategory: product.subcategory,
    supplierName: supplier?.name ?? null,
    reference: product.reference,
    barcode: product.barcode,
    ncm: product.ncm,
    cost: product.cost,
    price: product.price,
    stock: product.stock,
    weight: product.weight,
    dimensions: product.dimensions,
    seo: product.seo
      ? { metaTitle: product.seo.metaTitle, metaDescription: product.seo.metaDescription, slug: product.seo.slug }
      : null,
    variations: productVariations.map((v) => ({
      color: v.color,
      size: v.size,
      stock: v.stock,
      barcode: v.barcode,
      reference: v.reference,
      price: v.price,
    })),
    imagePaths: productImages.map((i) => i.filePath),
  };

  const result = await getErpConnector().registerProduct(payload);

  if (result.success) {
    db.update(erpRegistrations)
      .set({
        status: "sucesso",
        finishedAt: nowIso(),
        result: `Cadastrado com código ${result.erpProductCode}`,
        erpProductCode: result.erpProductCode,
        errorMessage: null,
        evidence: result.evidence,
        logs: result.logs,
      })
      .where(eq(erpRegistrations.id, registration.id))
      .run();
    db.update(products).set({ status: "cadastrado", updatedAt: nowIso() }).where(eq(products.id, productId)).run();

    // prepara estrutura para marketplaces assim que o produto entra no ERP
    generateMarketplaceReadiness(productId);
    db.update(products)
      .set({ status: "pronto_marketplace", updatedAt: nowIso() })
      .where(eq(products.id, productId))
      .run();

    audit({
      userId: actor?.userId,
      userName: actor?.userName ?? "automacao",
      action: "erp.cadastro_sucesso",
      entityType: "produto",
      entityId: productId,
      after: { erpProductCode: result.erpProductCode },
      detail: `Produto cadastrado no ConnectStore (${result.erpProductCode})`,
    });
    incrementBatchCounter(product.batchId, "done");
    return { success: true, message: `Cadastrado no ERP com código ${result.erpProductCode}` };
  }

  db.update(erpRegistrations)
    .set({
      status: "erro",
      finishedAt: nowIso(),
      result: "Falha no cadastro",
      errorMessage: result.errorMessage,
      evidence: result.evidence,
      logs: result.logs,
    })
    .where(eq(erpRegistrations.id, registration.id))
    .run();
  db.update(products)
    .set({
      status: "erro_cadastro",
      updatedAt: nowIso(),
      pendingIssues: [
        ...(product.pendingIssues ?? []),
        {
          severity: "error" as const,
          message: result.errorMessage ?? "Erro desconhecido no ERP",
          step: `erp:${result.failedStep ?? "desconhecido"}`,
          suggestion: "Corrigir o campo apontado e reprocessar",
        },
      ],
    })
    .where(eq(products.id, productId))
    .run();

  audit({
    userId: actor?.userId,
    userName: actor?.userName ?? "automacao",
    action: "erp.cadastro_erro",
    entityType: "produto",
    entityId: productId,
    result: "erro",
    detail: result.errorMessage,
  });
  incrementBatchCounter(product.batchId, "error");
  return { success: false, message: result.errorMessage ?? "Erro no cadastro" };
}

function incrementBatchCounter(batchId: number | null, kind: "done" | "error"): void {
  if (!batchId) return;
  const batch = db.select().from(batches).where(eq(batches.id, batchId)).get();
  if (!batch) return;
  db.update(batches)
    .set(kind === "done" ? { doneCount: batch.doneCount + 1 } : { errorCount: batch.errorCount + 1 })
    .where(eq(batches.id, batchId))
    .run();
}
