import Link from "next/link";
import { db } from "@/db";
import { marketplaceReadiness, products } from "@/db/schema";
import { eq } from "drizzle-orm";
import { Card, Badge, EmptyState, Th, Td, StatCard } from "@/components/ui";
import { MARKETPLACES, MARKETPLACE_LABELS } from "@/lib/constants";
import type { Marketplace } from "@/db/schema";

export const dynamic = "force-dynamic";

export default function MarketplacesPage() {
  const readiness = db
    .select({ r: marketplaceReadiness, productName: products.name, productId: products.id })
    .from(marketplaceReadiness)
    .innerJoin(products, eq(marketplaceReadiness.productId, products.id))
    .all();

  const byMarketplace = new Map<Marketplace, typeof readiness>();
  for (const mp of MARKETPLACES) byMarketplace.set(mp.id, []);
  for (const row of readiness) byMarketplace.get(row.r.marketplace)?.push(row);

  const productIds = [...new Set(readiness.map((r) => r.productId))];

  return (
    <div className="space-y-4">
      <header>
        <h1 className="text-xl font-bold text-slate-900">Marketplaces</h1>
        <p className="text-sm text-slate-500">
          Prontidão dos produtos cadastrados para publicação em cada canal — a publicação automática é a próxima fase,
          mas os dados já ficam preparados
        </p>
      </header>

      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
        {MARKETPLACES.map((mp) => {
          const rows = byMarketplace.get(mp.id) ?? [];
          const ready = rows.filter((r) => r.r.status === "pronto").length;
          return (
            <StatCard
              key={mp.id}
              label={mp.label}
              value={`${ready}/${rows.length}`}
              sub="prontos p/ publicar"
              accent={ready === rows.length && rows.length > 0 ? "text-emerald-600" : "text-slate-900"}
            />
          );
        })}
      </div>

      <Card title={`Matriz de prontidão (${productIds.length} produtos preparados)`} className="overflow-x-auto p-0">
        <table className="w-full min-w-[900px]">
          <thead className="border-b border-slate-100 bg-slate-50">
            <tr>
              <Th>Produto</Th>
              {MARKETPLACES.map((mp) => (
                <Th key={mp.id} className="text-center">{mp.label}</Th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {productIds.map((pid) => {
              const productRows = readiness.filter((r) => r.productId === pid);
              const name = productRows[0]?.productName ?? `#${pid}`;
              return (
                <tr key={pid} className="hover:bg-slate-50">
                  <Td>
                    <Link href={`/produtos/${pid}`} className="font-medium text-emerald-700 hover:underline">
                      {name}
                    </Link>
                  </Td>
                  {MARKETPLACES.map((mp) => {
                    const cell = productRows.find((r) => r.r.marketplace === mp.id);
                    return (
                      <Td key={mp.id} className="text-center">
                        {cell ? (
                          <span title={(cell.r.pendingIssues ?? []).join("\n") || "Pronto para publicar"}>
                            <Badge
                              className={
                                cell.r.status === "pronto"
                                  ? "bg-emerald-100 text-emerald-700"
                                  : cell.r.status === "pendente"
                                    ? "bg-amber-100 text-amber-800"
                                    : "bg-red-100 text-red-700"
                              }
                            >
                              {cell.r.status === "pronto" ? "✓ pronto" : `${(cell.r.pendingIssues ?? []).length} pend.`}
                            </Badge>
                          </span>
                        ) : (
                          <span className="text-xs text-slate-300">—</span>
                        )}
                      </Td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
        {productIds.length === 0 && (
          <div className="p-6">
            <EmptyState message="Nenhum produto preparado ainda — produtos ganham prontidão ao serem cadastrados no ERP" />
          </div>
        )}
      </Card>

      <Card title="Requisitos por canal">
        <div className="grid gap-3 text-xs text-slate-600 sm:grid-cols-2 lg:grid-cols-3">
          {(
            [
              ["mercado_livre", "Título ≤ 60 caracteres · GTIN obrigatório · marca obrigatória · atributo Gênero"],
              ["amazon", "Título ≤ 200 · GTIN e marca obrigatórios · peso p/ logística"],
              ["shopee", "Título ≤ 100 · peso p/ frete"],
              ["magalu", "Título ≤ 100 · GTIN obrigatório · peso"],
              ["shein", "Título ≤ 100 · mínimo 2 imagens · atributos Cor e Tamanho"],
              ["tray", "Título ≤ 120 · peso p/ frete"],
            ] as [Marketplace, string][]
          ).map(([mp, req]) => (
            <div key={mp} className="rounded-lg bg-slate-50 p-3">
              <p className="mb-1 font-semibold text-slate-700">{MARKETPLACE_LABELS[mp]}</p>
              <p>{req}</p>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
