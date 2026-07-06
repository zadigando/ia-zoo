export type EnrichedFields = {
  name: string;
  brand?: string;
  model?: string;
  category?: string;
  subcategory?: string;
  gender?: string;
  ageGroup?: string;
  collection?: string;
  season?: string;
  color?: string;
  size?: string;
  material?: string;
  targetAudience?: string;
  attributes: Record<string, string>;
};

export type SimilarProductRef = {
  id: number;
  name: string;
  brand?: string | null;
  category?: string | null;
  subcategory?: string | null;
  description?: string | null;
  score: number;
};

export type EnrichmentContext = {
  /** Marcas conhecidas pela Zoo (tabela brands + banco de conhecimento) */
  brands: string[];
  /** Regras do fornecedor (ex.: marca padrão, categoria recorrente) */
  supplierRules?: { brand?: string; defaultCategory?: string; defaultAgeGroup?: string };
  /** Correções humanas aprendidas, indexadas por campo */
  corrections: Record<string, { value: string; confidence: number }>;
  /** Produtos similares já cadastrados (para reaproveitar dados) */
  similarProducts: SimilarProductRef[];
};

export type EnrichmentInput = {
  description: string;
  reference?: string;
  barcode?: string;
  ncm?: string;
  unitCost: number;
  supplierName?: string;
  /** Dados complementares vindos de planilha (cor, tamanho, marca, categoria) */
  extra?: Record<string, string>;
  context: EnrichmentContext;
};

export type EnrichmentResult = {
  fields: EnrichedFields;
  fieldConfidence: Record<string, number>;
  notes: string[];
  provider: string;
};

export interface AiProvider {
  name: string;
  enrichProduct(input: EnrichmentInput): Promise<EnrichmentResult>;
}
