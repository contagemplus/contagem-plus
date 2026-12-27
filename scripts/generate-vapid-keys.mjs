import { generateKeyPairSync } from 'node:crypto';
import { pathToFileURL } from 'node:url';

function base64UrlToBuffer(value) {
  const clean = String(value || '').trim();
  const padded = clean + '='.repeat((4 - (clean.length % 4)) % 4);
  return Buffer.from(padded.replace(/-/g, '+').replace(/_/g, '/'), 'base64');
}

function bufferToBase64Url(buf) {
  return buf
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

/**
 * Gera um par de chaves VAPID (P-256 / RFC 8292) usando exclusivamente `node:crypto`.
 * - `publicKey`: ponto descomprimido (65 bytes, prefixo 0x04) em base64url.
 * - `privateKey`: escalar privado (32 bytes) em base64url.
 */
export function generateVapidKeyPair() {
  const { publicKey, privateKey } = generateKeyPairSync('ec', {
    namedCurve: 'prime256v1',
  });

  const pubJwk = publicKey.export({ format: 'jwk' });
  const privJwk = privateKey.export({ format: 'jwk' });

  if (!pubJwk.x || !pubJwk.y || !privJwk.d) {
    throw new Error('Falha ao exportar componentes JWK do par VAPID.');
  }

  const x = base64UrlToBuffer(pubJwk.x);
  const y = base64UrlToBuffer(pubJwk.y);
  const d = base64UrlToBuffer(privJwk.d);

  if (x.length !== 32 || y.length !== 32 || d.length !== 32) {
    throw new Error('Tamanho inesperado nos componentes criptográficos P-256.');
  }

  const uncompressedPublic = Buffer.concat([Buffer.from([0x04]), x, y]);
  return {
    publicKey: bufferToBase64Url(uncompressedPublic),
    privateKey: bufferToBase64Url(d),
  };
}

function isDirectCliRun() {
  if (!process.argv[1]) return false;
  return import.meta.url === pathToFileURL(process.argv[1]).href;
}

if (isDirectCliRun()) {
  const pair = generateVapidKeyPair();
  console.log('=== Par de chaves VAPID gerado localmente (Web Push / RFC 8292) ===');
  console.log('');
  console.log('NEXT_PUBLIC_VAPID_PUBLIC_KEY=' + pair.publicKey);
  console.log('VAPID_PRIVATE_KEY=' + pair.privateKey);
  console.log('');
  console.log('Instruções de segurança (OBRIGATÓRIO):');
  console.log('1. Nunca faça commit destas chaves no Git nem cole a chave privada em chats ou prompts de IA.');
  console.log('2. Para testar no Preview, cadastre ambas no painel da Vercel (Environment: Preview APENAS):');
  console.log('   - NEXT_PUBLIC_VAPID_PUBLIC_KEY (Config / pública)');
  console.log('   - VAPID_PRIVATE_KEY (marcar como Secret)');
  console.log('3. Não configure variáveis em Production enquanto a etapa 04.xx estiver bloqueada.');
}
