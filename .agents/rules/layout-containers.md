# Regra de Containers de Página e Espaçamento Lateral — Contagem+

Esta regra é mandatória para todas as páginas de primeiro nível e visualizações do Contagem+ dentro da rota `(app)`.

## 1. Espaçamento Lateral e Largura Máxima Unificados

O container global da aplicação já injeta padding horizontal e vertical via `<main>` em [`app/(app)/layout.tsx`](file:///c:/Users/Isabella/Desktop/Contagem%20PLUS%20BACKUP/contagem+/app/%28app%29/layout.tsx):
```tsx
<main className="w-full max-w-5xl mx-auto p-4 md:p-6 pb-28 md:pb-8 min-w-0">
```

### Padrão Obrigatório para o Container Raiz da Página:
```tsx
<div className="flex flex-col pb-8 gap-3.5 max-w-5xl mx-auto w-full">
```

### Diretrizes Inegociáveis:
1. **Zero Padding Horizontal Duplicado**:
   - É **proibido** adicionar classes de padding horizontal (`px-3`, `px-4`, `px-6`, etc.) na div raiz da página. O padding lateral de `p-4` (mobile: 16px) e `md:p-6` (desktop: 24px) já é suprido pelo `<main>`. A duplicação comprime a área útil e gera margens laterais desproporcionais.
2. **Largura Máxima Padronizada**:
   - A div raiz deve usar sempre `max-w-5xl mx-auto w-full`. Nunca use `max-w-3xl` ou `max-w-4xl` no container principal da tela, evitando desalinhamento com o restante do sistema.
3. **Espaçamento Vertical Rítmico**:
   - Use `gap-3.5` (14px) ou `space-y-3.5` e `pb-8` para rolagem confortável até a barra de navegação inferior.

---

## 2. Terminologia e Identidade Eclesiástica

Na Igreja de Jesus Cristo dos Santos dos Últimos Dias:
- **NÃO utilizar** o termo "pastoral", "visita pastoral" ou "cuidado pastoral" em cards, legendas ou textos de apoio.
- Adotar terminologia oficial: **"ministração"**, **"acompanhamento"**, **"liderança"** ou descrições diretas e funcionais.
