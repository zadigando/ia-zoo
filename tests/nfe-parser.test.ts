import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";
import { parseNfeXml, extractReference } from "@/core/extraction/nfe-parser";

const fixture = (name: string) => fs.readFileSync(path.join(__dirname, "..", "fixtures", name), "utf-8");

describe("parseNfeXml (NF-e 4.00)", () => {
  it("extrai emitente, número da nota e itens da NF-e da Estrela do Sul", () => {
    const doc = parseNfeXml(fixture("nfe-estrela-do-sul.xml"));
    expect(doc.supplierName).toBe("MALHARIA ESTRELA DO SUL LTDA");
    expect(doc.supplierCnpj).toBe("12345678000190");
    expect(doc.invoiceNumber).toBe("48213");
    expect(doc.products).toHaveLength(13);
    expect(doc.totalValue).toBeCloseTo(4079.4);
  });

  it("extrai os dados fiscais de cada item corretamente", () => {
    const doc = parseNfeXml(fixture("nfe-estrela-do-sul.xml"));
    const first = doc.products[0];
    expect(first.originalDescription).toBe("CAMISETA INF MC MENINO EST REF K2034 AZUL 04");
    expect(first.reference).toBe("K2034");
    expect(first.barcode).toBe("7891234500017");
    expect(first.ncm).toBe("61091000");
    expect(first.quantity).toBe(6);
    expect(first.unitCost).toBeCloseTo(14.9);
    expect(first.totalCost).toBeCloseTo(89.4);
  });

  it('trata "SEM GTIN" como ausência de código de barras', () => {
    const doc = parseNfeXml(fixture("nfe-vale-verde.xml"));
    const blusa = doc.products.find((p) => p.originalDescription.includes("BLUSA"));
    expect(blusa?.barcode).toBeUndefined();
  });

  it("mantém NCM como string preservando zeros e não converte EAN em número", () => {
    const doc = parseNfeXml(fixture("nfe-horizonte.xml"));
    const tenis = doc.products[0];
    expect(typeof tenis.ncm).toBe("string");
    expect(tenis.barcode).toBe("7899876500011");
  });

  it("item sem NCM na nota fica sem NCM (vai gerar bloqueio na validação)", () => {
    const doc = parseNfeXml(fixture("nfe-horizonte.xml"));
    const bone = doc.products.find((p) => p.originalDescription.includes("BONE"));
    expect(bone?.ncm).toBeUndefined();
  });

  it("rejeita XML que não é NF-e", () => {
    expect(() => parseNfeXml("<foo><bar/></foo>")).toThrow(/infNFe/);
  });
});

describe("extractReference", () => {
  it("extrai referência de descrições fiscais", () => {
    expect(extractReference("CAMISETA INF MC REF K2034 AZUL 04")).toBe("K2034");
    expect(extractReference("TENIS CASUAL MASC REF TEN-490 PRETO 41")).toBe("TEN-490");
    expect(extractReference("BLUSAO REF: UZ-9012 PRETO")).toBe("UZ-9012");
    expect(extractReference("PRODUTO SEM REFERENCIA")).toBeUndefined();
  });
});
