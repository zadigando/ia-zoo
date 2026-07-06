"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Pause, Play, RotateCcw, XCircle, Download } from "lucide-react";
import { BATCH_STATUS_LABELS } from "@/lib/constants";

/** Acompanha o lote em tempo real via polling e atualiza a página */
export function BatchMonitor({ batchId, initialStatus }: { batchId: number; initialStatus: string }) {
  const router = useRouter();
  const [status, setStatus] = useState(initialStatus);
  const [counts, setCounts] = useState<{ total: number; done: number; pending: number; errors: number } | null>(null);
  const lastRefresh = useRef(0);

  useEffect(() => {
    let stopped = false;
    async function tick() {
      if (stopped) return;
      try {
        const res = await fetch(`/api/lotes/${batchId}`);
        if (res.ok) {
          const data = await res.json();
          setStatus(data.batch.status);
          setCounts({
            total: data.batch.totalProducts,
            done: data.batch.doneCount,
            pending: data.batch.pendingCount,
            errors: data.batch.errorCount,
          });
          // atualiza a parte server-rendered periodicamente e ao terminar
          const finished = !data.running && !["em_leitura", "em_processamento", "criado", "arquivos_enviados"].includes(data.batch.status);
          if (finished) {
            router.refresh();
            stopped = true;
            return;
          }
          if (Date.now() - lastRefresh.current > 4000) {
            lastRefresh.current = Date.now();
            router.refresh();
          }
        }
      } catch {
        /* tenta de novo no próximo tick */
      }
      if (!stopped) setTimeout(tick, 1500);
    }
    tick();
    return () => {
      stopped = true;
    };
  }, [batchId, router]);

  return (
    <div className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3">
      <Loader2 className="animate-spin text-emerald-600" size={18} />
      <div className="text-sm text-emerald-800">
        <span className="font-semibold">{BATCH_STATUS_LABELS[status as keyof typeof BATCH_STATUS_LABELS] ?? status}</span>
        {counts && (
          <span className="ml-2 text-emerald-700">
            {counts.done} concluído(s) · {counts.pending} pendente(s) · {counts.errors} erro(s) de {counts.total}
          </span>
        )}
      </div>
    </div>
  );
}

export function BatchActions({
  batchId,
  status,
  canManage,
  canExport,
}: {
  batchId: number;
  status: string;
  canManage: boolean;
  canExport: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function act(acao: string, confirmText?: string) {
    if (confirmText && !window.confirm(confirmText)) return;
    setBusy(acao);
    setMessage(null);
    const res = await fetch(`/api/lotes/${batchId}/acoes`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ acao }),
    });
    const data = await res.json().catch(() => ({}));
    setBusy(null);
    setMessage(data.message ?? data.error ?? null);
    router.refresh();
  }

  const running = ["em_leitura", "em_processamento"].includes(status);
  const btn =
    "flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40";

  return (
    <div className="flex flex-col items-end gap-1.5">
      <div className="flex flex-wrap gap-1.5">
        {canManage && ["criado", "arquivos_enviados"].includes(status) && (
          <button className={btn} disabled={busy !== null} onClick={() => act("processar")}>
            <Play size={13} /> Processar
          </button>
        )}
        {canManage && running && (
          <button className={btn} disabled={busy !== null} onClick={() => act("pausar")}>
            <Pause size={13} /> Pausar
          </button>
        )}
        {canManage && status === "pausado" && (
          <button className={btn} disabled={busy !== null} onClick={() => act("retomar")}>
            <Play size={13} /> Retomar
          </button>
        )}
        {canManage && !running && !["criado", "arquivos_enviados"].includes(status) && (
          <button
            className={btn}
            disabled={busy !== null}
            onClick={() => act("reprocessar", "Reprocessar o lote descarta os produtos gerados e refaz todo o processamento. Continuar?")}
          >
            <RotateCcw size={13} /> Reprocessar
          </button>
        )}
        {canManage && !["cancelado", "concluido"].includes(status) && (
          <button
            className={btn + " !text-red-600"}
            disabled={busy !== null}
            onClick={() => act("cancelar", "Cancelar o lote interrompe o processamento. Continuar?")}
          >
            <XCircle size={13} /> Cancelar
          </button>
        )}
        {canExport && (
          <a className={btn} href={`/api/lotes/${batchId}/relatorio?format=csv`}>
            <Download size={13} /> Exportar CSV
          </a>
        )}
      </div>
      {message && <p className="text-xs text-slate-500">{message}</p>}
    </div>
  );
}
