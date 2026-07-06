import { NextRequest, NextResponse } from "next/server";
import { requirePermission, AuthError } from "@/lib/auth";
import { getBatchReport, toCsv } from "@/core/reports";
import { db } from "@/db";
import { products } from "@/db/schema";
import { eq } from "drizzle-orm";
import { PRODUCT_STATUS_LABELS } from "@/lib/constants";
import { audit } from "@/core/audit";

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await requirePermission("relatorios.exportar");
    const { id } = await params;
    const batchId = Number(id);
    const report = getBatchReport(batchId);
    if (!report) return NextResponse.json({ error: "Lote não encontrado" }, { status: 404 });

    const format = request.nextUrl.searchParams.get("format") ?? "json";
    if (format === "csv") {
      const rows = db.select().from(products).where(eq(products.batchId, batchId)).all();
      const csv = toCsv(
        rows.map((p) => ({
          id: p.id,
          nome: p.name,
          referencia: p.reference,
          codigo_barras: p.barcode,
          categoria: p.category,
          subcategoria: p.subcategory,
          marca: p.brand,
          cor: p.color,
          tamanho: p.size,
          custo: p.cost,
          preco: p.price,
          estoque: p.stock,
          confianca: p.confidence,
          status: PRODUCT_STATUS_LABELS[p.status] ?? p.status,
        }))
      );
      audit({ userId: session.userId, userName: session.name, action: "relatorio.exportado", entityType: "lote", entityId: batchId });
      return new NextResponse("﻿" + csv, {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="relatorio-${report.batch.code}.csv"`,
        },
      });
    }
    return NextResponse.json(report);
  } catch (error) {
    if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status });
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}
