import type { ErpLogEntry } from "@/db/schema";

/** Payload completo de cadastro de produto no ERP */
export type ErpProductPayload = {
  name: string;
  description?: string | null;
  brand?: string | null;
  category?: string | null;
  subcategory?: string | null;
  supplierName?: string | null;
  reference?: string | null;
  barcode?: string | null;
  ncm?: string | null;
  cost: number;
  price: number | null;
  stock: number;
  weight?: number | null;
  dimensions?: { height?: number; width?: number; length?: number } | null;
  seo?: { metaTitle: string; metaDescription: string; slug: string } | null;
  variations: {
    color?: string | null;
    size?: string | null;
    stock: number;
    barcode?: string | null;
    reference?: string | null;
    price?: number | null;
  }[];
  imagePaths: string[];
  notes?: string | null;
};

export type ErpResult = {
  success: boolean;
  erpProductCode?: string;
  errorMessage?: string;
  failedStep?: string;
  logs: ErpLogEntry[];
  evidence: Record<string, unknown>;
};

/**
 * Contrato do conector de ERP. A implementação atual é simulada
 * (MockConnectStoreConnector); uma implementação real pode usar a API
 * HTTP do ConnectStore ou automação RPA (Playwright) mantendo o mesmo
 * contrato — o restante do sistema não muda.
 */
export interface ErpConnector {
  name: string;
  registerProduct(payload: ErpProductPayload): Promise<ErpResult>;
}
