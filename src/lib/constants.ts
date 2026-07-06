import type { BatchStatus, ProductStatus, Marketplace } from "@/db/schema";

export const PRODUCT_STATUS_LABELS: Record<ProductStatus, string> = {
  recebido: "Recebido",
  extraido: "Extraído",
  enriquecido: "Enriquecido",
  aguardando_imagens: "Aguardando imagens",
  aguardando_revisao: "Aguardando revisão",
  aprovado: "Aprovado",
  em_cadastro_erp: "Em cadastro no ERP",
  cadastrado: "Cadastrado",
  erro_cadastro: "Erro no cadastro",
  duplicado: "Duplicado",
  bloqueado: "Bloqueado",
  reprocessando: "Reprocessando",
  pronto_marketplace: "Pronto p/ marketplace",
};

export const PRODUCT_STATUS_COLORS: Record<ProductStatus, string> = {
  recebido: "bg-slate-100 text-slate-700",
  extraido: "bg-sky-100 text-sky-700",
  enriquecido: "bg-indigo-100 text-indigo-700",
  aguardando_imagens: "bg-amber-100 text-amber-700",
  aguardando_revisao: "bg-amber-100 text-amber-800",
  aprovado: "bg-emerald-100 text-emerald-700",
  em_cadastro_erp: "bg-blue-100 text-blue-700",
  cadastrado: "bg-emerald-100 text-emerald-800",
  erro_cadastro: "bg-red-100 text-red-700",
  duplicado: "bg-orange-100 text-orange-700",
  bloqueado: "bg-red-100 text-red-800",
  reprocessando: "bg-violet-100 text-violet-700",
  pronto_marketplace: "bg-teal-100 text-teal-700",
};

export const BATCH_STATUS_LABELS: Record<BatchStatus, string> = {
  criado: "Criado",
  arquivos_enviados: "Arquivos enviados",
  em_leitura: "Em leitura",
  em_processamento: "Em processamento",
  aguardando_revisao: "Aguardando revisão",
  parcialmente_concluido: "Parcialmente concluído",
  concluido: "Concluído",
  concluido_com_erros: "Concluído com erros",
  pausado: "Pausado",
  cancelado: "Cancelado",
};

export const BATCH_STATUS_COLORS: Record<BatchStatus, string> = {
  criado: "bg-slate-100 text-slate-700",
  arquivos_enviados: "bg-sky-100 text-sky-700",
  em_leitura: "bg-indigo-100 text-indigo-700",
  em_processamento: "bg-blue-100 text-blue-700",
  aguardando_revisao: "bg-amber-100 text-amber-800",
  parcialmente_concluido: "bg-teal-100 text-teal-700",
  concluido: "bg-emerald-100 text-emerald-700",
  concluido_com_erros: "bg-orange-100 text-orange-700",
  pausado: "bg-slate-200 text-slate-700",
  cancelado: "bg-red-100 text-red-700",
};

export const ROLE_LABELS: Record<string, string> = {
  admin: "Administrador",
  operador: "Operador de cadastro",
  revisor: "Revisor / Aprovador",
  gestor: "Visualizador / Gestor",
};

export const MARKETPLACES: { id: Marketplace; label: string }[] = [
  { id: "shopee", label: "Shopee" },
  { id: "mercado_livre", label: "Mercado Livre" },
  { id: "amazon", label: "Amazon" },
  { id: "magalu", label: "Magalu" },
  { id: "shein", label: "Shein" },
  { id: "tray", label: "Tray" },
];

export const MARKETPLACE_LABELS: Record<Marketplace, string> = {
  shopee: "Shopee",
  mercado_livre: "Mercado Livre",
  amazon: "Amazon",
  magalu: "Magalu",
  shein: "Shein",
  tray: "Tray",
};

export const KNOWLEDGE_TYPE_LABELS: Record<string, string> = {
  marca: "Marca",
  categoria: "Categoria",
  padrao_titulo: "Padrão de título",
  padrao_descricao: "Padrão de descrição",
  padrao_seo: "Padrão de SEO",
  atributo: "Atributo",
  cor: "Cor",
  tamanho: "Tamanho",
  faixa_etaria: "Faixa etária",
  genero: "Gênero",
  material: "Material",
  colecao: "Coleção",
  regra_fornecedor: "Regra de fornecedor",
  correcao: "Correção humana",
  duplicado: "Duplicidade",
};

export const FIELD_LABELS: Record<string, string> = {
  name: "Nome comercial",
  shortTitle: "Título curto",
  title: "Título completo",
  description: "Descrição comercial",
  techDescription: "Descrição técnica",
  brand: "Marca",
  model: "Modelo",
  category: "Categoria",
  subcategory: "Subcategoria",
  gender: "Gênero",
  ageGroup: "Faixa etária",
  collection: "Coleção",
  season: "Estação",
  color: "Cor",
  size: "Tamanho",
  material: "Material",
  targetAudience: "Público-alvo",
  reference: "Referência",
  barcode: "Código de barras",
  ncm: "NCM",
  cost: "Custo",
  price: "Preço de venda",
  stock: "Estoque",
  weight: "Peso",
};

// Limiares de confiança (podem ser sobrescritos em settings)
export const CONFIDENCE_THRESHOLDS = { high: 90, medium: 70 };

// Tempo médio do processo manual, usado para estimar economia (minutos/produto)
export const MANUAL_MINUTES_PER_PRODUCT = 7.5;
