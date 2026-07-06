import { NextRequest, NextResponse } from "next/server";
import { requireSession, AuthError } from "@/lib/auth";
import { db } from "@/db";
import { batches, products } from "@/db/schema";
import { eq, sql } from "drizzle-orm";
import { isBatchRunning } from "@/core/pipeline";

/** Polling de status do lote (usado pela tela de acompanhamento) */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requireSession();
    const { id } = await params;
    const batch = db.select().from(batches).where(eq(batches.id, Number(id))).get();
    if (!batch) return NextResponse.json({ error: "Lote não encontrado" }, { status: 404 });

    const statusRows = db
      .select({ status: products.status, count: sql<number>`count(*)` })
      .from(products)
      .where(eq(products.batchId, batch.id))
      .groupBy(products.status)
      .all();
    const productStatusCounts: Record<string, number> = {};
    for (const row of statusRows) productStatusCounts[row.status] = row.count;

    return NextResponse.json({
      batch,
      productStatusCounts,
      running: isBatchRunning(batch.id),
    });
  } catch (error) {
    if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status });
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}
