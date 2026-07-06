import { db } from "@/db";
import { suppliers } from "@/db/schema";
import { eq } from "drizzle-orm";
import { NewBatchWizard } from "./wizard";

export const dynamic = "force-dynamic";

export default function NewBatchPage() {
  const supplierRows = db
    .select({ id: suppliers.id, name: suppliers.name })
    .from(suppliers)
    .where(eq(suppliers.active, true))
    .all();

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <header>
        <h1 className="text-xl font-bold text-slate-900">Novo lote de cadastro</h1>
        <p className="text-sm text-slate-500">
          Envie XML de nota fiscal, PDF, planilha do fornecedor e fotos — o sistema faz o resto
        </p>
      </header>
      <NewBatchWizard suppliers={supplierRows} />
    </div>
  );
}
