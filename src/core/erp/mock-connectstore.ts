import type { ErpConnector, ErpProductPayload, ErpResult } from "./types";
import type { ErpLogEntry } from "@/db/schema";

/**
 * Conector simulado do ConnectStore.
 * Reproduz o fluxo real de preenchimento campo a campo com latência,
 * validações do ERP e captura de evidências — permitindo demonstrar e
 * testar todo o pipeline sem o ERP real.
 *
 * Falhas determinísticas para demonstração:
 *  - payload inválido (campos obrigatórios do ERP ausentes) → erro de validação
 *  - referência terminando em "-ERR" → simula timeout ao salvar
 */
export class MockConnectStoreConnector implements ErpConnector {
  name = "connectstore-mock";

  async registerProduct(payload: ErpProductPayload): Promise<ErpResult> {
    const logs: ErpLogEntry[] = [];
    const log = (step: string, detail: string, ok = true) => {
      logs.push({ at: new Date().toISOString(), step, detail, ok });
    };

    const fail = (step: string, message: string): ErpResult => {
      log(step, message, false);
      return {
        success: false,
        errorMessage: message,
        failedStep: step,
        logs,
        evidence: { payload, capturedAt: new Date().toISOString() },
      };
    };

    log("abrir_erp", "Sessão do ConnectStore aberta (módulo Produtos > Novo Cadastro)");
    await wait(30);

    // validações que o ERP faria
    if (!payload.name?.trim()) return fail("validacao", "ERP recusou: campo Nome do Produto é obrigatório");
    if (!payload.category?.trim()) return fail("validacao", "ERP recusou: campo Categoria é obrigatório");
    if (payload.price == null || payload.price <= 0)
      return fail("validacao", "ERP recusou: Preço de Venda deve ser maior que zero");

    const fieldMap: [string, unknown][] = [
      ["Nome", payload.name],
      ["Descrição", payload.description ? `${payload.description.slice(0, 60)}…` : "(vazio)"],
      ["Marca", payload.brand ?? "(vazio)"],
      ["Categoria", `${payload.category}${payload.subcategory ? ` > ${payload.subcategory}` : ""}`],
      ["Fornecedor", payload.supplierName ?? "(vazio)"],
      ["Referência", payload.reference ?? "(vazio)"],
      ["Código de barras", payload.barcode ?? "(vazio)"],
      ["NCM", payload.ncm ?? "(vazio)"],
      ["Preço de custo", payload.cost.toFixed(2)],
      ["Preço de venda", payload.price.toFixed(2)],
      ["Estoque", payload.stock],
      ["Peso", payload.weight ?? "(vazio)"],
    ];
    for (const [field, value] of fieldMap) {
      log("preencher_campo", `Campo "${field}" preenchido: ${value}`);
      await wait(8);
    }

    if (payload.variations.length > 0) {
      log("variacoes", `Grade de variações criada com ${payload.variations.length} item(ns)`);
      for (const v of payload.variations) {
        log(
          "variacoes",
          `Variação ${[v.color, v.size].filter(Boolean).join(" / ") || "única"} — estoque ${v.stock}, EAN ${v.barcode ?? "—"}`
        );
        await wait(5);
      }
    }

    if (payload.imagePaths.length > 0) {
      log("imagens", `${payload.imagePaths.length} imagem(ns) enviada(s) para a galeria do produto`);
      await wait(20);
    } else {
      log("imagens", "Nenhuma imagem enviada — produto ficará sem foto no ERP", true);
    }

    if (payload.seo) {
      log("seo", `SEO preenchido (slug: ${payload.seo.slug})`);
    }

    // falha determinística de demonstração
    if (payload.reference?.toUpperCase().endsWith("-ERR")) {
      await wait(50);
      return fail("salvar", "Timeout ao salvar: o ConnectStore não respondeu em 30s (simulado)");
    }

    await wait(40);
    const erpCode = `CS-${String(hashCode(payload.reference ?? payload.name)).padStart(6, "0")}`;
    log("salvar", `Produto salvo com sucesso no ConnectStore — código ${erpCode}`);

    return {
      success: true,
      erpProductCode: erpCode,
      logs,
      evidence: {
        payload,
        erpProductCode: erpCode,
        screenshot: `evidencia-${erpCode}.png (simulada)`,
        capturedAt: new Date().toISOString(),
      },
    };
  }
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function hashCode(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0;
  return Math.abs(h) % 1000000;
}
