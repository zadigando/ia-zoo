/**
 * Gera as fixtures binárias de demonstração:
 *  - fixtures/planilha-horizonte.xlsx (planilha complementar do fornecedor)
 *  - fixtures/danfe-vale-verde.pdf (DANFE simplificada para o fallback de PDF)
 *  - fixtures/imagens/*.svg (fotos de exemplo nomeadas pela referência)
 *
 * Executar: npx tsx scripts/make-fixtures.ts
 */
import * as XLSX from "xlsx";
import fs from "fs";
import path from "path";

const FIXTURES = path.join(process.cwd(), "fixtures");
fs.mkdirSync(path.join(FIXTURES, "imagens"), { recursive: true });

// ── Planilha do fornecedor Horizonte ─────────────────────────
const rows = [
  { "Referência": "TEN-490", "Descrição do Produto": "Tênis Casual Masculino", "EAN": "7899876500011", "NCM": "64041900", "Qtd": 10, "Custo": "65,00", "Cor": "Preto", "Tamanho": "41", "Peso (KG)": "0,8", "Marca": "Horizonte" },
  { "Referência": "TEN-495", "Descrição do Produto": "Tênis Esportivo Feminino", "EAN": "7899876500028", "NCM": "64041100", "Qtd": 10, "Custo": "72,00", "Cor": "Rosa", "Tamanho": "37", "Peso (KG)": "0,75", "Marca": "Horizonte" },
  { "Referência": "SAN-210", "Descrição do Produto": "Sandália Feminina Tira Fina", "EAN": "7899876500035", "NCM": "64042000", "Qtd": 12, "Custo": "35,00", "Cor": "Bege", "Tamanho": "36", "Peso (KG)": "0,4", "Marca": "Horizonte" },
  { "Referência": "CHI-100", "Descrição do Produto": "Chinelo Unissex Confort", "EAN": "7899876500042", "NCM": "64022000", "Qtd": 30, "Custo": "12,00", "Cor": "Azul", "Tamanho": "40", "Peso (KG)": "0,3", "Marca": "Horizonte" },
  { "Referência": "TEN-501-ERR", "Descrição do Produto": "Tênis Infantil Velcro", "EAN": "7899876500059", "NCM": "64041900", "Qtd": 8, "Custo": "48,00", "Cor": "Verde", "Tamanho": "30", "Peso (KG)": "0,5", "Marca": "Horizonte" },
  { "Referência": "BON-77", "Descrição do Produto": "Boné Ajustável Aba Curva", "EAN": "", "NCM": "65050022", "Qtd": 25, "Custo": "15,00", "Cor": "Preto", "Tamanho": "U", "Peso (KG)": "0,15", "Marca": "Horizonte" },
  { "Referência": "MEI-15", "Descrição do Produto": "Meia Esportiva Kit 3 Pares", "EAN": "7899876500073", "NCM": "61159500", "Qtd": 40, "Custo": "8,50", "Cor": "Branco", "Tamanho": "39-43", "Peso (KG)": "0,12", "Marca": "Horizonte" },
];
const sheet = XLSX.utils.json_to_sheet(rows);
const workbook = XLSX.utils.book_new();
XLSX.utils.book_append_sheet(workbook, sheet, "Produtos");
XLSX.writeFile(workbook, path.join(FIXTURES, "planilha-horizonte.xlsx"));
console.log("✓ planilha-horizonte.xlsx");

// ── DANFE simplificada em PDF ────────────────────────────────
// PDF mínimo gerado à mão (fonte Helvetica, uma página) — o suficiente
// para o pdf-parse extrair o texto e o fallback heurístico funcionar.
const lines = [
  "DANFE - DOCUMENTO AUXILIAR DA NOTA FISCAL ELETRONICA",
  "CONFECCOES VALE VERDE S.A.",
  "CNPJ: 98.765.432/0001-10   IE: 335897441120",
  "NF-e No 77310   Serie 1   Emissao: 02/07/2026",
  "DESTINATARIO: ZOO COMERCIO DE MODA LTDA",
  "",
  "DADOS DOS PRODUTOS / SERVICOS",
  "DESCRICAO   NCM   CFOP   UN   QTD   V.UNIT   V.TOTAL",
  "CAMISA SOCIAL MASC ML REF VV-3301 BRANCO M 62052000 5102 UN 12,0000 45,0000 540,00",
  "VESTIDO FEM VISCOSE EST REF VV-3410 VINHO G 62044400 5102 UN 10,0000 58,0000 580,00",
  "BLUSA FEM ALCA REF VV-3502 61061000 5102 UN 15,0000 22,0000 330,00",
  "CALCA JEANS MASC SLIM REF VV-3600 AZUL 42 62034200 5102 UN 14,0000 62,0000 868,00",
  "BLUSAO MOLETOM UNISSEX REF UZ-9012 PRETO GG 61103000 5102 UN 10,0000 49,0000 490,00",
  "",
  "VALOR TOTAL DA NOTA: R$ 2.808,00",
];
fs.writeFileSync(path.join(FIXTURES, "danfe-vale-verde.pdf"), buildSimplePdf(lines));
console.log("✓ danfe-vale-verde.pdf");

// ── Imagens de exemplo (SVG) ─────────────────────────────────
const demoImages: [string, string, string, string][] = [
  // [arquivo, rótulo, cor, hex]
  ["K3050-azul-frente.svg", "Camiseta Infantil K3050", "Azul · frente", "#2563eb"],
  ["K3050-azul-costas.svg", "Camiseta Infantil K3050", "Azul · costas", "#1d4ed8"],
  ["K3050-verde-frente.svg", "Camiseta Infantil K3050", "Verde · frente", "#16a34a"],
  ["K3060-amarelo-frente.svg", "Vestido Infantil K3060", "Amarelo · frente", "#eab308"],
  ["K3060-amarelo-detalhe.svg", "Vestido Infantil K3060", "Amarelo · detalhe", "#ca8a04"],
  ["K3070-frente.svg", "Jaqueta Infantil K3070", "Verde Militar · frente", "#4d7c0f"],
  ["foto-avulsa-sem-referencia.svg", "Foto sem referência", "não associada", "#94a3b8"],
];
// composições distintas por tipo para o hash perceptual diferenciá-las
const SHAPES: Record<string, string> = {
  frente: '<path d="M220 140 h160 l40 60 -40 30 v210 h-160 v-210 l-40 -30 z" fill="#ffffff" opacity="0.3"/><circle cx="300" cy="200" r="18" fill="#ffffff" opacity="0.5"/>',
  costas: '<path d="M220 140 h160 l40 60 -40 30 v210 h-160 v-210 l-40 -30 z" fill="#0b1220" opacity="0.35"/><rect x="250" y="180" width="100" height="40" fill="#ffffff" opacity="0.4"/>',
  detalhe: '<circle cx="300" cy="260" r="150" fill="#ffffff" opacity="0.35"/><circle cx="300" cy="260" r="80" fill="#0b1220" opacity="0.25"/>',
  avulsa: '<rect x="150" y="150" width="300" height="220" fill="#ffffff" opacity="0.3"/>',
};

for (const [file, label, sub, hex] of demoImages) {
  const type = file.includes("costas") ? "costas" : file.includes("detalhe") ? "detalhe" : file.includes("avulsa") ? "avulsa" : "frente";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600" viewBox="0 0 600 600">
  <rect width="600" height="600" fill="#f8fafc"/>
  <rect x="40" y="40" width="520" height="440" rx="16" fill="${hex}" opacity="0.9"/>
  ${SHAPES[type]}
  <text x="300" y="530" text-anchor="middle" font-family="sans-serif" font-size="24" fill="#334155">${label}</text>
  <text x="300" y="565" text-anchor="middle" font-family="sans-serif" font-size="18" fill="#64748b">${sub}</text>
</svg>`;
  fs.writeFileSync(path.join(FIXTURES, "imagens", file), svg);
}
console.log(`✓ ${demoImages.length} imagens de exemplo`);

// ─────────────────────────────────────────────────────────────
function buildSimplePdf(textLines: string[]): Buffer {
  const escape = (s: string) => s.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
  let stream = "BT /F1 9 Tf 40 800 Td 14 TL\n";
  for (const line of textLines) stream += `(${escape(line)}) Tj T*\n`;
  stream += "ET";

  const objects: string[] = [];
  objects.push("<< /Type /Catalog /Pages 2 0 R >>");
  objects.push("<< /Type /Pages /Kids [3 0 R] /Count 1 >>");
  objects.push(
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>"
  );
  objects.push(`<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}\nendstream`);
  objects.push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");

  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [];
  objects.forEach((obj, i) => {
    offsets.push(Buffer.byteLength(pdf));
    pdf += `${i + 1} 0 obj\n${obj}\nendobj\n`;
  });
  const xrefStart = Buffer.byteLength(pdf);
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const off of offsets) pdf += `${String(off).padStart(10, "0")} 00000 n \n`;
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`;
  return Buffer.from(pdf, "latin1");
}
