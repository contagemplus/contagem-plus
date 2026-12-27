import { NextRequest, NextResponse } from 'next/server';
import { readUploadedImage } from '@/lib/server/conference-forms-store';

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ filename: string }> }
) {
  const { filename } = await context.params;
  const loaded = await readUploadedImage(filename);
  if (!loaded) {
    return NextResponse.json(
      { error: 'Imagem não encontrada.' },
      { status: 404, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  return new NextResponse(new Uint8Array(loaded.buffer), {
    status: 200,
    headers: {
      'Content-Type': loaded.mime,
      'X-Content-Type-Options': 'nosniff',
      'X-Robots-Tag': 'noindex, nofollow, noarchive',
      'Content-Security-Policy': "default-src 'none'",
      'Cache-Control': 'public, max-age=31536000, immutable',
    },
  });
}
