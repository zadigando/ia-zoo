import { db } from "@/db";
import { batches, products, erpRegistrations, fieldCorrections, suppliers, users } from "@/db/schema";
import { eq, desc, sql, gte, and } from "drizzle-orm";
import { MANUAL_MINUTES_PER_PRODUCT } from "@/lib/constants";
import type { ProductStatus } from "@/db/schema";

/**
 * Métricas e relatórios: agregações por lote, período e usuário,
 * taxa de automação e economia estimada de tempo.
 */

export type DashboardStats = {
  statusCounts: Record<string, number>;
  inQueue: number;
  processing: number;
  awaitingReview: number;
  completed: number;
  withError: number;
  automationRate: number; // % de produtos que fluíram sem revisão humana
  avgTimePerProductMs: number | null;
  estimatedTimeSavedMinutes: number;
  totalProducts: number;
  recentBatches: (typeof batches.$inferSelect & { supplierName: string | null })[];
  commonErrors: { reason: string; count: number }[];
  criticalAlerts: { productId: number; name: string; message: string }[];
};

export function getDashboardStats(): DashboardStats {
  const statusRows = db
    .select({ status: products.status, count: sql<number>`count(*)` })
    .from(products)
    .groupBy(products.status)
    .all();
  const statusCounts: Record<string, number> = {};
  for (const row of statusRows) statusCounts[row.status] = row.count;

  const count = (...statuses: ProductStatus[]) => statuses.reduce((sum, s) => sum + (statusCounts[s] ?? 0), 0);

  const totalProducts = Object.values(statusCounts).reduce((a, b) => a + b, 0);
  const completed = count("cadastrado", "pronto_marketplace");
  const corrected = db.select({ c: sql<number>`count(distinct ${fieldCorrections.productId})` }).from(fieldCorrections).get();
  const automationRate =
    completed > 0 ? Math.round(((completed - Math.min(corrected?.c ?? 0, completed)) / Math.max(completed, 1)) * 100) : 0;

  const timing = db
    .select({
      totalMs: sql<number>`coalesce(sum(${batches.totalTimeMs}), 0)`,
      totalProducts: sql<number>`coalesce(sum(${batches.totalProducts}), 0)`,
    })
    .from(batches)
    .where(sql`${batches.totalTimeMs} IS NOT NULL`)
    .get();
  const avgTimePerProductMs =
    timing && timing.totalProducts > 0 ? Math.round(timing.totalMs / timing.totalProducts) : null;

  const estimatedTimeSavedMinutes = Math.round(
    completed * MANUAL_MINUTES_PER_PRODUCT - (avgTimePerProductMs ? (completed * avgTimePerProductMs) / 60000 : 0)
  );

  const recentBatches = db
    .select({
      batch: batches,
      supplierName: suppliers.name,
    })
    .from(batches)
    .leftJoin(suppliers, eq(batches.supplierId, suppliers.id))
    .orderBy(desc(batches.createdAt))
    .limit(6)
    .all()
    .map((r) => ({ ...r.batch, supplierName: r.supplierName }));

  const errorRows = db
    .select({ message: erpRegistrations.errorMessage, count: sql<number>`count(*)` })
    .from(erpRegistrations)
    .where(eq(erpRegistrations.status, "erro"))
    .groupBy(erpRegistrations.errorMessage)
    .orderBy(desc(sql`count(*)`))
    .limit(6)
    .all();
  const commonErrors = errorRows
    .filter((r) => r.message)
    .map((r) => ({ reason: r.message!, count: r.count }));

  const critical = db
    .select({ id: products.id, name: products.name, pendingIssues: products.pendingIssues })
    .from(products)
    .where(sql`${products.status} IN ('bloqueado', 'erro_cadastro', 'duplicado')`)
    .orderBy(desc(products.updatedAt))
    .limit(5)
    .all();
  const criticalAlerts = critical.map((p) => ({
    productId: p.id,
    name: p.name,
    message:
      p.pendingIssues?.find((i) => i.severity === "critical" || i.severity === "error")?.message ??
      "Produto bloqueado",
  }));

  return {
    statusCounts,
    inQueue: count("recebido", "extraido", "enriquecido", "aprovado"),
    processing: count("em_cadastro_erp", "reprocessando"),
    awaitingReview: count("aguardando_revisao", "aguardando_imagens"),
    completed,
    withError: count("erro_cadastro", "bloqueado", "duplicado"),
    automationRate,
    avgTimePerProductMs,
    estimatedTimeSavedMinutes: Math.max(estimatedTimeSavedMinutes, 0),
    totalProducts,
    recentBatches,
    commonErrors,
    criticalAlerts,
  };
}

export type BatchReport = {
  batch: typeof batches.$inferSelect;
  supplierName: string | null;
  userName: string | null;
  received: number;
  processed: number;
  registered: number;
  withError: number;
  pendingReview: number;
  blocked: number;
  duplicated: number;
  correctedFields: number;
  reprocessings: number;
  statusBreakdown: Record<string, number>;
  avgTimePerProductMs: number | null;
  estimatedTimeSavedMinutes: number;
  automationRate: number;
  errorReasons: { reason: string; count: number }[];
};

export function getBatchReport(batchId: number): BatchReport | null {
  const row = db
    .select({ batch: batches, supplierName: suppliers.name, userName: users.name })
    .from(batches)
    .leftJoin(suppliers, eq(batches.supplierId, suppliers.id))
    .leftJoin(users, eq(batches.userId, users.id))
    .where(eq(batches.id, batchId))
    .get();
  if (!row) return null;

  const batchProducts = db.select().from(products).where(eq(products.batchId, batchId)).all();
  const statusBreakdown: Record<string, number> = {};
  for (const p of batchProducts) statusBreakdown[p.status] = (statusBreakdown[p.status] ?? 0) + 1;

  const productIds = batchProducts.map((p) => p.id);
  const corrections = productIds.length
    ? db
        .select({ c: sql<number>`count(*)` })
        .from(fieldCorrections)
        .where(sql`${fieldCorrections.productId} IN ${productIds}`)
        .get()
    : { c: 0 };

  const registrations = productIds.length
    ? db
        .select()
        .from(erpRegistrations)
        .where(sql`${erpRegistrations.productId} IN ${productIds}`)
        .all()
    : [];
  const reprocessings = registrations.filter((r) => r.attempts > 1).length;
  const errorMap = new Map<string, number>();
  for (const r of registrations) {
    if (r.status === "erro" && r.errorMessage) {
      errorMap.set(r.errorMessage, (errorMap.get(r.errorMessage) ?? 0) + 1);
    }
  }

  const registered = (statusBreakdown["cadastrado"] ?? 0) + (statusBreakdown["pronto_marketplace"] ?? 0);
  const withError = statusBreakdown["erro_cadastro"] ?? 0;
  const pendingReview = statusBreakdown["aguardando_revisao"] ?? 0;
  const blocked = statusBreakdown["bloqueado"] ?? 0;
  const duplicated = statusBreakdown["duplicado"] ?? 0;
  const total = batchProducts.length;

  const avgTimePerProductMs =
    row.batch.totalTimeMs && total > 0 ? Math.round(row.batch.totalTimeMs / total) : null;

  return {
    batch: row.batch,
    supplierName: row.supplierName,
    userName: row.userName,
    received: row.batch.totalProducts,
    processed: total,
    registered,
    withError,
    pendingReview,
    blocked,
    duplicated,
    correctedFields: corrections?.c ?? 0,
    reprocessings,
    statusBreakdown,
    avgTimePerProductMs,
    estimatedTimeSavedMinutes: Math.max(
      Math.round(registered * MANUAL_MINUTES_PER_PRODUCT - (row.batch.totalTimeMs ?? 0) / 60000),
      0
    ),
    automationRate: total > 0 ? Math.round((registered / total) * 100) : 0,
    errorReasons: [...errorMap.entries()].map(([reason, count]) => ({ reason, count })),
  };
}

export function getPeriodReport(days: number) {
  const since = new Date(Date.now() - days * 86400000).toISOString();
  const periodBatches = db
    .select({ batch: batches, supplierName: suppliers.name, userName: users.name })
    .from(batches)
    .leftJoin(suppliers, eq(batches.supplierId, suppliers.id))
    .leftJoin(users, eq(batches.userId, users.id))
    .where(gte(batches.createdAt, since))
    .orderBy(desc(batches.createdAt))
    .all();

  const periodProducts = db
    .select({ status: products.status, count: sql<number>`count(*)` })
    .from(products)
    .where(gte(products.createdAt, since))
    .groupBy(products.status)
    .all();

  const byUser = db
    .select({
      userName: users.name,
      batchCount: sql<number>`count(*)`,
      productCount: sql<number>`coalesce(sum(${batches.totalProducts}), 0)`,
    })
    .from(batches)
    .leftJoin(users, eq(batches.userId, users.id))
    .where(gte(batches.createdAt, since))
    .groupBy(users.name)
    .all();

  return { batches: periodBatches, productsByStatus: periodProducts, byUser };
}

/** Exportação CSV genérica */
export function toCsv(rows: Record<string, unknown>[]): string {
  if (rows.length === 0) return "";
  const headers = Object.keys(rows[0]);
  const escape = (v: unknown) => {
    const s = v == null ? "" : String(v);
    return /[",;\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [headers.join(";"), ...rows.map((r) => headers.map((h) => escape(r[h])).join(";"))].join("\n");
}
