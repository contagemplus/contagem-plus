import { NextRequest, NextResponse } from 'next/server';
import { isCrossSiteRequest } from '@/lib/server/auth-guard';
import { checkDistributedRateLimit } from '@/lib/server/distributed-rate-limit';
import { isContentLengthExceeded } from '@/lib/server/request-limits';
import {
  MAX_IMAGE_UPLOAD_BYTES,
  getClientIp,
  inspectAndValidateImageBuffer,
  verifyAdminSessionCookie,
} from '@/lib/server/conference-forms-security';
import { saveUploadedImage } from '@/lib/server/conference-forms-store';
import { logServerError } from '@/lib/server/safe-logger';

const MAX_UPLOAD_REQUEST_BYTES = Math.ceil(MAX_IMAGE_UPLOAD_BYTES * 1.45);
const NO_STORE_HEADERS = { 'Cache-Control': 'no-store' };

export async function POST(request: NextRequest) {
  if (isCrossSiteRequest(request)) {
    return NextResponse.json({ error: 'Origem não autorizada.' }, { status: 403, headers: NO_STORE_HEADERS });
  }

  if (isContentLengthExceeded(request, MAX_UPLOAD_REQUEST_BYTES)) {
    return NextResponse.json(
      { error: 'Requisição muito grande. O limite máximo da imagem é 1,5 MB.' },
      { status: 413, headers: NO_STORE_HEADERS }
    );
  }

  const ip = getClientIp(request);
  const limit = await checkDistributedRateLimit(`cf-upload:${ip}`, 20, 10 * 60 * 1000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: 'Muitos uploads em sequência. Aguarde alguns minutos.' },
      {
        status: 429,
        headers: { ...NO_STORE_HEADERS, 'Retry-After': String(limit.retryAfterSec) },
      }
    );
  }

  const auth = verifyAdminSessionCookie(request, { requireManage: true });
  if (!auth.ok) {
    return NextResponse.json({ error: 'Não autorizado.' }, { status: 401, headers: NO_STORE_HEADERS });
  }

  try {
    const contentType = request.headers.get('content-type') || '';
    let buffer: Buffer | null = null;

    if (contentType.includes('multipart/form-data')) {
      const formData = await request.formData();
      const file = formData.get('file');
      if (!file || !(file instanceof Blob)) {
        return NextResponse.json(
          { error: 'Nenhum arquivo de imagem enviado.' },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }
      if (file.size > MAX_IMAGE_UPLOAD_BYTES) {
        return NextResponse.json(
          { error: 'Imagem muito grande. O limite máximo é 1,5 MB.' },
          { status: 413, headers: NO_STORE_HEADERS }
        );
      }
      const ab = await file.arrayBuffer();
      buffer = Buffer.from(ab);
    } else {
      const body = (await request.json()) as { dataUrl?: string };
      const dataUrl = body?.dataUrl || '';
      if (typeof dataUrl !== 'string' || dataUrl.length > MAX_UPLOAD_REQUEST_BYTES) {
        return NextResponse.json(
          { error: 'Tamanho de imagem inválido (máximo 1,5 MB).' },
          { status: 413, headers: NO_STORE_HEADERS }
        );
      }
      const match = /^data:image\/(?:jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
      if (!match) {
        return NextResponse.json(
          { error: 'Formato de imagem inválido.' },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }
      buffer = Buffer.from(match[1], 'base64');
    }

    const inspected = inspectAndValidateImageBuffer(buffer);
    if (!inspected.ok) {
      const status = inspected.code === 'IMAGE_TOO_LARGE' ? 413 : 400;
      return NextResponse.json(
        { error: inspected.error, code: inspected.code },
        { status, headers: NO_STORE_HEADERS }
      );
    }

    const filename = await saveUploadedImage(buffer, inspected.ext, {
      stakeId: auth.payload?.stakeId,
      mime: inspected.mime,
    });
    return NextResponse.json(
      {
        ok: true,
        url: `/api/conference-forms/image/${encodeURIComponent(filename)}`,
        width: inspected.width,
        height: inspected.height,
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    logServerError('conference-forms.upload', err);
    return NextResponse.json(
      { error: 'Não foi possível enviar a imagem.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
