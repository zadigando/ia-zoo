import { normalize, tokenize, titleCase } from "@/core/text";
import {
  CATEGORY_KEYWORDS,
  NCM_CATEGORY_HINTS,
  COMPOUND_COLORS,
  COLORS,
  GENDER_KEYWORDS,
  AGE_KEYWORDS,
  MATERIAL_KEYWORDS,
  ATTRIBUTE_ABBREVIATIONS,
  WINTER_CATEGORIES,
  SUMMER_CATEGORIES,
  SUMMER_SUBCATEGORIES,
  matchSizeToken,
} from "./dictionaries";
import type { AiProvider, EnrichmentInput, EnrichmentResult, EnrichedFields } from "./types";

/**
 * Engine heurístico determinístico de enriquecimento.
 *
 * Transforma a descrição fiscal bruta em dados comerciais usando:
 *  1. Correções humanas aprendidas (maior prioridade — o sistema aprende com a equipe)
 *  2. Dados complementares de planilha do fornecedor
 *  3. Dicionários de moda pt-BR + NCM
 *  4. Regras por fornecedor
 *  5. Produtos similares já cadastrados
 *
 * Cada campo recebe uma confiança de 0 a 100 conforme a origem do dado.
 */
export class HeuristicAiProvider implements AiProvider {
  name = "heuristica-zoo";

  async enrichProduct(input: EnrichmentInput): Promise<EnrichmentResult> {
    const notes: string[] = [];
    const confidence: Record<string, number> = {};
    const attributes: Record<string, string> = {};

    const norm = normalize(input.description);
    const tokens = tokenize(input.description);
    const { corrections, similarProducts, supplierRules, brands } = input.context;

    // ── Categoria e subcategoria ─────────────────────────────
    let category: string | undefined;
    let subcategory: string | undefined;
    let categoryNoun: string | undefined; // substantivo base para o nome comercial

    for (const token of tokens) {
      const hit = CATEGORY_KEYWORDS[token];
      if (hit) {
        category = hit.category;
        subcategory = hit.subcategory;
        categoryNoun = titleCase(token.toLowerCase());
        confidence.category = 92;
        break;
      }
    }
    if (!category && input.ncm) {
      const hint = NCM_CATEGORY_HINTS.find((h) => input.ncm!.startsWith(h.prefix));
      if (hint) {
        category = hint.hit.category;
        subcategory = hint.hit.subcategory;
        confidence.category = 85;
        notes.push(`Categoria sugerida pelo NCM ${input.ncm}`);
      }
    }
    if (!category && input.extra?.category) {
      category = titleCase(input.extra.category);
      confidence.category = 80;
      notes.push("Categoria vinda da planilha do fornecedor");
    }
    if (!category && supplierRules?.defaultCategory) {
      category = supplierRules.defaultCategory;
      confidence.category = 70;
      notes.push("Categoria padrão do fornecedor aplicada");
    }
    if (!category && similarProducts[0]?.category && similarProducts[0].score >= 0.6) {
      category = similarProducts[0].category;
      subcategory = similarProducts[0].subcategory ?? undefined;
      confidence.category = Math.round(70 + similarProducts[0].score * 20);
      notes.push(`Categoria reaproveitada do produto similar #${similarProducts[0].id}`);
    }
    if (subcategory) confidence.subcategory = confidence.category;

    // ── Cor ──────────────────────────────────────────────────
    let color: string | undefined;
    for (const [compound, value] of Object.entries(COMPOUND_COLORS)) {
      if (norm.includes(compound)) {
        color = value;
        confidence.color = 92;
        break;
      }
    }
    if (!color) {
      for (const token of tokens) {
        if (COLORS[token]) {
          color = COLORS[token];
          confidence.color = 88;
          break;
        }
      }
    }
    if (!color && input.extra?.color) {
      color = titleCase(input.extra.color);
      confidence.color = 90;
    }

    // ── Tamanho ──────────────────────────────────────────────
    let size: string | undefined;
    if (input.extra?.size) {
      size = input.extra.size.toUpperCase();
      confidence.size = 92;
    } else {
      // tamanho costuma ser o último token válido da descrição fiscal
      for (let i = tokens.length - 1; i >= Math.max(0, tokens.length - 3); i--) {
        const match = matchSizeToken(tokens[i]);
        if (match) {
          size = match;
          confidence.size = i === tokens.length - 1 ? 88 : 72;
          break;
        }
      }
    }

    // ── Gênero e faixa etária ────────────────────────────────
    let gender: string | undefined;
    let ageGroup: string | undefined;
    for (const token of tokens) {
      const g = GENDER_KEYWORDS[token];
      if (g && !gender) {
        gender = g.gender;
        confidence.gender = 90;
        if (g.ageGroup && !ageGroup) {
          ageGroup = g.ageGroup;
          confidence.ageGroup = 92;
        }
      }
      const a = AGE_KEYWORDS[token];
      if (a && !ageGroup) {
        ageGroup = a;
        confidence.ageGroup = 90;
      }
    }
    if (!ageGroup && input.ncm) {
      const hint = NCM_CATEGORY_HINTS.find((h) => input.ncm!.startsWith(h.prefix) && h.ageGroup);
      if (hint?.ageGroup) {
        ageGroup = hint.ageGroup;
        confidence.ageGroup = 88;
      }
    }
    if (!ageGroup && supplierRules?.defaultAgeGroup) {
      ageGroup = supplierRules.defaultAgeGroup;
      confidence.ageGroup = 72;
    }
    if (!ageGroup) {
      // tamanho infantil implica faixa etária infantil
      if (size && /^([1-9]|1[0-6])$/.test(size)) {
        ageGroup = "Infantil";
        confidence.ageGroup = 75;
        notes.push("Faixa etária inferida pelo tamanho infantil");
      } else {
        ageGroup = "Adulto";
        confidence.ageGroup = 60;
      }
    }
    if (!gender) {
      gender = "Unissex";
      confidence.gender = 55;
      notes.push("Gênero não identificado — assumido Unissex");
    }

    // ── Material ─────────────────────────────────────────────
    let material: string | undefined;
    for (const token of tokens) {
      if (MATERIAL_KEYWORDS[token] && !CATEGORY_KEYWORDS[token]) {
        material = MATERIAL_KEYWORDS[token];
        confidence.material = 85;
        break;
      }
    }
    // NCM 6109 = camisetas de malha de algodão
    if (!material && input.ncm?.startsWith("6109")) {
      material = "Algodão";
      confidence.material = 78;
      notes.push("Material inferido pelo NCM (malha de algodão)");
    }

    // ── Marca ────────────────────────────────────────────────
    let brand: string | undefined;
    for (const known of brands) {
      if (norm.includes(normalize(known))) {
        brand = known;
        confidence.brand = 95;
        break;
      }
    }
    if (!brand && input.extra?.brand) {
      brand = titleCase(input.extra.brand);
      confidence.brand = 90;
    }
    if (!brand && supplierRules?.brand) {
      brand = supplierRules.brand;
      confidence.brand = 88;
      notes.push("Marca definida pela regra do fornecedor");
    }
    if (!brand && similarProducts[0]?.brand && similarProducts[0].score >= 0.6) {
      brand = similarProducts[0].brand;
      confidence.brand = Math.round(65 + similarProducts[0].score * 20);
      notes.push(`Marca reaproveitada do produto similar #${similarProducts[0].id}`);
    }

    // ── Atributos de abreviações fiscais ─────────────────────
    for (const token of tokens) {
      const attr = ATTRIBUTE_ABBREVIATIONS[token];
      if (attr && !attributes[attr.key]) attributes[attr.key] = attr.value;
    }
    if (material) attributes["Material"] = material;

    // ── Estação e coleção ────────────────────────────────────
    let season: string | undefined;
    if (category && WINTER_CATEGORIES.has(category)) season = "Inverno";
    else if (
      (category && SUMMER_CATEGORIES.has(category)) ||
      (subcategory && SUMMER_SUBCATEGORIES.has(subcategory))
    ) {
      season = "Verão";
    } else season = "Todas as estações";
    confidence.season = season === "Todas as estações" ? 60 : 80;

    const year = new Date().getFullYear();
    const collection =
      season === "Inverno" ? `Outono/Inverno ${year}` : season === "Verão" ? `Primavera/Verão ${year}` : `Coleção ${year}`;
    confidence.collection = 60;

    // ── Público-alvo ─────────────────────────────────────────
    const targetAudience = buildTargetAudience(gender, ageGroup);
    confidence.targetAudience = Math.min(confidence.gender ?? 60, confidence.ageGroup ?? 60);

    // ── Nome comercial ───────────────────────────────────────
    const name = buildCommercialName({
      categoryNoun,
      category,
      subcategory,
      attributes,
      gender,
      ageGroup,
      color,
      description: input.description,
    });
    confidence.name = categoryNoun ? 88 : category ? 78 : 60;

    // ── Correções humanas aprendidas sobrepõem tudo ──────────
    const fields: EnrichedFields = {
      name,
      brand,
      model: input.reference,
      category,
      subcategory,
      gender,
      ageGroup,
      collection,
      season,
      color,
      size,
      material,
      targetAudience,
      attributes,
    };
    for (const [field, correction] of Object.entries(corrections)) {
      if (field in fields || ["name", "brand", "category", "subcategory", "color", "size", "gender", "ageGroup", "material", "collection", "season"].includes(field)) {
        (fields as unknown as Record<string, unknown>)[field] = correction.value;
        confidence[field] = correction.confidence;
        notes.push(`Campo "${field}" aplicado do banco de conhecimento (correção humana anterior)`);
      }
    }

    return { fields, fieldConfidence: confidence, notes, provider: this.name };
  }
}

function buildTargetAudience(gender?: string, ageGroup?: string): string {
  if (!ageGroup || ageGroup === "Adulto") {
    if (gender === "Masculino") return "Homens";
    if (gender === "Feminino") return "Mulheres";
    return "Público adulto";
  }
  if (ageGroup === "Bebê") return "Bebês";
  if (ageGroup === "Infantil") {
    if (gender === "Masculino") return "Meninos";
    if (gender === "Feminino") return "Meninas";
    return "Crianças";
  }
  if (ageGroup === "Juvenil") return "Adolescentes";
  return "Público geral";
}

function buildCommercialName(parts: {
  categoryNoun?: string;
  category?: string;
  subcategory?: string;
  attributes: Record<string, string>;
  gender?: string;
  ageGroup?: string;
  color?: string;
  description: string;
}): string {
  const segments: string[] = [];
  const noun = parts.categoryNoun ?? parts.subcategory ?? parts.category;
  if (noun) {
    segments.push(noun.endsWith("s") && parts.categoryNoun == null ? noun.replace(/s$/, "") : noun);
  } else {
    // sem categoria identificada, título-case da descrição fiscal limpa
    return titleCase(parts.description.toLowerCase().replace(/\bref\b.*$/i, "").trim());
  }
  if (parts.ageGroup && parts.ageGroup !== "Adulto") segments.push(parts.ageGroup);
  if (parts.gender && parts.gender !== "Unissex") {
    if (parts.ageGroup === "Infantil") {
      segments.push(parts.gender === "Masculino" ? "Menino" : "Menina");
    } else {
      segments.push(parts.gender === "Masculino" ? "Masculina" : "Feminina");
    }
  }
  if (parts.attributes["Manga"]) segments.push(`Manga ${parts.attributes["Manga"]}`);
  if (parts.attributes["Estampa"]) segments.push(parts.attributes["Estampa"]);
  if (parts.attributes["Modelagem"]) segments.push(parts.attributes["Modelagem"]);
  if (parts.color) segments.push(parts.color);
  return segments.join(" ");
}
