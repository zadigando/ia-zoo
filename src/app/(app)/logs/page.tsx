import { db } from "@/db";
import { auditLogs } from "@/db/schema";
import { desc } from "drizzle-orm";
import Link from "next/link";
import { Card, Th, Td, Badge, EmptyState } from "@/components/ui";
import { formatDateTime } from "@/lib/format";
import { clsx } from "@/lib/clsx";

export const dynamic = "force-dynamic";

export default async function LogsPage({
  searchParams,
}: {
  searchParams: Promise<{ acao?: string; usuario?: string }>;
}) {
  const { acao, usuario } = await searchParams;
  let logs = db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(300).all();

  const actionPrefixes = [...new Set(logs.map((l) => l.action.split(".")[0]))];
  const userNames = [...new Set(logs.map((l) => l.userName))];

  if (acao) logs = logs.filter((l) => l.action.startsWith(acao));
  if (usuario) logs = logs.filter((l) => l.userName === usuario);

  return (
    <div className="space-y-4">
      <header>
        <h1 className="text-xl font-bold text-slate-900">Logs e auditoria</h1>
        <p className="text-sm text-slate-500">
          Todas as ações relevantes: uploads, extrações, correções, aprovações, cálculos, tentativas de cadastro e alterações de regras
        </p>
      </header>

      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="font-medium text-slate-500">Ação:</span>
        <Link href="/logs" className={clsx("rounded-full border px-2.5 py-0.5", !acao ? "border-emerald-600 bg-emerald-600 text-white" : "border-slate-200 bg-white text-slate-600")}>
          todas
        </Link>
        {actionPrefixes.map((p) => (
          <Link
            key={p}
            href={`/logs?acao=${p}${usuario ? `&usuario=${encodeURIComponent(usuario)}` : ""}`}
            className={clsx("rounded-full border px-2.5 py-0.5", acao === p ? "border-emerald-600 bg-emerald-600 text-white" : "border-slate-200 bg-white text-slate-600")}
          >
            {p}
          </Link>
        ))}
        <span className="ml-3 font-medium text-slate-500">Usuário:</span>
        {userNames.map((u) => (
          <Link
            key={u}
            href={`/logs?usuario=${encodeURIComponent(u)}${acao ? `&acao=${acao}` : ""}`}
            className={clsx("rounded-full border px-2.5 py-0.5", usuario === u ? "border-emerald-600 bg-emerald-600 text-white" : "border-slate-200 bg-white text-slate-600")}
          >
            {u}
          </Link>
        ))}
      </div>

      <Card className="overflow-x-auto p-0">
        <table className="w-full min-w-[900px]">
          <thead className="border-b border-slate-100 bg-slate-50">
            <tr>
              <Th>Quando</Th>
              <Th>Usuário</Th>
              <Th>Ação</Th>
              <Th>Entidade</Th>
              <Th>Antes → Depois</Th>
              <Th>Detalhe</Th>
              <Th>Resultado</Th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {logs.map((log) => (
              <tr key={log.id} className="hover:bg-slate-50">
                <Td className="text-xs whitespace-nowrap">{formatDateTime(log.createdAt)}</Td>
                <Td className="text-xs font-medium">{log.userName}</Td>
                <Td><Badge className="bg-slate-100 text-slate-600">{log.action}</Badge></Td>
                <Td className="text-xs">
                  {log.entityType}
                  {log.entityId ? ` #${log.entityId}` : ""}
                </Td>
                <Td className="max-w-56 text-xs">
                  {log.before || log.after ? (
                    <span className="block truncate" title={`${JSON.stringify(log.before)} → ${JSON.stringify(log.after)}`}>
                      {log.before ? JSON.stringify(log.before) : "—"} → {log.after ? JSON.stringify(log.after) : "—"}
                    </span>
                  ) : (
                    "—"
                  )}
                </Td>
                <Td className="max-w-64 truncate text-xs" >{log.detail ?? "—"}</Td>
                <Td>
                  <Badge className={log.result === "sucesso" ? "bg-emerald-100 text-emerald-700" : "bg-red-100 text-red-700"}>
                    {log.result}
                  </Badge>
                </Td>
              </tr>
            ))}
          </tbody>
        </table>
        {logs.length === 0 && <div className="p-6"><EmptyState message="Nenhum log para este filtro" /></div>}
      </Card>
    </div>
  );
}
