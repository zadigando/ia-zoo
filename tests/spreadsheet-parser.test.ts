import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";
import { parseSpreadsheet, parseBrNumber } from "@/core/extraction/spreadsheet-parser";

describe("parseSpreadsheet", () => {
  it("lê a planilha do fornecedor com mapeamento tolerante de cabeçalhos", () => {
    const buffer = fs.readFileSync(path.join(__dirname, "..", "fixtures", "planilha-horizonte.xlsx"));
    const doc = parseSpreadsheet(buffer);
    expect(doc.products.length).toBeGreaterThanOrEqual(7);

    const tenis = doc.products.find((p) => p.reference === "TEN-490")!;
    expect(tenis.barcode).toBe("7899876500011");
    expect(tenis.ncm).toBe("64041900");
    expect(tenis.quantity).toBe(10);
    expect(tenis.unitCost).toBeCloseTo(65);
    expect(tenis.extra?.color).toBe("Preto");
    expect(tenis.extra?.size).toBe("41");
    expect(tenis.extra?.brand).toBe("Horizonte");
  });
});

describe("parseBrNumber", () => {
  it("converte números no formato brasileiro", () => {
    expect(parseBrNumber("1.234,56")).toBeCloseTo(1234.56);
    expect(parseBrNumber("65,00")).toBeCloseTo(65);
    expect(parseBrNumber("R$ 12,90")).toBeCloseTo(12.9);
    expect(parseBrNumber("100")).toBe(100);
    expect(parseBrNumber("")).toBe(0);
  });
});
