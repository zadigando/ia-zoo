import { NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import { requirePermission, AuthError } from "@/lib/auth";
import { createBatch, addFileToBatch, markFilesUploaded } from "@/core/ingestion";
import { startBatchProcessing } from "@/core/pipeline";
import { db } from "@/db";
import { suppliers } from "@/db/schema";
import { sql } from "drizzle-orm";

/**
 * Cria um lote de demonstração usando os arquivos de exemplo em fixtures/:
 * NF-e com variações, item com falha simulada no ERP, item de baixa
 * confiança e uma duplicidade proposital — além de fotos para associação.
 */
export async function POST() {
  try {
    const session = await requirePermission("lotes.criar");
    const fixturesDir = path.join(process.cwd(), "fixtures");

    const supplier = db
      .select()
      .from(suppliers)
      .where(sql`${suppliers.name} LIKE '%Estrela do Sul%'`)
      .get();

    const batch = createBatch({
      supplierId: supplier?.id ?? null,
      notes: "Lote de demonstração — arquivos de exemplo (NF-e + fotos)",
      autoProcess: true,
      userId: session.userId,
      userName: session.name,
    });

    const xml = fs.readFileSync(path.join(fixturesDir, "nfe-demo-novo-lote.xml"));
    await addFileToBatch({ batchId: batch.id, fileName: "nfe-demo-novo-lote.xml", buffer: xml });

    const imagesDir = path.join(fixturesDir, "imagens");
    for (const file of fs.readdirSync(imagesDir)) {
      const buffer = fs.readFileSync(path.join(imagesDir, file));
      await addFileToBatch({ batchId: batch.id, fileName: file, buffer });
    }

    markFilesUploaded(batch.id);
    startBatchProcessing(batch.id, { userId: session.userId, userName: session.name });

    return NextResponse.json({ ok: true, batchId: batch.id, code: batch.code });
  } catch (error) {
    if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status });
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}
