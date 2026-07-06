"use client";

import { useState, useRef } from "react";
import { useRouter } from "next/navigation";
import { FileText, FileSpreadsheet, Image as ImageIcon, File, Sparkles, X } from "lucide-react";
import { clsx } from "@/lib/clsx";

const STEPS = ["Fornecedor", "Arquivos", "Opções", "Confirmar"];

export function NewBatchWizard({ suppliers }: { suppliers: { id: number; name: string }[] }) {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [supplierId, setSupplierId] = useState<string>("");
  const [files, setFiles] = useState<File[]>([]);
  const [notes, setNotes] = useState("");
  const [autoProcess, setAutoProcess] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  function addFiles(list: FileList | null) {
    if (!list) return;
    setFiles((prev) => [...prev, ...Array.from(list)]);
  }

  function fileIcon(name: string) {
    const ext = name.split(".").pop()?.toLowerCase();
    if (ext === "xml") return <FileText size={15} className="text-emerald-600" />;
    if (ext === "pdf") return <FileText size={15} className="text-red-500" />;
    if (["xlsx", "xls", "csv"].includes(ext ?? "")) return <FileSpreadsheet size={15} className="text-green-600" />;
    if (["jpg", "jpeg", "png", "webp", "svg"].includes(ext ?? "")) return <ImageIcon size={15} className="text-sky-600" />;
    return <File size={15} className="text-slate-400" />;
  }

  async function submit() {
    setSubmitting(true);
    setError(null);
    const form = new FormData();
    if (supplierId) form.set("supplierId", supplierId);
    form.set("notes", notes);
    form.set("autoProcess", String(autoProcess));
    form.set("startNow", "true");
    for (const file of files) form.append("files", file);

    const res = await fetch("/api/lotes", { method: "POST", body: form });
    const data = await res.json().catch(() => ({}));
    setSubmitting(false);
    if (res.ok) {
      router.push(`/lotes/${data.batchId}`);
    } else {
      setError(data.error ?? "Falha ao criar o lote");
    }
  }

  async function createDemo() {
    setSubmitting(true);
    setError(null);
    const res = await fetch("/api/lotes/demo", { method: "POST" });
    const data = await res.json().catch(() => ({}));
    setSubmitting(false);
    if (res.ok) router.push(`/lotes/${data.batchId}`);
    else setError(data.error ?? "Falha ao criar lote de demonstração");
  }

  const counts = {
    xml: files.filter((f) => f.name.toLowerCase().endsWith(".xml")).length,
    docs: files.filter((f) => /\.(pdf|xlsx|xls|csv)$/i.test(f.name)).length,
    imgs: files.filter((f) => /\.(jpe?g|png|webp|svg)$/i.test(f.name)).length,
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
      {/* passos */}
      <div className="flex border-b border-slate-100">
        {STEPS.map((label, i) => (
          <button
            key={label}
            onClick={() => i < step && setStep(i)}
            className={clsx(
              "flex-1 px-3 py-3 text-center text-xs font-semibold",
              i === step ? "border-b-2 border-emerald-600 text-emerald-700" : i < step ? "text-slate-600" : "text-slate-300"
            )}
          >
            {i + 1}. {label}
          </button>
        ))}
      </div>

      <div className="p-6">
        {step === 0 && (
          <div className="space-y-4">
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">Fornecedor do lote</label>
              <select
                value={supplierId}
                onChange={(e) => setSupplierId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
              >
                <option value="">Identificar automaticamente pelo XML</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
              <p className="mt-1 text-xs text-slate-500">
                Informar o fornecedor aplica as regras específicas dele (marca padrão, markup, categorias recorrentes).
              </p>
            </div>
            <div className="rounded-lg border border-dashed border-emerald-300 bg-emerald-50/60 p-4">
              <p className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-emerald-800">
                <Sparkles size={15} /> Só quer ver funcionando?
              </p>
              <p className="mb-3 text-xs text-emerald-700">
                Crie um lote de demonstração com a NF-e de exemplo (variações de cor/tamanho, uma falha de ERP simulada,
                um item de baixa confiança e uma duplicidade) + fotos que serão associadas automaticamente.
              </p>
              <button
                onClick={createDemo}
                disabled={submitting}
                className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                {submitting ? "Criando…" : "Criar lote de demonstração"}
              </button>
            </div>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-3">
            <div
              onClick={() => inputRef.current?.click()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                addFiles(e.dataTransfer.files);
              }}
              className="cursor-pointer rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 p-8 text-center hover:border-emerald-400 hover:bg-emerald-50/40"
            >
              <p className="text-sm font-medium text-slate-700">Arraste os arquivos aqui ou clique para selecionar</p>
              <p className="mt-1 text-xs text-slate-500">XML de NF-e · PDF de nota · Planilha (XLSX/CSV) · Fotos dos produtos</p>
              <input
                ref={inputRef}
                type="file"
                multiple
                accept=".xml,.pdf,.xlsx,.xls,.csv,.jpg,.jpeg,.png,.webp,.svg"
                className="hidden"
                onChange={(e) => addFiles(e.target.files)}
              />
            </div>
            {files.length > 0 && (
              <ul className="max-h-56 space-y-1 overflow-y-auto">
                {files.map((file, i) => (
                  <li key={i} className="flex items-center gap-2 rounded-lg border border-slate-100 bg-white px-3 py-1.5 text-sm">
                    {fileIcon(file.name)}
                    <span className="flex-1 truncate text-slate-700">{file.name}</span>
                    <span className="text-xs text-slate-400">{(file.size / 1024).toFixed(0)} KB</span>
                    <button onClick={() => setFiles(files.filter((_, j) => j !== i))} className="text-slate-400 hover:text-red-500">
                      <X size={14} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <p className="text-xs text-slate-500">
              Dica: nomeie as fotos com a referência do produto (ex.: <code className="rounded bg-slate-100 px-1">K3050-azul-frente.jpg</code>)
              para associação automática.
            </p>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">Observações do lote</label>
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={3}
                placeholder="Ex.: reposição de inverno, prioridade alta…"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
              />
            </div>
            <div className="space-y-2">
              <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-slate-200 p-3 hover:border-emerald-300">
                <input type="radio" checked={autoProcess} onChange={() => setAutoProcess(true)} className="mt-0.5" />
                <span>
                  <span className="block text-sm font-semibold text-slate-800">Processar automaticamente</span>
                  <span className="text-xs text-slate-500">
                    Produtos de alta confiança (≥90%) vão direto para o ConnectStore; os demais aguardam revisão.
                  </span>
                </span>
              </label>
              <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-slate-200 p-3 hover:border-emerald-300">
                <input type="radio" checked={!autoProcess} onChange={() => setAutoProcess(false)} className="mt-0.5" />
                <span>
                  <span className="block text-sm font-semibold text-slate-800">Aguardar revisão humana</span>
                  <span className="text-xs text-slate-500">
                    Todos os produtos ficam na fila de cadastro até um operador aprovar e enviar ao ERP.
                  </span>
                </span>
              </label>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-3">
            <div className="rounded-lg bg-slate-50 p-4 text-sm text-slate-700">
              <p><strong>Fornecedor:</strong> {supplierId ? suppliers.find((s) => String(s.id) === supplierId)?.name : "identificar pelo XML"}</p>
              <p><strong>Arquivos:</strong> {counts.xml} XML · {counts.docs} documento(s) · {counts.imgs} imagem(ns)</p>
              <p><strong>Modo:</strong> {autoProcess ? "processamento automático" : "aguardar revisão"}</p>
              {notes && <p><strong>Observações:</strong> {notes}</p>}
            </div>
            <p className="text-xs text-slate-500">
              Ao iniciar, o sistema lê os documentos, identifica os produtos, enriquece os dados com IA, calcula preços,
              detecta duplicidades e encaminha cada item conforme o nível de confiança.
            </p>
          </div>
        )}

        {error && <p className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

        <div className="mt-6 flex justify-between">
          <button
            onClick={() => setStep(Math.max(0, step - 1))}
            disabled={step === 0}
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-40"
          >
            Voltar
          </button>
          {step < STEPS.length - 1 ? (
            <button
              onClick={() => setStep(step + 1)}
              disabled={step === 1 && files.length === 0}
              className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-40"
            >
              Avançar
            </button>
          ) : (
            <button
              onClick={submit}
              disabled={submitting || files.length === 0}
              className="rounded-lg bg-emerald-600 px-5 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              {submitting ? "Enviando…" : "Iniciar processamento"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
