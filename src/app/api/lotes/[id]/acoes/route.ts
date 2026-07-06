import { NextRequest, NextResponse } from "next/server";
import { requirePermission, AuthError } from "@/lib/auth";
import { db } from "@/db";
import { batches } from "@/db/schema";
import { eq } from "drizzle-orm";
import { startBatchProcessing, isBatchRunning, appendLog } from "@/core/pipeline";
import { resetBatchDerivedData } from "@/core/ingestion";
import { audit } from "@/core/audit";
import { nowIso } from "@/lib/format";

type Acao = "processar" | "pausar" | "retomar" | "cancelar" | "reprocessar";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await requirePermission("lotes.gerenciar");
    const { id } = await params;
    const batchId = Number(id);
    const { acao } = (await request.json()) as { acao: Acao };

    const batch = db.select().from(batches).where(eq(batches.id, batchId)).get();
    if (!batch) return NextResponse.json({ error: "Lote não encontrado" }, { status: 404 });

    const actor = { userId: session.userId, userName: session.name };

    switch (acao) {
      case "processar": {
        const result = startBatchProcessing(batchId, actor);
        return NextResponse.json(result.started ? { ok: true, message: result.message } : { error: result.message }, {
          status: result.started ? 200 : 409,
        });
      }
      case "pausar": {
        if (!isBatchRunning(batchId) && !["em_processamento", "em_leitura"].includes(batch.status)) {
          return NextResponse.json({ error: "O lote não está em processamento" }, { status: 409 });
        }
        db.update(batches).set({ status: "pausado" }).where(eq(batches.id, batchId)).run();
        audit({ ...actor, action: "lote.pausado", entityType: "lote", entityId: batchId });
        return NextResponse.json({ ok: true, message: "Lote pausado — o item atual finaliza e a fila para" });
      }
      case "retomar":
      case "reprocessar": {
        if (isBatchRunning(batchId)) {
          return NextResponse.json({ error: "Aguarde o processamento atual parar antes de reprocessar" }, { status: 409 });
        }
        resetBatchDerivedData(batchId);
        appendLog(batchId, "pipeline", `Lote ${acao === "retomar" ? "retomado" : "reprocessado"} por ${session.name} — dados derivados recriados`);
        const result = startBatchProcessing(batchId, actor);
        audit({ ...actor, action: `lote.${acao}`, entityType: "lote", entityId: batchId });
        return NextResponse.json(result.started ? { ok: true, message: "Reprocessamento iniciado" } : { error: result.message }, {
          status: result.started ? 200 : 409,
        });
      }
      case "cancelar": {
        db.update(batches).set({ status: "cancelado", finishedAt: nowIso() }).where(eq(batches.id, batchId)).run();
        audit({ ...actor, action: "lote.cancelado", entityType: "lote", entityId: batchId });
        return NextResponse.json({ ok: true, message: "Lote cancelado" });
      }
      default:
        return NextResponse.json({ error: `Ação desconhecida: ${acao}` }, { status: 400 });
    }
  } catch (error) {
    if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status });
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}
