export function isContentLengthExceeded(request: Request, maxBytes: number): boolean {
  const raw = request.headers.get('content-length');
  if (!raw) return false;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > maxBytes;
}

export async function readBoundedJsonBody<T = Record<string, unknown>>(
  request: Request,
  maxBytes: number
): Promise<{ ok: true; data: T } | { ok: false; status: 400 | 413; error: string }> {
  if (isContentLengthExceeded(request, maxBytes)) {
    return {
      ok: false,
      status: 413,
      error: 'Payload excede o limite permitido.',
    };
  }

  let rawText: string;
  try {
    rawText = await request.text();
  } catch {
    return {
      ok: false,
      status: 400,
      error: 'Não foi possível ler o corpo da requisição.',
    };
  }

  if (Buffer.byteLength(rawText, 'utf8') > maxBytes) {
    return {
      ok: false,
      status: 413,
      error: 'Payload excede o limite permitido.',
    };
  }

  try {
    const parsed = JSON.parse(rawText);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {
        ok: false,
        status: 400,
        error: 'Payload JSON inválido.',
      };
    }
    return { ok: true, data: parsed as T };
  } catch {
    return {
      ok: false,
      status: 400,
      error: 'Payload JSON inválido.',
    };
  }
}
