import fs from "fs";
import path from "path";
import { db } from "@/db";
import { batches, documents, rawProducts, products, variations, images, erpRegistrations } from "@/db/schema";
import { eq, sql, inArray } from "drizzle-orm";
import { nowIso } from "@/lib/format";
import { saveUploadedImage, UPLOADS_DIR } from "@/core/images";
import { audit } from "@/core/audit";

/**
 * Módulo de ingestão: criação de lotes, recebimento de arquivos
 * (XML, PDF, planilha, imagens) e histórico de tudo que foi recebido.
 */

const DOC_EXTENSIONS: Record<string, "xml" | "pdf" | "planilha" | "imagem"> = {
  ".xml": "xml",
  ".pdf": "pdf",
  ".xlsx": "planilha",
  ".xls": "planilha",
  ".csv": "planilha",
  ".jpg": "imagem",
  ".jpeg": "imagem",
  ".png": "imagem",
  ".webp": "imagem",
  ".svg": "imagem",
};

export function classifyFile(fileName: string): "xml" | "pdf" | "planilha" | "imagem" | "outro" {
  return DOC_EXTENSIONS[path.extname(fileName).toLowerCase()] ?? "outro";
}

export function createBatch(input: {
  supplierId?: number | null;
  notes?: string;
  autoProcess: boolean;
  userId?: number;
  userName?: string;
}): typeof batches.$inferSelect {
  const year = new Date().getFullYear();
  const count = db
    .select({ c: sql<number>`count(*)` })
    .from(batches)
    .where(sql`${batches.code} LIKE ${`LOTE-${year}-%`}`)
    .get();
  const code = `LOTE-${year}-${String((count?.c ?? 0) + 1).padStart(4, "0")}`;

  const batch = db
    .insert(batches)
    .values({
      code,
      supplierId: input.supplierId ?? null,
      status: "criado",
      autoProcess: input.autoProcess,
      notes: input.notes,
      userId: input.userId ?? null,
      createdAt: nowIso(),
    })
    .returning()
    .get();

  audit({
    userId: input.userId,
    userName: input.userName,
    action: "lote.criado",
    entityType: "lote",
    entityId: batch.id,
    after: { code },
    detail: `Lote ${code} criado`,
  });
  return batch;
}

export async function addFileToBatch(input: {
  batchId: number;
  fileName: string;
  buffer: Buffer;
}): Promise<{ type: string }> {
  const type = classifyFile(input.fileName);

  if (type === "imagem") {
    await saveUploadedImage({ batchId: input.batchId, fileName: input.fileName, buffer: input.buffer });
    return { type };
  }

  const dir = path.join(UPLOADS_DIR, `lote-${input.batchId}`, "documentos");
  fs.mkdirSync(dir, { recursive: true });
  const safeName = `${Date.now()}-${input.fileName.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
  const filePath = path.join(dir, safeName);
  fs.writeFileSync(filePath, input.buffer);

  db.insert(documents)
    .values({
      batchId: input.batchId,
      type: type === "outro" ? "outro" : type,
      fileName: input.fileName,
      filePath: path.relative(process.cwd(), filePath),
      fileSize: input.buffer.length,
      readStatus: "pendente",
      createdAt: nowIso(),
    })
    .run();
  return { type };
}

export function markFilesUploaded(batchId: number): void {
  db.update(batches).set({ status: "arquivos_enviados" }).where(eq(batches.id, batchId)).run();
}

/**
 * Remove os dados derivados de um lote (produtos, variações, registros ERP,
 * associações de imagens) para permitir reprocessamento do zero.
 * Arquivos enviados são preservados.
 */
export function resetBatchDerivedData(batchId: number): void {
  const batchProducts = db.select({ id: products.id }).from(products).where(eq(products.batchId, batchId)).all();
  const ids = batchProducts.map((p) => p.id);
  if (ids.length > 0) {
    db.delete(erpRegistrations).where(inArray(erpRegistrations.productId, ids)).run();
    db.delete(variations).where(inArray(variations.productId, ids)).run();
    db.update(images).set({ productId: null, variationId: null, isMain: false, sortOrder: 0 }).where(eq(images.batchId, batchId)).run();
    db.delete(products).where(eq(products.batchId, batchId)).run();
  }
  db.delete(rawProducts).where(eq(rawProducts.batchId, batchId)).run();
  db.update(documents).set({ readStatus: "pendente", errorMessage: null }).where(eq(documents.batchId, batchId)).run();
  db.update(batches)
    .set({ status: "arquivos_enviados", doneCount: 0, errorCount: 0, pendingCount: 0, totalProducts: 0, logs: [] })
    .where(eq(batches.id, batchId))
    .run();
}
