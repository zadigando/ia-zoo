/**
 * Seed de demonstração — dados fictícios realistas de moda/varejo.
 * Usa os módulos reais do sistema (enriquecimento, precificação, conteúdo,
 * validação) para gerar produtos consistentes em todos os status.
 *
 * Executar: npm run db:seed  (após npm run db:push)
 */
import fs from "fs";
import path from "path";
import { sql } from "drizzle-orm";
import { db } from "./index";
import {
  users, suppliers, brands, categories, batches, documents, rawProducts, products,
  variations, images, priceRules, knowledgeEntries, fieldCorrections, erpRegistrations,
  marketplaceReadiness, auditLogs, settings,
} from "./schema";
import { hashPassword } from "@/lib/auth";
import { HeuristicAiProvider } from "@/core/enrichment";
import { getEnrichmentContext } from "@/core/knowledge";
import { computePrice, type PricingRule } from "@/core/pricing";
import { generateContent } from "@/core/content";
import { validateProduct } from "@/core/validation";
import { generateMarketplaceReadiness } from "@/core/marketplace";
import type { ProductStatus, BatchLog } from "./schema";

const now = Date.now();
const iso = (offsetMs = 0) => new Date(now + offsetMs).toISOString();
const DAY = 86400000;
const HOUR = 3600000;

const COLOR_HEX: Record<string, string> = {
  Azul: "#2563eb", "Azul Marinho": "#1e3a5f", Vermelho: "#dc2626", Verde: "#16a34a",
  Amarelo: "#eab308", Rosa: "#ec4899", Preto: "#1f2937", Branco: "#e5e7eb",
  Cinza: "#6b7280", "Cinza Mescla": "#9ca3af", Vinho: "#7f1d1d", Bege: "#d6c7a1",
  Marrom: "#78350f", Laranja: "#ea580c", Lilás: "#a78bfa", Pink: "#db2777",
};

async function main() {
  console.log("→ Limpando tabelas…");
  for (const table of [
    auditLogs, marketplaceReadiness, erpRegistrations, fieldCorrections, knowledgeEntries,
    images, variations, products, rawProducts, documents, batches, priceRules,
    categories, brands, suppliers, users, settings,
  ]) {
    db.delete(table).run();
  }

  // ── Usuários ────────────────────────────────────────────────
  console.log("→ Usuários…");
  const password = hashPassword("zoo123");
  const [admin, operador, revisor] = db
    .insert(users)
    .values([
      { name: "Ana Almeida", email: "admin@zoo.com.br", passwordHash: password, role: "admin", createdAt: iso(-90 * DAY) },
      { name: "Otávio Nunes", email: "operador@zoo.com.br", passwordHash: password, role: "operador", createdAt: iso(-60 * DAY) },
      { name: "Renata Prado", email: "revisor@zoo.com.br", passwordHash: password, role: "revisor", createdAt: iso(-60 * DAY) },
      { name: "Gustavo Lima", email: "gestor@zoo.com.br", passwordHash: password, role: "gestor", createdAt: iso(-45 * DAY) },
    ])
    .returning()
    .all();

  // ── Fornecedores ────────────────────────────────────────────
  console.log("→ Fornecedores…");
  const [estrela, valeVerde, horizonte] = db
    .insert(suppliers)
    .values([
      {
        name: "Malharia Estrela do Sul LTDA",
        cnpj: "12345678000190",
        defaultMarkup: 120,
        rules: { brand: "Estrela do Sul", defaultAgeGroup: "Infantil" },
        recurringCategories: ["Camisetas", "Moletons", "Conjuntos"],
        notes: "Especializada em malha infantil. Referências iniciam com K. Grade padrão 04-16.",
        createdAt: iso(-80 * DAY),
      },
      {
        name: "Confecções Vale Verde S.A.",
        cnpj: "98765432000110",
        defaultMarkup: 150,
        rules: { brand: "Vale Verde" },
        recurringCategories: ["Camisas", "Calças", "Vestidos"],
        notes: "Moda adulta casual. Envia planilha complementar com cores e grades.",
        createdAt: iso(-75 * DAY),
      },
      {
        name: "Calçados Horizonte EIRELI",
        cnpj: "45678912000133",
        defaultMarkup: 110,
        rules: { brand: "Horizonte" },
        recurringCategories: ["Calçados", "Acessórios"],
        notes: "Calçados e acessórios. Numeração 33-44. EAN sempre presente.",
        createdAt: iso(-70 * DAY),
      },
    ])
    .returning()
    .all();

  // ── Marcas ──────────────────────────────────────────────────
  console.log("→ Marcas…");
  db.insert(brands)
    .values(
      [
        "Estrela do Sul", "Vale Verde", "Horizonte", "UrbanZoo", "Kids Aventura",
        "Bella Fio", "Denim BR", "Trilha & Cia", "Onda Sul", "Maré Alta",
      ].map((name) => ({ name, createdAt: iso(-80 * DAY) }))
    )
    .run();

  // ── Categorias e subcategorias ──────────────────────────────
  console.log("→ Categorias…");
  const rootCategories = [
    "Camisetas", "Camisas", "Calças", "Bermudas e Shorts", "Vestidos", "Moletons",
    "Jaquetas e Casacos", "Calçados", "Moda Íntima", "Acessórios", "Bebê", "Pijamas", "Conjuntos",
  ];
  const rootRows = db
    .insert(categories)
    .values(rootCategories.map((name) => ({ name, createdAt: iso(-80 * DAY) })))
    .returning()
    .all();
  const rootId = (name: string) => rootRows.find((r) => r.name === name)!.id;
  db.insert(categories)
    .values([
      { name: "Regatas", parentId: rootId("Camisetas"), createdAt: iso(-80 * DAY) },
      { name: "Manga Longa", parentId: rootId("Camisetas"), createdAt: iso(-80 * DAY) },
      { name: "Polo", parentId: rootId("Camisas"), createdAt: iso(-80 * DAY) },
      { name: "Jeans", parentId: rootId("Calças"), createdAt: iso(-80 * DAY) },
      { name: "Leggings", parentId: rootId("Calças"), createdAt: iso(-80 * DAY) },
      { name: "Bermudas", parentId: rootId("Bermudas e Shorts"), createdAt: iso(-80 * DAY) },
      { name: "Shorts", parentId: rootId("Bermudas e Shorts"), createdAt: iso(-80 * DAY) },
      { name: "Blusões", parentId: rootId("Moletons"), createdAt: iso(-80 * DAY) },
      { name: "Tênis", parentId: rootId("Calçados"), createdAt: iso(-80 * DAY) },
      { name: "Sandálias", parentId: rootId("Calçados"), createdAt: iso(-80 * DAY) },
      { name: "Chinelos", parentId: rootId("Calçados"), createdAt: iso(-80 * DAY) },
      { name: "Meias", parentId: rootId("Acessórios"), createdAt: iso(-80 * DAY) },
      { name: "Bonés", parentId: rootId("Acessórios"), createdAt: iso(-80 * DAY) },
      { name: "Cuecas", parentId: rootId("Moda Íntima"), createdAt: iso(-80 * DAY) },
      { name: "Calcinhas", parentId: rootId("Moda Íntima"), createdAt: iso(-80 * DAY) },
      { name: "Bodies", parentId: rootId("Bebê"), createdAt: iso(-80 * DAY) },
    ])
    .run();

  // ── Regras de preço ─────────────────────────────────────────
  console.log("→ Regras de markup…");
  const ruleRows = db
    .insert(priceRules)
    .values([
      {
        name: "Markup padrão Zoo (120%)",
        type: "global", condition: {}, markupPercent: 120, priority: 100, rounding: "x90",
        minMarginPercent: 45, active: true,
        history: [{ at: iso(-80 * DAY), user: "Ana Almeida", change: "Regra criada com markup 120%" }],
        createdAt: iso(-80 * DAY), updatedAt: iso(-80 * DAY),
      },
      {
        name: "Calçados (110%)",
        type: "categoria", condition: { category: "Calçados" }, markupPercent: 110, priority: 50,
        rounding: "x90", minMarginPercent: 40, active: true,
        history: [{ at: iso(-70 * DAY), user: "Ana Almeida", change: "Regra criada" }],
        createdAt: iso(-70 * DAY), updatedAt: iso(-70 * DAY),
      },
      {
        name: "Fornecedor Vale Verde (150%)",
        type: "fornecedor", condition: { supplierId: valeVerde.id }, markupPercent: 150, priority: 40,
        rounding: "x90", minMarginPercent: 50, active: true,
        history: [
          { at: iso(-70 * DAY), user: "Ana Almeida", change: "Regra criada com markup 140%" },
          { at: iso(-30 * DAY), user: "Ana Almeida", change: "Markup ajustado de 140% para 150%" },
        ],
        createdAt: iso(-70 * DAY), updatedAt: iso(-30 * DAY),
      },
      {
        name: "Custo alto — acima de R$ 80 (90%)",
        type: "faixa_custo", condition: { minCost: 80 }, markupPercent: 90, priority: 60,
        rounding: "x90", minMarginPercent: 35, active: true,
        history: [{ at: iso(-50 * DAY), user: "Ana Almeida", change: "Regra criada" }],
        createdAt: iso(-50 * DAY), updatedAt: iso(-50 * DAY),
      },
      {
        name: "Exceção — Blusão UrbanZoo UZ-9012 (130%)",
        type: "produto", condition: { productReference: "UZ-9012" }, markupPercent: 130, priority: 10,
        rounding: "x90", minMarginPercent: null, active: true,
        history: [{ at: iso(-20 * DAY), user: "Ana Almeida", change: "Exceção criada para campanha de inverno" }],
        createdAt: iso(-20 * DAY), updatedAt: iso(-20 * DAY),
      },
    ])
    .returning()
    .all();
  const activeRules: PricingRule[] = ruleRows.map((r) => ({ ...r, condition: r.condition ?? null }));

  // ── Configurações ───────────────────────────────────────────
  console.log("→ Configurações…");
  db.insert(settings)
    .values([
      { key: "confianca", value: { alta: 90, media: 70 }, updatedAt: iso(-80 * DAY) },
      {
        key: "erp_campos_obrigatorios",
        value: ["name", "category", "reference", "ncm", "cost", "price"],
        updatedAt: iso(-80 * DAY),
      },
      {
        key: "automacao",
        value: { envioAutomaticoErp: true, maxTentativasErp: 3, pausarLoteComErros: false },
        updatedAt: iso(-80 * DAY),
      },
      {
        key: "tabela_cores",
        value: ["Preto", "Branco", "Azul", "Azul Marinho", "Vermelho", "Verde", "Amarelo", "Rosa", "Pink", "Cinza", "Cinza Mescla", "Bege", "Marrom", "Roxo", "Lilás", "Laranja", "Vinho", "Off White"],
        updatedAt: iso(-80 * DAY),
      },
      {
        key: "tabela_tamanhos",
        value: {
          adulto: ["PP", "P", "M", "G", "GG", "XG"],
          infantil: ["1", "2", "3", "4", "6", "8", "10", "12", "14", "16"],
          calcados: ["33", "34", "35", "36", "37", "38", "39", "40", "41", "42", "43", "44"],
          bebe: ["RN", "P", "M", "G"],
        },
        updatedAt: iso(-80 * DAY),
      },
      {
        key: "faixas_etarias",
        value: ["Bebê", "Infantil", "Juvenil", "Adulto"],
        updatedAt: iso(-80 * DAY),
      },
      {
        key: "padrao_nomenclatura",
        value: { formato: "[Tipo] [Faixa etária] [Gênero] [Atributos] [Cor]", exemplo: "Camiseta Infantil Menino Manga Curta Azul" },
        updatedAt: iso(-80 * DAY),
      },
      {
        key: "integracoes",
        value: { connectstore: { modo: "simulado", url: "https://erp.connectstore.example", usuario: "zoo_automacao" }, anthropic: { ativo: false } },
        updatedAt: iso(-80 * DAY),
      },
    ])
    .run();

  // ── Banco de conhecimento (padrões) ─────────────────────────
  console.log("→ Banco de conhecimento…");
  db.insert(knowledgeEntries)
    .values([
      { type: "padrao_titulo", key: "titulo_padrao", content: { padrao: "[Nome comercial] - [Marca] (Ref. [Referência])" }, source: "seed", confidence: 95, createdAt: iso(-80 * DAY) },
      { type: "padrao_descricao", key: "descricao_padrao", content: { padrao: "Abertura com nome+marca, material, público, coleção e CTA da Zoo" }, source: "seed", confidence: 95, createdAt: iso(-80 * DAY) },
      { type: "padrao_seo", key: "seo_padrao", content: { metaTitle: "[Nome] | Zoo", metaDescriptionMax: 160, slug: "nome-marca-referencia" }, source: "seed", confidence: 95, createdAt: iso(-80 * DAY) },
      { type: "regra_fornecedor", key: "MALHARIA ESTRELA DO SUL", content: { marca: "Estrela do Sul", faixaEtaria: "Infantil", refPrefixo: "K" }, source: "seed", confidence: 92, createdAt: iso(-75 * DAY) },
      { type: "atributo", key: "MC", content: { atributo: "Manga", valor: "Curta" }, source: "seed", confidence: 95, createdAt: iso(-80 * DAY) },
      { type: "atributo", key: "ML", content: { atributo: "Manga", valor: "Longa" }, source: "seed", confidence: 95, createdAt: iso(-80 * DAY) },
    ])
    .run();

  // ══════════════════════════════════════════════════════════
  //  LOTES + PRODUTOS
  // ══════════════════════════════════════════════════════════
  const enricher = new HeuristicAiProvider();
  const seedImagesDir = path.join(process.cwd(), "data", "uploads", "seed");
  fs.mkdirSync(seedImagesDir, { recursive: true });

  type SeedItem = {
    description: string;
    reference: string;
    barcode?: string;
    ncm: string;
    quantity: number;
    unitCost: number;
    targetStatus: ProductStatus;
    extra?: Record<string, string>;
    variations?: { color: string; size: string; stock: number; barcode?: string }[];
    imageColors?: string[]; // gera SVGs placeholder nessas cores
    erpError?: string;
    forceIssues?: { severity: "warning" | "error" | "critical"; message: string; suggestion?: string; step?: string; field?: string }[];
    forceConfidence?: number;
  };

  async function seedBatch(input: {
    code: string;
    supplierId: number;
    supplierName: string;
    userId: number;
    status: typeof batches.$inferSelect.status;
    createdOffset: number;
    durationMs: number | null;
    autoProcess?: boolean;
    notes?: string;
    docFiles: { type: "xml" | "planilha" | "pdf"; fileName: string; invoiceNumber?: string }[];
    items: SeedItem[];
    logs: BatchLog[];
  }) {
    const createdAt = iso(input.createdOffset);
    const done = input.items.filter((i) => ["cadastrado", "pronto_marketplace"].includes(i.targetStatus)).length;
    const err = input.items.filter((i) => ["erro_cadastro", "bloqueado"].includes(i.targetStatus)).length;
    const pending = input.items.filter((i) =>
      ["aguardando_revisao", "duplicado", "aguardando_imagens"].includes(i.targetStatus)
    ).length;

    const batch = db
      .insert(batches)
      .values({
        code: input.code,
        supplierId: input.supplierId,
        status: input.status,
        autoProcess: input.autoProcess ?? true,
        notes: input.notes,
        totalProducts: input.items.length,
        doneCount: done,
        errorCount: err,
        pendingCount: pending,
        userId: input.userId,
        createdAt,
        startedAt: input.durationMs != null ? iso(input.createdOffset + 60000) : null,
        finishedAt: input.durationMs != null ? iso(input.createdOffset + 60000 + input.durationMs) : null,
        totalTimeMs: input.durationMs,
        logs: input.logs,
      })
      .returning()
      .get();

    const docRows = db
      .insert(documents)
      .values(
        input.docFiles.map((f) => ({
          batchId: batch.id,
          type: f.type,
          fileName: f.fileName,
          filePath: `fixtures/${f.fileName}`,
          fileSize: 4096,
          supplierName: input.supplierName,
          invoiceNumber: f.invoiceNumber,
          invoiceDate: createdAt,
          readStatus: "lido" as const,
          extractedData: { productCount: input.items.length },
          createdAt,
        }))
      )
      .returning()
      .all();

    for (const item of input.items) {
      const raw = db
        .insert(rawProducts)
        .values({
          batchId: batch.id,
          documentId: docRows[0].id,
          originalDescription: item.description,
          code: item.reference,
          reference: item.reference,
          barcode: item.barcode,
          ncm: item.ncm,
          cfop: "5102",
          unit: "UN",
          quantity: item.quantity,
          unitCost: item.unitCost,
          totalCost: +(item.quantity * item.unitCost).toFixed(2),
          fiscalData: { extra: item.extra },
          sourceType: "xml",
          createdAt,
        })
        .returning()
        .get();

      const context = getEnrichmentContext({
        supplierId: input.supplierId,
        description: item.description,
        reference: item.reference,
      });
      const enrichment = await enricher.enrichProduct({
        description: item.description,
        reference: item.reference,
        barcode: item.barcode,
        ncm: item.ncm,
        unitCost: item.unitCost,
        extra: item.extra,
        context,
      });
      const { fields, fieldConfidence } = enrichment;

      const breakdown = computePrice(activeRules, {
        cost: item.unitCost,
        supplierId: input.supplierId,
        category: fields.category,
        subcategory: fields.subcategory,
        brand: fields.brand,
        collection: fields.collection,
        reference: item.reference,
      });
      const content = generateContent(fields, { reference: item.reference, ncm: item.ncm });
      const validation = validateProduct({
        name: fields.name,
        category: fields.category,
        reference: item.reference,
        barcode: item.barcode,
        ncm: item.ncm,
        cost: item.unitCost,
        priceBreakdown: breakdown,
        fieldConfidence,
        hasImages: Boolean(item.imageColors?.length),
        existingProducts: [],
      });

      const isParent = Boolean(item.variations?.length);
      const totalStock = isParent
        ? item.variations!.reduce((sum, v) => sum + v.stock, 0)
        : Math.round(item.quantity);

      const issues = [...validation.issues, ...(item.forceIssues ?? [])];
      const confidence = item.forceConfidence ?? validation.confidence;

      const product = db
        .insert(products)
        .values({
          rawProductId: raw.id,
          batchId: batch.id,
          supplierId: input.supplierId,
          name: fields.name,
          shortTitle: content.shortTitle,
          title: content.title,
          description: content.description,
          techDescription: content.techDescription,
          benefits: content.benefits,
          features: content.features,
          brand: fields.brand,
          model: fields.model,
          category: fields.category,
          subcategory: fields.subcategory,
          gender: fields.gender,
          ageGroup: fields.ageGroup,
          collection: fields.collection,
          season: fields.season,
          color: isParent ? null : fields.color,
          size: isParent ? null : fields.size,
          material: fields.material,
          targetAudience: fields.targetAudience,
          attributes: fields.attributes,
          reference: item.reference,
          barcode: item.barcode,
          ncm: item.ncm,
          cost: item.unitCost,
          price: breakdown.finalPrice,
          priceBreakdown: breakdown,
          stock: totalStock,
          weight: item.extra?.weight ? parseFloat(item.extra.weight) : 0.3,
          seo: content.seo,
          status: item.targetStatus,
          confidence,
          fieldConfidence,
          aiSuggestions: { fields: fields as unknown as Record<string, unknown>, notes: enrichment.notes, provider: enrichment.provider },
          pendingIssues: issues,
          isParent,
          createdAt,
          updatedAt: iso(input.createdOffset + 2 * HOUR),
        })
        .returning()
        .get();

      if (item.variations) {
        db.insert(variations)
          .values(
            item.variations.map((v) => ({
              productId: product.id,
              color: v.color,
              size: v.size,
              stock: v.stock,
              barcode: v.barcode ?? null,
              reference: item.reference,
              status: (v.barcode ? "ativa" : "incompleta") as "ativa" | "incompleta",
              createdAt,
            }))
          )
          .run();
      }

      // imagens placeholder (SVG) por cor
      if (item.imageColors?.length) {
        const types = ["frente", "costas", "detalhe"] as const;
        item.imageColors.forEach((colorName, ci) => {
          const hex = COLOR_HEX[colorName] ?? "#94a3b8";
          const fileName = `${item.reference}-${colorName.toLowerCase().replace(/\s/g, "-")}-${types[ci % 3]}.svg`;
          const filePath = path.join(seedImagesDir, fileName);
          fs.writeFileSync(filePath, placeholderSvg(fields.name, colorName, hex, types[ci % 3]));
          db.insert(images)
            .values({
              productId: product.id,
              batchId: batch.id,
              fileName,
              filePath: path.relative(process.cwd(), filePath),
              type: types[ci % 3],
              sortOrder: ci,
              isMain: ci === 0,
              qualityStatus: "boa",
              hash: `seed-${item.reference}-${ci}`,
              createdAt,
            })
            .run();
        });
      }

      // registro no ERP
      if (["cadastrado", "pronto_marketplace"].includes(item.targetStatus)) {
        const erpCode = `CS-${String(100000 + product.id * 37).slice(0, 6)}`;
        db.insert(erpRegistrations)
          .values({
            productId: product.id,
            status: "sucesso",
            attempts: 1,
            sentAt: iso(input.createdOffset + HOUR),
            finishedAt: iso(input.createdOffset + HOUR + 90000),
            result: `Cadastrado com código ${erpCode}`,
            erpProductCode: erpCode,
            evidence: { erpProductCode: erpCode, screenshot: `evidencia-${erpCode}.png (simulada)` },
            logs: [
              { at: iso(input.createdOffset + HOUR), step: "abrir_erp", detail: "Sessão do ConnectStore aberta", ok: true },
              { at: iso(input.createdOffset + HOUR + 30000), step: "preencher_campo", detail: `Todos os campos preenchidos para "${fields.name}"`, ok: true },
              { at: iso(input.createdOffset + HOUR + 90000), step: "salvar", detail: `Produto salvo — código ${erpCode}`, ok: true },
            ],
            createdAt: iso(input.createdOffset + HOUR),
          })
          .run();
        if (item.targetStatus === "pronto_marketplace" || item.targetStatus === "cadastrado") {
          generateMarketplaceReadiness(product.id);
        }
      }
      if (item.targetStatus === "erro_cadastro" && item.erpError) {
        db.insert(erpRegistrations)
          .values({
            productId: product.id,
            status: "erro",
            attempts: 2,
            sentAt: iso(input.createdOffset + HOUR),
            finishedAt: iso(input.createdOffset + HOUR + 45000),
            result: "Falha no cadastro",
            errorMessage: item.erpError,
            evidence: { capturedAt: iso(input.createdOffset + HOUR + 45000) },
            logs: [
              { at: iso(input.createdOffset + HOUR), step: "abrir_erp", detail: "Sessão do ConnectStore aberta", ok: true },
              { at: iso(input.createdOffset + HOUR + 45000), step: "salvar", detail: item.erpError, ok: false },
            ],
            createdAt: iso(input.createdOffset + HOUR),
          })
          .run();
      }
    }
    return batch;
  }

  // ── LOTE 1 — concluído (Estrela do Sul, infantil) ───────────
  console.log("→ Lote 1 (concluído)…");
  await seedBatch({
    code: "LOTE-2026-0001",
    supplierId: estrela.id,
    supplierName: estrela.name,
    userId: operador.id,
    status: "concluido",
    createdOffset: -10 * DAY,
    durationMs: 4 * 60000,
    notes: "Reposição de inverno — malha infantil",
    docFiles: [{ type: "xml", fileName: "nfe-estrela-do-sul.xml", invoiceNumber: "48213" }],
    logs: [
      { at: iso(-10 * DAY), step: "leitura", message: "nfe-estrela-do-sul.xml: 8 produto(s) extraído(s)", level: "info" },
      { at: iso(-10 * DAY + 60000), step: "processamento", message: "8 produto(s) na fila de enriquecimento", level: "info" },
      { at: iso(-10 * DAY + 3 * 60000), step: "erp", message: "8 produto(s) de alta confiança na fila do ConnectStore", level: "info" },
      { at: iso(-10 * DAY + 4 * 60000), step: "pipeline", message: 'Lote finalizado com status "concluido"', level: "info" },
    ],
    items: [
      {
        description: "CAMISETA INF MC MENINO EST REF K2034",
        reference: "K2034", barcode: "7891234500017", ncm: "61091000",
        quantity: 36, unitCost: 14.9, targetStatus: "pronto_marketplace",
        variations: [
          { color: "Azul", size: "4", stock: 6, barcode: "7891234500017" },
          { color: "Azul", size: "6", stock: 6, barcode: "7891234500024" },
          { color: "Azul", size: "8", stock: 6, barcode: "7891234500031" },
          { color: "Vermelho", size: "4", stock: 6, barcode: "7891234500048" },
          { color: "Vermelho", size: "6", stock: 6, barcode: "7891234500055" },
          { color: "Vermelho", size: "8", stock: 6, barcode: "7891234500062" },
        ],
        imageColors: ["Azul", "Vermelho", "Azul"],
      },
      {
        description: "CAMISETA INF ML MENINA LISA REF K2040 ROSA",
        reference: "K2040", barcode: "7891234500079", ncm: "61091000",
        quantity: 24, unitCost: 16.5, targetStatus: "pronto_marketplace",
        imageColors: ["Rosa", "Rosa"],
      },
      {
        description: "MOLETOM INF CAPUZ MENINO REF K2101 CINZA MESCLA 08",
        reference: "K2101", barcode: "7891234500086", ncm: "61103000",
        quantity: 18, unitCost: 42.0, targetStatus: "pronto_marketplace",
        imageColors: ["Cinza Mescla", "Cinza Mescla"],
      },
      {
        description: "CALCA MOLETOM INF JOGGER REF K2102 PRETO 10",
        reference: "K2102", barcode: "7891234500093", ncm: "61034200",
        quantity: 18, unitCost: 38.0, targetStatus: "cadastrado",
        imageColors: ["Preto"],
      },
      {
        description: "CONJUNTO INF MOLETOM MENINA REF K2110 LILAS 06",
        reference: "K2110", barcode: "7891234500109", ncm: "61044300",
        quantity: 12, unitCost: 55.0, targetStatus: "cadastrado",
        imageColors: ["Lilás"],
      },
      {
        description: "REGATA INF MENINO BAS REF K2050 BRANCO 12",
        reference: "K2050", barcode: "7891234500116", ncm: "61091000",
        quantity: 20, unitCost: 9.9, targetStatus: "cadastrado",
        imageColors: ["Branco"],
      },
      {
        description: "PIJAMA INF ML MENINO EST REF K2120 AZUL MARINHO 08",
        reference: "K2120", barcode: "7891234500123", ncm: "61072100",
        quantity: 15, unitCost: 28.0, targetStatus: "cadastrado",
        imageColors: ["Azul Marinho"],
      },
      {
        description: "BERMUDA INF MOLETOM MENINO REF K2130 CINZA 10",
        reference: "K2130", barcode: "7891234500130", ncm: "61034200",
        quantity: 22, unitCost: 19.5, targetStatus: "cadastrado",
        imageColors: ["Cinza"],
      },
    ],
  });

  // ── LOTE 2 — concluído com erros (Horizonte, calçados) ──────
  console.log("→ Lote 2 (concluído com erros)…");
  await seedBatch({
    code: "LOTE-2026-0002",
    supplierId: horizonte.id,
    supplierName: horizonte.name,
    userId: operador.id,
    status: "concluido_com_erros",
    createdOffset: -3 * DAY,
    durationMs: 6 * 60000,
    notes: "Calçados linha verão",
    docFiles: [
      { type: "xml", fileName: "nfe-horizonte.xml", invoiceNumber: "9155" },
      { type: "planilha", fileName: "planilha-horizonte.xlsx" },
    ],
    logs: [
      { at: iso(-3 * DAY), step: "leitura", message: "nfe-horizonte.xml: 6 produto(s) extraído(s)", level: "info" },
      { at: iso(-3 * DAY + 30000), step: "leitura", message: "4 item(ns) complementado(s) com dados da planilha", level: "info" },
      { at: iso(-3 * DAY + 4 * 60000), step: "erp", message: "Produto TEN-501-ERR: Timeout ao salvar (simulado)", level: "error" },
      { at: iso(-3 * DAY + 6 * 60000), step: "pipeline", message: 'Lote finalizado com status "concluido_com_erros"', level: "info" },
    ],
    items: [
      {
        description: "TENIS CASUAL MASC REF TEN-490 PRETO 41",
        reference: "TEN-490", barcode: "7899876500011", ncm: "64041900",
        quantity: 10, unitCost: 65.0, targetStatus: "pronto_marketplace",
        extra: { weight: "0.8" },
        imageColors: ["Preto", "Preto"],
      },
      {
        description: "TENIS ESPORTIVO FEM REF TEN-495 ROSA 37",
        reference: "TEN-495", barcode: "7899876500028", ncm: "64041100",
        quantity: 10, unitCost: 72.0, targetStatus: "cadastrado",
        extra: { weight: "0.75" },
        imageColors: ["Rosa"],
      },
      {
        description: "SANDALIA FEM REF SAN-210 BEGE 36",
        reference: "SAN-210", barcode: "7899876500035", ncm: "64042000",
        quantity: 12, unitCost: 35.0, targetStatus: "cadastrado",
        extra: { weight: "0.4" },
        imageColors: ["Bege"],
      },
      {
        description: "CHINELO UNISSEX REF CHI-100 AZUL 40",
        reference: "CHI-100", barcode: "7899876500042", ncm: "64022000",
        quantity: 30, unitCost: 12.0, targetStatus: "cadastrado",
        extra: { weight: "0.3" },
        imageColors: ["Azul"],
      },
      {
        description: "TENIS INFANTIL MENINO REF TEN-501-ERR VERDE 30",
        reference: "TEN-501-ERR", barcode: "7899876500059", ncm: "64041900",
        quantity: 8, unitCost: 48.0, targetStatus: "erro_cadastro",
        extra: { weight: "0.5" },
        erpError: "Timeout ao salvar: o ConnectStore não respondeu em 30s (simulado)",
        imageColors: ["Verde"],
      },
      {
        description: "BONE AJUSTAVEL REF BON-77",
        reference: "BON-77", ncm: "",
        quantity: 25, unitCost: 15.0, targetStatus: "bloqueado",
        forceIssues: [
          { field: "ncm", severity: "critical", message: "Campo obrigatório ausente: NCM", suggestion: "Preencher NCM antes do envio ao ERP", step: "validacao" },
          { field: "barcode", severity: "warning", message: "Produto sem código de barras", step: "validacao" },
        ],
        forceConfidence: 58,
      },
    ],
  });

  // ── LOTE 3 — aguardando revisão (Vale Verde, adulto) ────────
  console.log("→ Lote 3 (aguardando revisão)…");
  const batch3 = await seedBatch({
    code: "LOTE-2026-0003",
    supplierId: valeVerde.id,
    supplierName: valeVerde.name,
    userId: revisor.id,
    status: "aguardando_revisao",
    createdOffset: -4 * HOUR,
    durationMs: 3 * 60000,
    autoProcess: false,
    notes: "Coleção casual adulto — revisar antes de cadastrar",
    docFiles: [
      { type: "xml", fileName: "nfe-vale-verde.xml", invoiceNumber: "77310" },
      { type: "pdf", fileName: "danfe-vale-verde.pdf" },
    ],
    logs: [
      { at: iso(-4 * HOUR), step: "leitura", message: "nfe-vale-verde.xml: 6 produto(s) extraído(s)", level: "info" },
      { at: iso(-4 * HOUR + 2 * 60000), step: "processamento", message: "3 produto(s) com confiança baixa enviados para revisão", level: "warn" },
      { at: iso(-4 * HOUR + 3 * 60000), step: "pipeline", message: 'Lote finalizado com status "aguardando_revisao"', level: "info" },
    ],
    items: [
      {
        description: "CAMISA SOCIAL MASC ML REF VV-3301 BRANCO M",
        reference: "VV-3301", barcode: "7893456500016", ncm: "62052000",
        quantity: 12, unitCost: 45.0, targetStatus: "aprovado",
        imageColors: ["Branco"],
      },
      {
        description: "VESTIDO FEM VISCOSE EST REF VV-3410 VINHO G",
        reference: "VV-3410", barcode: "7893456500023", ncm: "62044400",
        quantity: 10, unitCost: 58.0, targetStatus: "aguardando_revisao",
        forceConfidence: 68,
        forceIssues: [
          { field: "color", severity: "warning", message: "Cor identificada com baixa confiança (descrição ambígua)", step: "enriquecimento" },
        ],
        imageColors: ["Vinho"],
      },
      {
        description: "BLUSA FEM ALCA REF VV-3502",
        reference: "VV-3502", ncm: "61061000",
        quantity: 15, unitCost: 22.0, targetStatus: "aguardando_revisao",
        forceConfidence: 55,
        forceIssues: [
          { field: "color", severity: "warning", message: "Cor não identificada na descrição fiscal", suggestion: "Informar a cor manualmente", step: "enriquecimento" },
          { field: "barcode", severity: "warning", message: "Produto sem código de barras", step: "validacao" },
          { field: "size", severity: "warning", message: "Tamanho não identificado", step: "enriquecimento" },
        ],
      },
      {
        description: "CALCA JEANS MASC SLIM REF VV-3600 AZUL 42",
        reference: "VV-3600", barcode: "7893456500047", ncm: "62034200",
        quantity: 14, unitCost: 62.0, targetStatus: "aguardando_revisao",
        forceConfidence: 74,
        forceIssues: [
          { field: "price", severity: "warning", message: "Preço calculado próximo do limite da margem mínima", step: "precificacao" },
        ],
        imageColors: ["Azul"],
      },
      {
        description: "CAMISA SOCIAL MASC ML REF VV-3301 BRANCO G",
        reference: "VV-3301-DUP", barcode: "7893456500016", ncm: "62052000",
        quantity: 8, unitCost: 45.0, targetStatus: "duplicado",
        forceConfidence: 45,
        forceIssues: [
          { field: "barcode", severity: "critical", message: "Código de barras já cadastrado em outro produto (Camisa Social Masculina Manga Longa Branco)", suggestion: "Marcar como duplicado ou revisar o EAN", step: "duplicidade" },
        ],
      },
      {
        description: "BLUSAO MOLETOM UNISSEX REF UZ-9012 PRETO GG",
        reference: "UZ-9012", barcode: "7893456500061", ncm: "61103000",
        quantity: 10, unitCost: 49.0, targetStatus: "enriquecido",
        extra: { brand: "UrbanZoo" },
        imageColors: ["Preto"],
      },
    ],
  });

  // ── Correções humanas + aprendizado ─────────────────────────
  console.log("→ Correções e aprendizado…");
  const reviewProduct = db.select().from(products).where(sql`${products.reference} = 'VV-3410'`).get();
  if (reviewProduct) {
    const correction = db
      .insert(fieldCorrections)
      .values({
        productId: reviewProduct.id,
        userId: revisor.id,
        field: "color",
        oldValue: "Vinho",
        newValue: "Bordô",
        appliedToSimilar: false,
        createdAt: iso(-2 * HOUR),
      })
      .returning()
      .get();
    db.insert(knowledgeEntries)
      .values({
        type: "correcao",
        key: "VV-3410",
        content: { field: "color", value: "Bordô", previousValue: "Vinho" },
        source: "correcao_humana",
        productId: reviewProduct.id,
        correctionId: correction.id,
        confidence: 92,
        usageCount: 1,
        createdAt: iso(-2 * HOUR),
      })
      .run();
  }

  // ── Logs de auditoria ───────────────────────────────────────
  console.log("→ Auditoria…");
  db.insert(auditLogs)
    .values([
      { userId: operador.id, userName: "Otávio Nunes", action: "lote.criado", entityType: "lote", entityId: 1, after: { code: "LOTE-2026-0001" }, createdAt: iso(-10 * DAY), detail: "Lote criado com 1 XML" },
      { userId: null, userName: "automacao", action: "lote.processado", entityType: "lote", entityId: 1, createdAt: iso(-10 * DAY + 4 * 60000), detail: "Lote processado em 240s" },
      { userId: operador.id, userName: "Otávio Nunes", action: "lote.criado", entityType: "lote", entityId: 2, after: { code: "LOTE-2026-0002" }, createdAt: iso(-3 * DAY), detail: "Lote criado com XML + planilha" },
      { userId: null, userName: "automacao", action: "erp.cadastro_erro", entityType: "produto", entityId: 13, result: "erro", createdAt: iso(-3 * DAY + 4 * 60000), detail: "Timeout ao salvar: o ConnectStore não respondeu em 30s (simulado)" },
      { userId: revisor.id, userName: "Renata Prado", action: "lote.criado", entityType: "lote", entityId: batch3.id, after: { code: "LOTE-2026-0003" }, createdAt: iso(-4 * HOUR), detail: "Lote criado aguardando revisão manual" },
      { userId: revisor.id, userName: "Renata Prado", action: "produto.correcao", entityType: "produto", entityId: reviewProduct?.id ?? 0, before: { color: "Vinho" }, after: { color: "Bordô" }, createdAt: iso(-2 * HOUR), detail: 'Campo "cor" corrigido na revisão' },
      { userId: admin.id, userName: "Ana Almeida", action: "regra.alterada", entityType: "regra_preco", entityId: 3, before: { markupPercent: 140 }, after: { markupPercent: 150 }, createdAt: iso(-30 * DAY), detail: "Markup do fornecedor Vale Verde ajustado" },
    ])
    .run();

  const counts = {
    usuarios: db.select({ c: sql<number>`count(*)` }).from(users).get()?.c,
    fornecedores: db.select({ c: sql<number>`count(*)` }).from(suppliers).get()?.c,
    marcas: db.select({ c: sql<number>`count(*)` }).from(brands).get()?.c,
    categorias: db.select({ c: sql<number>`count(*)` }).from(categories).get()?.c,
    regras: db.select({ c: sql<number>`count(*)` }).from(priceRules).get()?.c,
    lotes: db.select({ c: sql<number>`count(*)` }).from(batches).get()?.c,
    produtos: db.select({ c: sql<number>`count(*)` }).from(products).get()?.c,
    variacoes: db.select({ c: sql<number>`count(*)` }).from(variations).get()?.c,
    imagens: db.select({ c: sql<number>`count(*)` }).from(images).get()?.c,
  };
  console.log("✓ Seed concluído:", counts);
}

function placeholderSvg(name: string, colorName: string, hex: string, type: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600" viewBox="0 0 600 600">
  <rect width="600" height="600" fill="#f8fafc"/>
  <rect x="40" y="40" width="520" height="440" rx="16" fill="${hex}" opacity="0.9"/>
  <path d="M220 140 h160 l40 60 -40 30 v210 h-160 v-210 l-40 -30 z" fill="#ffffff" opacity="0.25"/>
  <text x="300" y="530" text-anchor="middle" font-family="sans-serif" font-size="24" fill="#334155">${escapeXml(name)}</text>
  <text x="300" y="565" text-anchor="middle" font-family="sans-serif" font-size="18" fill="#64748b">${escapeXml(colorName)} · ${type}</text>
</svg>`;
}

function escapeXml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error("Seed falhou:", error);
    process.exit(1);
  });
