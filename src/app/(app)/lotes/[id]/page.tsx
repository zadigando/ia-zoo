import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/db";
import { batches, documents, products, suppliers, users } from "@/db/schema";
import { eq } from "drizzle-orm";
import { Card, Th, Td, Badge, EmptyState, ConfidenceBar, StatCard } from "@/components/ui";
import { BatchStatusBadge, ProductStatusBadge } from "@/components/status-badge";
import { formatDateTime, formatDuration, formatBRL } from "@/lib/format";
import { BatchMonitor, BatchActions } from "./monitor";
import { getSession } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";
import { FileText, FileSpreadsheet, Image as ImageIcon } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function BatchDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getSession();
  const batch = db.select().from(batches).where(eq(batches.id, Number(id))).get();
  if (!batch) notFound();

  const supplier = batch.supplierId ? db.select().from(suppliers).where(eq(suppliers.id, batch.supplierId)).get() : null;
  const user = batch.userId ? db.select().from(users).where(eq(users.id, batch.userId)).get() : null;
  const docs = db.select().from(documents).where(eq(documents.batchId, batch.id)).all();
  const batchProducts = db.select().from(products).where(eq(products.batchId, batch.id)).all();

  const canManage = session ? hasPermission(session.role, "lotes.gerenciar") : false;
  const canExport = session ? hasPermission(session.role, "relatorios.exportar") : false;
  const isActive = ["criado", "arquivos_enviados", "em_leitura", "em_processamento"].includes(batch.status);

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-xl font-bold text-slate-900">{batch.code}</h1>
            <BatchStatusBadge status={batch.status} />
          </div>
          <p className="mt-0.5 text-sm text-slate-500">
            {supplier?.name ?? "Fornecedor não informado"} · criado por {user?.name ?? "—"} em {formatDateTime(batch.createdAt)}
          </p>
          {batch.notes && <p className="mt-1 text-sm text-slate-600 italic">“{batch.notes}”</p>}
        </div>
        <BatchActions batchId={batch.id} status={batch.status} canManage={canManage} canExport={canExport} />
      </header>

      {isActive && <BatchMonitor batchId={batch.id} initialStatus={batch.status} />}

      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <StatCard label="Produtos" value={batch.totalProducts} />
        <StatCard label="Concluídos" value={batch.doneCount} accent="text-emerald-600" />
        <StatCard label="Pendentes" value={batch.pendingCount} accent="text-amber-600" />
        <StatCard label="Erros" value={batch.errorCount} accent="text-red-600" sub={batch.totalTimeMs ? `tempo total: ${formatDuration(batch.totalTimeMs)}` : undefined} />
      </div>

      <Card title={`Arquivos recebidos (${docs.length})`}>
        <div className="grid gap-2 sm:grid-cols-2">
          {docs.map((doc) => (
            <div key={doc.id} className="flex items-center gap-2.5 rounded-lg border border-slate-100 px-3 py-2">
              {doc.type === "planilha" ? (
                <FileSpreadsheet size={16} className="text-green-600" />
              ) : doc.type === "imagem" ? (
                <ImageIcon size={16} className="text-sky-600" />
              ) : (
                <FileText size={16} className={doc.type === "pdf" ? "text-red-500" : "text-emerald-600"} />
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-slate-700">{doc.fileName}</p>
                <p className="text-xs text-slate-500">
                  {doc.type.toUpperCase()}
                  {doc.invoiceNumber ? ` · NF ${doc.invoiceNumber}` : ""}
                  {doc.errorMessage ? ` · ${doc.errorMessage}` : ""}
                </p>
              </div>
              <Badge
                className={
                  doc.readStatus === "lido"
                    ? "bg-emerald-100 text-emerald-700"
                    : doc.readStatus === "erro"
                      ? "bg-red-100 text-red-700"
                      : "bg-slate-100 text-slate-600"
                }
              >
                {doc.readStatus === "lido" ? "Lido" : doc.readStatus === "erro" ? "Erro" : "Pendente"}
              </Badge>
            </div>
          ))}
          {docs.length === 0 && <EmptyState message="Nenhum documento no lote" />}
        </div>
      </Card>

      <Card title={`Produtos do lote (${batchProducts.length})`} className="overflow-x-auto p-0">
        <table className="w-full min-w-[800px]">
          <thead className="border-b border-slate-100 bg-slate-50">
            <tr>
              <Th>Produto</Th>
              <Th>Referência</Th>
              <Th>Custo</Th>
              <Th>Preço</Th>
              <Th>Estoque</Th>
              <Th>Confiança</Th>
              <Th>Status</Th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {batchProducts.map((p) => (
              <tr key={p.id} className="hover:bg-slate-50">
                <Td>
                  <Link href={`/produtos/${p.id}`} className="font-medium text-emerald-700 hover:underline">
                    {p.name}
                  </Link>
                  {p.isParent && <Badge className="ml-2 bg-violet-100 text-violet-700">variações</Badge>}
                </Td>
                <Td>{p.reference ?? "—"}</Td>
                <Td>{formatBRL(p.cost)}</Td>
                <Td className="font-medium">{formatBRL(p.price)}</Td>
                <Td>{p.stock}</Td>
                <Td><ConfidenceBar value={p.confidence} /></Td>
                <Td><ProductStatusBadge status={p.status} /></Td>
              </tr>
            ))}
          </tbody>
        </table>
        {batchProducts.length === 0 && (
          <div className="p-6">
            <EmptyState message={isActive ? "Produtos aparecem aqui conforme o processamento avança…" : "Nenhum produto extraído"} />
          </div>
        )}
      </Card>

      <Card title="Logs do processamento">
        <div className="max-h-72 space-y-1 overflow-y-auto font-mono text-xs">
          {(batch.logs ?? []).map((log, i) => (
            <p key={i} className={log.level === "error" ? "text-red-600" : log.level === "warn" ? "text-amber-700" : "text-slate-600"}>
              <span className="text-slate-400">{formatDateTime(log.at)}</span>{" "}
              <span className="font-semibold">[{log.step}]</span> {log.message}
            </p>
          ))}
          {(batch.logs ?? []).length === 0 && <p className="text-slate-400">Sem logs ainda</p>}
        </div>
      </Card>
    </div>
  );
}
