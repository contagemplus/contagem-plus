import { NextRequest, NextResponse } from 'next/server';
import {
  detectImageMimeFromBuffer,
  verifyAdminSessionCookie,
} from '@/lib/server/conference-forms-security';
import { saveUploadedImage } from '@/lib/server/conference-forms-store';

const MAX_UPLOAD_BYTES = 1.5 * 1024 * 1024;

export async function POST(request: NextRequest) {
  const auth = verifyAdminSessionCookie(request, { requireManage: true });
  if (!auth.ok) {
    return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 });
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
          { status: 400 }
        );
      }
      if (file.size > MAX_UPLOAD_BYTES) {
        return NextResponse.json(
          { error: 'Imagem muito grande. O limite máximo é 1,5 MB.' },
          { status: 400 }
        );
      }
      const ab = await file.arrayBuffer();
      buffer = Buffer.from(ab);
    } else {
      const body = (await request.json()) as { dataUrl?: string };
      const dataUrl = body?.dataUrl || '';
      if (typeof dataUrl !== 'string' || dataUrl.length > Math.ceil(MAX_UPLOAD_BYTES * 1.4)) {
        return NextResponse.json(
          { error: 'Tamanho de imagem inválido (máximo 1,5 MB).' },
          { status: 400 }
        );
      }
      const match = /^data:image\/(?:jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
      if (!match) {
        return NextResponse.json(
          { error: 'Formato de imagem inválido.' },
          { status: 400 }
        );
      }
      buffer = Buffer.from(match[1], 'base64');
    }

    if (!buffer || buffer.length === 0 || buffer.length > MAX_UPLOAD_BYTES) {
      return NextResponse.json(
        { error: 'Tamanho de imagem inválido (máximo 1,5 MB).' },
        { status: 400 }
      );
    }

    const detected = detectImageMimeFromBuffer(buffer);
    if (!detected) {
      return NextResponse.json(
        { error: 'Arquivo inválido. Apenas imagens JPG, PNG ou WebP são aceitas.' },
        { status: 400 }
      );
    }

    const filename = await saveUploadedImage(buffer, detected.ext);
    return NextResponse.json({
      ok: true,
      url: `/api/conference-forms/image/${encodeURIComponent(filename)}`,
    });
  } catch (err) {
    console.error('Erro no upload de imagem do formulário:', err);
    return NextResponse.json(
      { error: 'Não foi possível enviar a imagem.' },
      { status: 500 }
    );
  }
}
