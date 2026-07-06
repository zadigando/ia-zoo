import Link from "next/link";
import { db } from "@/db";
import { batches } from "@/db/schema";
import { desc } from "drizzle-orm";
import { getBatchReport, getPeriodReport } from "@/core/reports";
import { Card, Th, Td, EmptyState, StatCard } from "@/components/ui";
import { BatchStatusBadge } from "@/components/status-badge";
import { PRODUCT_STATUS_LABELS } from "@/lib/constants";
import { formatDateTime, formatDuration } from "@/lib/format";
import { clsx } from "@/lib/clsx";
import { Download } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ dias?: string }>;
}) {
  const { dias } = await searchParams;
  const days = Number(dias) || 30;
  const period = getPeriodReport(days);

  const allBatches = db.select({ id: batches.id }).from(batches).orderBy(desc(batches.createdAt)).limit(10).all();
  const reports = allBatches.map((b) => getBatchReport(b.id)).filter((r) => r != null);

  const totals = reports.reduce(
    (acc, r) => ({
      received: acc.received + r.received,
      registered: acc.registered + r.registered,
      errors: acc.errors + r.withError,
      pending: acc.pending + r.pendingReview + r.blocked + r.duplicated,
      corrected: acc.corrected + r.correctedFields,
      reproc: acc.reproc + r.reprocessings,
      saved: acc.saved + r.estimatedTimeSavedMinutes,
    }),
    { received: 0, registered: 0, errors: 0, pending: 0, corrected: 0, reproc: 0, saved: 0 }
  );
  const automationRate = totals.received > 0 ? Math.round((totals.registered / totals.received) * 100) : 0;
  const errorRate = totals.received > 0 ? Math.round((totals.errors / totals.received) * 100) : 0;

  return (
    <div className="space-y-4">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Relatórios</h1>
          <p className="text-sm text-slate-500">Métricas por lote, período e usuário</p>
        </div>
        <div className="flex gap-1.5">
          {[7, 30, 90].map((d) => (
            <Link
              key={d}
              href={`/relatorios?dias=${d}`}
              className={clsx(
                "rounded-full border px-3 py-1 text-xs font-medium",
                days === d ? "border-emerald-600 bg-emerald-600 text-white" : "border-slate-200 bg-white text-slate-600"
              )}
            >
              {d} dias
            </Link>
          ))}
        </div>
      </header>

      <div className="grid grid-cols-2 gap-4 md:grid-cols-4 xl:grid-cols-7">
        <StatCard label="Recebidos" value={totals.received} />
        <StatCard label="Cadastrados" value={totals.registered} accent="text-emerald-600" />
        <StatCard label="Com erro" value={totals.errors} accent="text-red-600" />
        <StatCard label="Pendentes" value={totals.pending} accent="text-amber-600" />
        <StatCard label="Taxa de automação" value={`${automationRate}%`} accent="text-emerald-600" />
        <StatCard label="Taxa de erro" value={`${errorRate}%`} />
        <StatCard label="Tempo poupado" value={`${Math.floor(totals.saved / 60)}h${totals.saved % 60}m`} accent="text-emerald-600" />
      </div>

      <Card title="Relatório por lote" className="overflow-x-auto p-0">
        <table className="w-full min-w-[1000px]">
          <thead className="border-b border-slate-100 bg-slate-50">
            <tr>
              <Th>Lote</Th>
              <Th>Recebidos</Th>
              <Th>Cadastrados</Th>
              <Th>Erros</Th>
              <Th>Revisão</Th>
              <Th>Campos corrigidos</Th>
              <Th>Reprocessos</Th>
              <Th>Tempo/produto</Th>
              <Th>Automação</Th>
              <Th>Status</Th>
              <Th></Th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {reports.map((r) => (
              <tr key={r.batch.id} className="hover:bg-slate-50">
                <Td>
                  <Link href={`/lotes/${r.batch.id}`} className="font-semibold text-emerald-700 hover:underline">
                    {r.batch.code}
                  </Link>
                  <p className="text-[11px] text-slate-400">{r.supplierName ?? "—"} · {r.userName ?? "—"}</p>
                </Td>
                <Td>{r.received}</Td>
                <Td className="font-medium text-emerald-700">{r.registered}</Td>
                <Td className={r.withError > 0 ? "font-medium text-red-600" : ""}>{r.withError}</Td>
                <Td>{r.pendingReview + r.blocked + r.duplicated}</Td>
                <Td>{r.correctedFields}</Td>
                <Td>{r.reprocessings}</Td>
                <Td>{formatDuration(r.avgTimePerProductMs)}</Td>
                <Td className="font-medium">{r.automationRate}%</Td>
                <Td><BatchStatusBadge status={r.batch.status} /></Td>
                <Td>
                  <a
                    href={`/api/lotes/${r.batch.id}/relatorio?format=csv`}
                    className="flex items-center gap-1 text-xs text-slate-500 hover:text-emerald-700"
                    title="Exportar CSV"
                  >
                    <Download size={13} /> CSV
                  </a>
                </Td>
              </tr>
            ))}
          </tbody>
        </table>
        {reports.length === 0 && <div className="p-6"><EmptyState message="Nenhum lote processado" /></div>}
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title={`Produtos por status (últimos ${days} dias)`}>
          <div className="space-y-1.5">
            {period.productsByStatus.map((row) => (
              <div key={row.status} className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-1.5 text-sm">
                <span className="text-slate-600">{PRODUCT_STATUS_LABELS[row.status] ?? row.status}</span>
                <span className="font-semibold text-slate-800 tabular-nums">{row.count}</span>
              </div>
            ))}
            {period.productsByStatus.length === 0 && <EmptyState message="Sem produtos no período" />}
          </div>
        </Card>
        <Card title={`Produtividade por usuário (últimos ${days} dias)`}>
          <div className="space-y-1.5">
            {period.byUser.map((row) => (
              <div key={row.userName ?? "sistema"} className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-1.5 text-sm">
                <span className="text-slate-600">{row.userName ?? "Sistema"}</span>
                <span className="text-xs text-slate-500">
                  {row.batchCount} lote(s) · <strong className="text-slate-800">{row.productCount}</strong> produto(s)
                </span>
              </div>
            ))}
            {period.byUser.length === 0 && <EmptyState message="Sem lotes no período" />}
          </div>
        </Card>
      </div>

      <Card title="Motivos de erro mais comuns">
        <div className="space-y-1.5">
          {reports
            .flatMap((r) => r.errorReasons)
            .reduce((acc, cur) => {
              const found = acc.find((a) => a.reason === cur.reason);
              if (found) found.count += cur.count;
              else acc.push({ ...cur });
              return acc;
            }, [] as { reason: string; count: number }[])
            .sort((a, b) => b.count - a.count)
            .map((e) => (
              <div key={e.reason} className="flex items-center justify-between rounded-lg bg-red-50 px-3 py-1.5 text-sm">
                <span className="text-red-800">{e.reason}</span>
                <span className="font-semibold text-red-700 tabular-nums">{e.count}×</span>
              </div>
            ))}
          {reports.every((r) => r.errorReasons.length === 0) && <EmptyState message="Nenhum erro de ERP registrado" />}
        </div>
      </Card>

      <p className="text-xs text-slate-400">
        Histórico de lotes: {formatDateTime(reports.at(-1)?.batch.createdAt)} até {formatDateTime(reports[0]?.batch.createdAt)}
      </p>
    </div>
  );
}
