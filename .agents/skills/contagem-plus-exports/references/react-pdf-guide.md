# Guia Técnico — PDFs no Contagem+ (`@react-pdf/renderer`)

## 1. Motor de Layout (Yoga Flexbox) e Paginação
- Todos os `<Document>` devem declarar metadados (`title`, `author="Contagem+"`, `subject`, `creator`).
- Quando `<PdfHeader fixed />` for usado em páginas `A4` (`595.28 × 841.89pt`), definir **`paddingTop >= 84`** (recomendado `88pt`) em `globalStyles.page` para impedir sobreposição mesmo quando o nome da unidade ou organização quebrar linha.
- Todo título de seção em páginas de fluxo contínuo deve ficar dentro de um cabeçalho (`sectionHeader`) com **`minPresenceAhead={45}`** para evitar títulos órfãos no pé da página.
- Em documentos multi-página com listas longas, passar `fixed` ao `PdfHeader` e `fixedHeader={true}` ao `PdfTable` para repetir o cabeçalho booktabs nas páginas seguintes.
- Use `wrap={false}` em cards resumo, gráficos e linhas individuais de tabela (`PdfTable`) para evitar cortes ao meio.

## 2. Tipografia e Codificação
- `Font.registerHyphenationCallback(word => [word])` deve permanecer ativo em `lib/export/pdf/generator.tsx` para evitar crashes em Node e quebras erradas em português.
- Com fontes padrão Type1 (`Helvetica`), **nunca** use `fontStyle: 'italic'` (não tem efeito consistente no PDF); use **`fontFamily: 'Helvetica-Oblique'`**.
- **Nunca renderize glifos Unicode fora de WinAnsi** (como `✓` ou `×`) em `<Text>` com `Helvetica` — use texto (`Presente`, `Sim`, `Não`) ou formas `<Svg>` vetoriais.

## 3. Gráficos Vetoriais Responsivos (`<Svg>`)
- **Nunca use barras Flexbox com largura fixa** (`width: 22`): em períodos anuais (40–52 domingos), estouram a largura útil A4 (`~523pt`).
- Utilize `<Svg width="100%" viewBox="0 0 520 H">` apenas para geometria vetorial (`<Rect>`, `<Line>`, `<Path>`, `<Circle>`):
  - **`<= 14` pontos (mês/trimestre):** barras verticais proporcionais (empilhadas quando houver visitantes/transmissão em `#0284C7` sobre membros em `#0F766E`).
  - **`> 14` pontos (ano inteiro):** gráfico de linha + área preenchida (`#CCFBF1` com `fillOpacity={0.45}`), marcadores no pico/vale e ticks espaçados no eixo X (máx. 8 rótulos).
- Posicione rótulos numéricos e datas em `<View>`/`<Text>` externos ao `<Svg>` usando coordenadas em `%` alinhadas ao `viewBox` — evita problemas de medição de fonte dentro de `<Svg><Text>` no `@react-pdf/renderer` v4 em Node.
- Desenhe a linha tracejada de média (`strokeDasharray="3,3"`) dentro do próprio `<Svg>` usando a mesma escala `yMax` das barras/linha para garantir precisão visual absoluta.

## 4. Conteúdo Orientado à Decisão da Liderança
- **Relatório Executivo (3 páginas):**
  - Página 1: KPIs principais (`PdfStatStrip`), Retenção (com período real e `—` se 0 batismos), Gráfico SVG, Locais de Reunião (se houver grupos) e Constância com barra segmentada.
  - Página 2: Sinais alinhados à tela (`Redução recente`, `Ausentes 4+ domingos`, `Baixa constância`, `Retornos recentes`), inativos de novos membros + Sacerdócio Aarônico, e tag de organização abreviada ao lado de cada nome (`SS`, `QÉ`, `QSA`, `Moças`, `Prim.`).
  - Página 3: Organizações com barra proporcional, resumo de Grupos Familiares e Chamados da Unidade (incluindo presentes sem chamado), Qualidade dos registros, Deliberações e Assinatura.
- **Relatório por Organização:** incluir sempre o **nome da Unidade** no cabeçalho (`unitName` + `subtitle`), gráfico de evolução próprio, coluna *Última presença*, nota de membros `"Sem base"`, retornos recentes e tratamento gracioso quando houver 0 reuniões no período.
