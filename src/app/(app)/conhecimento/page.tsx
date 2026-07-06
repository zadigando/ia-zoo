import Link from "next/link";
import { db } from "@/db";
import { knowledgeEntries, brands, categories, suppliers, fieldCorrections, users } from "@/db/schema";
import { desc, eq, isNull, isNotNull } from "drizzle-orm";
import { Card, Badge, EmptyState, Th, Td } from "@/components/ui";
import { KNOWLEDGE_TYPE_LABELS, FIELD_LABELS } from "@/lib/constants";
import { formatDateTime } from "@/lib/format";

export const dynamic = "force-dynamic";

export default function KnowledgePage() {
  const entries = db.select().from(knowledgeEntries).orderBy(desc(knowledgeEntries.createdAt)).all();
  const brandRows = db.select().from(brands).all();
  const rootCategories = db.select().from(categories).where(isNull(categories.parentId)).all();
  const subCategories = db.select().from(categories).where(isNotNull(categories.parentId)).all();
  const supplierRows = db.select().from(suppliers).all();
  const corrections = db
    .select({ correction: fieldCorrections, userName: users.name })
    .from(fieldCorrections)
    .leftJoin(users, eq(fieldCorrections.userId, users.id))
    .orderBy(desc(fieldCorrections.createdAt))
    .limit(30)
    .all();

  const learned = entries.filter((e) => e.type === "correcao");
  const patterns = entries.filter((e) => ["padrao_titulo", "padrao_descricao", "padrao_seo"].includes(e.type));
  const supplierRules = entries.filter((e) => e.type === "regra_fornecedor");
  const attributes = entries.filter((e) => e.type === "atributo");

  return (
    <div className="space-y-4">
      <header>
        <h1 className="text-xl font-bold text-slate-900">Banco de conhecimento</h1>
        <p className="text-sm text-slate-500">
          A memória da Zoo: marcas, categorias, padrões e tudo que o sistema aprendeu com as correções da equipe
        </p>
      </header>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title={`Correções aprendidas (${learned.length})`}>
          <p className="mb-3 -mt-1 text-xs text-slate-400">
            Cada correção feita na revisão vira conhecimento e é reaplicada automaticamente nos próximos lotes
          </p>
          <div className="space-y-1.5">
            {learned.map((entry) => {
              const content = entry.content as { field?: string; value?: string; previousValue?: string };
              return (
                <div key={entry.id} className="rounded-lg border border-slate-100 p-2.5 text-sm">
                  <p className="text-slate-700">
                    <Badge className="mr-1.5 bg-emerald-100 text-emerald-700">{entry.key}</Badge>
                    {FIELD_LABELS[content.field ?? ""] ?? content.field}:{" "}
                    {content.previousValue && <s className="text-slate-400">{content.previousValue}</s>} →{" "}
                    <strong>{content.value}</strong>
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    confiança {entry.confidence}% · usada {entry.usageCount}× · {formatDateTime(entry.createdAt)}
                    {entry.productId && (
                      <> · <Link href={`/produtos/${entry.productId}`} className="text-emerald-600 hover:underline">produto #{entry.productId}</Link></>
                    )}
                  </p>
                </div>
              );
            })}
            {learned.length === 0 && <EmptyState message="Nenhuma correção aprendida ainda — corrija um campo na revisão para alimentar o sistema" />}
          </div>
        </Card>

        <div className="space-y-4">
          <Card title={`Padrões da Zoo (${patterns.length})`}>
            <div className="space-y-1.5">
              {patterns.map((entry) => (
                <div key={entry.id} className="rounded-lg bg-slate-50 p-2.5 text-xs">
                  <Badge className="mb-1 bg-sky-100 text-sky-700">{KNOWLEDGE_TYPE_LABELS[entry.type]}</Badge>
                  <pre className="font-sans whitespace-pre-wrap text-slate-600">{JSON.stringify(entry.content, null, 1).replace(/[{}"]/g, "").trim()}</pre>
                </div>
              ))}
            </div>
          </Card>
          <Card title={`Regras por fornecedor (${supplierRules.length + supplierRows.length})`}>
            <div className="space-y-1.5 text-sm">
              {supplierRows.map((s) => (
                <div key={s.id} className="rounded-lg border border-slate-100 p-2.5">
                  <p className="font-medium text-slate-700">{s.name}</p>
                  <p className="text-xs text-slate-500">
                    Markup padrão: {s.defaultMarkup ?? "—"}% · Categorias recorrentes: {(s.recurringCategories ?? []).join(", ") || "—"}
                  </p>
                  {s.rules && <p className="text-xs text-slate-500">Regras: {JSON.stringify(s.rules)}</p>}
                </div>
              ))}
            </div>
          </Card>
          <Card title={`Abreviações e atributos (${attributes.length})`}>
            <div className="flex flex-wrap gap-1.5">
              {attributes.map((entry) => {
                const c = entry.content as { atributo?: string; valor?: string };
                return (
                  <Badge key={entry.id} className="bg-slate-100 text-slate-600">
                    {entry.key} → {c.atributo}: {c.valor}
                  </Badge>
                );
              })}
            </div>
          </Card>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title={`Marcas conhecidas (${brandRows.length})`}>
          <div className="flex flex-wrap gap-1.5">
            {brandRows.map((b) => (
              <Badge key={b.id} className={b.active ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200" : "bg-slate-100 text-slate-400"}>
                {b.name}
              </Badge>
            ))}
          </div>
        </Card>
        <Card title={`Categorias da Zoo (${rootCategories.length + subCategories.length})`}>
          <div className="space-y-1.5">
            {rootCategories.map((cat) => (
              <div key={cat.id} className="text-sm">
                <span className="font-medium text-slate-700">{cat.name}</span>
                <span className="ml-2 text-xs text-slate-400">
                  {subCategories.filter((s) => s.parentId === cat.id).map((s) => s.name).join(" · ") || "sem subcategorias"}
                </span>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <Card title="Histórico de correções humanas" className="overflow-x-auto p-0">
        <table className="w-full min-w-[700px]">
          <thead className="border-b border-slate-100 bg-slate-50">
            <tr>
              <Th>Produto</Th>
              <Th>Campo</Th>
              <Th>Antes</Th>
              <Th>Depois</Th>
              <Th>Usuário</Th>
              <Th>Quando</Th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {corrections.map(({ correction, userName }) => (
              <tr key={correction.id}>
                <Td>
                  <Link href={`/produtos/${correction.productId}`} className="text-emerald-700 hover:underline">
                    #{correction.productId}
                  </Link>
                </Td>
                <Td>{FIELD_LABELS[correction.field] ?? correction.field}</Td>
                <Td className="text-slate-400">{correction.oldValue ?? "—"}</Td>
                <Td className="font-medium">{correction.newValue}</Td>
                <Td>{userName ?? "—"}</Td>
                <Td className="text-xs">{formatDateTime(correction.createdAt)}</Td>
              </tr>
            ))}
          </tbody>
        </table>
        {corrections.length === 0 && <div className="p-6"><EmptyState message="Nenhuma correção registrada" /></div>}
      </Card>
    </div>
  );
}
