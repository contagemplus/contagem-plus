# Contagem+

Sistema local-first (PWA) para registro, gestão e análise de frequência semanal em unidades e estacas.

## Pré-requisitos

- **Node.js `22+`** (LTS) e `npm`

## Comandos principais

```bash
npm install            # Instalar dependências
npm run dev            # Iniciar servidor de desenvolvimento (http://localhost:3000)
npm run build          # Compilar build de produção
npm run start          # Iniciar build compilado
npm run lint           # Verificação estática ESLint
npm run clean          # Limpar cache regenerável (.next)
npm run test:logic     # Suíte unitária de regras de negócio e serviços
npm run test:reference # Suíte de contratos, regressões, PWA e segurança
npm run test:e2e:local # Smoke E2E em navegador Chromium/Edge headless
```

## Estrutura do projeto

- `app/` — rotas App Router (Next.js 16), layouts e endpoints de API locais.
- `components/` — design system (Material Design 3) e componentes de domínio.
- `lib/` — regras de negócio, persistência local (`LocalStorage`), serviços e exportações PDF/Excel.
- `public/` — manifest PWA, Service Worker (`sw.js`), ícones e fallback `offline.html`.
- `styles/` — tokens semânticos MD3 (`design-tokens.css`).
- `tests/reference/` — testes de regressão, acessibilidade, performance, segurança e PWA.
- `docs/` — documentação técnica, relatórios de auditoria e guias operacionais.
- `_reversa_sdd/` e `.reversa/` — especificações executáveis de engenharia reversa.

## Documentação recomendada

- [Arquitetura atual](docs/arquitetura_atual.md)
- [Guia de backup e restauração local](docs/guia-backup-e-restauracao-local.md)
- [Auditoria PWA local e offline](docs/auditoria-pwa-offline-01.11.md)
- [Auditoria automatizada de segurança local](docs/auditoria-seguranca-automatizada-01.12.md)
- [Relatório de organização e limpeza](docs/relatorio-organizacao-limpeza-01.13.md)

## Privacidade e persistência local

Nesta fase, os dados operacionais são armazenados **localmente no navegador (`LocalStorage`)** do dispositivo. Utilize exclusivamente dados sintéticos em testes, capturas e documentação, e mantenha backups manuais regulares conforme o [guia de backup e restauração local](docs/guia-backup-e-restauracao-local.md).
