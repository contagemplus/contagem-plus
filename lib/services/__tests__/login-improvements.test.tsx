import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import Login from '../../../app/login/page';
import EsqueciSenhaPage from '../../../app/esqueci-senha/page';
import { getHomePathForUser } from '../account-permissions';
import {
  computeKeyboardMetrics,
  getKeyboardPaddingStyle,
} from '../../../lib/hooks/useMobileKeyboardScroll';

describe('Melhorias das Páginas de Login e Recuperação de Senha', () => {
  const rootDir = process.cwd();

  it('1. página de login fixa cor principal única (data-theme="app"), usa cadeado filled, centraliza checkbox e linka /esqueci-senha', () => {
    const html = renderToStaticMarkup(<Login />);

    assert.match(html, /data-theme="app"/);
    assert.doesNotMatch(html, /\bdark:/, 'Não deve usar classes dark:* no app em modo claro');
    assert.doesNotMatch(html, /wa\.me/, 'Link de recuperação não deve redirecionar para WhatsApp');
    assert.match(html, /href="\/esqueci-senha"/);

    // Ícone Google Material Symbol lock no modo preenchido (FILL 1)
    assert.match(html, /material-symbols-outlined[^>]*style="[^"]*(?:'|&#x27;)FILL(?:'|&#x27;) 1[^"]*"[^>]*>lock</);

    // Checkbox de confidencialidade centralizado verticalmente (items-center e sem mt-0.5)
    assert.match(html, /<label[^>]*for="confidentiality"[^>]*class="[^"]*items-center[^"]*"/);
    assert.doesNotMatch(html, /id="confidentiality"[^>]*mt-0\.5/);
  });

  it('2. seleção de base remove subtítulos redundantes e login mantém sessão ativa + scroll mobile ao focar', () => {
    const loginSource = fs.readFileSync(
      path.join(rootDir, 'app', 'login', 'page.tsx'),
      'utf8'
    );

    assert.doesNotMatch(loginSource, /Sede Administrativa/);
    assert.doesNotMatch(loginSource, /isRamo \? 'Ramo' : 'Ala'/);
    assert.match(loginSource, /useMobileKeyboardScroll/);
    assert.match(loginSource, /onFocus=\{handleFieldFocus\}/);
    assert.match(loginSource, /onBlur=\{handleFieldBlur\}/);
    assert.match(loginSource, /window\.location\.replace\(getHomePathForUser\(user\)\)/);
    assert.equal(getHomePathForUser({ id: 'u-est', username: 'estaca', role: 'estaca' }), '/estaca/inicio');
    assert.equal(getHomePathForUser({ id: 'u-uni', username: 'barreiro', role: 'unidade', unitId: 'u1' }), '/unidade/dashboard');
    assert.equal(getHomePathForUser(null), '/login');
  });

  it('3. página /esqueci-senha renderiza recuperação universal por e-mail sem classes dark:*', () => {
    const html = renderToStaticMarkup(<EsqueciSenhaPage />);

    assert.match(html, /data-theme="app"/);
    assert.match(html, /Recuperar senha/);
    assert.match(html, /type="email"/);
    assert.match(html, /Enviar instruções/);
    assert.match(html, /href="\/login"/);
    assert.doesNotMatch(html, /\bdark:/);
  });

  it('4. AuthProvider, AppLayout e design-tokens garantem persistência de sessão e isolamento de cor única', () => {
    const authProviderSource = fs.readFileSync(
      path.join(rootDir, 'components', 'auth-provider.tsx'),
      'utf8'
    );
    const appLayoutSource = fs.readFileSync(
      path.join(rootDir, 'app', '(app)', 'layout.tsx'),
      'utf8'
    );
    const tokensSource = fs.readFileSync(
      path.join(rootDir, 'styles', 'design-tokens.css'),
      'utf8'
    );
    const resetPageSource = fs.readFileSync(
      path.join(rootDir, 'app', 'redefinir-senha', '[token]', 'page.tsx'),
      'utf8'
    );

    assert.match(authProviderSource, /localStorage\.getItem\('auth_user'\)/);
    assert.match(authProviderSource, /localStorage\.removeItem\('contagem_stake_user'\)/);
    assert.match(authProviderSource, /setMemoryStakeUser\(null\)/);
    assert.match(appLayoutSource, /document\.documentElement\.removeAttribute\('data-theme'\)/);
    assert.match(tokensSource, /\[data-theme="app"\]/);
    assert.match(resetPageSource, /data-theme="app"/);
    assert.doesNotMatch(resetPageSource, /\bdark:/);
  });

  it('5. computeKeyboardMetrics e getKeyboardPaddingStyle tratam abertura e fechamento sem espaço preso', () => {
    // Teclado fechado
    assert.deepEqual(
      computeKeyboardMetrics({
        innerHeight: 800,
        visualViewportHeight: 800,
        visualViewportScale: 1,
        virtualKeyboardHeight: 0,
        baselineHeight: 800,
      }),
      { keyboardInset: 0, scrollPaddingInset: 0, isKeyboardOpen: false }
    );

    // resizes-visual: apenas visualViewport.height diminui (não adiciona padding artificial abaixo do rodapé)
    assert.deepEqual(
      computeKeyboardMetrics({
        innerHeight: 800,
        visualViewportHeight: 500,
        visualViewportScale: 1,
        virtualKeyboardHeight: 0,
        baselineHeight: 800,
      }),
      { keyboardInset: 300, scrollPaddingInset: 0, isKeyboardOpen: true }
    );
    assert.equal(getKeyboardPaddingStyle(0), undefined);

    // Pinch-zoom (scale > 1.05) não deve ser tratado como teclado aberto
    assert.deepEqual(
      computeKeyboardMetrics({
        innerHeight: 800,
        visualViewportHeight: 500,
        visualViewportScale: 1.5,
        virtualKeyboardHeight: 0,
        baselineHeight: 800,
      }),
      { keyboardInset: 0, scrollPaddingInset: 0, isKeyboardOpen: false }
    );

    // resizes-content: innerHeight e visualViewportHeight diminuem juntos em relação ao baseline
    assert.deepEqual(
      computeKeyboardMetrics({
        innerHeight: 500,
        visualViewportHeight: 500,
        visualViewportScale: 1,
        virtualKeyboardHeight: 0,
        baselineHeight: 800,
      }),
      { keyboardInset: 300, scrollPaddingInset: 0, isKeyboardOpen: true }
    );

    // VirtualKeyboard API (overlays-content em contexto seguro)
    assert.deepEqual(
      computeKeyboardMetrics({
        innerHeight: 800,
        visualViewportHeight: 800,
        visualViewportScale: 1,
        virtualKeyboardHeight: 280,
        baselineHeight: 800,
      }),
      { keyboardInset: 280, scrollPaddingInset: 280, isKeyboardOpen: true }
    );

    // Fechamento volta tudo a zero e padding retorna undefined (sem 42vh residual)
    const closed = computeKeyboardMetrics({
      innerHeight: 800,
      visualViewportHeight: 800,
      visualViewportScale: 1,
      virtualKeyboardHeight: 0,
      baselineHeight: 800,
    });
    assert.deepEqual(closed, { keyboardInset: 0, scrollPaddingInset: 0, isKeyboardOpen: false });
    assert.equal(getKeyboardPaddingStyle(closed.scrollPaddingInset), undefined);
    assert.deepEqual(getKeyboardPaddingStyle(280), { paddingBottom: '312px' });
  });

  it('6. login aplica containerStyle na folha branca (bg-surface) e layout usa interactive-widget=resizes-visual', () => {
    const loginSource = fs.readFileSync(
      path.join(rootDir, 'app', 'login', 'page.tsx'),
      'utf8'
    );
    const rootLayoutSource = fs.readFileSync(
      path.join(rootDir, 'app', 'layout.tsx'),
      'utf8'
    );
    const hookSource = fs.readFileSync(
      path.join(rootDir, 'lib', 'hooks', 'useMobileKeyboardScroll.ts'),
      'utf8'
    );

    assert.match(rootLayoutSource, /interactive-widget=resizes-visual/);
    assert.doesNotMatch(rootLayoutSource, /interactive-widget=overlays-content/);
    assert.match(loginSource, /<main[\s\S]*?bg-surface/);
    assert.doesNotMatch(loginSource, /<main[\s\S]*?bg-\[#07191A\]/);
    assert.match(loginSource, /<section[^>]*style=\{containerStyle\}/);
    assert.doesNotMatch(hookSource, /42vh/);
    assert.doesNotMatch(hookSource, /window\.scrollTo/);
  });

  it('7. páginas secundárias (/esqueci-senha, /convite/[token], /redefinir-senha/[token]) seguem modelo do login, sem dark:* e com aviso da Presidência da Estaca', () => {
    const forgotSource = fs.readFileSync(
      path.join(rootDir, 'app', 'esqueci-senha', 'page.tsx'),
      'utf8'
    );
    const inviteSource = fs.readFileSync(
      path.join(rootDir, 'app', 'convite', '[token]', 'page.tsx'),
      'utf8'
    );
    const resetSource = fs.readFileSync(
      path.join(rootDir, 'app', 'redefinir-senha', '[token]', 'page.tsx'),
      'utf8'
    );

    for (const src of [forgotSource, inviteSource, resetSource]) {
      assert.match(src, /LoginHeroPanel/);
      assert.match(src, /useMobileKeyboardScroll/);
      assert.match(src, /data-theme="app"/);
      assert.doesNotMatch(src, /\bdark:/);
      assert.match(src, /Presidência da Estaca/);
    }

    assert.match(inviteSource, /não lembre o e-mail cadastrado/i);
    assert.match(inviteSource, /MIN_PASSWORD_LENGTH/);
    assert.match(resetSource, /MIN_PASSWORD_LENGTH/);
    assert.doesNotMatch(inviteSource, /Mínimo 6 caracteres/);
    assert.doesNotMatch(resetSource, /Mínimo 6 caracteres/);
    assert.doesNotMatch(inviteSource, /trimmedPasswordLength >= 6/);
    assert.doesNotMatch(resetSource, /trimmedPasswordLength >= 6/);
    assert.match(inviteSource, /isSupabaseBackendEnabled\(\)/);
    assert.match(resetSource, /isSupabaseBackendEnabled\(\)/);
  });

  it('8. campo de usuário inicia vazio (sem "barreiro" nem memória de última unidade) e Edge não duplica ícone de senha', () => {
    const html = renderToStaticMarkup(<Login />);
    assert.match(html, /id="username"[^>]*value=""/);
    assert.doesNotMatch(html, /value="barreiro"/i);

    const loginSource = fs.readFileSync(
      path.join(rootDir, 'app', 'login', 'page.tsx'),
      'utf8'
    );
    assert.doesNotMatch(loginSource, /useState\('barreiro'\)/);
    assert.doesNotMatch(loginSource, /localStorage\.setItem\('contagem_last_login_unit'/);
    assert.match(loginSource, /localStorage\.removeItem\('contagem_last_login_unit'\)/);

    const globalsSource = fs.readFileSync(
      path.join(rootDir, 'app', 'globals.css'),
      'utf8'
    );
    assert.match(globalsSource, /input\[type="password"\]::-ms-reveal/);
    assert.match(globalsSource, /display:\s*none;/);
  });
});
