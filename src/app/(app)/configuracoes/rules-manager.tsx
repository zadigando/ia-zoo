"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Card, Badge } from "@/components/ui";
import { formatPercent, formatDateTime } from "@/lib/format";
import { Loader2, Plus } from "lucide-react";
import { clsx } from "@/lib/clsx";

type Rule = {
  id: number;
  name: string;
  type: string;
  condition: Record<string, unknown>;
  markupPercent: number;
  priority: number;
  rounding: string;
  minMarginPercent: number | null;
  active: boolean;
  history: { at: string; user: string; change: string }[] | null;
};

const TYPE_LABELS: Record<string, string> = {
  global: "Global",
  fornecedor: "Por fornecedor",
  categoria: "Por categoria",
  subcategoria: "Por subcategoria",
  marca: "Por marca",
  colecao: "Por coleção",
  faixa_custo: "Por faixa de custo",
  produto: "Exceção por produto",
};

export function RulesManager({ rules }: { rules: Rule[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState({ name: "", type: "categoria", conditionValue: "", markupPercent: "120", priority: "50", minMarginPercent: "" });

  async function patch(id: number, body: Record<string, unknown>) {
    setBusy(id);
    setError(null);
    const res = await fetch(`/api/regras/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    setBusy(null);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data.error ?? "Falha ao salvar");
    }
    router.refresh();
  }

  async function create() {
    setBusy(-1);
    setError(null);
    const condition: Record<string, unknown> = {};
    if (draft.type === "categoria") condition.category = draft.conditionValue;
    if (draft.type === "subcategoria") condition.subcategory = draft.conditionValue;
    if (draft.type === "marca") condition.brand = draft.conditionValue;
    if (draft.type === "colecao") condition.collection = draft.conditionValue;
    if (draft.type === "produto") condition.productReference = draft.conditionValue;
    if (draft.type === "fornecedor") condition.supplierId = Number(draft.conditionValue);
    if (draft.type === "faixa_custo") condition.minCost = Number(draft.conditionValue);

    const res = await fetch("/api/regras", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: draft.name || `${TYPE_LABELS[draft.type]} (${draft.markupPercent}%)`,
        type: draft.type,
        condition,
        markupPercent: draft.markupPercent,
        priority: draft.priority,
        minMarginPercent: draft.minMarginPercent,
      }),
    });
    setBusy(null);
    if (res.ok) {
      setCreating(false);
      setDraft({ name: "", type: "categoria", conditionValue: "", markupPercent: "120", priority: "50", minMarginPercent: "" });
    } else {
      const data = await res.json().catch(() => ({}));
      setError(data.error ?? "Falha ao criar regra");
    }
    router.refresh();
  }

  const input = "rounded border border-slate-300 px-2 py-1 text-xs focus:border-emerald-500 focus:outline-none";

  return (
    <div className="space-y-4">
      <Card
        title={`Regras de precificação (${rules.length})`}
        actions={
          <button
            onClick={() => setCreating(!creating)}
            className="flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700"
          >
            <Plus size={13} /> Nova regra
          </button>
        }
      >
        <p className="mb-3 -mt-1 text-xs text-slate-400">
          A regra de menor prioridade numérica vence; empates são resolvidos pela especificidade
          (produto → coleção → marca → subcategoria → categoria → fornecedor → faixa de custo → global).
          Toda alteração fica registrada no histórico e na auditoria.
        </p>

        {creating && (
          <div className="mb-4 grid gap-2 rounded-lg border border-emerald-200 bg-emerald-50/50 p-3 sm:grid-cols-3 lg:grid-cols-6">
            <input className={input} placeholder="Nome da regra" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
            <select className={input} value={draft.type} onChange={(e) => setDraft({ ...draft, type: e.target.value })}>
              {Object.entries(TYPE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
            <input
              className={input}
              placeholder={draft.type === "fornecedor" ? "ID do fornecedor" : draft.type === "faixa_custo" ? "Custo mínimo (R$)" : draft.type === "global" ? "(sem condição)" : "Valor da condição"}
              disabled={draft.type === "global"}
              value={draft.conditionValue}
              onChange={(e) => setDraft({ ...draft, conditionValue: e.target.value })}
            />
            <input className={input} type="number" placeholder="Markup %" value={draft.markupPercent} onChange={(e) => setDraft({ ...draft, markupPercent: e.target.value })} />
            <input className={input} type="number" placeholder="Prioridade" value={draft.priority} onChange={(e) => setDraft({ ...draft, priority: e.target.value })} />
            <div className="flex gap-1.5">
              <input className={input + " flex-1"} type="number" placeholder="Margem mín. %" value={draft.minMarginPercent} onChange={(e) => setDraft({ ...draft, minMarginPercent: e.target.value })} />
              <button onClick={create} disabled={busy === -1} className="rounded bg-emerald-600 px-3 py-1 text-xs font-semibold text-white disabled:opacity-50">
                {busy === -1 ? <Loader2 size={12} className="animate-spin" /> : "Criar"}
              </button>
            </div>
          </div>
        )}
        {error && <p className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>}

        <div className="space-y-2">
          {rules
            .sort((a, b) => a.priority - b.priority)
            .map((rule) => (
              <div key={rule.id} className={clsx("rounded-lg border p-3", rule.active ? "border-slate-200" : "border-slate-100 bg-slate-50 opacity-70")}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-semibold text-slate-800">{rule.name}</p>
                    <Badge className="bg-sky-100 text-sky-700">{TYPE_LABELS[rule.type] ?? rule.type}</Badge>
                    {Object.keys(rule.condition).length > 0 && (
                      <span className="text-[11px] text-slate-400">{JSON.stringify(rule.condition)}</span>
                    )}
                  </div>
                  <label className="flex items-center gap-1.5 text-xs text-slate-500">
                    <input
                      type="checkbox"
                      checked={rule.active}
                      disabled={busy === rule.id}
                      onChange={(e) => patch(rule.id, { active: e.target.checked })}
                    />
                    ativa
                  </label>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-4 text-xs text-slate-600">
                  <label className="flex items-center gap-1.5">
                    Markup
                    <input
                      className={input + " w-16"}
                      type="number"
                      defaultValue={rule.markupPercent}
                      onBlur={(e) => Number(e.target.value) !== rule.markupPercent && patch(rule.id, { markupPercent: e.target.value })}
                    />
                    %
                  </label>
                  <label className="flex items-center gap-1.5">
                    Prioridade
                    <input
                      className={input + " w-14"}
                      type="number"
                      defaultValue={rule.priority}
                      onBlur={(e) => Number(e.target.value) !== rule.priority && patch(rule.id, { priority: e.target.value })}
                    />
                  </label>
                  <label className="flex items-center gap-1.5">
                    Margem mín.
                    <input
                      className={input + " w-14"}
                      type="number"
                      defaultValue={rule.minMarginPercent ?? ""}
                      onBlur={(e) => patch(rule.id, { minMarginPercent: e.target.value })}
                    />
                    %
                  </label>
                  <span>Arredondamento: <strong>{rule.rounding === "x90" ? "R$ x,90" : rule.rounding === "x99" ? "R$ x,99" : rule.rounding}</strong></span>
                  <span>Markup atual: <strong>{formatPercent(rule.markupPercent)}</strong></span>
                  {busy === rule.id && <Loader2 size={12} className="animate-spin text-emerald-600" />}
                </div>
                {(rule.history ?? []).length > 0 && (
                  <details className="mt-2">
                    <summary className="cursor-pointer text-[11px] text-slate-400 hover:text-slate-600">
                      Histórico de alterações ({(rule.history ?? []).length})
                    </summary>
                    <ul className="mt-1 space-y-0.5 text-[11px] text-slate-500">
                      {(rule.history ?? []).map((h, i) => (
                        <li key={i}>
                          {formatDateTime(h.at)} · <strong>{h.user}</strong>: {h.change}
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
              </div>
            ))}
        </div>
      </Card>
    </div>
  );
}
