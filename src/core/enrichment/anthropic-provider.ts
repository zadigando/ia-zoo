import Anthropic from "@anthropic-ai/sdk";
import { HeuristicAiProvider } from "./heuristic-provider";
import type { AiProvider, EnrichmentInput, EnrichmentResult, EnrichedFields } from "./types";

/**
 * Provider opcional que usa a API da Anthropic para enriquecimento.
 * Ativado quando ANTHROPIC_API_KEY está configurada; em qualquer falha,
 * cai de volta no engine heurístico para nunca travar o pipeline.
 */

const ENRICHMENT_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["fields", "fieldConfidence"],
  properties: {
    fields: {
      type: "object",
      additionalProperties: false,
      required: ["name"],
      properties: {
        name: { type: "string", description: "Nome comercial do produto em pt-BR" },
        brand: { type: "string" },
        category: { type: "string" },
        subcategory: { type: "string" },
        gender: { type: "string", enum: ["Masculino", "Feminino", "Unissex"] },
        ageGroup: { type: "string", enum: ["Bebê", "Infantil", "Juvenil", "Adulto"] },
        collection: { type: "string" },
        season: { type: "string" },
        color: { type: "string" },
        size: { type: "string" },
        material: { type: "string" },
        targetAudience: { type: "string" },
      },
    },
    fieldConfidence: {
      type: "object",
      additionalProperties: false,
      properties: {
        name: { type: "integer" },
        brand: { type: "integer" },
        category: { type: "integer" },
        subcategory: { type: "integer" },
        gender: { type: "integer" },
        ageGroup: { type: "integer" },
        color: { type: "integer" },
        size: { type: "integer" },
        material: { type: "integer" },
      },
    },
  },
} as const;

export class AnthropicAiProvider implements AiProvider {
  name = "anthropic";
  private client: Anthropic;
  private fallback = new HeuristicAiProvider();

  constructor() {
    this.client = new Anthropic();
  }

  async enrichProduct(input: EnrichmentInput): Promise<EnrichmentResult> {
    // Base heurística: garante atributos/notas e serve de fallback
    const base = await this.fallback.enrichProduct(input);
    try {
      const response = await this.client.messages.create({
        model: "claude-opus-4-8",
        max_tokens: 2048,
        system:
          "Você é um especialista em cadastro de produtos de moda para e-commerce brasileiro. " +
          "Receberá uma descrição fiscal abreviada de nota fiscal e deve extrair dados comerciais em pt-BR. " +
          "Atribua a cada campo uma confiança de 0 a 100. Use as marcas e categorias conhecidas quando possível.",
        messages: [
          {
            role: "user",
            content: JSON.stringify({
              descricaoFiscal: input.description,
              referencia: input.reference,
              ncm: input.ncm,
              fornecedor: input.supplierName,
              dadosPlanilha: input.extra,
              marcasConhecidas: input.context.brands,
              produtosSimilares: input.context.similarProducts.slice(0, 3).map((p) => p.name),
            }),
          },
        ],
        output_config: {
          format: { type: "json_schema", schema: ENRICHMENT_SCHEMA },
        },
      });

      if (response.stop_reason === "refusal") {
        return { ...base, notes: [...base.notes, "API Anthropic recusou a solicitação — heurística aplicada"] };
      }
      const textBlock = response.content.find((b) => b.type === "text");
      if (!textBlock || textBlock.type !== "text") return base;

      const parsed = JSON.parse(textBlock.text) as {
        fields: Partial<EnrichedFields>;
        fieldConfidence: Record<string, number>;
      };

      return {
        fields: { ...base.fields, ...cleanFields(parsed.fields), attributes: base.fields.attributes },
        fieldConfidence: { ...base.fieldConfidence, ...parsed.fieldConfidence },
        notes: [...base.notes, "Enriquecido pela API Anthropic (claude-opus-4-8)"],
        provider: this.name,
      };
    } catch (error) {
      return {
        ...base,
        notes: [...base.notes, `Falha na API Anthropic (${(error as Error).message}) — heurística aplicada`],
      };
    }
  }
}

function cleanFields(fields: Partial<EnrichedFields>): Partial<EnrichedFields> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(fields)) {
    if (typeof v === "string" && v.trim()) out[k] = v.trim();
  }
  return out as Partial<EnrichedFields>;
}

export function isAnthropicAvailable(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY);
}
