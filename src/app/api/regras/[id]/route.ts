import { NextRequest, NextResponse } from "next/server";
import { requirePermission, AuthError } from "@/lib/auth";
import { db } from "@/db";
import { priceRules } from "@/db/schema";
import { eq } from "drizzle-orm";
import { audit } from "@/core/audit";
import { nowIso } from "@/lib/format";

const EDITABLE = ["name", "markupPercent", "priority", "rounding", "minMarginPercent", "active", "condition", "type"];

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await requirePermission("regras.gerenciar");
    const { id } = await params;
    const ruleId = Number(id);
    const body = await request.json();

    const rule = db.select().from(priceRules).where(eq(priceRules.id, ruleId)).get();
    if (!rule) return NextResponse.json({ error: "Regra não encontrada" }, { status: 404 });

    const updates: Record<string, unknown> = { updatedAt: nowIso() };
    const changes: string[] = [];
    const before: Record<string, unknown> = {};
    const after: Record<string, unknown> = {};

    for (const key of EDITABLE) {
      if (!(key in body)) continue;
      const oldValue = (rule as Record<string, unknown>)[key];
      let newValue = body[key];
      if (["markupPercent", "priority"].includes(key)) newValue = Number(newValue);
      if (key === "minMarginPercent") newValue = newValue === "" || newValue == null ? null : Number(newValue);
      if (JSON.stringify(oldValue) === JSON.stringify(newValue)) continue;
      updates[key] = newValue;
      before[key] = oldValue;
      after[key] = newValue;
      changes.push(`${key}: ${JSON.stringify(oldValue)} → ${JSON.stringify(newValue)}`);
    }

    if (changes.length === 0) return NextResponse.json({ ok: true, message: "Nada a alterar" });

    updates.history = [...(rule.history ?? []), { at: nowIso(), user: session.name, change: changes.join("; ") }];
    db.update(priceRules).set(updates).where(eq(priceRules.id, ruleId)).run();

    audit({
      userId: session.userId,
      userName: session.name,
      action: "regra.alterada",
      entityType: "regra_preco",
      entityId: ruleId,
      before,
      after,
      detail: `Regra "${rule.name}" alterada`,
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status });
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}
