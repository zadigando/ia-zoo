"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { RotateCcw, Loader2 } from "lucide-react";

export function RetryButton({ productId }: { productId: number }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<string | null>(null);

  async function retry() {
    setBusy(true);
    setResult(null);
    const res = await fetch(`/api/produtos/${productId}/acoes`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ acao: "enviar_erp" }),
    });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    setResult(data.message ?? data.error ?? null);
    router.refresh();
  }

  return (
    <span className="flex items-center gap-2">
      {result && <span className="max-w-56 truncate text-xs text-slate-500">{result}</span>}
      <button
        onClick={retry}
        disabled={busy}
        className="flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
      >
        {busy ? <Loader2 size={12} className="animate-spin" /> : <RotateCcw size={12} />} Tentar novamente
      </button>
    </span>
  );
}
