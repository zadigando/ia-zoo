import { NextRequest, NextResponse } from "next/server";
import { requirePermission, AuthError } from "@/lib/auth";
import { createBatch, addFileToBatch, markFilesUploaded } from "@/core/ingestion";
import { startBatchProcessing } from "@/core/pipeline";

export async function POST(request: NextRequest) {
  try {
    const session = await requirePermission("lotes.criar");
    const form = await request.formData();

    const supplierId = form.get("supplierId") ? Number(form.get("supplierId")) : null;
    const notes = String(form.get("notes") ?? "") || undefined;
    const autoProcess = form.get("autoProcess") !== "false";
    const startNow = form.get("startNow") !== "false";
    const files = form.getAll("files") as File[];

    if (files.length === 0) {
      return NextResponse.json({ error: "Envie ao menos um arquivo (XML, PDF, planilha ou imagens)" }, { status: 400 });
    }

    const batch = createBatch({
      supplierId,
      notes,
      autoProcess,
      userId: session.userId,
      userName: session.name,
    });

    const summary = { xml: 0, pdf: 0, planilha: 0, imagem: 0, outro: 0 };
    for (const file of files) {
      const buffer = Buffer.from(await file.arrayBuffer());
      const { type } = await addFileToBatch({ batchId: batch.id, fileName: file.name, buffer });
      summary[type as keyof typeof summary]++;
    }
    markFilesUploaded(batch.id);

    if (startNow) startBatchProcessing(batch.id, { userId: session.userId, userName: session.name });

    return NextResponse.json({ ok: true, batchId: batch.id, code: batch.code, files: summary });
  } catch (error) {
    if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status });
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}
