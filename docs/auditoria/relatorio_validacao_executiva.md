# Contagem+ — Relatório de Diagnóstico de Dependências, Validação no Navegador e Plano de Execução

## 1. Diagnóstico e Proposta de Regularização das Dependências (Prioridade Máxima)

### 1.1 Inconsistência Factual Encontrada

A auditoria identificou uma disparidade entre o `package.json`, o `package-lock.json` e os pacotes instalados em `node_modules`:

| Pacote | Declarado no `package.json` | Instalado em `node_modules` | Situação no Registro Oficial npm |
| :--- | :--- | :--- | :--- |
| **next** | `^16.4.0` | `15.0.3` | Linha Next.js 16/15 moderna |
| **react** | `^19.3.0` | `19.0.0-rc-66855b96-20241106` | Versão estável do React 19 disponível |
| **react-dom** | `^19.3.0` | `19.0.0-rc-66855b96-20241106` | Versão estável do React 19 disponível |
| **typescript** | `^7.0.2` | `5.9.3` | **Inexistente no npm** (máxima estável: `5.9.3`) |
| **eslint** | `^10.12.0` | `9.21.0` | **Incompatível com plugins** (plugins exigem `peer eslint: "^8 || ^9"`) |
| **@types/node** | `^20` | `^20.x` | Incompatível com `vitest@5.0.3` (exige `>=22`). Node do sistema: `v24.20.0` |

### 1.2 Causa Raiz dos Erros de Instalação (`ERESOLVE`)
O `npm install` tradicional falhava com erro de resolução de árvore de dependências (`ERESOLVE`) devido a três declarações impossíveis de satisfazer simultaneamente:
1. `eslint@10.12.0` quebrava `eslint-config-next@16.4.0` e os plugins de React/JSX, que declaram peer dependency rígida para ESLint 8 ou 9.
2. `typescript@7.0.2` não existe e quebrava `typescript-eslint@8.68.0`.
3. `@types/node@^20` quebrava com a exigência do `vitest@5.0.3`.

### 1.3 Conjunto Recomendado (Testado com Sucesso via `--dry-run`)
Sem retornar ao Next.js 15.0.3 ou React 19 RC (atendendo à proibição explícita do usuário), testamos a resolução formal e estável via `npm install --dry-run`:

```json
{
  "dependencies": {
    "next": "^16.4.0",
    "react": "^19.3.0",
    "react-dom": "^19.3.0"
  },
  "devDependencies": {
    "typescript": "^5.9.3",
    "eslint": "^9.21.0",
    "@types/node": "^24",
    "@types/react": "^19.3.0",
    "@types/react-dom": "^19.3.0"
  }
}
```
* **Resultado da simulação:** O comando `npm install --dry-run` concluiu com **Exit Code 0**, sem nenhum conflito de peer dependencies.
* **Compatibilidade:** Suporta plenamente o Node.js `v24.20.0` instalado na máquina, Tailwind CSS v4, Lucide React e Vitest 5.
* **Riscos:** Baixo risco. Transição de React 19 Release Candidate (experimental) para a versão estável publicada elimina potenciais instabilidades de hidratação.
* **Ação requerida:** Aguarda aprovação do usuário para aplicar as alterações no `package.json` e executar `npm install`.

---

## 2. Ambiente de Testes no Navegador (Solução Concluída e Operacional)

### 2.1 Causa do Erro do Playwright
O Browser Subagent falhou anteriormente devido a um erro `404 Not Found` ao tentar baixar o binário `playwright-1.57.0-win32_x64.zip` do CDN da Microsoft (`azureedge.net`), indicando que o driver pré-compilado para essa versão interna não estava disponível.

### 2.2 Solução Implementada (Sem Dependências Adicionais)
Desenvolvemos uma camada de automação nativa utilizando o **Chrome DevTools Protocol (CDP)** conectado diretamente ao navegador nativo **Microsoft Edge** (`C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe`) já presente no Windows, através do WebSocket nativo do Node.js 24 (`node:ws` / `globalThis.WebSocket`).
* Nenhuma biblioteca externa de produção ou dev precisou ser instalada.
* O navegador roda em modo headless com perfil dedicado e viewport configurável.

### 2.3 Validação Inicial de Acesso, Navegação e Responsividade
Todas as telas principais foram acessadas, autenticadas e capturadas com sucesso em Desktop (1280x800) e Mobile (390x844):
1. **`/login`:** Formulário de autenticação carregado com sucesso (`01_login_desktop.png` - 172 KB, `01_login_mobile.png` - 300 KB).
2. **`/unidade/dashboard`:** Visão Geral com cartões de engajamento, atas e totalizadores renderizados (`02_unidade_dashboard_desktop.png` - 54 KB, `02_unidade_dashboard_mobile.png` - 120 KB).
3. **`/unidade/frequencia`:** Histórico de frequência com seletores de data, unidades sede e vinculadas (`03_unidade_frequencia_desktop.png` - 44 KB, `03_unidade_frequencia_mobile.png` - 104 KB).
4. **`/unidade/atas`:** Painel de atas sacramentais renderizado com cabeçalho e histórico (`04_unidade_atas_desktop.png` - 57 KB, `04_unidade_atas_mobile.png` - 129 KB).
5. **`/unidade/dados` (Indicadores):** Painel de métricas trimestrais, distribuição por reunião e indicadores de atenção (`05_unidade_dados_desktop.png` - 66 KB, `05_unidade_dados_mobile.png` - 134 KB).

### 2.4 Defeitos Visuais/Responsivos Observados
* **Mobile (390x844):** O botão flutuante circular de debug/lightning no canto inferior esquerdo sobrepõe levemente o primeiro item ("Início") da barra de navegação inferior (`BottomNav`).
* **Tela de Login no Mobile:** O formulário possui leve margem assimétrica na viewport pequena.

---

## 3. Investigação: Standalone e PDFKit

1. **Causa da Falha:** A biblioteca `@react-pdf/renderer` inclui internamente o pacote `pdfkit` (0.20.1). O `pdfkit` carrega arquivos de fontes padrão (`Helvetica.cjs`) via caminhos dinâmicos que o mecanismo de tracing de arquivos do Next.js standalone não copia para `.next/standalone/node_modules/pdfkit/js/standard-fonts/`.
2. **Necessidade do Modo Standalone:**
   * O `output: 'standalone'` em `next.config.ts` é estritamente necessário **apenas** quando a aplicação é empacotada em containers Docker enxutos para produção.
   * Se a implantação planejada utilizar Vercel, Node.js tradicional ou `next start`, o modo standalone é dispensável e o erro não ocorre.
   * Se o container Docker for mantido, a correção correta é adicionar a configuração `outputFileTracingIncludes` no `next.config.ts` para que o Next.js copie a pasta de fontes virtuais.

---

## 4. Investigação: Otimização do Bundle de `/unidade/dados`

1. **Composição Atual do Custo:**
   * O arquivo `app/(app)/unidade/dados/client.tsx` possui **3.536 linhas de código** em um único arquivo mono-bloco.
   * Importação estática direta da biblioteca `recharts` (`LineChart`, `CartesianGrid`, etc.), que traz consigo módulos do D3 (`d3-scale`, `d3-shape`, `d3-path`) representando ~350 KB descompactados.
   * Importação de `motion/react` (~35 KB).
2. **Proposta de Otimização Sem Perda de Funcionalidades:**
   * Extrair os gráficos de tendência para um componente isolado carregado sob demanda via `next/dynamic` com `ssr: false`.
   * Separação das abas de análise profunda (visíveis apenas sob interação) em chunks dinâmicos.
   * Manter 100% dos cálculos, dados e responsividade.
   * As medições reais de bundle serão aferidas antes e depois via `next build` para validação factual.

---

## 5. Tipagem do Sumo Conselho (Executada e Validada)

* **Arquivo alterado:** `app/(app)/estaca/sumo/membros/[id]/editar/page.tsx`.
* **Alterações:** Substituição de anotações `any` por tipos formais existentes:
  * Criação das interfaces `SumoOptionItem` e `StakeLeaderOption`.
  * Tipagem formal do handler `toggle(option: SumoOptionItem)`.
  * Remoção do casting `any` no mapeamento da liderança da estaca.
* **Validação:**
  * `npx tsc --noEmit` completou com **0 erros**.
  * `npm run test:logic` executou todos os **476 testes de unidade** com **100% de sucesso**.
