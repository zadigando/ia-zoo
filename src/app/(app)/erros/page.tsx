import Link from "next/link";
import { db } from "@/db";
import { products, erpRegistrations } from "@/db/schema";
import { sql, desc, eq, inArray } from "drizzle-orm";
import { Card, EmptyState, SeverityBadge, Badge } from "@/components/ui";
import { ProductStatusBadge } from "@/components/status-badge";
import { formatDateTime } from "@/lib/format";
import { getSession } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";
import { RetryButton } from "./retry-button";

export const dynamic = "force-dynamic";

export default async function ErrorsPage() {
  const session = await getSession();
  const canSend = session ? hasPermission(session.role, "produtos.enviar_erp") : false;

  const failed = db
    .select()
    .from(products)
    .where(sql`${products.status} IN ('erro_cadastro', 'bloqueado', 'duplicado', 'aguardando_revisao')`)
    .orderBy(desc(products.updatedAt))
    .all();

  const ids = failed.map((p) => p.id);
  const registrations = ids.length
    ? db.select().from(erpRegistrations).where(inArray(erpRegistrations.productId, ids)).orderBy(desc(erpRegistrations.id)).all()
    : [];
  const regByProduct = new Map<number, (typeof registrations)[number]>();
  for (const reg of registrations) if (!regByProduct.has(reg.productId)) regByProduct.set(reg.productId, reg);

  const sections = [
    { title: "Erros de cadastro no ERP", statuses: ["erro_cadastro"], hint: "A automação falhou ao preencher o ConnectStore — corrija e tente novamente" },
    { title: "Bloqueados pela validação", statuses: ["bloqueado"], hint: "Erros críticos impedem o envio ao ERP (campos obrigatórios, política de preço)" },
    { title: "Possíveis duplicidades", statuses: ["duplicado"], hint: "Produtos com EAN/referência já cadastrados" },
    { title: "Aguardando revisão humana", statuses: ["aguardando_revisao"], hint: "Confiança da IA abaixo do limiar — revisar e aprovar" },
  ];

  return (
    <div className="space-y-4">
      <header>
        <h1 className="text-xl font-bold text-slate-900">Erros e pendências</h1>
        <p className="text-sm text-slate-500">Tudo que precisa de ação humana, com motivo, etapa e sugestão de correção</p>
      </header>

      {sections.map((section) => {
        const items = failed.filter((p) => section.statuses.includes(p.status));
        return (
          <Card key={section.title} title={`${section.title} (${items.length})`}>
            <p className="mb-3 -mt-1 text-xs text-slate-400">{section.hint}</p>
            <div className="space-y-2">
              {items.map((p) => {
                const reg = regByProduct.get(p.id);
                const issues = p.pendingIssues ?? [];
                const mainIssue =
                  issues.find((i) => i.severity === "critical") ??
                  issues.find((i) => i.severity === "error") ??
                  issues[0];
                return (
                  <div key={p.id} className="rounded-lg border border-slate-100 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Link href={`/produtos/${p.id}`} className="text-sm font-semibold text-emerald-700 hover:underline">
                          {p.name}
                        </Link>
                        <ProductStatusBadge status={p.status} />
                        {mainIssue && <SeverityBadge severity={mainIssue.severity} />}
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-slate-400">{formatDateTime(p.updatedAt)}</span>
                        {canSend && p.status === "erro_cadastro" && <RetryButton productId={p.id} />}
                      </div>
                    </div>
                    {reg?.errorMessage && (
                      <p className="mt-1.5 text-sm text-red-600">
                        {reg.errorMessage}
                        <Badge className="ml-2 bg-slate-100 text-slate-500">tentativas: {reg.attempts}</Badge>
                      </p>
                    )}
                    {issues.length > 0 && (
                      <ul className="mt-1.5 space-y-0.5">
                        {issues.slice(0, 4).map((issue, i) => (
                          <li key={i} className="text-xs text-slate-600">
                            • {issue.message}
                            {issue.step && <span className="text-slate-400"> (etapa: {issue.step})</span>}
                            {issue.suggestion && <span className="text-sky-700"> — {issue.suggestion}</span>}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                );
              })}
              {items.length === 0 && <EmptyState message="Nada por aqui ✓" />}
            </div>
          </Card>
        );
      })}
    </div>
  );
}
