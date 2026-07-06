import { NextRequest, NextResponse } from "next/server";
import { requirePermission, AuthError } from "@/lib/auth";
import { db } from "@/db";
import { products, priceRules, batches } from "@/db/schema";
import { eq } from "drizzle-orm";
import { sendProductToErp } from "@/core/erp";
import { getAiProvider } from "@/core/enrichment";
import { getEnrichmentContext } from "@/core/knowledge";
import { computePrice, type PricingRule } from "@/core/pricing";
import { generateContent } from "@/core/content";
import { audit } from "@/core/audit";
import { nowIso } from "@/lib/format";

type Acao = "aprovar" | "reprovar" | "duplicado" | "reprocessar_ia" | "enviar_erp";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const productId = Number(id);
    const { acao, motivo } = (await request.json()) as { acao: Acao; motivo?: string };

    const product = db.select().from(products).where(eq(products.id, productId)).get();
    if (!product) return NextResponse.json({ error: "Produto não encontrado" }, { status: 404 });

    switch (acao) {
      case "aprovar": {
        const session = await requirePermission("produtos.aprovar");
        db.update(products)
          .set({ status: "aprovado", updatedAt: nowIso() })
          .where(eq(products.id, productId))
          .run();
        decrementPending(product.batchId);
        audit({ userId: session.userId, userName: session.name, action: "produto.aprovado", entityType: "produto", entityId: productId });
        return NextResponse.json({ ok: true, message: "Produto aprovado — pronto para envio ao ERP" });
      }

      case "reprovar": {
        const session = await requirePermission("produtos.aprovar");
        db.update(products)
          .set({
            status: "bloqueado",
            updatedAt: nowIso(),
            pendingIssues: [
              ...(product.pendingIssues ?? []),
              { severity: "error" as const, message: `Reprovado na revisão: ${motivo ?? "sem motivo informado"}`, step: "revisao" },
            ],
          })
          .where(eq(products.id, productId))
          .run();
        audit({ userId: session.userId, userName: session.name, action: "produto.reprovado", entityType: "produto", entityId: productId, detail: motivo });
        return NextResponse.json({ ok: true, message: "Produto reprovado e bloqueado" });
      }

      case "duplicado": {
        const session = await requirePermission("produtos.revisar");
        db.update(products)
          .set({ status: "duplicado", updatedAt: nowIso() })
          .where(eq(products.id, productId))
          .run();
        audit({ userId: session.userId, userName: session.name, action: "produto.marcado_duplicado", entityType: "produto", entityId: productId });
        return NextResponse.json({ ok: true, message: "Produto marcado como duplicado" });
      }

      case "reprocessar_ia": {
        const session = await requirePermission("produtos.revisar");
        db.update(products).set({ status: "reprocessando", updatedAt: nowIso() }).where(eq(products.id, productId)).run();

        const context = getEnrichmentContext({
          supplierId: product.supplierId,
          description: product.name,
          reference: product.reference ?? undefined,
        });
        const enrichment = await getAiProvider().enrichProduct({
          description: (product.aiSuggestions?.originalDescription as string) ?? product.name,
          reference: product.reference ?? undefined,
          barcode: product.barcode ?? undefined,
          ncm: product.ncm ?? undefined,
          unitCost: product.cost,
          context,
        });

        const rules: PricingRule[] = db.select().from(priceRules).where(eq(priceRules.active, true)).all()
          .map((r) => ({ ...r, condition: r.condition ?? null }));
        const breakdown = computePrice(rules, {
          cost: product.cost,
          supplierId: product.supplierId,
          category: enrichment.fields.category,
          subcategory: enrichment.fields.subcategory,
          brand: enrichment.fields.brand,
          collection: enrichment.fields.collection,
          reference: product.reference,
        });
        const content = generateContent(enrichment.fields, {
          reference: product.reference ?? undefined,
          ncm: product.ncm ?? undefined,
        });

        db.update(products)
          .set({
            status: "aguardando_revisao",
            aiSuggestions: {
              fields: enrichment.fields as unknown as Record<string, unknown>,
              notes: enrichment.notes,
              provider: enrichment.provider,
            },
            fieldConfidence: enrichment.fieldConfidence,
            price: breakdown.finalPrice,
            priceBreakdown: breakdown,
            description: content.description,
            title: content.title,
            shortTitle: content.shortTitle,
            seo: content.seo,
            updatedAt: nowIso(),
          })
          .where(eq(products.id, productId))
          .run();

        audit({ userId: session.userId, userName: session.name, action: "produto.reprocessado_ia", entityType: "produto", entityId: productId });
        return NextResponse.json({ ok: true, message: "Sugestões da IA regeradas — revisar novamente" });
      }

      case "enviar_erp": {
        const session = await requirePermission("produtos.enviar_erp");
        if (!["aprovado", "erro_cadastro", "aguardando_revisao"].includes(product.status)) {
          return NextResponse.json(
            { error: `Produto com status "${product.status}" não pode ser enviado ao ERP` },
            { status: 409 }
          );
        }
        const result = await sendProductToErp(productId, { userId: session.userId, userName: session.name });
        return NextResponse.json(result.success ? { ok: true, message: result.message } : { error: result.message }, {
          status: result.success ? 200 : 422,
        });
      }

      default:
        return NextResponse.json({ error: `Ação desconhecida: ${acao}` }, { status: 400 });
    }
  } catch (error) {
    if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status });
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}

function decrementPending(batchId: number | null): void {
  if (!batchId) return;
  const batch = db.select().from(batches).where(eq(batches.id, batchId)).get();
  if (batch && batch.pendingCount > 0) {
    db.update(batches).set({ pendingCount: batch.pendingCount - 1 }).where(eq(batches.id, batchId)).run();
  }
}
