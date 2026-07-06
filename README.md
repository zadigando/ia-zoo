# ZOO AI — Automação Inteligente de Cadastro de Produtos

Plataforma web interna da **Zoo** que automatiza 90–95% do cadastro de produtos no ERP **ConnectStore**: recebe NF-e (XML), PDF, planilhas de fornecedores e fotos; extrai e enriquece os dados com IA; calcula preços por regras de markup; detecta duplicidades; encaminha para revisão humana quando a confiança é baixa; preenche o ERP por automação; e prepara os dados para marketplaces (Shopee, Mercado Livre, Amazon, Magalu, Shein e Tray).

> Processo manual: 5–10 min/produto, sujeito a erro de digitação, markup incorreto e duplicidade.
> Com o ZOO AI: segundos por produto, com trilha de auditoria completa e aprendizado contínuo.

## Como rodar

```bash
npm install
npm run db:reset   # cria o banco SQLite e popula com dados de demonstração
npm run dev        # http://localhost:3000
```

**Usuários de demonstração** (senha `zoo123` para todos):

| Perfil | E-mail | Pode |
|---|---|---|
| Administrador | `admin@zoo.com.br` | tudo, incl. regras de markup e configurações |
| Operador de cadastro | `operador@zoo.com.br` | criar lotes, revisar, aprovar, enviar ao ERP |
| Revisor / Aprovador | `revisor@zoo.com.br` | revisar, aprovar/reprovar, enviar ao ERP |
| Visualizador / Gestor | `gestor@zoo.com.br` | somente leitura (dashboards e relatórios) |

**Demonstração em 1 clique:** em *Novo lote* → “Criar lote de demonstração”. O sistema processa uma NF-e de exemplo com: um grupo de variações cor×tamanho, produtos de alta confiança que vão direto ao ERP, um item com falha simulada no ConnectStore, um item de baixa confiança (vai para revisão) e uma duplicidade proposital (EAN já cadastrado) — além de fotos associadas automaticamente pela referência no nome do arquivo.

```bash
npm test           # testes do núcleo (parser NF-e, precificação, validação, variações, planilha)
npm run build      # build de produção
```

## Stack

| Camada | Tecnologia |
|---|---|
| Framework | Next.js 15 (App Router) + React 19 + TypeScript |
| Banco | SQLite + Drizzle ORM (migração natural p/ Postgres) |
| UI | Tailwind CSS 4 + lucide-react + Recharts |
| NF-e | fast-xml-parser (layout 4.00 — extração real e determinística) |
| Planilhas | SheetJS (xlsx/csv, mapeamento tolerante de cabeçalhos) |
| PDF | pdf-parse + heurísticas (fallback quando não há XML) |
| Imagens | sharp (dHash perceptual p/ duplicatas, qualidade, classificação) |
| IA | Engine heurístico determinístico (offline) + adapter opcional da API Anthropic |
| Auth | Sessão por cookie assinado (HMAC) + RBAC por perfil |
| Testes | Vitest |

## Arquitetura

Toda a lógica de negócio vive em `src/core`, separada das rotas — cada módulo da especificação é um diretório:

```
src/core/
├── ingestion/     # lotes, upload, classificação e histórico de arquivos
├── extraction/    # nfe-parser (XML prioritário), spreadsheet-parser, pdf-parser
├── enrichment/    # AiProvider: heurística pt-BR de moda + adapter Anthropic opcional
├── knowledge/     # banco de conhecimento: correções humanas viram aprendizado
├── pricing/       # motor de regras (produto > coleção > marca > subcat > categoria >
│                  #   fornecedor > faixa de custo > global), arredondamento, margem mínima
├── content/       # títulos, descrições, benefícios, SEO, slug — padrões da Zoo
├── variations/    # produto pai + filhos por referência (eixos cor × tamanho)
├── validation/    # duplicidade (EAN/ref/nome), campos obrigatórios, score de confiança
├── images/        # associação por referência, dHash, tipo (frente/costas/…), principal
├── erp/           # interface ErpConnector + MockConnectStoreConnector (evidências + logs)
├── marketplace/   # readiness por canal (título adaptado, atributos, pendências)
├── pipeline/      # orquestrador assíncrono resiliente (pausa/cancela/reprocessa)
├── reports/       # métricas por lote/período/usuário, taxa de automação, export CSV
└── audit/         # trilha de auditoria (quem, quando, antes/depois)
```

### Fluxo do pipeline

1. **Extração** — XML de NF-e é a fonte prioritária; planilha complementa itens pela referência (cor, tamanho, peso, marca); PDF é o último recurso (heurístico, cai em revisão).
2. **Enriquecimento** — correções humanas aprendidas → dados da planilha → dicionários de moda pt-BR + NCM → regras do fornecedor → produtos similares já cadastrados. Cada campo ganha confiança de 0–100.
3. **Variações** — itens da mesma referência viram produto pai + variações (estoque somado, EAN por variação).
4. **Precificação** — regra vencedora por prioridade/especificidade, com breakdown transparente (custo → markup → arredondamento → preço final → margem → conformidade).
5. **Conteúdo** — título curto/completo, descrições comercial e técnica, SEO (meta title/description ≤ limites, slug, keywords).
6. **Imagens** — associação pela referência no nome do arquivo, hash perceptual para duplicatas, classificação frente/costas/detalhe, imagem principal.
7. **Validação e roteamento** — score geral: **≥90%** segue automático · **70–89%** segue com alerta · **<70%** revisão humana · campo obrigatório ausente **bloqueia** · EAN duplicado marca **duplicado**.
8. **ERP** — conector preenche o ConnectStore campo a campo, captura evidências e log passo a passo; erro em um item não trava o lote e permite retry individual.
9. **Marketplaces** — para cada canal: título adaptado ao limite, atributos obrigatórios e pendências.
10. **Aprendizado** — toda correção na revisão vira entrada no banco de conhecimento e é reaplicada nos próximos lotes (com opção “aplicar a produtos semelhantes”).

### Integração real com o ConnectStore

O conector atual é simulado (`MockConnectStoreConnector`) — ele reproduz o preenchimento campo a campo com latência, validações e evidências. Para produção, implemente a interface `ErpConnector` (`src/core/erp/types.ts`) com a API HTTP do ConnectStore ou automação RPA (ex.: Playwright) e troque a factory em `src/core/erp/index.ts`. **Nenhuma outra parte do sistema muda.**

### IA: heurística ou API Anthropic

Sem configuração, o enriquecimento usa o engine heurístico determinístico (dicionários de moda pt-BR, NCM, similaridade e conhecimento aprendido) — funciona 100% offline. Defina `ANTHROPIC_API_KEY` no ambiente para ativar o adapter da API Anthropic (`claude-opus-4-8`, saída estruturada); em qualquer falha da API o sistema cai automaticamente na heurística.

Variáveis de ambiente opcionais:

```
SESSION_SECRET=um-segredo-forte     # assinatura dos cookies de sessão (obrigatório em produção)
ANTHROPIC_API_KEY=sk-ant-...        # ativa o enriquecimento via API Anthropic
```

## Roadmap por fases

- **Fase 1 (este entregável)** — XML, precificação por regras, pipeline completo, revisão humana, cadastro simulado no ERP, relatórios, banco de conhecimento, imagens, estrutura de marketplaces.
- **Fase 2** — conector real do ConnectStore, IA generativa para descrições (adapter já pronto), variações com preço por grade, tratamento avançado de imagens (recorte/fundo).
- **Fase 3** — publicação automática nos marketplaces, monitoramento de pastas (ingestão automática), aprovações inteligentes por histórico de acurácia, painel de metas.

## Estrutura de dados

15+ entidades (ver `src/db/schema.ts`): usuários, fornecedores, marcas, categorias, lotes, documentos fiscais, produtos brutos, produtos finais (com confiança por campo, pendências e sugestões da IA), variações, imagens, regras de preço (com histórico), conhecimento aprendido, correções humanas, cadastros no ERP (tentativas/evidências/logs), prontidão por marketplace, auditoria e configurações.

## Fixtures

`fixtures/` traz NF-e reais de exemplo (layout 4.00), planilha XLSX de fornecedor, DANFE em PDF e fotos nomeadas por referência — usadas pelo lote de demonstração e reutilizáveis em testes manuais de upload. Regeração: `npx tsx scripts/make-fixtures.ts`.
