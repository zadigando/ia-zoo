import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { hasPermission, ROLE_PERMISSIONS } from "@/lib/rbac";
import { db } from "@/db";
import { users, suppliers, brands, categories, priceRules, settings } from "@/db/schema";
import { isNull, isNotNull } from "drizzle-orm";
import { Card, Badge, Th, Td } from "@/components/ui";
import { ROLE_LABELS } from "@/lib/constants";
import { formatCNPJ, formatDateTime } from "@/lib/format";
import { RulesManager } from "./rules-manager";
import { clsx } from "@/lib/clsx";

export const dynamic = "force-dynamic";

const TABS = [
  { id: "regras", label: "Regras de markup" },
  { id: "usuarios", label: "Usuários e permissões" },
  { id: "fornecedores", label: "Fornecedores" },
  { id: "catalogo", label: "Categorias e marcas" },
  { id: "padroes", label: "Padrões e tabelas" },
  { id: "automacao", label: "Automação e integrações" },
];

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ aba?: string }> }) {
  const session = await getSession();
  if (!session || !hasPermission(session.role, "config.gerenciar")) redirect("/");
  const { aba } = await searchParams;
  const tab = TABS.find((t) => t.id === aba)?.id ?? "regras";

  const settingsMap = new Map(db.select().from(settings).all().map((s) => [s.key, s.value]));

  return (
    <div className="space-y-4">
      <header>
        <h1 className="text-xl font-bold text-slate-900">Configurações</h1>
        <p className="text-sm text-slate-500">Regras comerciais, usuários, fornecedores, padrões e parâmetros de automação</p>
      </header>

      <div className="flex flex-wrap gap-1.5">
        {TABS.map((t) => (
          <Link
            key={t.id}
            href={`/configuracoes?aba=${t.id}`}
            className={clsx(
              "rounded-full border px-3 py-1 text-xs font-medium",
              tab === t.id ? "border-emerald-600 bg-emerald-600 text-white" : "border-slate-200 bg-white text-slate-600 hover:border-slate-400"
            )}
          >
            {t.label}
          </Link>
        ))}
      </div>

      {tab === "regras" && <RulesTab />}
      {tab === "usuarios" && <UsersTab />}
      {tab === "fornecedores" && <SuppliersTab />}
      {tab === "catalogo" && <CatalogTab />}
      {tab === "padroes" && <PatternsTab settingsMap={settingsMap} />}
      {tab === "automacao" && <AutomationTab settingsMap={settingsMap} />}
    </div>
  );
}

function RulesTab() {
  const rules = db.select().from(priceRules).all();
  return <RulesManager rules={rules.map((r) => ({ ...r, condition: r.condition ?? {} }))} />;
}

function UsersTab() {
  const rows = db.select().from(users).all();
  return (
    <div className="space-y-4">
      <Card title={`Usuários (${rows.length})`} className="overflow-x-auto p-0">
        <table className="w-full min-w-[600px]">
          <thead className="border-b border-slate-100 bg-slate-50">
            <tr><Th>Nome</Th><Th>E-mail</Th><Th>Perfil</Th><Th>Status</Th><Th>Criado em</Th></tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((u) => (
              <tr key={u.id}>
                <Td className="font-medium">{u.name}</Td>
                <Td>{u.email}</Td>
                <Td><Badge className="bg-sky-100 text-sky-700">{ROLE_LABELS[u.role]}</Badge></Td>
                <Td>
                  <Badge className={u.status === "ativo" ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-500"}>
                    {u.status}
                  </Badge>
                </Td>
                <Td className="text-xs">{formatDateTime(u.createdAt)}</Td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      <Card title="Permissões por perfil">
        <div className="grid gap-3 text-xs sm:grid-cols-2 lg:grid-cols-4">
          {Object.entries(ROLE_PERMISSIONS).map(([role, permissions]) => (
            <div key={role} className="rounded-lg bg-slate-50 p-3">
              <p className="mb-1.5 font-semibold text-slate-700">{ROLE_LABELS[role]}</p>
              <ul className="space-y-0.5 text-slate-500">
                {permissions.map((p) => <li key={p}>✓ {p}</li>)}
              </ul>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

function SuppliersTab() {
  const rows = db.select().from(suppliers).all();
  return (
    <Card title={`Fornecedores (${rows.length})`}>
      <div className="space-y-3">
        {rows.map((s) => (
          <div key={s.id} className="rounded-lg border border-slate-100 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-semibold text-slate-800">{s.name}</p>
              <Badge className="bg-slate-100 text-slate-600">CNPJ {formatCNPJ(s.cnpj)}</Badge>
            </div>
            <div className="mt-2 grid gap-2 text-xs text-slate-600 sm:grid-cols-3">
              <p><strong>Markup padrão:</strong> {s.defaultMarkup ?? "—"}%</p>
              <p><strong>Categorias recorrentes:</strong> {(s.recurringCategories ?? []).join(", ") || "—"}</p>
              <p><strong>Regras:</strong> {s.rules ? JSON.stringify(s.rules) : "—"}</p>
            </div>
            {s.notes && <p className="mt-1.5 text-xs text-slate-500 italic">{s.notes}</p>}
          </div>
        ))}
      </div>
    </Card>
  );
}

function CatalogTab() {
  const brandRows = db.select().from(brands).all();
  const roots = db.select().from(categories).where(isNull(categories.parentId)).all();
  const subs = db.select().from(categories).where(isNotNull(categories.parentId)).all();
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title={`Marcas (${brandRows.length})`}>
        <div className="flex flex-wrap gap-1.5">
          {brandRows.map((b) => <Badge key={b.id} className="bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200">{b.name}</Badge>)}
        </div>
      </Card>
      <Card title={`Categorias (${roots.length}) e subcategorias (${subs.length})`}>
        <div className="space-y-1.5 text-sm">
          {roots.map((cat) => (
            <div key={cat.id}>
              <span className="font-medium text-slate-700">{cat.name}</span>
              <span className="ml-2 text-xs text-slate-400">
                {subs.filter((s) => s.parentId === cat.id).map((s) => s.name).join(" · ") || "—"}
              </span>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

function PatternsTab({ settingsMap }: { settingsMap: Map<string, unknown> }) {
  const cores = (settingsMap.get("tabela_cores") as string[]) ?? [];
  const tamanhos = (settingsMap.get("tabela_tamanhos") as Record<string, string[]>) ?? {};
  const faixas = (settingsMap.get("faixas_etarias") as string[]) ?? [];
  const nomenclatura = settingsMap.get("padrao_nomenclatura") as { formato?: string; exemplo?: string } | undefined;
  const obrigatorios = (settingsMap.get("erp_campos_obrigatorios") as string[]) ?? [];
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title="Padrão de nomenclatura">
        <p className="text-sm text-slate-700">{nomenclatura?.formato ?? "—"}</p>
        <p className="mt-1 text-xs text-slate-500">Exemplo: {nomenclatura?.exemplo ?? "—"}</p>
      </Card>
      <Card title="Campos obrigatórios do ERP">
        <div className="flex flex-wrap gap-1.5">
          {obrigatorios.map((f) => <Badge key={f} className="bg-red-50 text-red-700 ring-1 ring-red-200">{f}</Badge>)}
        </div>
      </Card>
      <Card title={`Tabela de cores (${cores.length})`}>
        <div className="flex flex-wrap gap-1.5">
          {cores.map((c) => <Badge key={c} className="bg-slate-100 text-slate-600">{c}</Badge>)}
        </div>
      </Card>
      <Card title="Tabelas de tamanhos e faixas etárias">
        <div className="space-y-1.5 text-sm">
          {Object.entries(tamanhos).map(([grade, sizes]) => (
            <p key={grade} className="text-slate-600">
              <strong className="capitalize">{grade}:</strong> {sizes.join(" · ")}
            </p>
          ))}
          <p className="text-slate-600"><strong>Faixas etárias:</strong> {faixas.join(" · ")}</p>
        </div>
      </Card>
    </div>
  );
}

function AutomationTab({ settingsMap }: { settingsMap: Map<string, unknown> }) {
  const confianca = (settingsMap.get("confianca") as { alta?: number; media?: number }) ?? {};
  const automacao = (settingsMap.get("automacao") as Record<string, unknown>) ?? {};
  const integracoes = (settingsMap.get("integracoes") as Record<string, Record<string, unknown>>) ?? {};
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title="Parâmetros de confiança da IA">
        <div className="space-y-1.5 text-sm text-slate-700">
          <p>Alta confiança (segue automaticamente): <strong>≥ {confianca.alta ?? 90}%</strong></p>
          <p>Média confiança (segue com alerta): <strong>≥ {confianca.media ?? 70}%</strong></p>
          <p>Baixa confiança (revisão obrigatória): <strong>&lt; {confianca.media ?? 70}%</strong></p>
          <p className="text-xs text-slate-400">Campo obrigatório ausente ou duplicidade de EAN sempre bloqueiam o envio.</p>
        </div>
      </Card>
      <Card title="Parâmetros de automação">
        <div className="space-y-1.5 text-sm text-slate-700">
          <p>Envio automático ao ERP: <strong>{automacao.envioAutomaticoErp ? "ativado" : "desativado"}</strong></p>
          <p>Máx. tentativas por produto: <strong>{String(automacao.maxTentativasErp ?? 3)}</strong></p>
          <p>Pausar lote com erros: <strong>{automacao.pausarLoteComErros ? "sim" : "não"}</strong></p>
        </div>
      </Card>
      <Card title="Integração ConnectStore (ERP)">
        <div className="space-y-1.5 text-sm text-slate-700">
          <p>Modo: <Badge className="bg-amber-100 text-amber-800">{String(integracoes.connectstore?.modo ?? "simulado")}</Badge></p>
          <p>URL: <code className="rounded bg-slate-100 px-1 text-xs">{String(integracoes.connectstore?.url ?? "—")}</code></p>
          <p className="text-xs text-slate-400">
            O conector atual é simulado (MockConnectStoreConnector). Para produção, implemente a interface
            <code className="mx-1 rounded bg-slate-100 px-1">ErpConnector</code>
            em <code className="rounded bg-slate-100 px-1">src/core/erp</code> com a API ou RPA do ConnectStore real — nenhuma outra parte do sistema muda.
          </p>
        </div>
      </Card>
      <Card title="Provider de IA">
        <div className="space-y-1.5 text-sm text-slate-700">
          <p>
            Provider ativo: <Badge className={process.env.ANTHROPIC_API_KEY ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-600"}>
              {process.env.ANTHROPIC_API_KEY ? "API Anthropic (claude-opus-4-8)" : "Heurística Zoo (offline)"}
            </Badge>
          </p>
          <p className="text-xs text-slate-400">
            Defina <code className="rounded bg-slate-100 px-1">ANTHROPIC_API_KEY</code> no ambiente para ativar o enriquecimento
            via API da Anthropic. Sem a chave, o engine heurístico determinístico assume — e em qualquer falha da API ele
            também é o fallback automático.
          </p>
        </div>
      </Card>
    </div>
  );
}
