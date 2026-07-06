"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Check, X, Pencil, RefreshCcw, Send, Copy, ThumbsDown, Loader2, Star,
} from "lucide-react";
import { Card, Badge, ConfidenceBar, SeverityBadge, EmptyState } from "@/components/ui";
import { ProductStatusBadge } from "@/components/status-badge";
import { FIELD_LABELS, MARKETPLACE_LABELS } from "@/lib/constants";
import { formatBRL, formatDateTime, formatPercent } from "@/lib/format";
import { clsx } from "@/lib/clsx";
import type {
  products, rawProducts, variations, images, erpRegistrations, marketplaceReadiness, fieldCorrections,
} from "@/db/schema";

type Product = typeof products.$inferSelect;
type Raw = typeof rawProducts.$inferSelect;

const COMPARE_FIELDS = [
  "name", "brand", "category", "subcategory", "color", "size", "gender", "ageGroup",
  "collection", "season", "material", "reference", "barcode", "ncm", "cost", "stock", "weight",
] as const;

export function ProductReview({
  product,
  raw,
  supplierName,
  batchCode,
  variations: productVariations,
  images: productImages,
  registrations,
  readiness,
  corrections,
  similar,
  permissions,
}: {
  product: Product;
  raw: Raw | null;
  supplierName: string | null;
  batchCode: string | null;
  variations: (typeof variations.$inferSelect)[];
  images: (typeof images.$inferSelect)[];
  registrations: (typeof erpRegistrations.$inferSelect)[];
  readiness: (typeof marketplaceReadiness.$inferSelect)[];
  corrections: (typeof fieldCorrections.$inferSelect & { userName: string | null })[];
  similar: { id: number; name: string; category?: string | null; brand?: string | null; score: number }[];
  permissions: { review: boolean; approve: boolean; sendErp: boolean };
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [flash, setFlash] = useState<{ kind: "ok" | "erro"; text: string } | null>(null);

  async function action(acao: string, motivo?: string) {
    setBusy(acao);
    setFlash(null);
    const res = await fetch(`/api/produtos/${product.id}/acoes`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ acao, motivo }),
    });
    const data = await res.json().catch(() => ({}));
    setBusy(null);
    setFlash(res.ok ? { kind: "ok", text: data.message ?? "Feito" } : { kind: "erro", text: data.error ?? "Falha na ação" });
    router.refresh();
  }

  const suggestions = (product.aiSuggestions?.fields ?? {}) as Record<string, unknown>;
  const aiNotes = (product.aiSuggestions?.notes ?? []) as string[];
  const reviewable = ["aguardando_revisao", "enriquecido", "bloqueado", "recebido", "extraido"].includes(product.status);
  const canSend = ["aprovado", "erro_cadastro"].includes(product.status);
  const breakdown = product.priceBreakdown;

  function originalValue(field: string): string {
    if (!raw) return "—";
    const extra = (raw.fiscalData?.extra ?? {}) as Record<string, string>;
    switch (field) {
      case "name": return raw.originalDescription;
      case "reference": return raw.reference ?? "—";
      case "barcode": return raw.barcode ?? "—";
      case "ncm": return raw.ncm ?? "—";
      case "cost": return formatBRL(raw.unitCost);
      case "stock": return String(raw.quantity);
      case "color": return extra.color ?? "—";
      case "size": return extra.size ?? "—";
      case "brand": return extra.brand ?? "—";
      case "category": return extra.category ?? "—";
      case "weight": return extra.weight ?? "—";
      default: return "—";
    }
  }

  const actionBtn =
    "flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold disabled:opacity-40";

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-bold text-slate-900">{product.name}</h1>
            <ProductStatusBadge status={product.status} />
            {product.isParent && <Badge className="bg-violet-100 text-violet-700">produto pai · {productVariations.length} variações</Badge>}
          </div>
          <p className="mt-0.5 text-sm text-slate-500">
            Ref. {product.reference ?? "—"} · {supplierName ?? "fornecedor não informado"}
            {batchCode && (
              <> · lote <Link href="/lotes" className="text-emerald-700 hover:underline">{batchCode}</Link></>
            )}
          </p>
        </div>
        <div className="flex flex-col items-end gap-1.5">
          <div className="flex flex-wrap gap-1.5">
            {permissions.approve && reviewable && (
              <button className={clsx(actionBtn, "bg-emerald-600 text-white hover:bg-emerald-700")} disabled={!!busy} onClick={() => action("aprovar")}>
                {busy === "aprovar" ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />} Aprovar
              </button>
            )}
            {permissions.approve && reviewable && (
              <button
                className={clsx(actionBtn, "border border-red-200 bg-white text-red-600 hover:bg-red-50")}
                disabled={!!busy}
                onClick={() => {
                  const motivo = window.prompt("Motivo da reprovação:");
                  if (motivo !== null) action("reprovar", motivo);
                }}
              >
                <ThumbsDown size={13} /> Reprovar
              </button>
            )}
            {permissions.review && reviewable && (
              <button className={clsx(actionBtn, "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50")} disabled={!!busy} onClick={() => action("duplicado")}>
                <Copy size={13} /> Duplicado
              </button>
            )}
            {permissions.review && ["aguardando_revisao", "enriquecido", "bloqueado"].includes(product.status) && (
              <button className={clsx(actionBtn, "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50")} disabled={!!busy} onClick={() => action("reprocessar_ia")}>
                {busy === "reprocessar_ia" ? <Loader2 size={13} className="animate-spin" /> : <RefreshCcw size={13} />} Reprocessar IA
              </button>
            )}
            {permissions.sendErp && canSend && (
              <button className={clsx(actionBtn, "bg-sky-600 text-white hover:bg-sky-700")} disabled={!!busy} onClick={() => action("enviar_erp")}>
                {busy === "enviar_erp" ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />}
                {product.status === "erro_cadastro" ? "Reenviar ao ERP" : "Enviar ao ERP"}
              </button>
            )}
          </div>
          {flash && (
            <p className={clsx("text-xs", flash.kind === "ok" ? "text-emerald-700" : "text-red-600")}>{flash.text}</p>
          )}
        </div>
      </header>

      <div className="grid items-start gap-4 xl:grid-cols-3">
        {/* ── coluna principal ── */}
        <div className="space-y-4 xl:col-span-2">
          <Card title="Comparativo: dados originais × sugestão da IA × dados finais" className="overflow-x-auto p-0">
            <table className="w-full min-w-[760px] text-sm">
              <thead className="border-b border-slate-100 bg-slate-50 text-xs font-semibold tracking-wide text-slate-500 uppercase">
                <tr>
                  <th className="px-4 py-2 text-left">Campo</th>
                  <th className="px-4 py-2 text-left">Original (XML/planilha)</th>
                  <th className="px-4 py-2 text-left">Sugestão da IA</th>
                  <th className="px-4 py-2 text-left">Final (vai para o ERP)</th>
                  <th className="px-4 py-2 text-left">Confiança</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {COMPARE_FIELDS.map((field) => (
                  <CompareRow
                    key={field}
                    productId={product.id}
                    field={field}
                    original={originalValue(field)}
                    suggestion={suggestions[field] != null ? String(suggestions[field]) : "—"}
                    final={(product as Record<string, unknown>)[field]}
                    confidence={product.fieldConfidence?.[field]}
                    editable={permissions.review}
                    onSaved={() => router.refresh()}
                  />
                ))}
              </tbody>
            </table>
            {aiNotes.length > 0 && (
              <div className="border-t border-slate-100 bg-slate-50/60 px-4 py-2.5 text-xs text-slate-500">
                <span className="font-semibold text-slate-600">Notas da IA:</span> {aiNotes.join(" · ")}
              </div>
            )}
          </Card>

          <Card title="Cálculo de preço (transparente)">
            {breakdown ? (
              <div className="grid gap-2 text-sm sm:grid-cols-2">
                <Item label="Custo de entrada" value={formatBRL(breakdown.cost)} />
                <Item label="Regra aplicada" value={breakdown.ruleName} />
                <Item label="Markup" value={formatPercent(breakdown.markupPercent)} />
                <Item label="Preço calculado" value={formatBRL(breakdown.computedPrice)} />
                <Item label="Ajuste de arredondamento" value={formatBRL(breakdown.roundingAdjustment)} />
                <Item label="Preço final" value={<strong className="text-base">{formatBRL(breakdown.finalPrice)}</strong>} />
                <Item label="Margem" value={formatPercent(breakdown.marginPercent, 1)} />
                <Item
                  label="Política comercial"
                  value={
                    breakdown.compliant ? (
                      <Badge className="bg-emerald-100 text-emerald-700">Conforme</Badge>
                    ) : (
                      <Badge className="bg-red-100 text-red-700">{breakdown.complianceMessage ?? "Fora da política"}</Badge>
                    )
                  }
                />
              </div>
            ) : (
              <EmptyState message="Preço ainda não calculado" />
            )}
          </Card>

          <Card title="Conteúdo comercial gerado">
            <div className="space-y-3 text-sm">
              <Item label="Título completo" value={product.title ?? "—"} />
              <Item label="Título curto" value={product.shortTitle ?? "—"} />
              <div>
                <p className="text-xs font-semibold text-slate-500 uppercase">Descrição comercial</p>
                <p className="mt-0.5 text-slate-700">{product.description ?? "—"}</p>
              </div>
              <div>
                <p className="text-xs font-semibold text-slate-500 uppercase">Descrição técnica</p>
                <pre className="mt-0.5 font-sans text-xs whitespace-pre-wrap text-slate-600">{product.techDescription ?? "—"}</pre>
              </div>
              {product.seo && (
                <div className="rounded-lg bg-slate-50 p-3">
                  <p className="text-xs font-semibold text-slate-500 uppercase">SEO</p>
                  <p className="mt-1 text-sm font-medium text-sky-800">{product.seo.metaTitle}</p>
                  <p className="text-xs text-emerald-700">/{product.seo.slug}</p>
                  <p className="mt-0.5 text-xs text-slate-600">{product.seo.metaDescription}</p>
                  <p className="mt-1.5 flex flex-wrap gap-1">
                    {product.seo.keywords.map((kw) => (
                      <Badge key={kw} className="bg-white text-slate-500 ring-1 ring-slate-200">{kw}</Badge>
                    ))}
                  </p>
                </div>
              )}
            </div>
          </Card>

          {productVariations.length > 0 && (
            <Card title={`Variações detectadas (${productVariations.length})`} className="overflow-x-auto p-0">
              <table className="w-full text-sm">
                <thead className="border-b border-slate-100 bg-slate-50 text-xs font-semibold tracking-wide text-slate-500 uppercase">
                  <tr>
                    <th className="px-4 py-2 text-left">Cor</th>
                    <th className="px-4 py-2 text-left">Tamanho</th>
                    <th className="px-4 py-2 text-left">Estoque</th>
                    <th className="px-4 py-2 text-left">Código de barras</th>
                    <th className="px-4 py-2 text-left">Preço próprio</th>
                    <th className="px-4 py-2 text-left">Situação</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {productVariations.map((v) => (
                    <tr key={v.id}>
                      <td className="px-4 py-2">{v.color ?? "—"}</td>
                      <td className="px-4 py-2">{v.size ?? "—"}</td>
                      <td className="px-4 py-2">{v.stock}</td>
                      <td className="px-4 py-2 font-mono text-xs">{v.barcode ?? "—"}</td>
                      <td className="px-4 py-2">{v.price != null ? formatBRL(v.price) : "= pai"}</td>
                      <td className="px-4 py-2">
                        <Badge className={v.status === "ativa" ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-800"}>
                          {v.status === "ativa" ? "Completa" : "Incompleta"}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          )}

          {registrations.length > 0 && (
            <Card title="Histórico de automação no ConnectStore">
              <div className="space-y-3">
                {registrations.map((reg) => (
                  <div key={reg.id} className="rounded-lg border border-slate-100 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Badge
                        className={
                          reg.status === "sucesso"
                            ? "bg-emerald-100 text-emerald-700"
                            : reg.status === "erro"
                              ? "bg-red-100 text-red-700"
                              : "bg-slate-100 text-slate-600"
                        }
                      >
                        {reg.status === "sucesso" ? `Sucesso — ${reg.erpProductCode}` : reg.status === "erro" ? "Erro" : reg.status}
                      </Badge>
                      <span className="text-xs text-slate-500">
                        tentativa(s): {reg.attempts} · {formatDateTime(reg.finishedAt ?? reg.sentAt)}
                      </span>
                    </div>
                    {reg.errorMessage && <p className="mt-1.5 text-sm text-red-600">{reg.errorMessage}</p>}
                    <details className="mt-2">
                      <summary className="cursor-pointer text-xs font-medium text-slate-500 hover:text-slate-700">
                        Ver log passo a passo ({(reg.logs ?? []).length} etapas) e evidências
                      </summary>
                      <div className="mt-2 max-h-48 space-y-0.5 overflow-y-auto rounded bg-slate-900 p-3 font-mono text-[11px] text-slate-200">
                        {(reg.logs ?? []).map((log, i) => (
                          <p key={i} className={log.ok ? "" : "text-red-400"}>
                            [{log.step}] {log.detail}
                          </p>
                        ))}
                      </div>
                    </details>
                  </div>
                ))}
              </div>
            </Card>
          )}
        </div>

        {/* ── coluna lateral ── */}
        <div className="space-y-4">
          <Card title="Confiança geral">
            <div className="flex items-center gap-3">
              <span
                className={clsx(
                  "text-3xl font-bold",
                  product.confidence >= 90 ? "text-emerald-600" : product.confidence >= 70 ? "text-amber-600" : "text-red-600"
                )}
              >
                {product.confidence}%
              </span>
              <p className="text-xs text-slate-500">
                {product.confidence >= 90
                  ? "Alta confiança — pode seguir automaticamente"
                  : product.confidence >= 70
                    ? "Média confiança — segue com alerta"
                    : "Baixa confiança — revisão humana necessária"}
              </p>
            </div>
          </Card>

          <Card title={`Alertas e pendências (${(product.pendingIssues ?? []).length})`}>
            <div className="space-y-2">
              {(product.pendingIssues ?? []).map((issue, i) => (
                <div key={i} className="rounded-lg border border-slate-100 p-2.5">
                  <div className="flex items-center gap-2">
                    <SeverityBadge severity={issue.severity} />
                    {issue.step && <span className="text-[11px] text-slate-400">etapa: {issue.step}</span>}
                  </div>
                  <p className="mt-1 text-xs text-slate-700">{issue.message}</p>
                  {issue.suggestion && <p className="mt-0.5 text-xs text-slate-500">Sugestão: {issue.suggestion}</p>}
                </div>
              ))}
              {(product.pendingIssues ?? []).length === 0 && (
                <p className="text-sm text-emerald-700">Nenhuma pendência ✓</p>
              )}
            </div>
          </Card>

          <Card title={`Imagens (${productImages.length})`}>
            {productImages.length > 0 ? (
              <div className="grid grid-cols-3 gap-2">
                {productImages.map((img) => (
                  <div key={img.id} className="relative overflow-hidden rounded-lg border border-slate-200">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={`/api/arquivos/${img.filePath}`} alt={img.fileName} className="aspect-square w-full object-cover" />
                    {img.isMain && (
                      <span className="absolute top-1 left-1 rounded bg-emerald-600 p-0.5 text-white">
                        <Star size={11} fill="currentColor" />
                      </span>
                    )}
                    <span className="absolute right-0 bottom-0 left-0 bg-black/50 px-1 py-0.5 text-center text-[10px] text-white">
                      {img.type}{img.isDuplicate ? " · duplicada" : ""}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState message="Sem imagens associadas" />
            )}
          </Card>

          <Card title="Produtos similares já cadastrados">
            <div className="space-y-1.5">
              {similar.map((s) => (
                <Link key={s.id} href={`/produtos/${s.id}`} className="block rounded-lg border border-slate-100 p-2 hover:border-emerald-300">
                  <p className="text-xs font-medium text-slate-700">{s.name}</p>
                  <p className="text-[11px] text-slate-400">
                    {s.category ?? "—"} · {s.brand ?? "—"} · similaridade {(s.score * 100).toFixed(0)}%
                  </p>
                </Link>
              ))}
              {similar.length === 0 && <p className="text-xs text-slate-400">Nenhum similar relevante</p>}
            </div>
          </Card>

          {readiness.length > 0 && (
            <Card title="Prontidão para marketplaces">
              <div className="space-y-1.5">
                {readiness.map((r) => (
                  <div key={r.id} className="flex items-center justify-between rounded-lg border border-slate-100 px-2.5 py-1.5">
                    <span className="text-xs font-medium text-slate-700">{MARKETPLACE_LABELS[r.marketplace]}</span>
                    <Badge
                      className={
                        r.status === "pronto"
                          ? "bg-emerald-100 text-emerald-700"
                          : r.status === "pendente"
                            ? "bg-amber-100 text-amber-800"
                            : "bg-red-100 text-red-700"
                      }
                    >
                      {r.status === "pronto" ? "Pronto" : `${(r.pendingIssues ?? []).length} pendência(s)`}
                    </Badge>
                  </div>
                ))}
              </div>
            </Card>
          )}

          <Card title="Histórico de correções">
            <div className="space-y-1.5">
              {corrections.map((c) => (
                <div key={c.id} className="rounded-lg border border-slate-100 p-2 text-xs">
                  <p className="text-slate-700">
                    <strong>{FIELD_LABELS[c.field] ?? c.field}</strong>: <s className="text-slate-400">{c.oldValue ?? "—"}</s> → <span className="font-medium">{c.newValue}</span>
                  </p>
                  <p className="text-[11px] text-slate-400">
                    {c.userName ?? "sistema"} · {formatDateTime(c.createdAt)}
                    {c.appliedToSimilar ? " · aplicado a similares" : ""}
                  </p>
                </div>
              ))}
              {corrections.length === 0 && <p className="text-xs text-slate-400">Nenhuma correção manual ainda</p>}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}

function Item({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <p className="text-xs font-semibold text-slate-500 uppercase">{label}</p>
      <p className="mt-0.5 text-slate-700">{value}</p>
    </div>
  );
}

function CompareRow({
  productId,
  field,
  original,
  suggestion,
  final,
  confidence,
  editable,
  onSaved,
}: {
  productId: number;
  field: string;
  original: string;
  suggestion: string;
  final: unknown;
  confidence?: number;
  editable: boolean;
  onSaved: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(final == null ? "" : String(final));
  const [applyToSimilar, setApplyToSimilar] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isNumeric = ["cost", "stock", "weight"].includes(field);
  const finalDisplay =
    final == null || final === "" ? "—" : field === "cost" ? formatBRL(Number(final)) : String(final);

  async function save() {
    setSaving(true);
    setError(null);
    const res = await fetch(`/api/produtos/${productId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ field, value: isNumeric ? Number(value) : value, applyToSimilar, learn: true }),
    });
    setSaving(false);
    if (res.ok) {
      setEditing(false);
      onSaved();
    } else {
      const data = await res.json().catch(() => ({}));
      setError(data.error ?? "Falha ao salvar");
    }
  }

  const differs = suggestion !== "—" && finalDisplay !== "—" && suggestion !== String(final);

  return (
    <tr className="hover:bg-slate-50/60">
      <td className="px-4 py-2 text-xs font-semibold whitespace-nowrap text-slate-500">{FIELD_LABELS[field] ?? field}</td>
      <td className="max-w-[180px] truncate px-4 py-2 text-xs text-slate-500" title={original}>{original}</td>
      <td className={clsx("max-w-[180px] truncate px-4 py-2 text-xs", differs ? "text-sky-700" : "text-slate-600")} title={suggestion}>
        {suggestion}
      </td>
      <td className="px-4 py-2">
        {editing ? (
          <div className="space-y-1">
            <div className="flex items-center gap-1">
              <input
                autoFocus
                type={isNumeric ? "number" : "text"}
                step={field === "cost" || field === "weight" ? "0.01" : undefined}
                value={value}
                onChange={(e) => setValue(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && save()}
                className="w-36 rounded border border-emerald-400 px-2 py-1 text-xs focus:outline-none"
              />
              <button onClick={save} disabled={saving} className="rounded bg-emerald-600 p-1 text-white hover:bg-emerald-700">
                {saving ? <Loader2 size={12} className="animate-spin" /> : <Check size={12} />}
              </button>
              <button onClick={() => setEditing(false)} className="rounded bg-slate-200 p-1 text-slate-600">
                <X size={12} />
              </button>
            </div>
            <label className="flex items-center gap-1 text-[10px] text-slate-500">
              <input type="checkbox" checked={applyToSimilar} onChange={(e) => setApplyToSimilar(e.target.checked)} />
              aplicar a produtos semelhantes
            </label>
            {error && <p className="text-[10px] text-red-600">{error}</p>}
          </div>
        ) : (
          <div className="group flex items-center gap-1.5">
            <span className="text-sm font-medium text-slate-800">{finalDisplay}</span>
            {editable && (
              <button
                onClick={() => {
                  setValue(final == null ? "" : String(final));
                  setEditing(true);
                }}
                className="text-slate-300 opacity-0 group-hover:opacity-100 hover:text-emerald-600"
                title="Editar campo (a correção alimenta o banco de conhecimento)"
              >
                <Pencil size={12} />
              </button>
            )}
          </div>
        )}
      </td>
      <td className="px-4 py-2">{confidence != null ? <ConfidenceBar value={confidence} /> : <span className="text-xs text-slate-300">—</span>}</td>
    </tr>
  );
}
