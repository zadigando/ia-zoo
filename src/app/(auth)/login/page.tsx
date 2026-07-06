"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { PawPrint } from "lucide-react";

const DEMO_USERS = [
  { email: "admin@zoo.com.br", label: "Administrador" },
  { email: "operador@zoo.com.br", label: "Operador de cadastro" },
  { email: "revisor@zoo.com.br", label: "Revisor / Aprovador" },
  { email: "gestor@zoo.com.br", label: "Visualizador / Gestor" },
];

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("operador@zoo.com.br");
  const [password, setPassword] = useState("zoo123");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    setLoading(false);
    if (res.ok) {
      router.push("/");
      router.refresh();
    } else {
      const data = await res.json().catch(() => ({}));
      setError(data.error ?? "Falha no login");
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-emerald-50 via-slate-100 to-sky-50 p-4">
      <div className="w-full max-w-md">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-600 text-white shadow-lg">
            <PawPrint size={30} />
          </div>
          <h1 className="text-2xl font-bold text-slate-900">ZOO AI</h1>
          <p className="text-sm text-slate-500">Automação Inteligente de Cadastro de Produtos</p>
        </div>

        <form onSubmit={submit} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
          <label className="mb-1 block text-sm font-medium text-slate-700">E-mail</label>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="mb-4 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:ring-2 focus:ring-emerald-200 focus:outline-none"
            required
          />
          <label className="mb-1 block text-sm font-medium text-slate-700">Senha</label>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="mb-4 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:ring-2 focus:ring-emerald-200 focus:outline-none"
            required
          />
          {error && <p className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            {loading ? "Entrando…" : "Entrar"}
          </button>
        </form>

        <div className="mt-4 rounded-xl border border-slate-200 bg-white/70 p-4 text-xs text-slate-600">
          <p className="mb-2 font-semibold text-slate-700">Usuários de demonstração (senha: zoo123)</p>
          <div className="grid grid-cols-2 gap-1.5">
            {DEMO_USERS.map((u) => (
              <button
                key={u.email}
                type="button"
                onClick={() => setEmail(u.email)}
                className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-left hover:border-emerald-400"
              >
                <span className="block font-medium text-slate-700">{u.label}</span>
                <span className="text-[11px] text-slate-400">{u.email}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
