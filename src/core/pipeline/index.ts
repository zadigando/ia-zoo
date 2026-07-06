import fs from "fs";
import path from "path";
import { db } from "@/db";
import { batches, documents, rawProducts, products, variations as variationsTable } from "@/db/schema";
import { eq, and, sql } from "drizzle-orm";
import { nowIso } from "@/lib/format";
import { audit } from "@/core/audit";
import { parseNfeXml } from "@/core/extraction/nfe-parser";
import { parseSpreadsheet } from "@/core/extraction/spreadsheet-parser";
import { parsePdfInvoice } from "@/core/extraction/pdf-parser";
import type { ExtractedDocument, ExtractedProduct } from "@/core/extraction/types";
import { getAiProvider } from "@/core/enrichment";
import { getEnrichmentContext } from "@/core/knowledge";
import { computePrice, type PricingRule } from "@/core/pricing";
import { priceRules } from "@/db/schema";
import { generateContent } from "@/core/content";
import { groupVariations, type VariationCandidate } from "@/core/variations";
import { validateProduct } from "@/core/validation";
import { associateImagesToProducts } from "@/core/images";
import { sendProductToErp } from "@/core/erp";
import { normalize } from "@/core/text";
import type { BatchLog, ProductStatus } from "@/db/schema";
import type { EnrichmentResult } from "@/core/enrichment/types";

/**
 * Orquestrador do pipeline de cadastro.
 * Processa um lote de forma assíncrona e resiliente: erro em um produto
 * não trava os demais; pausar/cancelar é respeitado entre produtos;
 * todo o progresso fica persistido para acompanhamento por polling.
 */

const globalState = globalThis as unknown as { __zooPipelineRunning?: Set<number> };
const running = (globalState.__zooPipelineRunning ??= new Set<number>());

export function isBatchRunning(batchId: number): boolean {
  return running.has(batchId);
}

export function startBatchProcessing(
  batchId: number,
  actor?: { userId?: number; userName?: string }
): { started: boolean; message: string } {
  if (running.has(batchId)) {
    return { started: false, message: "Este lote já está em processamento" };
  }
  const batch = db.select().from(batches).where(eq(batches.id, batchId)).get();
  if (!batch) return { started: false, message: "Lote não encontrado" };
  if (["concluido", "cancelado"].includes(batch.status)) {
    return { started: false, message: `Lote com status "${batch.status}" não pode ser processado` };
  }

  running.add(batchId);
  // dispara em background; o front acompanha por polling
  void processBatch(batchId, actor)
    .catch((error) => {
      appendLog(batchId, "pipeline", `Erro fatal no pipeline: ${(error as Error).message}`, "error");
      db.update(batches).set({ status: "concluido_com_erros", finishedAt: nowIso() }).where(eq(batches.id, batchId)).run();
    })
    .finally(() => running.delete(batchId));

  return { started: true, message: "Processamento iniciado" };
}

async function processBatch(batchId: number, actor?: { userId?: number; userName?: string }): Promise<void> {
  const startedAt = Date.now();
  const batch = db.select().from(batches).where(eq(batches.id, batchId)).get();
  if (!batch) return;

  db.update(batches)
    .set({ status: "em_leitura", startedAt: nowIso(), errorCount: 0, doneCount: 0, pendingCount: 0 })
    .where(eq(batches.id, batchId))
    .run();
  appendLog(batchId, "leitura", "Iniciando leitura dos documentos do lote");

  // ── 1. Extração dos documentos ─────────────────────────────
  const docs = db
    .select()
    .from(documents)
    .where(and(eq(documents.batchId, batchId), sql`${documents.type} IN ('xml', 'planilha', 'pdf')`))
    .all();

  const xmlProducts: ExtractedProduct[] = [];
  const sheetProducts: ExtractedProduct[] = [];
  const pdfProducts: ExtractedProduct[] = [];
  const docIdByProduct = new Map<ExtractedProduct, number>();

  for (const doc of docs) {
    try {
      const filePath = path.isAbsolute(doc.filePath) ? doc.filePath : path.join(process.cwd(), doc.filePath);
      const buffer = fs.readFileSync(filePath);
      let extracted: ExtractedDocument;
      if (doc.type === "xml") extracted = parseNfeXml(buffer.toString("utf-8"));
      else if (doc.type === "planilha") extracted = parseSpreadsheet(buffer);
      else extracted = await parsePdfInvoice(buffer);

      db.update(documents)
        .set({
          readStatus: "lido",
          supplierName: extracted.supplierName ?? doc.supplierName,
          supplierCnpj: extracted.supplierCnpj ?? doc.supplierCnpj,
          invoiceNumber: extracted.invoiceNumber ?? doc.invoiceNumber,
          invoiceDate: extracted.invoiceDate ?? doc.invoiceDate,
          extractedData: {
            totalValue: extracted.totalValue,
            productCount: extracted.products.length,
            warnings: extracted.warnings,
          },
        })
        .where(eq(documents.id, doc.id))
        .run();

      const target = doc.type === "xml" ? xmlProducts : doc.type === "planilha" ? sheetProducts : pdfProducts;
      for (const product of extracted.products) {
        target.push(product);
        docIdByProduct.set(product, doc.id);
      }
      appendLog(batchId, "leitura", `${doc.fileName}: ${extracted.products.length} produto(s) extraído(s)`);
      for (const warning of extracted.warnings) appendLog(batchId, "leitura", warning, "warn");
    } catch (error) {
      db.update(documents)
        .set({ readStatus: "erro", errorMessage: (error as Error).message })
        .where(eq(documents.id, doc.id))
        .run();
      appendLog(batchId, "leitura", `Falha ao ler ${doc.fileName}: ${(error as Error).message}`, "error");
    }
  }

  // ── 2. Consolidação: XML é a fonte prioritária ─────────────
  let primary: ExtractedProduct[];
  if (xmlProducts.length > 0) {
    primary = xmlProducts;
    // planilha complementa os itens do XML pela referência (cor, tamanho, marca, peso...)
    let merged = 0;
    for (const item of xmlProducts) {
      if (!item.reference) continue;
      const complement = sheetProducts.find(
        (s) => s.reference && normalize(s.reference) === normalize(item.reference!)
      );
      if (complement?.extra) {
        item.extra = { ...complement.extra, ...item.extra };
        merged++;
      }
    }
    if (merged > 0) appendLog(batchId, "leitura", `${merged} item(ns) complementado(s) com dados da planilha`);
    // itens da planilha sem correspondência no XML entram como produtos próprios
    const unmatched = sheetProducts.filter(
      (s) => !s.reference || !xmlProducts.some((x) => x.reference && normalize(x.reference) === normalize(s.reference!))
    );
    primary = [...primary, ...unmatched];
  } else if (sheetProducts.length > 0) {
    primary = sheetProducts;
    appendLog(batchId, "leitura", "Sem XML no lote — planilha usada como fonte principal", "warn");
  } else {
    primary = pdfProducts;
    if (pdfProducts.length > 0) {
      appendLog(batchId, "leitura", "Sem XML/planilha — dados extraídos do PDF por heurística", "warn");
    }
  }

  if (primary.length === 0) {
    appendLog(batchId, "leitura", "Nenhum produto extraído dos documentos do lote", "error");
    db.update(batches)
      .set({ status: "concluido_com_erros", finishedAt: nowIso(), totalTimeMs: Date.now() - startedAt })
      .where(eq(batches.id, batchId))
      .run();
    return;
  }

  // ── 3. Registrar produtos brutos ───────────────────────────
  const rawIds: number[] = [];
  for (const item of primary) {
    const sourceType = xmlProducts.includes(item) ? "xml" : sheetProducts.includes(item) ? "planilha" : "pdf";
    const row = db
      .insert(rawProducts)
      .values({
        batchId,
        documentId: docIdByProduct.get(item) ?? null,
        originalDescription: item.originalDescription,
        code: item.code,
        reference: item.reference,
        barcode: item.barcode,
        ncm: item.ncm,
        cfop: item.cfop,
        unit: item.unit,
        quantity: item.quantity,
        unitCost: item.unitCost,
        totalCost: item.totalCost,
        fiscalData: { extra: item.extra },
        sourceType,
        createdAt: nowIso(),
      })
      .returning({ id: rawProducts.id })
      .get();
    rawIds.push(row.id);
  }

  db.update(batches)
    .set({ status: "em_processamento", totalProducts: primary.length })
    .where(eq(batches.id, batchId))
    .run();
  appendLog(batchId, "processamento", `${primary.length} produto(s) na fila de enriquecimento`);

  // ── 4. Enriquecimento item a item ──────────────────────────
  const provider = getAiProvider();
  const enrichedItems: {
    raw: ExtractedProduct;
    rawId: number;
    enrichment: EnrichmentResult;
  }[] = [];

  for (let i = 0; i < primary.length; i++) {
    if (!(await checkControl(batchId))) return;
    const item = primary[i];
    try {
      const context = getEnrichmentContext({
        supplierId: batch.supplierId,
        description: item.originalDescription,
        reference: item.reference,
      });
      const enrichment = await provider.enrichProduct({
        description: item.originalDescription,
        reference: item.reference,
        barcode: item.barcode,
        ncm: item.ncm,
        unitCost: item.unitCost,
        extra: item.extra,
        context,
      });
      enrichedItems.push({ raw: item, rawId: rawIds[i], enrichment });
    } catch (error) {
      appendLog(
        batchId,
        "enriquecimento",
        `Falha ao enriquecer "${item.originalDescription}": ${(error as Error).message}`,
        "error"
      );
      incrementCounter(batchId, "errorCount");
    }
  }

  // ── 5. Agrupamento de variações ────────────────────────────
  const candidates: VariationCandidate[] = enrichedItems.map((e, index) => ({
    index,
    reference: e.raw.reference,
    barcode: e.raw.barcode,
    description: e.raw.originalDescription,
    color: e.enrichment.fields.color,
    size: e.enrichment.fields.size,
    quantity: e.raw.quantity,
    unitCost: e.raw.unitCost,
  }));
  const groups = groupVariations(candidates);
  const variationGroups = groups.filter((g) => g.isVariationGroup).length;
  if (variationGroups > 0) {
    appendLog(batchId, "variacoes", `${variationGroups} grupo(s) de variações detectado(s) (pai + filhos)`);
  }

  // ── 6. Criação dos produtos finais ─────────────────────────
  const activeRules: PricingRule[] = db
    .select()
    .from(priceRules)
    .where(eq(priceRules.active, true))
    .all()
    .map((r) => ({ ...r, condition: r.condition ?? null }));

  const approvedForErp: number[] = [];

  for (const group of groups) {
    if (!(await checkControl(batchId))) return;
    const parent = enrichedItems[group.parentIndex];
    try {
      const { fields, fieldConfidence, notes } = parent.enrichment;

      const breakdown = computePrice(activeRules, {
        cost: parent.raw.unitCost,
        supplierId: batch.supplierId,
        category: fields.category,
        subcategory: fields.subcategory,
        brand: fields.brand,
        collection: fields.collection,
        reference: parent.raw.reference,
      });

      const content = generateContent(fields, { reference: parent.raw.reference, ncm: parent.raw.ncm });

      // dados existentes para conferência de duplicidade
      const existing = db
        .select({ id: products.id, name: products.name, reference: products.reference, barcode: products.barcode })
        .from(products)
        .where(sql`${products.batchId} != ${batchId} OR ${products.batchId} IS NULL`)
        .all();

      const hasIncompleteVariations =
        group.isVariationGroup && group.items.some((i) => !enrichedItems[i.index].raw.barcode);

      const validation = validateProduct({
        name: fields.name,
        category: fields.category,
        reference: parent.raw.reference,
        barcode: parent.raw.barcode,
        ncm: parent.raw.ncm,
        cost: parent.raw.unitCost,
        priceBreakdown: breakdown,
        fieldConfidence,
        hasImages: false, // imagens são associadas depois; revalidada na associação
        hasIncompleteVariations,
        existingProducts: existing,
      });

      const status: ProductStatus =
        validation.route === "duplicado"
          ? "duplicado"
          : validation.route === "bloqueado"
            ? "bloqueado"
            : validation.route === "revisao"
              ? "aguardando_revisao"
              : "aprovado";

      const created = db
        .insert(products)
        .values({
          rawProductId: parent.rawId,
          batchId,
          supplierId: batch.supplierId,
          name: fields.name,
          shortTitle: content.shortTitle,
          title: content.title,
          description: content.description,
          techDescription: content.techDescription,
          benefits: content.benefits,
          features: content.features,
          brand: fields.brand,
          model: fields.model,
          category: fields.category,
          subcategory: fields.subcategory,
          gender: fields.gender,
          ageGroup: fields.ageGroup,
          collection: fields.collection,
          season: fields.season,
          color: group.isVariationGroup && group.axes.includes("cor") ? null : fields.color,
          size: group.isVariationGroup && group.axes.includes("tamanho") ? null : fields.size,
          material: fields.material,
          targetAudience: fields.targetAudience,
          attributes: fields.attributes,
          reference: parent.raw.reference,
          barcode: parent.raw.barcode,
          ncm: parent.raw.ncm,
          cost: parent.raw.unitCost,
          price: breakdown.finalPrice,
          priceBreakdown: breakdown,
          stock: group.totalStock,
          weight: parent.raw.extra?.weight ? parseFloat(parent.raw.extra.weight.replace(",", ".")) : null,
          seo: content.seo,
          status,
          confidence: validation.confidence,
          fieldConfidence,
          aiSuggestions: {
            fields: fields as unknown as Record<string, unknown>,
            notes,
            provider: parent.enrichment.provider,
          },
          pendingIssues: validation.issues,
          isParent: group.isVariationGroup,
          duplicateOfId: validation.duplicateOfId ?? null,
          similarProductIds: [],
          createdAt: nowIso(),
          updatedAt: nowIso(),
        })
        .returning({ id: products.id })
        .get();

      // variações (filhos)
      if (group.isVariationGroup) {
        for (const item of group.items) {
          const child = enrichedItems[item.index];
          db.insert(variationsTable)
            .values({
              productId: created.id,
              color: child.enrichment.fields.color ?? null,
              size: child.enrichment.fields.size ?? null,
              stock: Math.round(child.raw.quantity),
              barcode: child.raw.barcode ?? null,
              reference: child.raw.reference ?? null,
              price: child.raw.unitCost !== parent.raw.unitCost ? computePrice(activeRules, {
                cost: child.raw.unitCost,
                supplierId: batch.supplierId,
                category: fields.category,
                subcategory: fields.subcategory,
                brand: fields.brand,
                collection: fields.collection,
                reference: child.raw.reference,
              }).finalPrice : null,
              status: child.raw.barcode ? "ativa" : "incompleta",
              createdAt: nowIso(),
            })
            .run();
        }
      }

      if (status === "aguardando_revisao" || status === "bloqueado" || status === "duplicado") {
        incrementCounter(batchId, "pendingCount");
      } else if (status === "aprovado") {
        approvedForErp.push(created.id);
      }
      appendLog(
        batchId,
        "processamento",
        `"${fields.name}" → ${status} (confiança ${validation.confidence}%)${group.isVariationGroup ? ` com ${group.items.length} variações` : ""}`
      );
    } catch (error) {
      incrementCounter(batchId, "errorCount");
      appendLog(
        batchId,
        "processamento",
        `Erro ao processar "${parent.raw.originalDescription}": ${(error as Error).message}`,
        "error"
      );
    }
  }

  // ── 7. Associação de imagens ───────────────────────────────
  const imageResult = associateImagesToProducts(batchId);
  if (imageResult.associated > 0 || imageResult.unmatched > 0) {
    appendLog(
      batchId,
      "imagens",
      `${imageResult.associated} imagem(ns) associada(s) automaticamente; ${imageResult.unmatched} sem correspondência`
    );
  }

  // ── 8. Envio automático ao ERP (alta confiança) ────────────
  if (batch.autoProcess && approvedForErp.length > 0) {
    appendLog(batchId, "erp", `${approvedForErp.length} produto(s) de alta confiança na fila do ConnectStore`);
    for (const productId of approvedForErp) {
      if (!(await checkControl(batchId))) return;
      const result = await sendProductToErp(productId, actor);
      if (!result.success) {
        appendLog(batchId, "erp", `Produto #${productId}: ${result.message}`, "error");
      }
    }
  } else if (!batch.autoProcess && approvedForErp.length > 0) {
    appendLog(batchId, "erp", `${approvedForErp.length} produto(s) aprovados aguardando envio manual (lote configurado sem automação)`);
  }

  // ── 9. Encerramento ────────────────────────────────────────
  finalizeBatch(batchId, startedAt);
  audit({
    userId: actor?.userId,
    userName: actor?.userName ?? "automacao",
    action: "lote.processado",
    entityType: "lote",
    entityId: batchId,
    detail: `Lote processado em ${Math.round((Date.now() - startedAt) / 1000)}s`,
  });
}

function finalizeBatch(batchId: number, startedAt: number): void {
  const batch = db.select().from(batches).where(eq(batches.id, batchId)).get();
  if (!batch || batch.status === "cancelado" || batch.status === "pausado") return;

  let status: typeof batch.status;
  if (batch.errorCount > 0 && batch.doneCount === 0 && batch.pendingCount === 0) status = "concluido_com_erros";
  else if (batch.errorCount > 0) status = "concluido_com_erros";
  else if (batch.pendingCount > 0 && batch.doneCount > 0) status = "parcialmente_concluido";
  else if (batch.pendingCount > 0) status = "aguardando_revisao";
  else status = "concluido";

  db.update(batches)
    .set({ status, finishedAt: nowIso(), totalTimeMs: Date.now() - startedAt })
    .where(eq(batches.id, batchId))
    .run();
  appendLog(batchId, "pipeline", `Lote finalizado com status "${status}"`);
}

/** Respeita pausa/cancelamento feitos pelo operador entre produtos */
async function checkControl(batchId: number): Promise<boolean> {
  const batch = db.select({ status: batches.status }).from(batches).where(eq(batches.id, batchId)).get();
  if (!batch) return false;
  if (batch.status === "pausado") {
    appendLog(batchId, "pipeline", "Processamento pausado pelo operador", "warn");
    return false;
  }
  if (batch.status === "cancelado") {
    appendLog(batchId, "pipeline", "Processamento cancelado pelo operador", "warn");
    return false;
  }
  return true;
}

export function appendLog(batchId: number, step: string, message: string, level: BatchLog["level"] = "info"): void {
  const batch = db.select({ logs: batches.logs }).from(batches).where(eq(batches.id, batchId)).get();
  const logs = [...(batch?.logs ?? []), { at: nowIso(), step, message, level }];
  db.update(batches).set({ logs }).where(eq(batches.id, batchId)).run();
}

function incrementCounter(batchId: number, field: "errorCount" | "pendingCount" | "doneCount"): void {
  db.update(batches)
    .set({ [field]: sql`${batches[field]} + 1` })
    .where(eq(batches.id, batchId))
    .run();
}
