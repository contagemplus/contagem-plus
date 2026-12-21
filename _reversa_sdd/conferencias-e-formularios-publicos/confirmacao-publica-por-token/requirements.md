# Confirmação Pública por Token (`conferencias-e-formularios-publicos/confirmacao-publica-por-token`)

> Caso de uso aninhado de `conferencias-e-formularios-publicos` (`granularity = hybrid`).

## Visão Geral
Cobre a jornada do visitante externo ao abrir o link `/confirmar-presenca/[token]`, buscar opcionalmente seu registro na unidade, confirmar presença para uma ou até 15 pessoas simultaneamente nas sessões da conferência e receber comprovante de sessões confirmadas.

## Responsabilidades
- Carregar formulário sanitizado (`toPublicConferenceForm`) respeitando expiração automática (`getEffectiveConferenceFormStatus`).
- Disponibilizar busca controlada de membros da unidade (`q >= 3`, até 6 sugestões) sem expor dados sensíveis em cache.
- Sugerir organização com base na data de nascimento e referência de gênero quando disponível.
- Validar campos customizados e enviar lote de 1 a 15 pessoas para registro no store server-side.

## Regras de Negócio
- `toPublicConferenceForm` garante que respostas de terceiros, lista inteira de membros e IDs internos nunca cheguem ao navegador público (`app/api/conference-forms/[token]/route.ts:45-46`). 🟢
- Após a data final das sessões (ou fechamento manual), `getEffectiveConferenceFormStatus` trata o formulário como `'closed'`, bloqueando `/members` e `/suggest-organization` com `403` (`lib/services/conference-confirmation-forms.ts:423-470`). 🟢
- Um envio aceita de `1` a `15` pessoas (`entries`), aplicando validação individual em `validateConferenceFormSubmission` (`app/api/conference-forms/[token]/route.ts:113-147`). 🟢
- Submissões que preencham o campo invisível `website` são descartadas silenciosamente sem gravar respostas (`app/api/conference-forms/[token]/route.ts:95-101`). 🟢
- Respostas gravadas em `.data/conference-forms.json` não expõem gênero ou IDs administrativos no retorno HTTP `200` (`app/api/conference-forms/[token]/route.ts:187-192`). 🟢

## Requisitos Funcionais

| ID | Requisito | Prioridade | Critério de Aceite |
|----|-----------|-----------|-------------------|
| RF-01 | Renderizar formulário público temático via `[token]` mesmo para visitantes sem login | Must | Rota `/confirmar-presenca/[token]` exibe título, sessões e campos configurados |
| RF-02 | Suportar confirmação individual ou familiar em lote (1–15 pessoas) | Must | Payload `entries[]` grava todas as respostas válidas em lote (`addServerResponsesBatch`) |
| RF-03 | Auxiliar preenchimento via busca de unidade/nome e sugestão de organização | Should | Busca com `>= 3` caracteres retorna até 6 sugestões; organização é sugerida automaticamente |

## Requisitos Não Funcionais

| Tipo | Requisito inferido | Evidência no código | Confiança |
|------|--------------------|---------------------|-----------|
| Segurança | Projeção pública estrita, `Cache-Control: no-store`, honeypot e rate limit por IP+token | `app/api/conference-forms/[token]/route.ts`, `members/route.ts` | 🟢 |

> Inferido a partir do código. Validar minimização de campos retornados em `/members` na etapa `01.03`.

## Critérios de Aceitação

```gherkin
Dado um formulário público aberto com token válido
Quando um visitante envia confirmação para 2 membros sintéticos com sessões selecionadas
Então `POST /api/conference-forms/[token]` retorna HTTP 200 com `confirmedPeople` contendo os 2 nomes e suas sessões

Dado um formulário já encerrado (`getEffectiveConferenceFormStatus === 'closed'`)
Quando um cliente consulta `/api/conference-forms/[token]/members?unit=Unidade1&q=Mem`
Então a API responde HTTP `403` com erro de formulário encerrado ou expirado
```

## Prioridade (MoSCoW)

| Requisito | MoSCoW | Justificativa |
|-----------|--------|---------------|
| RF-01, RF-02 | Must | Objetivo principal do link público compartilhado com membros da estaca |
| RF-03 | Should | Melhora velocidade e padronização no preenchimento mobile |

> Prioridade inferida por frequência de chamada e posição na cadeia de dependências.

## Rastreabilidade de Código

| Arquivo | Função / Classe | Cobertura |
|---------|-----------------|-----------|
| `app/confirmar-presenca/[token]/PublicConferenceFormClient.tsx` | UI pública mobile-first de confirmação | 🟢 |
| `app/api/conference-forms/[token]/route.ts` | `GET`, `POST` confirmação em lote | 🟢 |
| `app/api/conference-forms/[token]/members/route.ts` | `GET` busca autocomplete | 🟢 |
| `app/api/conference-forms/[token]/suggest-organization/route.ts` | `POST` sugestão de organização | 🟢 |
| `app/api/conference-forms/[token]/og/route.tsx` | `GET` cartão OpenGraph dinâmico | 🟢 |
