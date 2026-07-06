import { NextRequest, NextResponse } from "next/server";
import { requirePermission, AuthError } from "@/lib/auth";
import { db } from "@/db";
import { priceRules } from "@/db/schema";
import { audit } from "@/core/audit";
import { nowIso } from "@/lib/format";

export async function POST(request: NextRequest) {
  try {
    const session = await requirePermission("regras.gerenciar");
    const body = await request.json();

    const rule = db
      .insert(priceRules)
      .values({
        name: String(body.name ?? "Nova regra"),
        type: body.type ?? "global",
        condition: body.condition ?? {},
        markupPercent: Number(body.markupPercent ?? 100),
        priority: Number(body.priority ?? 100),
        rounding: body.rounding ?? "x90",
        minMarginPercent: body.minMarginPercent != null && body.minMarginPercent !== "" ? Number(body.minMarginPercent) : null,
        active: body.active !== false,
        history: [{ at: nowIso(), user: session.name, change: "Regra criada" }],
        createdAt: nowIso(),
        updatedAt: nowIso(),
      })
      .returning()
      .get();

    audit({
      userId: session.userId,
      userName: session.name,
      action: "regra.criada",
      entityType: "regra_preco",
      entityId: rule.id,
      after: { name: rule.name, markupPercent: rule.markupPercent },
      detail: `Regra "${rule.name}" criada`,
    });
    return NextResponse.json({ ok: true, rule });
  } catch (error) {
    if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status });
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}
