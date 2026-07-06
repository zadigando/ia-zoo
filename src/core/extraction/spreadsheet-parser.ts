import * as XLSX from "xlsx";
import { normalize } from "@/core/text";
import type { ExtractedDocument, ExtractedProduct } from "./types";

/**
 * Parser de planilhas de fornecedores (XLSX/CSV).
 * Faz mapeamento tolerante de cabeçalhos: cada fornecedor nomeia colunas
 * de um jeito, então casamos por sinônimos normalizados.
 */

type ColumnKey =
  | "description"
  | "reference"
  | "barcode"
  | "ncm"
  | "quantity"
  | "unitCost"
  | "color"
  | "size"
  | "brand"
  | "category"
  | "weight"
  | "unit";

const HEADER_SYNONYMS: Record<ColumnKey, string[]> = {
  description: ["DESCRICAO", "PRODUTO", "NOME", "NOME DO PRODUTO", "DESCRICAO DO PRODUTO", "ITEM", "MERCADORIA"],
  reference: ["REF", "REFERENCIA", "COD REF", "CODIGO", "COD", "SKU", "COD PRODUTO", "CODIGO DO PRODUTO"],
  barcode: ["EAN", "GTIN", "CODIGO DE BARRAS", "COD BARRAS", "BARCODE", "EAN13"],
  ncm: ["NCM", "CLASSIFICACAO FISCAL", "CLASS FISCAL"],
  quantity: ["QTD", "QUANTIDADE", "QTDE", "QT", "ESTOQUE", "QTD ESTOQUE"],
  unitCost: ["CUSTO", "PRECO DE CUSTO", "VALOR UNITARIO", "VLR UNIT", "CUSTO UNITARIO", "PRECO CUSTO", "VALOR"],
  color: ["COR", "CORES", "COLOR"],
  size: ["TAMANHO", "TAM", "GRADE", "SIZE"],
  brand: ["MARCA", "FABRICANTE", "BRAND"],
  category: ["CATEGORIA", "LINHA", "DEPARTAMENTO", "GRUPO", "TIPO"],
  weight: ["PESO", "PESO KG", "PESO (KG)"],
  unit: ["UN", "UNIDADE", "UNID", "UM"],
};

export function parseSpreadsheet(buffer: Buffer): ExtractedDocument {
  const workbook = XLSX.read(buffer, { type: "buffer" });
  const sheetName = workbook.SheetNames[0];
  if (!sheetName) throw new Error("Planilha vazia: nenhuma aba encontrada");

  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(workbook.Sheets[sheetName], {
    defval: "",
    raw: false,
  });
  if (rows.length === 0) throw new Error(`Aba "${sheetName}" sem linhas de dados`);

  const warnings: string[] = [];
  const headerMap = mapHeaders(Object.keys(rows[0]));
  if (!headerMap.description) {
    throw new Error("Não foi possível identificar a coluna de descrição/produto na planilha");
  }
  if (!headerMap.unitCost) warnings.push("Coluna de custo não identificada — custos ficarão zerados");

  const products: ExtractedProduct[] = [];
  for (const row of rows) {
    const description = String(row[headerMap.description] ?? "").trim();
    if (!description) continue;
    const get = (key: ColumnKey) => (headerMap[key] ? String(row[headerMap[key]!] ?? "").trim() : "");

    const quantity = parseBrNumber(get("quantity")) || 1;
    const unitCost = parseBrNumber(get("unitCost"));
    const extra: Record<string, string> = {};
    for (const k of ["color", "size", "brand", "category", "weight"] as const) {
      const v = get(k);
      if (v) extra[k] = v;
    }

    products.push({
      originalDescription: description,
      reference: get("reference") || undefined,
      barcode: get("barcode").replace(/\D/g, "") || undefined,
      ncm: get("ncm").replace(/\D/g, "") || undefined,
      unit: get("unit") || undefined,
      quantity,
      unitCost,
      totalCost: +(quantity * unitCost).toFixed(2),
      extra: Object.keys(extra).length ? extra : undefined,
    });
  }

  if (products.length === 0) warnings.push("Nenhuma linha de produto válida encontrada");
  return { products, warnings };
}

function mapHeaders(headers: string[]): Partial<Record<ColumnKey, string>> {
  const map: Partial<Record<ColumnKey, string>> = {};
  for (const header of headers) {
    const norm = normalize(header).replace(/[^A-Z0-9 ]/g, "").trim();
    for (const [key, synonyms] of Object.entries(HEADER_SYNONYMS) as [ColumnKey, string[]][]) {
      if (!map[key] && synonyms.includes(norm)) map[key] = header;
    }
  }
  return map;
}

/** Números no formato brasileiro: "1.234,56" → 1234.56 */
export function parseBrNumber(s: string): number {
  if (!s) return 0;
  const cleaned = s.replace(/[R$\s]/g, "");
  const hasComma = cleaned.includes(",");
  const normalized = hasComma ? cleaned.replace(/\./g, "").replace(",", ".") : cleaned;
  const n = parseFloat(normalized);
  return Number.isFinite(n) ? n : 0;
}
