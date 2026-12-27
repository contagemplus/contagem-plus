/**
 * Logger estruturado com redação obrigatória de segredos e PII para APIs server-side.
 * Evita despejar stack traces crus, JWTs, senhas, cookies ou e-mails em logs de retenção curta.
 */

const MAX_LOG_TEXT_LENGTH = 512;

export function redactSensitiveText(input: string): string {
  if (!input) return '';
  let text = input;

  // Mascarar JWTs (header.payload.signature)
  text = text.replace(/\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g, '[REDACTED_JWT]');

  // Mascarar tokens Bearer
  text = text.replace(/\bBearer\s+[A-Za-z0-9._\-~+/=]+/gi, 'Bearer [REDACTED_TOKEN]');

  // Mascarar chaves conhecidas (Supabase, GitHub, Postgres URIs)
  text = text.replace(/\b(sb_secret_|sbp_|ghp_|gho_|ghu_|ghs_|github_pat_)[A-Za-z0-9_]+/g, '$1[REDACTED]');
  text = text.replace(/(postgres(?:ql)?:\/\/[^:\s/]+:)[^@\s]+@/gi, '$1[REDACTED]@');

  // Mascarar e-mails
  text = text.replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, '***@***.***');

  // Mascarar CPF brasileiro
  text = text.replace(/\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/g, '[REDACTED_CPF]');

  // Mascarar telefones brasileiros
  text = text.replace(/(?:\+?55\s*)?\(?\d{2}\)?\s*9?\d{4}[-\s]\d{4}\b/g, '[REDACTED_PHONE]');

  // Mascarar campos sensíveis em formato chave=valor ou JSON "chave":"valor"
  text = text.replace(
    /("(?:password|passwd|secret|token|authorization|cookie|set-cookie|apikey|api_key|service_role_key)"\s*:\s*)"[^"]*"/gi,
    '$1"[REDACTED]"'
  );
  text = text.replace(
    /\b(password|passwd|secret|token|authorization|cookie|apikey|api_key|service_role_key)=([^\s&;,]+)/gi,
    '$1=[REDACTED]'
  );

  // Colapsar quebras de linha e truncar
  text = text.replace(/[\r\n]+/g, ' ').trim();
  if (text.length > MAX_LOG_TEXT_LENGTH) {
    return `${text.slice(0, MAX_LOG_TEXT_LENGTH)}…`;
  }
  return text;
}

function sanitizeMetadata(
  metadata?: Record<string, unknown>
): Record<string, string | number | boolean | null> | undefined {
  if (!metadata) return undefined;
  const clean: Record<string, string | number | boolean | null> = {};
  for (const [key, value] of Object.entries(metadata)) {
    if (
      /(password|secret|token|authorization|cookie|email|phone|key|cpf|birth|ministration|pastoral|address|full_?name|member_?name)/i.test(
        key
      )
    ) {
      clean[key] = '[REDACTED]';
      continue;
    }
    if (typeof value === 'string') {
      clean[key] = redactSensitiveText(value);
    } else if (typeof value === 'number' || typeof value === 'boolean' || value === null) {
      clean[key] = value;
    } else {
      clean[key] = redactSensitiveText(String(value));
    }
  }
  return clean;
}

export interface SafeErrorLogEntry {
  level: 'error';
  timestamp: string;
  context: string;
  errorCode: string;
  message: string;
  metadata?: Record<string, string | number | boolean | null>;
}

export function formatSafeErrorLog(
  context: string,
  err: unknown,
  metadata?: Record<string, unknown>
): SafeErrorLogEntry {
  let errorCode = 'UNKNOWN_ERROR';
  let rawMessage = 'Erro interno inesperado';

  if (err && typeof err === 'object') {
    if ('code' in err && typeof (err as { code?: unknown }).code === 'string') {
      errorCode = redactSensitiveText((err as { code: string }).code).slice(0, 64);
    } else if (err instanceof Error && err.name) {
      errorCode = redactSensitiveText(err.name).slice(0, 64);
    }
    if (err instanceof Error && err.message) {
      rawMessage = err.message;
    }
  } else if (typeof err === 'string') {
    rawMessage = err;
  }

  const entry: SafeErrorLogEntry = {
    level: 'error',
    timestamp: new Date().toISOString(),
    context: redactSensitiveText(context),
    errorCode,
    message: redactSensitiveText(rawMessage),
  };

  const cleanMeta = sanitizeMetadata(metadata);
  if (cleanMeta && Object.keys(cleanMeta).length > 0) {
    entry.metadata = cleanMeta;
  }

  return entry;
}

export function logServerError(
  context: string,
  err: unknown,
  metadata?: Record<string, unknown>
): void {
  const entry = formatSafeErrorLog(context, err, metadata);
  console.error(JSON.stringify(entry));
}
