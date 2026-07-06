// Dicionários de domínio para moda/varejo brasileiro.
// As descrições fiscais chegam abreviadas e em caixa alta
// (ex.: "CAMISETA INF MC MENINO EST REF K2034 AZUL 04"),
// então o casamento é feito sobre tokens normalizados sem acento.

export type CategoryHit = { category: string; subcategory?: string };

export const CATEGORY_KEYWORDS: Record<string, CategoryHit> = {
  CAMISETA: { category: "Camisetas" },
  REGATA: { category: "Camisetas", subcategory: "Regatas" },
  POLO: { category: "Camisas", subcategory: "Polo" },
  CAMISA: { category: "Camisas" },
  CALCA: { category: "Calças" },
  LEGGING: { category: "Calças", subcategory: "Leggings" },
  BERMUDA: { category: "Bermudas e Shorts", subcategory: "Bermudas" },
  SHORT: { category: "Bermudas e Shorts", subcategory: "Shorts" },
  SHORTS: { category: "Bermudas e Shorts", subcategory: "Shorts" },
  VESTIDO: { category: "Vestidos" },
  SAIA: { category: "Saias" },
  BLUSA: { category: "Blusas" },
  BLUSAO: { category: "Moletons", subcategory: "Blusões" },
  MOLETOM: { category: "Moletons" },
  JAQUETA: { category: "Jaquetas e Casacos", subcategory: "Jaquetas" },
  CASACO: { category: "Jaquetas e Casacos", subcategory: "Casacos" },
  TENIS: { category: "Calçados", subcategory: "Tênis" },
  SANDALIA: { category: "Calçados", subcategory: "Sandálias" },
  CHINELO: { category: "Calçados", subcategory: "Chinelos" },
  SAPATO: { category: "Calçados", subcategory: "Sapatos" },
  MEIA: { category: "Acessórios", subcategory: "Meias" },
  BONE: { category: "Acessórios", subcategory: "Bonés" },
  CINTO: { category: "Acessórios", subcategory: "Cintos" },
  MOCHILA: { category: "Acessórios", subcategory: "Mochilas" },
  PIJAMA: { category: "Pijamas" },
  CUECA: { category: "Moda Íntima", subcategory: "Cuecas" },
  CALCINHA: { category: "Moda Íntima", subcategory: "Calcinhas" },
  SUTIA: { category: "Moda Íntima", subcategory: "Sutiãs" },
  BODY: { category: "Bebê", subcategory: "Bodies" },
  MACACAO: { category: "Macacões" },
  TOP: { category: "Moda Fitness", subcategory: "Tops" },
  CONJUNTO: { category: "Conjuntos" },
  SUETER: { category: "Moletons", subcategory: "Suéteres" },
  CARDIGAN: { category: "Jaquetas e Casacos", subcategory: "Cardigãs" },
};

/** Prefixos de NCM → categoria (fonte fiscal, confiança alta) */
export const NCM_CATEGORY_HINTS: { prefix: string; hit: CategoryHit; ageGroup?: string }[] = [
  { prefix: "6109", hit: { category: "Camisetas" } },
  { prefix: "6105", hit: { category: "Camisas" } },
  { prefix: "6205", hit: { category: "Camisas" } },
  { prefix: "6110", hit: { category: "Moletons" } },
  { prefix: "6111", hit: { category: "Bebê" }, ageGroup: "Bebê" },
  { prefix: "6209", hit: { category: "Bebê" }, ageGroup: "Bebê" },
  { prefix: "6115", hit: { category: "Acessórios", subcategory: "Meias" } },
  { prefix: "6212", hit: { category: "Moda Íntima" } },
  { prefix: "6207", hit: { category: "Moda Íntima" } },
  { prefix: "6208", hit: { category: "Moda Íntima" } },
  { prefix: "6404", hit: { category: "Calçados" } },
  { prefix: "6403", hit: { category: "Calçados" } },
  { prefix: "6402", hit: { category: "Calçados" } },
  { prefix: "6505", hit: { category: "Acessórios", subcategory: "Bonés" } },
];

/** Cores compostas primeiro (bigramas), depois simples */
export const COMPOUND_COLORS: Record<string, string> = {
  "AZUL MARINHO": "Azul Marinho",
  "AZUL BEBE": "Azul Bebê",
  "AZUL CLARO": "Azul Claro",
  "AZUL ROYAL": "Azul Royal",
  "VERDE MILITAR": "Verde Militar",
  "VERDE AGUA": "Verde Água",
  "OFF WHITE": "Off White",
  "ROSA BEBE": "Rosa Bebê",
  "ROSA PINK": "Pink",
  "CINZA MESCLA": "Cinza Mescla",
  "CINZA CHUMBO": "Chumbo",
};

export const COLORS: Record<string, string> = {
  PRETO: "Preto", PRETA: "Preto",
  BRANCO: "Branco", BRANCA: "Branco",
  AZUL: "Azul", MARINHO: "Azul Marinho",
  VERMELHO: "Vermelho", VERMELHA: "Vermelho",
  VERDE: "Verde",
  AMARELO: "Amarelo", AMARELA: "Amarelo",
  ROSA: "Rosa", PINK: "Pink",
  CINZA: "Cinza", MESCLA: "Cinza Mescla",
  BEGE: "Bege", MARROM: "Marrom",
  ROXO: "Roxo", LILAS: "Lilás",
  LARANJA: "Laranja", VINHO: "Vinho",
  DOURADO: "Dourado", PRATA: "Prata",
  SALMAO: "Salmão", CARAMELO: "Caramelo",
  CRU: "Cru", CHUMBO: "Chumbo", GRAFITE: "Grafite",
  NUDE: "Nude", TURQUESA: "Turquesa",
  PETROLEO: "Petróleo", BORDO: "Bordô", MOSTARDA: "Mostarda",
};

export const LETTER_SIZES = new Set(["PP", "P", "M", "G", "GG", "XG", "XGG", "EG", "EGG", "U", "UNICO"]);
export const KID_SIZES = new Set(["RN", "1", "2", "3", "4", "6", "8", "10", "12", "14", "16"]);

export function matchSizeToken(token: string): string | null {
  const t = token.replace(/^0+(?=\d)/, ""); // "04" → "4"
  if (LETTER_SIZES.has(token)) return token === "UNICO" ? "Único" : token;
  if (KID_SIZES.has(t)) return t;
  const n = parseInt(t, 10);
  if (!Number.isNaN(n) && n >= 33 && n <= 58) return String(n); // adulto/calçado
  return null;
}

export const GENDER_KEYWORDS: Record<string, { gender: string; ageGroup?: string }> = {
  MASCULINO: { gender: "Masculino" },
  MASCULINA: { gender: "Masculino" },
  MASC: { gender: "Masculino" },
  MAS: { gender: "Masculino" },
  FEMININO: { gender: "Feminino" },
  FEMININA: { gender: "Feminino" },
  FEM: { gender: "Feminino" },
  UNISSEX: { gender: "Unissex" },
  MENINO: { gender: "Masculino", ageGroup: "Infantil" },
  MENINA: { gender: "Feminino", ageGroup: "Infantil" },
};

export const AGE_KEYWORDS: Record<string, string> = {
  INFANTIL: "Infantil", INF: "Infantil",
  JUVENIL: "Juvenil", JUV: "Juvenil",
  ADULTO: "Adulto", ADULTA: "Adulto", AD: "Adulto",
  BEBE: "Bebê", BB: "Bebê", RN: "Bebê",
  KIDS: "Infantil", BABY: "Bebê", TEEN: "Juvenil",
};

export const MATERIAL_KEYWORDS: Record<string, string> = {
  ALGODAO: "Algodão", ALG: "Algodão",
  POLIESTER: "Poliéster", POL: "Poliéster",
  VISCOSE: "Viscose", VISC: "Viscose",
  MALHA: "Malha", MOLETOM: "Moletom",
  JEANS: "Jeans", DENIM: "Jeans",
  ELASTANO: "Elastano", LINHO: "Linho",
  SARJA: "Sarja", COURO: "Couro",
  SUEDE: "Suede", TRICOT: "Tricô", TRICO: "Tricô",
  NYLON: "Nylon", LYCRA: "Lycra",
};

/** Abreviações fiscais → atributo comercial */
export const ATTRIBUTE_ABBREVIATIONS: Record<string, { key: string; value: string }> = {
  MC: { key: "Manga", value: "Curta" },
  ML: { key: "Manga", value: "Longa" },
  "S/MANGA": { key: "Manga", value: "Sem manga" },
  EST: { key: "Estampa", value: "Estampada" },
  ESTAMPADA: { key: "Estampa", value: "Estampada" },
  ESTAMPADO: { key: "Estampa", value: "Estampada" },
  LISA: { key: "Estampa", value: "Lisa" },
  LISO: { key: "Estampa", value: "Lisa" },
  BASICA: { key: "Estilo", value: "Básica" },
  BASICO: { key: "Estilo", value: "Básica" },
  BAS: { key: "Estilo", value: "Básica" },
  SLIM: { key: "Modelagem", value: "Slim" },
  SKINNY: { key: "Modelagem", value: "Skinny" },
  RETA: { key: "Modelagem", value: "Reta" },
  JOGGER: { key: "Modelagem", value: "Jogger" },
  CAPUZ: { key: "Capuz", value: "Com capuz" },
  ZIPER: { key: "Fechamento", value: "Zíper" },
  BOTAO: { key: "Fechamento", value: "Botão" },
};

/** Categorias associadas a estações (para sugerir estação/coleção) */
export const WINTER_CATEGORIES = new Set(["Moletons", "Jaquetas e Casacos"]);
export const SUMMER_CATEGORIES = new Set(["Bermudas e Shorts", "Moda Praia"]);
export const SUMMER_SUBCATEGORIES = new Set(["Regatas", "Chinelos", "Sandálias"]);

/** Tokens que nunca devem entrar no nome comercial */
export const NOISE_TOKENS = new Set(["REF", "COD", "C", "S", "UN", "PC", "KIT", "GRADE", "TAM", "T"]);
