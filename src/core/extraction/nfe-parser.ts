import { XMLParser } from "fast-xml-parser";
import type { ExtractedDocument, ExtractedProduct } from "./types";

/**
 * Parser de NF-e (layout 4.00). Fonte prioritária de dados: extração
 * determinística e real a partir do XML da nota fiscal.
 * Aceita tanto <nfeProc><NFe>... quanto <NFe> diretamente.
 */
export function parseNfeXml(xml: string): ExtractedDocument {
  const parser = new XMLParser({
    ignoreAttributes: false,
    parseTagValue: false, // manter strings: EAN e NCM não podem virar number
    trimValues: true,
  });

  const doc = parser.parse(xml);
  const nfe = doc?.nfeProc?.NFe ?? doc?.NFe;
  const inf = nfe?.infNFe;
  if (!inf) {
    throw new Error("XML não reconhecido como NF-e: nó infNFe ausente");
  }

  const warnings: string[] = [];
  const emit = inf.emit ?? {};
  const ide = inf.ide ?? {};

  const dets = Array.isArray(inf.det) ? inf.det : inf.det ? [inf.det] : [];
  if (dets.length === 0) warnings.push("NF-e sem itens (det)");

  const products: ExtractedProduct[] = dets.map((det: Record<string, unknown>) => {
    const prod = (det.prod ?? {}) as Record<string, string>;
    const description = String(prod.xProd ?? "").trim();
    const barcode = cleanEan(prod.cEAN) || cleanEan(prod.cEANTrib);
    return {
      originalDescription: description,
      code: prod.cProd ? String(prod.cProd) : undefined,
      reference: extractReference(description) ?? (prod.cProd ? String(prod.cProd) : undefined),
      barcode,
      ncm: prod.NCM ? String(prod.NCM) : undefined,
      cfop: prod.CFOP ? String(prod.CFOP) : undefined,
      unit: prod.uCom ? String(prod.uCom) : undefined,
      quantity: toNumber(prod.qCom),
      unitCost: toNumber(prod.vUnCom),
      totalCost: toNumber(prod.vProd),
    };
  });

  const dhEmi = ide.dhEmi ?? ide.dEmi;

  return {
    supplierName: emit.xNome ? String(emit.xNome) : undefined,
    supplierCnpj: emit.CNPJ ? String(emit.CNPJ) : undefined,
    invoiceNumber: ide.nNF ? String(ide.nNF) : undefined,
    invoiceDate: dhEmi ? String(dhEmi) : undefined,
    totalValue: toNumber(inf.total?.ICMSTot?.vNF),
    products,
    warnings,
  };
}

/** "SEM GTIN" e vazios não são códigos de barras válidos */
function cleanEan(value: unknown): string | undefined {
  const s = String(value ?? "").trim();
  if (!s || /SEM\s*GTIN/i.test(s) || !/^\d{8,14}$/.test(s)) return undefined;
  return s;
}

/** Extrai referência do fornecedor de descrições fiscais como "CAMISETA INF REF K2034 AZUL 04" */
export function extractReference(description: string): string | undefined {
  const m = description.match(/\bREF\b[.:\s]*([A-Z0-9][A-Z0-9./-]{1,19})\b/i);
  return m ? m[1].toUpperCase() : undefined;
}

function toNumber(value: unknown): number {
  const n = parseFloat(String(value ?? "").replace(",", "."));
  return Number.isFinite(n) ? n : 0;
}
