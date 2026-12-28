# Guia de Validação Física (Android e iOS) & Chaves VAPID — Etapa `03.07`

> **Escopo:** Apenas ambiente **Preview** (`preview/02.08-staging`) com **dados sintéticos**. Não configure nem teste em Produção ou com dados reais enquanto a etapa `04.xx` permanecer bloqueada.

---

## 1. Pré-requisito operacional: Supabase Staging (`contagem-plus-staging`)

Na verificação de 2026-12-27, o projeto único de Staging (`ernnndqpnhwprorqiprs`, plano **Supabase Free**) estava com status **`INACTIVE`** (pausa automática após 7 dias sem tráfego, política padrão do plano gratuito).

Antes de testar login remoto, persistência de `public.push_subscriptions` ou iniciar a etapa `03.08`:
1. Acesse o painel do Supabase → projeto **`contagem-plus-staging`**.
2. Clique em **Restore project** e aguarde o status retornar para **`ACTIVE_HEALTHY`**.
3. Confirme que não há usuários reais no banco antes de iniciar os testes manuais.

---

## 2. Opcional: Gerar chaves VAPID localmente (custo `$0`, zero dependências)

Se desejar testar entrega real de Web Push em aparelhos físicos no Preview:

```powershell
node scripts/generate-vapid-keys.mjs
```

- O script usa exclusivamente `node:crypto` nativo (curva P-256 / RFC 8292).
- **Segurança:** nunca faça commit das chaves e **nunca** cole `VAPID_PRIVATE_KEY` em chats/prompts de IA.
- Cadastre manualmente no painel da Vercel → projeto **`contagem-plus`** → **Settings → Environment Variables** (marcar **somente `Preview`**, nunca `Production`):
  - `NEXT_PUBLIC_VAPID_PUBLIC_KEY` (Config)
  - `VAPID_PRIVATE_KEY` (**Secret**)
- Após salvar, execute um novo deploy de Preview (`preview/02.08-staging`).

---

## 3. Roteiro manual — iPhone (iOS Safari 16.4+)

1. Abra a URL de Preview no **Safari** e faça login com uma **conta sintética**.
2. Verifique layout e usabilidade em modo retrato:
   - Sem rolagem horizontal em `/login`, `/unidade/dashboard`, `/unidade/notificacoes` e `/estaca/notificacoes`.
   - Safe Area / Dynamic Island respeitados no topo (`TopBar`) e base (`BottomNav`).
   - Teclado virtual não cobre campos de formulário nem botões principais.
3. Confirme que **antes** de instalar na Tela de Início:
   - As telas `/unidade/notificacoes` e `/estaca/notificacoes` exibem a orientação **Compartilhar → Adicionar à Tela de Início**.
   - O botão de permissão push permanece desabilitado enquanto fora do modo standalone.
4. Toque em **Compartilhar → Adicionar à Tela de Início**, feche o Safari e abra o **Contagem+** pelo ícone instalado.
5. Teste o modo offline:
   - Ative o **Modo Avião** e navegue para uma rota não visitada → deve abrir **`Sem conexão com a internet`** (`offline.html`).
   - Desative o Modo Avião → banner transitório confirma reconexão.
6. Se chaves VAPID estiverem configuradas no Preview:
   - Toque em **Permitir notificações no navegador** (gesto explícito) e aceite o diálogo do iOS.
   - Envie uma **notificação de teste** e confira exibição na barra do sistema.
   - Confirme que lembretes de aniversariantes **não** exibem nomes nem idades na tela bloqueada.
   - Toque em **Cancelar push neste dispositivo** e confirme remoção.
7. Faça **Sair** (logout) e confirme que a sessão é encerrada e que o cache de shell é limpo.

---

## 4. Roteiro manual — Android (Chrome)

1. Abra a URL de Preview no **Chrome** e faça login com uma **conta sintética**.
2. Verifique layout, Safe Area, gestos de voltar do sistema e teclado virtual em formulários.
3. Instale o PWA via menu do Chrome (**Instalar aplicativo** / **Adicionar à tela inicial**) e abra o ícone instalado.
4. Teste o modo offline:
   - Ative o **Modo Avião** e navegue para uma rota ainda não visitada → deve exibir **`offline.html`**.
   - Desative o Modo Avião → confirme retorno normal.
5. Verifique atualização do Service Worker quando houver novo deploy de Preview (banner **Nova versão disponível → Atualizar versão**, sem recarregamento abrupto).
6. Se chaves VAPID estiverem configuradas no Preview:
   - Conceda permissão **somente ao tocar** em **Permitir notificações no navegador**.
   - Envie uma **notificação de teste** e valide exibição em segundo plano.
   - Valide privacidade na tela bloqueada (zero nomes/idades de membros).
   - Teste **Cancelar push neste dispositivo** e verifique que o botão desaparece após confirmação.
7. Teste **Sair** (logout) com e sem pendências de sincronização (pendências devem ser preservadas com aviso).

---

## 5. Registro de evidências do operador (preencher após teste físico)

| Dispositivo / SO | Navegador | Instalação PWA | Offline / SW | Push (gesto / privacidade / cancel) | Observações |
| :--- | :--- | :--- | :--- | :--- | :--- |
| _iPhone (modelo / iOS)_ | Safari | `[ ]` | `[ ]` | `[ ]` | |
| Samsung Galaxy A56 / Android 17 | Chrome (PWA instalado) | `[x]` | `[x]` | N/A (sem VAPID no Preview; telas e ausência de prompt automático validados) | Validado em 2026-12-28 no Preview (`de552b3`) com conta sintética: login, Estaca/Unidade, troca de unidade, offline e logout aprovados; campos Transmissão e Cont. manual ajustados lado a lado no mobile. |
