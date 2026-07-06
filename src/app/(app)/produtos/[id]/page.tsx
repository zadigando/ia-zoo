import { notFound } from "next/navigation";
import { db } from "@/db";
import {
  products, rawProducts, suppliers, variations, images, erpRegistrations,
  marketplaceReadiness, fieldCorrections, users, batches,
} from "@/db/schema";
import { eq, desc } from "drizzle-orm";
import { findSimilarProducts } from "@/core/knowledge";
import { getSession } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";
import { ProductReview } from "./review";

export const dynamic = "force-dynamic";

export default async function ProductPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getSession();
  const product = db.select().from(products).where(eq(products.id, Number(id))).get();
  if (!product) notFound();

  const raw = product.rawProductId
    ? db.select().from(rawProducts).where(eq(rawProducts.id, product.rawProductId)).get()
    : null;
  const supplier = product.supplierId
    ? db.select().from(suppliers).where(eq(suppliers.id, product.supplierId)).get()
    : null;
  const batch = product.batchId ? db.select().from(batches).where(eq(batches.id, product.batchId)).get() : null;
  const productVariations = db.select().from(variations).where(eq(variations.productId, product.id)).all();
  const productImages = db.select().from(images).where(eq(images.productId, product.id)).all();
  const registrations = db
    .select()
    .from(erpRegistrations)
    .where(eq(erpRegistrations.productId, product.id))
    .orderBy(desc(erpRegistrations.id))
    .all();
  const readiness = db
    .select()
    .from(marketplaceReadiness)
    .where(eq(marketplaceReadiness.productId, product.id))
    .all();
  const corrections = db
    .select({ correction: fieldCorrections, userName: users.name })
    .from(fieldCorrections)
    .leftJoin(users, eq(fieldCorrections.userId, users.id))
    .where(eq(fieldCorrections.productId, product.id))
    .orderBy(desc(fieldCorrections.createdAt))
    .all();
  const similar = findSimilarProducts(product.name, product.reference ?? undefined, product.id);

  const role = session?.role ?? "gestor";
  const permissions = {
    review: hasPermission(role, "produtos.revisar"),
    approve: hasPermission(role, "produtos.aprovar"),
    sendErp: hasPermission(role, "produtos.enviar_erp"),
  };

  return (
    <ProductReview
      product={product}
      raw={raw ?? null}
      supplierName={supplier?.name ?? null}
      batchCode={batch?.code ?? null}
      variations={productVariations}
      images={productImages}
      registrations={registrations}
      readiness={readiness}
      corrections={corrections.map((c) => ({ ...c.correction, userName: c.userName }))}
      similar={similar}
      permissions={permissions}
    />
  );
}
