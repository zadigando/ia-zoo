export type ExtractedProduct = {
  originalDescription: string;
  code?: string;
  reference?: string;
  barcode?: string;
  ncm?: string;
  cfop?: string;
  unit?: string;
  quantity: number;
  unitCost: number;
  totalCost: number;
  /** Dados complementares (cor, tamanho, marca, categoria vindos de planilha etc.) */
  extra?: Record<string, string>;
};

export type ExtractedDocument = {
  supplierName?: string;
  supplierCnpj?: string;
  invoiceNumber?: string;
  invoiceDate?: string;
  totalValue?: number;
  products: ExtractedProduct[];
  warnings: string[];
};
