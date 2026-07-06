import Link from "next/link";
import {
  Boxes, Clock, CheckCircle2, AlertTriangle, Gauge, Timer, Hourglass, Zap,
} from "lucide-react";
import { getDashboardStats } from "@/core/reports";
import { Card, StatCard, Badge, EmptyState } from "@/components/ui";
import { BatchStatusBadge } from "@/components/status-badge";
import { BatchStatusChart, CommonErrorsChart, type BatchStatusDatum } from "@/components/charts";
import { formatDateTime, formatDuration } from "@/lib/format";

export const dynamic = "force-dynamic";

export default function DashboardPage() {
  const stats = getDashboardStats();

  const chartData: BatchStatusDatum[] = stats.recentBatches.map((b) => ({
    name: b.code,
    Concluídos: b.doneCount,
    Pendentes: b.pendingCount,
    Erros: b.errorCount,
  }));

  return (
    <div className="space-y-6">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Dashboard</h1>
          <p className="text-sm text-slate-500">Visão geral da automação de cadastro de produtos</p>
        </div>
        <Link
          href="/lotes/novo"
          className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700"
        >
          + Novo lote
        </Link>
      </header>

      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-5">
        <StatCard label="Em fila" value={stats.inQueue} icon={<Boxes size={18} />} sub="aguardando cadastro" />
        <StatCard label="Em processamento" value={stats.processing} icon={<Clock size={18} />} sub="cadastro no ERP em curso" />
        <StatCard label="Aguardando revisão" value={stats.awaitingReview} accent="text-amber-600" icon={<Hourglass size={18} />} sub="requerem ação humana" />
        <StatCard label="Concluídos" value={stats.completed} accent="text-emerald-600" icon={<CheckCircle2 size={18} />} sub="cadastrados no ConnectStore" />
        <StatCard label="Com erro / bloqueados" value={stats.withError} accent="text-red-600" icon={<AlertTriangle size={18} />} sub="exigem correção" />
      </div>

      <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
        <StatCard
          label="Taxa de automação"
          value={`${stats.automationRate}%`}
          accent="text-emerald-600"
          icon={<Zap size={18} />}
          sub="cadastros sem correção manual"
        />
        <StatCard
          label="Tempo médio por produto"
          value={stats.avgTimePerProductMs != null ? formatDuration(stats.avgTimePerProductMs) : "—"}
          icon={<Timer size={18} />}
          sub="vs. 5–10 min no processo manual"
        />
        <StatCard
          label="Economia estimada"
          value={`${Math.floor(stats.estimatedTimeSavedMinutes / 60)}h ${stats.estimatedTimeSavedMinutes % 60}min`}
          accent="text-emerald-600"
          icon={<Gauge size={18} />}
          sub="de trabalho operacional poupado"
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Status por lote">
          {chartData.length > 0 ? (
            <BatchStatusChart data={chartData} />
          ) : (
            <EmptyState message="Nenhum lote processado ainda" />
          )}
        </Card>
        <Card title="Erros mais comuns (ERP)">
          {stats.commonErrors.length > 0 ? (
            <CommonErrorsChart data={stats.commonErrors} />
          ) : (
            <EmptyState message="Nenhum erro registrado — ótimo sinal!" />
          )}
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card title="Últimos lotes" className="lg:col-span-2">
          <div className="divide-y divide-slate-100">
            {stats.recentBatches.map((batch) => (
              <Link
                key={batch.id}
                href={`/lotes/${batch.id}`}
                className="flex items-center justify-between gap-3 py-2.5 hover:bg-slate-50"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-800">{batch.code}</p>
                  <p className="truncate text-xs text-slate-500">
                    {batch.supplierName ?? "—"} · {formatDateTime(batch.createdAt)} · {batch.totalProducts} produto(s)
                  </p>
                </div>
                <BatchStatusBadge status={batch.status} />
              </Link>
            ))}
            {stats.recentBatches.length === 0 && <EmptyState message="Nenhum lote criado" />}
          </div>
        </Card>

        <Card title="Alertas críticos">
          <div className="space-y-2">
            {stats.criticalAlerts.map((alert) => (
              <Link
                key={alert.productId}
                href={`/produtos/${alert.productId}`}
                className="block rounded-lg border border-red-100 bg-red-50 p-2.5 hover:border-red-300"
              >
                <p className="text-xs font-semibold text-slate-800">{alert.name}</p>
                <p className="mt-0.5 line-clamp-2 text-xs text-red-700">{alert.message}</p>
              </Link>
            ))}
            {stats.criticalAlerts.length === 0 && (
              <div className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">
                Nenhum alerta crítico no momento ✓
              </div>
            )}
          </div>
          <div className="mt-3 text-right">
            <Badge className="bg-slate-100 text-slate-600">{stats.totalProducts} produtos no total</Badge>
          </div>
        </Card>
      </div>
    </div>
  );
}
