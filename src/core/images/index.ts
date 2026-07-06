import sharp from "sharp";
import path from "path";
import fs from "fs";
import { db } from "@/db";
import { images, products } from "@/db/schema";
import { eq, and, isNull } from "drizzle-orm";
import { normalize, tokenize } from "@/core/text";
import { nowIso } from "@/lib/format";

/**
 * Módulo de imagens: hash perceptual para duplicatas, classificação
 * por tipo (frente/costas/detalhe...), associação automática ao
 * produto pela referência no nome do arquivo e escolha da principal.
 */

export const UPLOADS_DIR = path.join(process.cwd(), "data", "uploads");

const TYPE_KEYWORDS: Record<string, string> = {
  FRENTE: "frente", FRONT: "frente", F: "frente",
  COSTAS: "costas", BACK: "costas", TRAS: "costas",
  LATERAL: "lateral", SIDE: "lateral", LADO: "lateral",
  DETALHE: "detalhe", DETAIL: "detalhe", ZOOM: "detalhe",
  ETIQUETA: "etiqueta", TAG: "etiqueta",
  EMBALAGEM: "embalagem", CAIXA: "embalagem",
};

const TYPE_ORDER: Record<string, number> = {
  frente: 0, costas: 1, lateral: 2, detalhe: 3, etiqueta: 4, embalagem: 5, variacao: 6, indefinido: 7,
};

export async function analyzeImage(buffer: Buffer): Promise<{
  hash: string;
  qualityStatus: "boa" | "baixa_resolucao" | "incompativel" | "nao_avaliada";
}> {
  try {
    const meta = await sharp(buffer).metadata();
    const { data } = await sharp(buffer)
      .grayscale()
      .resize(17, 16, { fit: "fill" })
      .raw()
      .toBuffer({ resolveWithObject: true });

    // dHash 16x16 (gradiente horizontal): detecta re-uploads da mesma foto
    // sem colapsar imagens diferentes com estrutura de luminância parecida
    let bits = "";
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        bits += data[y * 17 + x] < data[y * 17 + x + 1] ? "1" : "0";
      }
    }
    let hash = "";
    for (let i = 0; i < bits.length; i += 4) {
      hash += parseInt(bits.slice(i, i + 4), 2).toString(16);
    }
    const quality = (meta.width ?? 0) < 500 || (meta.height ?? 0) < 500 ? "baixa_resolucao" : "boa";
    return { hash, qualityStatus: quality };
  } catch {
    return { hash: "", qualityStatus: "incompativel" };
  }
}

export function classifyImageType(fileName: string): string {
  const tokens = tokenize(fileName.replace(/\.[a-z0-9]+$/i, ""));
  for (const token of tokens) {
    if (TYPE_KEYWORDS[token]) return TYPE_KEYWORDS[token];
  }
  return "indefinido";
}

export async function saveUploadedImage(input: {
  batchId: number;
  fileName: string;
  buffer: Buffer;
}): Promise<number> {
  const dir = path.join(UPLOADS_DIR, `lote-${input.batchId}`, "imagens");
  fs.mkdirSync(dir, { recursive: true });
  const safeName = `${Date.now()}-${input.fileName.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
  const filePath = path.join(dir, safeName);
  fs.writeFileSync(filePath, input.buffer);

  const { hash, qualityStatus } = await analyzeImage(input.buffer);

  const row = db
    .insert(images)
    .values({
      batchId: input.batchId,
      fileName: input.fileName,
      filePath: path.relative(process.cwd(), filePath),
      type: classifyImageType(input.fileName) as never,
      qualityStatus,
      hash: hash || null,
      createdAt: nowIso(),
    })
    .returning({ id: images.id })
    .get();
  return row.id;
}

/**
 * Associa imagens soltas do lote aos produtos criados:
 * 1. referência do produto presente no nome do arquivo (mais confiável)
 * 2. tokens do nome do produto no nome do arquivo
 * Depois marca duplicadas (mesmo hash), ordena e define a principal.
 */
export function associateImagesToProducts(batchId: number): { associated: number; unmatched: number } {
  const batchImages = db
    .select()
    .from(images)
    .where(and(eq(images.batchId, batchId), isNull(images.productId)))
    .all();
  const batchProducts = db.select().from(products).where(eq(products.batchId, batchId)).all();

  let associated = 0;
  for (const image of batchImages) {
    const fileNorm = normalize(image.fileName);
    let matchedId: number | null = null;

    for (const product of batchProducts) {
      if (product.reference && fileNorm.includes(normalize(product.reference))) {
        matchedId = product.id;
        break;
      }
    }
    if (!matchedId) {
      let bestScore = 0;
      for (const product of batchProducts) {
        const nameTokens = tokenize(product.name).filter((t) => t.length > 3);
        if (nameTokens.length === 0) continue;
        const hits = nameTokens.filter((t) => fileNorm.includes(t)).length;
        const score = hits / nameTokens.length;
        if (score > bestScore && score >= 0.5) {
          bestScore = score;
          matchedId = product.id;
        }
      }
    }
    if (matchedId) {
      db.update(images).set({ productId: matchedId }).where(eq(images.id, image.id)).run();
      associated++;
    }
  }

  for (const product of batchProducts) {
    organizeProductImages(product.id);
  }
  return { associated, unmatched: batchImages.length - associated };
}

/** Marca duplicadas, ordena por tipo e define imagem principal */
export function organizeProductImages(productId: number): void {
  const productImages = db
    .select()
    .from(images)
    .where(eq(images.productId, productId))
    .all()
    // dedup em ordem de preferência: entre duas imagens iguais, mantém a de tipo mais nobre (frente > costas > …)
    .sort((a, b) => (TYPE_ORDER[a.type] ?? 9) - (TYPE_ORDER[b.type] ?? 9) || a.id - b.id);
  if (productImages.length === 0) return;

  const seenHashes = new Set<string>();
  for (const img of productImages) {
    if (img.hash) {
      if (seenHashes.has(img.hash)) {
        db.update(images).set({ isDuplicate: true }).where(eq(images.id, img.id)).run();
        img.isDuplicate = true;
      } else {
        seenHashes.add(img.hash);
      }
    }
  }

  const usable = productImages.filter((i) => !i.isDuplicate && i.qualityStatus !== "incompativel");

  usable.forEach((img, index) => {
    db.update(images)
      .set({ sortOrder: index, isMain: index === 0 })
      .where(eq(images.id, img.id))
      .run();
  });
}
