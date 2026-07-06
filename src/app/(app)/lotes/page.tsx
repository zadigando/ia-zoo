import Link from "next/link";
import { db } from "@/db";
import { batches, suppliers, users } from "@/db/schema";
import { eq, desc } from "drizzle-orm";
import { Card, Th, Td, EmptyState } from "@/components/ui";
import { BatchStatusBadge } from "@/components/status-badge";
import { BATCH_STATUS_LABELS } from "@/lib/constants";
import { formatDateTime, formatDuration } from "@/lib/format";
import { clsx } from "@/lib/clsx";

export const dynamic = "force-dynamic";

export default async function BatchesPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const { status } = await searchParams;
  const rows = db
    .select({ batch: batches, supplierName: suppliers.name, userName: users.name })
    .from(batches)
    .leftJoin(suppliers, eq(batches.supplierId, suppliers.id))
    .leftJoin(users, eq(batches.userId, users.id))
    .orderBy(desc(batches.createdAt))
    .all()
    .filter((r) => !status || r.batch.status === status);

  const filters = ["", "em_processamento", "aguardando_revisao", "concluido", "concluido_com_erros", "pausado", "cancelado"];

  return (
    <div className="space-y-4">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Fila de lotes</h1>
          <p className="text-sm text-slate-500">Acompanhe o processamento de cada lote de cadastro</p>
        </div>
        <Link href="/lotes/novo" className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700">
          + Novo lote
        </Link>
      </header>

      <div className="flex flex-wrap gap-1.5">
        {filters.map((f) => (
          <Link
            key={f || "todos"}
            href={f ? `/lotes?status=${f}` : "/lotes"}
            className={clsx(
              "rounded-full border px-3 py-1 text-xs font-medium",
              (status ?? "") === f
                ? "border-emerald-600 bg-emerald-600 text-white"
                : "border-slate-200 bg-white text-slate-600 hover:border-slate-400"
            )}
          >
            {f ? BATCH_STATUS_LABELS[f as keyof typeof BATCH_STATUS_LABELS] : "Todos"}
          </Link>
        ))}
      </div>

      <Card className="overflow-x-auto p-0" >
        <table className="w-full min-w-[900px]">
          <thead className="border-b border-slate-100 bg-slate-50">
            <tr>
              <Th>Lote</Th>
              <Th>Fornecedor</Th>
              <Th>Enviado em</Th>
              <Th>Produtos</Th>
              <Th>Progresso</Th>
              <Th>Responsável</Th>
              <Th>Tempo</Th>
              <Th>Erros</Th>
              <Th>Status</Th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map(({ batch, supplierName, userName }) => {
              const progress = batch.totalProducts > 0 ? Math.round((batch.doneCount / batch.totalProducts) * 100) : 0;
              return (
                <tr key={batch.id} className="hover:bg-slate-50">
                  <Td>
                    <Link href={`/lotes/${batch.id}`} className="font-semibold text-emerald-700 hover:underline">
                      {batch.code}
                    </Link>
                  </Td>
                  <Td>{supplierName ?? "—"}</Td>
                  <Td className="whitespace-nowrap">{formatDateTime(batch.createdAt)}</Td>
                  <Td>{batch.totalProducts}</Td>
                  <Td>
                    <div className="flex items-center gap-2">
                      <div className="h-1.5 w-20 overflow-hidden rounded-full bg-slate-200">
                        <div className="h-full rounded-full bg-emerald-500" style={{ width: `${progress}%` }} />
                      </div>
                      <span className="text-xs text-slate-500 tabular-nums">{progress}%</span>
                    </div>
                  </Td>
                  <Td>{userName ?? "—"}</Td>
                  <Td>{formatDuration(batch.totalTimeMs)}</Td>
                  <Td className={batch.errorCount > 0 ? "font-semibold text-red-600" : ""}>{batch.errorCount}</Td>
                  <Td><BatchStatusBadge status={batch.status} /></Td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {rows.length === 0 && <div className="p-6"><EmptyState message="Nenhum lote encontrado para este filtro" /></div>}
      </Card>
    </div>
  );
}
