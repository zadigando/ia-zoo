import { HeuristicAiProvider } from "./heuristic-provider";
import { AnthropicAiProvider, isAnthropicAvailable } from "./anthropic-provider";
import type { AiProvider } from "./types";

export * from "./types";
export { HeuristicAiProvider } from "./heuristic-provider";

let provider: AiProvider | null = null;

/**
 * Factory do provider de IA. Usa a API da Anthropic quando há chave
 * configurada; caso contrário, o engine heurístico determinístico —
 * o sistema funciona 100% offline.
 */
export function getAiProvider(): AiProvider {
  if (!provider) {
    provider = isAnthropicAvailable() ? new AnthropicAiProvider() : new HeuristicAiProvider();
  }
  return provider;
}
