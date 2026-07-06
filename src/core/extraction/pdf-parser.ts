// Import direto do módulo interno evita o modo debug do pdf-parse
// (o index.js do pacote tenta ler um arquivo de teste quando importado como entry)
import pdfParse from "pdf-parse/lib/pdf-parse.js";
import { onlyDigits } from "@/core/text";
import type { ExtractedDocument, ExtractedProduct } from "./types";

/**
 * Extração de DANFE/nota em PDF — fallback quando não há XML.
 * Extrai texto e aplica heurísticas: resultado tem confiança menor,
 * por isso os produtos vindos de PDF tendem a cair em revisão humana.
 */
export async function parsePdfInvoice(buffer: Buffer): Promise<ExtractedDocument> {
  const { text } = await pdfParse(buffer);
  return extractFromPdfText(text);
}

export function extractFromPdfText(text: string): ExtractedDocument {
  const warnings: string[] = ["Dados extraídos de PDF por heurística — revisar antes do cadastro"];

  const cnpjMatch = text.match(/CNPJ[:\s]*([\d./-]{14,18})/i);
  const invoiceMatch = text.match(/(?:N[ºO°.]?\s*(?:DA\s*)?(?:NF-?E?|NOTA)[:\s#]*|NF-?E?\s*N[ºO°.]?\s*)(\d{3,9})/i);
  const dateMatch = text.match(/(\d{2}\/\d{2}\/\d{4})/);

  const products: ExtractedProduct[] = [];
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);

  for (const line of lines) {
    // Linha de item típica de DANFE: descrição ... NCM CFOP UN QTD V.UNIT V.TOTAL
    const m = line.match(
      /^(.*?)\s+(\d{8})\s+(\d{4})\s+([A-Z]{2,4})\s+([\d.,]+)\s+([\d.,]+)\s+([\d.,]+)\s*$/
    );
    if (m) {
      const [, desc, ncm, cfop, unit, qty, unitCost, total] = m;
      const description = desc.replace(/^\d+\s+/, "").trim();
      if (description.length < 3) continue;
      products.push({
        originalDescription: description,
        ncm,
        cfop,
        unit,
        quantity: brNum(qty),
        unitCost: brNum(unitCost),
        totalCost: brNum(total),
      });
    }
  }

  if (products.length === 0) {
    warnings.push("Nenhum item identificado no texto do PDF — pode exigir digitação manual");
  }

  return {
    supplierCnpj: cnpjMatch ? onlyDigits(cnpjMatch[1]) : undefined,
    invoiceNumber: invoiceMatch ? invoiceMatch[1] : undefined,
    invoiceDate: dateMatch ? toIsoDate(dateMatch[1]) : undefined,
    products,
    warnings,
  };
}

function brNum(s: string): number {
  const n = parseFloat(s.replace(/\./g, "").replace(",", "."));
  return Number.isFinite(n) ? n : 0;
}

function toIsoDate(br: string): string {
  const [d, m, y] = br.split("/");
  return `${y}-${m}-${d}`;
}
