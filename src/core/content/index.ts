import { slugify } from "@/core/text";
import type { EnrichedFields } from "@/core/enrichment/types";
import type { SeoData } from "@/db/schema";

/**
 * Geração de conteúdo comercial e SEO seguindo os padrões da Zoo.
 * Determinística: produtos similares e variações recebem conteúdo
 * consistente, trocando apenas os atributos que diferem.
 */

export type GeneratedContent = {
  shortTitle: string;
  title: string;
  description: string;
  techDescription: string;
  benefits: string[];
  features: string[];
  seo: SeoData;
};

export function generateContent(
  fields: EnrichedFields,
  extras: { reference?: string; ncm?: string }
): GeneratedContent {
  const name = fields.name;
  const brandSuffix = fields.brand ? ` - ${fields.brand}` : "";
  const refSuffix = extras.reference ? ` (Ref. ${extras.reference})` : "";

  const title = `${name}${brandSuffix}${refSuffix}`;
  const shortTitle = truncate(`${name}${brandSuffix}`, 60);

  const audience = fields.targetAudience ? ` Ideal para ${fields.targetAudience.toLowerCase()}.` : "";
  const materialLine = fields.material
    ? ` Confeccionado em ${fields.material.toLowerCase()}, oferece conforto e durabilidade para o dia a dia.`
    : " Produzido com materiais selecionados para garantir conforto e durabilidade.";
  const seasonLine =
    fields.season && fields.season !== "Todas as estações"
      ? ` Peça da coleção ${fields.collection ?? fields.season}, perfeita para o ${fields.season.toLowerCase()}.`
      : "";

  const description =
    `${name}${fields.brand ? ` da ${fields.brand}` : ""} é a escolha certa para quem busca estilo e qualidade.` +
    materialLine +
    audience +
    seasonLine +
    ` Garanta já ${startsWithVowelSound(name) ? "a sua" : "o seu"} na Zoo!`;

  const features: string[] = [];
  if (fields.brand) features.push(`Marca: ${fields.brand}`);
  if (fields.category) features.push(`Categoria: ${fields.category}${fields.subcategory ? ` / ${fields.subcategory}` : ""}`);
  if (fields.color) features.push(`Cor: ${fields.color}`);
  if (fields.size) features.push(`Tamanho: ${fields.size}`);
  if (fields.gender) features.push(`Gênero: ${fields.gender}`);
  if (fields.ageGroup) features.push(`Faixa etária: ${fields.ageGroup}`);
  if (fields.material) features.push(`Material: ${fields.material}`);
  for (const [key, value] of Object.entries(fields.attributes)) {
    if (key !== "Material") features.push(`${key}: ${value}`);
  }
  if (extras.reference) features.push(`Referência: ${extras.reference}`);

  const techDescription = [
    ...features,
    extras.ncm ? `NCM: ${extras.ncm}` : null,
  ]
    .filter(Boolean)
    .join("\n");

  const benefits = [
    "Qualidade garantida pela Zoo",
    fields.material ? `Tecido em ${fields.material.toLowerCase()} confortável` : "Materiais confortáveis e resistentes",
    "Envio rápido para todo o Brasil",
    "Troca facilitada em até 30 dias",
  ];

  const keywords = buildKeywords(fields);
  const slug = slugify(`${name} ${fields.brand ?? ""} ${extras.reference ?? ""}`);

  const seo: SeoData = {
    metaTitle: truncate(`${name}${brandSuffix} | Zoo`, 60),
    metaDescription: truncate(
      `Compre ${name}${fields.brand ? ` da ${fields.brand}` : ""} na Zoo. ${
        fields.material ? `Em ${fields.material.toLowerCase()}. ` : ""
      }Envio rápido e troca fácil. Confira!`,
      160
    ),
    keywords,
    slug,
  };

  return { shortTitle, title, description, techDescription, benefits, features, seo };
}

/** Variações reutilizam a descrição base trocando apenas cor/tamanho */
export function adaptContentForVariation(
  base: GeneratedContent,
  variation: { color?: string; size?: string }
): Pick<GeneratedContent, "description"> {
  let description = base.description;
  if (variation.color) {
    description = description.replace(/Cor: [^\n.]+/g, `Cor: ${variation.color}`);
  }
  return { description };
}

function buildKeywords(fields: EnrichedFields): string[] {
  const kws = new Set<string>();
  const add = (s?: string) => s && kws.add(s.toLowerCase());
  add(fields.category);
  add(fields.subcategory);
  add(fields.brand);
  add(fields.color);
  add(fields.gender !== "Unissex" ? fields.gender : undefined);
  add(fields.ageGroup !== "Adulto" ? fields.ageGroup : undefined);
  add(fields.material);
  if (fields.category && fields.ageGroup && fields.ageGroup !== "Adulto") {
    kws.add(`${fields.category} ${fields.ageGroup}`.toLowerCase());
  }
  if (fields.category && fields.color) {
    kws.add(`${fields.category} ${fields.color}`.toLowerCase());
  }
  return [...kws].slice(0, 12);
}

function truncate(s: string, max: number): string {
  return s.length <= max ? s : s.slice(0, max - 1).trimEnd() + "…";
}

function startsWithVowelSound(s: string): boolean {
  // heurística simples de gênero gramatical para o CTA
  const feminineEndings = ["a", "ã", "ção"];
  const firstWord = s.split(" ")[0]?.toLowerCase() ?? "";
  return feminineEndings.some((e) => firstWord.endsWith(e));
}
