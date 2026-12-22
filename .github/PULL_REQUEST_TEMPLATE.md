## Resumo da mudança
- **Etapa / Referência:** (ex.: `02.03`, `BH-XX`, `DEC-XX`)
- **O que muda:** Descreva objetivamente o escopo e o impacto.

## Segurança e privacidade
- [ ] Nenhum segredo, token, `.env`, `.data/`, backup ou credencial incluído no diff.
- [ ] Apenas dados sintéticos usados em testes, capturas e documentação.
- [ ] Regras de autorização/escopo e variáveis `NEXT_PUBLIC_*` revisadas (sem `SERVICE_ROLE` no cliente).
- [ ] Nenhuma nova dependência desnecessária ou vulnerabilidade `critical`.

## Qualidade e testes
- [ ] `npx tsc --noEmit` passou sem erros.
- [ ] `npm run lint` passou sem erros (sem aumentar avisos).
- [ ] `npm run test:reference` e `npm run test:logic` passaram.
- [ ] `npm run build` passou em modo produção.
- [ ] Se houver alteração visual: modo claro MD3, contraste WCAG 2.2 AA e mobile (`320px`–`430px`) validados.

## Riscos e reversão
- **Risco residual:** Descreva se houver.
- **Como reverter:** `git revert <commit>` (ou tag/migration de rollback aplicável).
