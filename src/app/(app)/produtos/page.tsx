import Link from "next/link";
import { db } from "@/db";
import { products, suppliers } from "@/db/schema";
import { eq, desc } from "drizzle-orm";
import { Card, Th, Td, Badge, EmptyState, ConfidenceBar } from "@/components/ui";
import { ProductStatusBadge } from "@/components/status-badge";
import { PRODUCT_STATUS_LABELS } from "@/lib/constants";
import { formatBRL } from "@/lib/format";
import { normalize } from "@/core/text";
import { clsx } from "@/lib/clsx";

export const dynamic = "force-dynamic";

const FILTER_GROUPS: { label: string; statuses: string[] }[] = [
  { label: "Todos", statuses: [] },
  { label: "Aguardando revisão", statuses: ["aguardando_revisao"] },
  { label: "Aprovados", statuses: ["aprovado"] },
  { label: "Cadastrados", statuses: ["cadastrado", "pronto_marketplace"] },
  { label: "Com erro", statuses: ["erro_cadastro", "bloqueado"] },
  { label: "Duplicados", statuses: ["duplicado"] },
];

export default async function ProductsPage({
  searchParams,
}: {
  searchParams: Promise<{ filtro?: string; q?: string }>;
}) {
  const { filtro, q } = await searchParams;
  const group = FILTER_GROUPS.find((g) => g.label === filtro) ?? FILTER_GROUPS[0];

  let rows = db
    .select({ product: products, supplierName: suppliers.name })
    .from(products)
    .leftJoin(suppliers, eq(products.supplierId, suppliers.id))
    .orderBy(desc(products.updatedAt))
    .all();

  if (group.statuses.length > 0) rows = rows.filter((r) => group.statuses.includes(r.product.status));
  if (q) {
    const nq = normalize(q);
    rows = rows.filter(
      (r) =>
        normalize(r.product.name).includes(nq) ||
        (r.product.reference && normalize(r.product.reference).includes(nq)) ||
        (r.product.barcode ?? "").includes(q)
    );
  }

  return (
    <div className="space-y-4">
      <header>
        <h1 className="text-xl font-bold text-slate-900">Produtos</h1>
        <p className="text-sm text-slate-500">Fila de cadastro, revisão e produtos já enviados ao ERP</p>
      </header>

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap gap-1.5">
          {FILTER_GROUPS.map((g) => (
            <Link
              key={g.label}
              href={g.label === "Todos" ? "/produtos" : `/produtos?filtro=${encodeURIComponent(g.label)}`}
              className={clsx(
                "rounded-full border px-3 py-1 text-xs font-medium",
                group.label === g.label
                  ? "border-emerald-600 bg-emerald-600 text-white"
                  : "border-slate-200 bg-white text-slate-600 hover:border-slate-400"
              )}
            >
              {g.label}
            </Link>
          ))}
        </div>
        <form className="ml-auto" action="/produtos">
          {filtro && <input type="hidden" name="filtro" value={filtro} />}
          <input
            name="q"
            defaultValue={q}
            placeholder="Buscar por nome, referência ou EAN…"
            className="w-64 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm focus:border-emerald-500 focus:outline-none"
          />
        </form>
      </div>

      <Card className="overflow-x-auto p-0">
        <table className="w-full min-w-[900px]">
          <thead className="border-b border-slate-100 bg-slate-50">
            <tr>
              <Th>Produto</Th>
              <Th>Referência</Th>
              <Th>Categoria</Th>
              <Th>Fornecedor</Th>
              <Th>Custo</Th>
              <Th>Preço</Th>
              <Th>Confiança</Th>
              <Th>Status</Th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map(({ product, supplierName }) => (
              <tr key={product.id} className="hover:bg-slate-50">
                <Td>
                  <Link href={`/produtos/${product.id}`} className="font-medium text-emerald-700 hover:underline">
                    {product.name}
                  </Link>
                  {product.isParent && <Badge className="ml-2 bg-violet-100 text-violet-700">variações</Badge>}
                </Td>
                <Td>{product.reference ?? "—"}</Td>
                <Td className="text-xs">
                  {product.category ?? "—"}
                  {product.subcategory ? ` / ${product.subcategory}` : ""}
                </Td>
                <Td className="text-xs">{supplierName ?? "—"}</Td>
                <Td>{formatBRL(product.cost)}</Td>
                <Td className="font-medium">{formatBRL(product.price)}</Td>
                <Td><ConfidenceBar value={product.confidence} /></Td>
                <Td><ProductStatusBadge status={product.status} /></Td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length === 0 && (
          <div className="p-6">
            <EmptyState message={`Nenhum produto ${group.label !== "Todos" ? `em "${group.label}"` : "encontrado"}`} />
          </div>
        )}
      </Card>

      <p className="text-xs text-slate-400">
        {rows.length} produto(s) · Estados possíveis: {Object.values(PRODUCT_STATUS_LABELS).join(" · ")}
      </p>
    </div>
  );
}
