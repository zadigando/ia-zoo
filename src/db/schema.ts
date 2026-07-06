import { sqliteTable, text, integer, real } from "drizzle-orm/sqlite-core";

// ─────────────────────────────────────────────────────────────
// Usuários e permissões
// ─────────────────────────────────────────────────────────────
export const users = sqliteTable("users", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  role: text("role", { enum: ["admin", "operador", "revisor", "gestor"] }).notNull(),
  status: text("status", { enum: ["ativo", "inativo"] }).notNull().default("ativo"),
  createdAt: text("created_at").notNull(),
});

// ─────────────────────────────────────────────────────────────
// Fornecedores
// ─────────────────────────────────────────────────────────────
export const suppliers = sqliteTable("suppliers", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  cnpj: text("cnpj").notNull(),
  defaultMarkup: real("default_markup"),
  // regras específicas do fornecedor: prefixos de referência, padrões de descrição etc.
  rules: text("rules", { mode: "json" }).$type<Record<string, unknown>>(),
  recurringCategories: text("recurring_categories", { mode: "json" }).$type<string[]>(),
  notes: text("notes"),
  active: integer("active", { mode: "boolean" }).notNull().default(true),
  createdAt: text("created_at").notNull(),
});

// ─────────────────────────────────────────────────────────────
// Marcas e categorias
// ─────────────────────────────────────────────────────────────
export const brands = sqliteTable("brands", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull().unique(),
  notes: text("notes"),
  active: integer("active", { mode: "boolean" }).notNull().default(true),
  createdAt: text("created_at").notNull(),
});

export const categories = sqliteTable("categories", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  parentId: integer("parent_id"), // null = categoria raiz; preenchido = subcategoria
  active: integer("active", { mode: "boolean" }).notNull().default(true),
  createdAt: text("created_at").notNull(),
});

// ─────────────────────────────────────────────────────────────
// Lotes de processamento
// ─────────────────────────────────────────────────────────────
export type BatchStatus =
  | "criado"
  | "arquivos_enviados"
  | "em_leitura"
  | "em_processamento"
  | "aguardando_revisao"
  | "parcialmente_concluido"
  | "concluido"
  | "concluido_com_erros"
  | "pausado"
  | "cancelado";

export const batches = sqliteTable("batches", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  code: text("code").notNull().unique(), // ex.: LOTE-2026-0001
  supplierId: integer("supplier_id").references(() => suppliers.id),
  status: text("status").$type<BatchStatus>().notNull().default("criado"),
  autoProcess: integer("auto_process", { mode: "boolean" }).notNull().default(true),
  notes: text("notes"),
  totalProducts: integer("total_products").notNull().default(0),
  doneCount: integer("done_count").notNull().default(0),
  errorCount: integer("error_count").notNull().default(0),
  pendingCount: integer("pending_count").notNull().default(0),
  userId: integer("user_id").references(() => users.id),
  createdAt: text("created_at").notNull(),
  startedAt: text("started_at"),
  finishedAt: text("finished_at"),
  totalTimeMs: integer("total_time_ms"),
  logs: text("logs", { mode: "json" }).$type<BatchLog[]>().$defaultFn(() => []),
});

export type BatchLog = { at: string; step: string; message: string; level: "info" | "warn" | "error" };

// ─────────────────────────────────────────────────────────────
// Documentos fiscais e arquivos recebidos
// ─────────────────────────────────────────────────────────────
export const documents = sqliteTable("documents", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  batchId: integer("batch_id").notNull().references(() => batches.id),
  type: text("type", { enum: ["xml", "pdf", "planilha", "imagem", "outro"] }).notNull(),
  fileName: text("file_name").notNull(),
  filePath: text("file_path").notNull(),
  fileSize: integer("file_size").notNull().default(0),
  supplierName: text("supplier_name"),
  supplierCnpj: text("supplier_cnpj"),
  invoiceNumber: text("invoice_number"),
  invoiceDate: text("invoice_date"),
  extractedData: text("extracted_data", { mode: "json" }).$type<Record<string, unknown>>(),
  readStatus: text("read_status", { enum: ["pendente", "lido", "erro"] }).notNull().default("pendente"),
  errorMessage: text("error_message"),
  createdAt: text("created_at").notNull(),
});

// ─────────────────────────────────────────────────────────────
// Produto bruto extraído (dados fiscais crus)
// ─────────────────────────────────────────────────────────────
export const rawProducts = sqliteTable("raw_products", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  batchId: integer("batch_id").notNull().references(() => batches.id),
  documentId: integer("document_id").references(() => documents.id),
  originalDescription: text("original_description").notNull(),
  code: text("code"),
  reference: text("reference"),
  barcode: text("barcode"),
  ncm: text("ncm"),
  cfop: text("cfop"),
  unit: text("unit"),
  quantity: real("quantity").notNull().default(0),
  unitCost: real("unit_cost").notNull().default(0),
  totalCost: real("total_cost").notNull().default(0),
  fiscalData: text("fiscal_data", { mode: "json" }).$type<Record<string, unknown>>(),
  sourceType: text("source_type", { enum: ["xml", "pdf", "planilha", "manual"] }).notNull(),
  createdAt: text("created_at").notNull(),
});

// ─────────────────────────────────────────────────────────────
// Produto enriquecido / final
// ─────────────────────────────────────────────────────────────
export type ProductStatus =
  | "recebido"
  | "extraido"
  | "enriquecido"
  | "aguardando_imagens"
  | "aguardando_revisao"
  | "aprovado"
  | "em_cadastro_erp"
  | "cadastrado"
  | "erro_cadastro"
  | "duplicado"
  | "bloqueado"
  | "reprocessando"
  | "pronto_marketplace";

export type PriceBreakdown = {
  cost: number;
  ruleId: number | null;
  ruleName: string;
  markupPercent: number;
  computedPrice: number;
  roundingAdjustment: number;
  finalPrice: number;
  marginPercent: number;
  compliant: boolean;
  complianceMessage?: string;
};

export type SeoData = {
  metaTitle: string;
  metaDescription: string;
  keywords: string[];
  slug: string;
};

export type PendingIssue = {
  field?: string;
  severity: "info" | "warning" | "error" | "critical";
  message: string;
  suggestion?: string;
  step?: string;
};

export const products = sqliteTable("products", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  rawProductId: integer("raw_product_id").references(() => rawProducts.id),
  batchId: integer("batch_id").references(() => batches.id),
  supplierId: integer("supplier_id").references(() => suppliers.id),
  name: text("name").notNull(),
  shortTitle: text("short_title"),
  title: text("title"),
  description: text("description"),
  techDescription: text("tech_description"),
  benefits: text("benefits", { mode: "json" }).$type<string[]>(),
  features: text("features", { mode: "json" }).$type<string[]>(),
  brand: text("brand"),
  model: text("model"),
  category: text("category"),
  subcategory: text("subcategory"),
  gender: text("gender"),
  ageGroup: text("age_group"),
  collection: text("collection"),
  season: text("season"),
  color: text("color"),
  size: text("size"),
  material: text("material"),
  targetAudience: text("target_audience"),
  attributes: text("attributes", { mode: "json" }).$type<Record<string, string>>(),
  reference: text("reference"),
  barcode: text("barcode"),
  ncm: text("ncm"),
  cost: real("cost").notNull().default(0),
  price: real("price"),
  promoPrice: real("promo_price"),
  priceBreakdown: text("price_breakdown", { mode: "json" }).$type<PriceBreakdown>(),
  stock: integer("stock").notNull().default(0),
  weight: real("weight"),
  dimensions: text("dimensions", { mode: "json" }).$type<{ height?: number; width?: number; length?: number }>(),
  seo: text("seo", { mode: "json" }).$type<SeoData>(),
  status: text("status").$type<ProductStatus>().notNull().default("recebido"),
  confidence: integer("confidence").notNull().default(0),
  fieldConfidence: text("field_confidence", { mode: "json" }).$type<Record<string, number>>(),
  // dados originais extraídos + sugestões da IA para a tela comparativa
  aiSuggestions: text("ai_suggestions", { mode: "json" }).$type<Record<string, unknown>>(),
  pendingIssues: text("pending_issues", { mode: "json" }).$type<PendingIssue[]>(),
  isParent: integer("is_parent", { mode: "boolean" }).notNull().default(false),
  parentId: integer("parent_id"),
  duplicateOfId: integer("duplicate_of_id"),
  similarProductIds: text("similar_product_ids", { mode: "json" }).$type<number[]>(),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

// ─────────────────────────────────────────────────────────────
// Variações
// ─────────────────────────────────────────────────────────────
export const variations = sqliteTable("variations", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  productId: integer("product_id").notNull().references(() => products.id),
  color: text("color"),
  size: text("size"),
  stock: integer("stock").notNull().default(0),
  barcode: text("barcode"),
  reference: text("reference"),
  price: real("price"),
  imageId: integer("image_id"),
  status: text("status", { enum: ["ativa", "incompleta", "inativa"] }).notNull().default("ativa"),
  createdAt: text("created_at").notNull(),
});

// ─────────────────────────────────────────────────────────────
// Imagens
// ─────────────────────────────────────────────────────────────
export const images = sqliteTable("images", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  productId: integer("product_id").references(() => products.id),
  variationId: integer("variation_id").references(() => variations.id),
  batchId: integer("batch_id").references(() => batches.id),
  fileName: text("file_name").notNull(),
  filePath: text("file_path").notNull(),
  type: text("type", {
    enum: ["frente", "costas", "lateral", "detalhe", "etiqueta", "embalagem", "variacao", "indefinido"],
  }).notNull().default("indefinido"),
  sortOrder: integer("sort_order").notNull().default(0),
  isMain: integer("is_main", { mode: "boolean" }).notNull().default(false),
  qualityStatus: text("quality_status", { enum: ["boa", "baixa_resolucao", "desfocada", "incompativel", "nao_avaliada"] })
    .notNull()
    .default("nao_avaliada"),
  isDuplicate: integer("is_duplicate", { mode: "boolean" }).notNull().default(false),
  hash: text("hash"),
  createdAt: text("created_at").notNull(),
});

// ─────────────────────────────────────────────────────────────
// Regras de preço
// ─────────────────────────────────────────────────────────────
export type PriceRuleType =
  | "global"
  | "fornecedor"
  | "categoria"
  | "subcategoria"
  | "marca"
  | "colecao"
  | "faixa_custo"
  | "produto";

export type PriceRuleCondition = {
  supplierId?: number;
  category?: string;
  subcategory?: string;
  brand?: string;
  collection?: string;
  minCost?: number;
  maxCost?: number;
  productReference?: string;
};

export const priceRules = sqliteTable("price_rules", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  type: text("type").$type<PriceRuleType>().notNull(),
  condition: text("condition", { mode: "json" }).$type<PriceRuleCondition>(),
  markupPercent: real("markup_percent").notNull(),
  priority: integer("priority").notNull().default(100),
  rounding: text("rounding", { enum: ["nenhum", "x90", "x99", "inteiro"] }).notNull().default("x90"),
  minMarginPercent: real("min_margin_percent"),
  active: integer("active", { mode: "boolean" }).notNull().default(true),
  history: text("history", { mode: "json" })
    .$type<{ at: string; user: string; change: string }[]>()
    .$defaultFn(() => []),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

// ─────────────────────────────────────────────────────────────
// Banco de conhecimento
// ─────────────────────────────────────────────────────────────
export type KnowledgeType =
  | "marca"
  | "categoria"
  | "padrao_titulo"
  | "padrao_descricao"
  | "padrao_seo"
  | "atributo"
  | "cor"
  | "tamanho"
  | "faixa_etaria"
  | "genero"
  | "material"
  | "colecao"
  | "regra_fornecedor"
  | "correcao"
  | "duplicado";

export const knowledgeEntries = sqliteTable("knowledge_entries", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  type: text("type").$type<KnowledgeType>().notNull(),
  key: text("key").notNull(), // termo de busca (ex.: token da descrição fiscal)
  content: text("content", { mode: "json" }).$type<Record<string, unknown>>().notNull(),
  source: text("source", { enum: ["seed", "correcao_humana", "extracao", "manual"] }).notNull(),
  productId: integer("product_id"),
  correctionId: integer("correction_id"),
  confidence: integer("confidence").notNull().default(80),
  usageCount: integer("usage_count").notNull().default(0),
  createdAt: text("created_at").notNull(),
});

// ─────────────────────────────────────────────────────────────
// Correções humanas (alimentam o aprendizado)
// ─────────────────────────────────────────────────────────────
export const fieldCorrections = sqliteTable("field_corrections", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  productId: integer("product_id").notNull().references(() => products.id),
  userId: integer("user_id").references(() => users.id),
  field: text("field").notNull(),
  oldValue: text("old_value"),
  newValue: text("new_value"),
  appliedToSimilar: integer("applied_to_similar", { mode: "boolean" }).notNull().default(false),
  createdAt: text("created_at").notNull(),
});

// ─────────────────────────────────────────────────────────────
// Cadastro no ERP ConnectStore
// ─────────────────────────────────────────────────────────────
export type ErpLogEntry = { at: string; step: string; detail: string; ok: boolean };

export const erpRegistrations = sqliteTable("erp_registrations", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  productId: integer("product_id").notNull().references(() => products.id),
  status: text("status", { enum: ["na_fila", "enviando", "sucesso", "erro", "cancelado"] })
    .notNull()
    .default("na_fila"),
  attempts: integer("attempts").notNull().default(0),
  sentAt: text("sent_at"),
  finishedAt: text("finished_at"),
  result: text("result"),
  erpProductCode: text("erp_product_code"),
  errorMessage: text("error_message"),
  evidence: text("evidence", { mode: "json" }).$type<Record<string, unknown>>(),
  logs: text("logs", { mode: "json" }).$type<ErpLogEntry[]>().$defaultFn(() => []),
  createdAt: text("created_at").notNull(),
});

// ─────────────────────────────────────────────────────────────
// Marketplace readiness
// ─────────────────────────────────────────────────────────────
export type Marketplace = "shopee" | "mercado_livre" | "amazon" | "magalu" | "shein" | "tray";

export const marketplaceReadiness = sqliteTable("marketplace_readiness", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  productId: integer("product_id").notNull().references(() => products.id),
  marketplace: text("marketplace").$type<Marketplace>().notNull(),
  status: text("status", { enum: ["pronto", "pendente", "incompleto"] }).notNull().default("incompleto"),
  title: text("title"),
  description: text("description"),
  category: text("category"),
  attributes: text("attributes", { mode: "json" }).$type<Record<string, string>>(),
  pendingIssues: text("pending_issues", { mode: "json" }).$type<string[]>(),
  updatedAt: text("updated_at").notNull(),
});

// ─────────────────────────────────────────────────────────────
// Logs de auditoria
// ─────────────────────────────────────────────────────────────
export const auditLogs = sqliteTable("audit_logs", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: integer("user_id"),
  userName: text("user_name").notNull().default("sistema"),
  action: text("action").notNull(),
  entityType: text("entity_type").notNull(),
  entityId: integer("entity_id"),
  before: text("before", { mode: "json" }).$type<Record<string, unknown> | null>(),
  after: text("after", { mode: "json" }).$type<Record<string, unknown> | null>(),
  result: text("result", { enum: ["sucesso", "erro"] }).notNull().default("sucesso"),
  detail: text("detail"),
  createdAt: text("created_at").notNull(),
});

// ─────────────────────────────────────────────────────────────
// Configurações gerais (parâmetros de automação, confiança, ERP...)
// ─────────────────────────────────────────────────────────────
export const settings = sqliteTable("settings", {
  key: text("key").primaryKey(),
  value: text("value", { mode: "json" }).$type<unknown>().notNull(),
  updatedAt: text("updated_at").notNull(),
});
