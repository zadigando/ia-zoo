"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard, Package, Boxes, AlertTriangle, BarChart3, BookOpen,
  Store, ScrollText, Settings, LogOut, PawPrint, Upload,
} from "lucide-react";
import { clsx } from "@/lib/clsx";
import { ROLE_LABELS } from "@/lib/constants";

const NAV = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/lotes/novo", label: "Novo lote", icon: Upload, roles: ["admin", "operador"] },
  { href: "/lotes", label: "Fila de lotes", icon: Boxes },
  { href: "/produtos", label: "Produtos", icon: Package },
  { href: "/erros", label: "Erros e pendências", icon: AlertTriangle },
  { href: "/relatorios", label: "Relatórios", icon: BarChart3 },
  { href: "/conhecimento", label: "Conhecimento", icon: BookOpen },
  { href: "/marketplaces", label: "Marketplaces", icon: Store },
  { href: "/logs", label: "Logs e auditoria", icon: ScrollText },
  { href: "/configuracoes", label: "Configurações", icon: Settings, roles: ["admin"] },
];

export function Sidebar({ userName, role }: { userName: string; role: string }) {
  const pathname = usePathname();
  const router = useRouter();

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  return (
    <aside className="sticky top-0 flex h-screen w-60 shrink-0 flex-col border-r border-slate-200 bg-white">
      <div className="flex items-center gap-2.5 px-5 py-5">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-600 text-white">
          <PawPrint size={20} />
        </div>
        <div>
          <p className="text-sm leading-tight font-bold text-slate-900">ZOO AI</p>
          <p className="text-[11px] leading-tight text-slate-500">Cadastro inteligente</p>
        </div>
      </div>

      <nav className="flex-1 space-y-0.5 overflow-y-auto px-3">
        {NAV.filter((item) => !item.roles || item.roles.includes(role)).map((item) => {
          const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={clsx(
                "flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                active ? "bg-emerald-50 text-emerald-700" : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
              )}
            >
              <Icon size={17} strokeWidth={active ? 2.4 : 2} />
              {item.label}
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-slate-100 p-4">
        <p className="truncate text-sm font-semibold text-slate-800">{userName}</p>
        <p className="mb-2 text-xs text-slate-500">{ROLE_LABELS[role] ?? role}</p>
        <button
          onClick={logout}
          className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
        >
          <LogOut size={13} /> Sair
        </button>
      </div>
    </aside>
  );
}
