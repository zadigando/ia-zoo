"use client";

import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, LabelList,
} from "recharts";

/*
 * Gráficos do painel — paleta validada (dataviz):
 *  - trabalho de ESTADO usa a paleta de status (good/warning/critical) com legenda textual
 *  - trabalho de MAGNITUDE usa um único matiz sequencial (azul)
 * Tinta de texto sempre em tokens de texto, nunca na cor da série.
 */

const STATUS_COLORS = { good: "#0ca30c", warning: "#fab219", critical: "#d03b3b" };
const SEQ_BLUE = "#2a78d6";
const INK_MUTED = "#898781";
const INK_SECONDARY = "#52514e";
const GRID = "#e1e0d9";

function ChartTooltip({ active, payload, label }: { active?: boolean; payload?: { name: string; value: number; color: string }[]; label?: string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-md">
      <p className="mb-1 font-semibold text-slate-800">{label}</p>
      {payload.map((entry) => (
        <p key={entry.name} className="flex items-center gap-1.5 text-slate-600">
          <span className="inline-block h-2 w-2 rounded-sm" style={{ background: entry.color }} />
          {entry.name}: <span className="font-medium text-slate-800">{entry.value}</span>
        </p>
      ))}
    </div>
  );
}

export type BatchStatusDatum = { name: string; Concluídos: number; Pendentes: number; Erros: number };

export function BatchStatusChart({ data }: { data: BatchStatusDatum[] }) {
  return (
    <div>
      <div className="mb-2 flex gap-4 text-xs text-slate-600">
        {[
          ["Concluídos", STATUS_COLORS.good],
          ["Pendentes", STATUS_COLORS.warning],
          ["Erros", STATUS_COLORS.critical],
        ].map(([label, color]) => (
          <span key={label} className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: color }} /> {label}
          </span>
        ))}
      </div>
      <ResponsiveContainer width="100%" height={data.length * 44 + 30}>
        <BarChart data={data} layout="vertical" margin={{ top: 0, right: 24, bottom: 0, left: 0 }}>
          <CartesianGrid horizontal={false} stroke={GRID} />
          <XAxis type="number" tick={{ fontSize: 11, fill: INK_MUTED }} axisLine={{ stroke: "#c3c2b7" }} tickLine={false} allowDecimals={false} />
          <YAxis type="category" dataKey="name" width={110} tick={{ fontSize: 11, fill: INK_SECONDARY }} axisLine={false} tickLine={false} />
          <Tooltip content={<ChartTooltip />} cursor={{ fill: "rgba(11,11,11,0.04)" }} />
          <Bar dataKey="Concluídos" stackId="s" fill={STATUS_COLORS.good} barSize={16} stroke="#ffffff" strokeWidth={1} />
          <Bar dataKey="Pendentes" stackId="s" fill={STATUS_COLORS.warning} barSize={16} stroke="#ffffff" strokeWidth={1} />
          <Bar dataKey="Erros" stackId="s" fill={STATUS_COLORS.critical} barSize={16} radius={[0, 4, 4, 0]} stroke="#ffffff" strokeWidth={1} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function CommonErrorsChart({ data }: { data: { reason: string; count: number }[] }) {
  const truncated = data.map((d) => ({
    ...d,
    short: d.reason.length > 42 ? d.reason.slice(0, 42) + "…" : d.reason,
  }));
  return (
    <ResponsiveContainer width="100%" height={Math.max(truncated.length * 40 + 30, 120)}>
      <BarChart data={truncated} layout="vertical" margin={{ top: 0, right: 32, bottom: 0, left: 0 }}>
        <CartesianGrid horizontal={false} stroke={GRID} />
        <XAxis type="number" tick={{ fontSize: 11, fill: INK_MUTED }} axisLine={{ stroke: "#c3c2b7" }} tickLine={false} allowDecimals={false} />
        <YAxis type="category" dataKey="short" width={230} tick={{ fontSize: 11, fill: INK_SECONDARY }} axisLine={false} tickLine={false} />
        <Tooltip content={<ChartTooltip />} cursor={{ fill: "rgba(11,11,11,0.04)" }} />
        <Bar dataKey="count" name="Ocorrências" fill={SEQ_BLUE} barSize={14} radius={[0, 4, 4, 0]}>
          <LabelList dataKey="count" position="right" style={{ fontSize: 11, fill: INK_SECONDARY }} />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
