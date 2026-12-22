import { NextRequest, NextResponse } from 'next/server';
import { getClientIp } from '@/lib/server/conference-forms-security';
import { logServerError } from '@/lib/server/safe-logger';
import { checkDistributedRateLimit } from '@/lib/server/distributed-rate-limit';
import {
  getServerFormByToken,
  searchServerFormDirectory,
} from '@/lib/server/conference-forms-store';
import { getEffectiveConferenceFormStatus } from '@/lib/services/conference-confirmation-forms';

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  if (!token || token.length > 128) {
    return NextResponse.json({ members: [] }, { status: 400, headers: { 'Cache-Control': 'no-store' } });
  }

  const ip = getClientIp(request);
  const limit = await checkDistributedRateLimit(`members:${ip}:${token}`, 30, 60 * 1000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: 'Muitas consultas em sequência. Aguarde alguns segundos.' },
      {
        status: 429,
        headers: { 'Retry-After': String(limit.retryAfterSec) },
      }
    );
  }

  try {
    const form = await getServerFormByToken(token);
    if (!form) {
      return NextResponse.json({ error: 'Formulário não encontrado.' }, { status: 404 });
    }
    if (getEffectiveConferenceFormStatus(form) !== 'open') {
      return NextResponse.json(
        { error: 'Este formulário está encerrado ou expirado.' },
        { status: 403 }
      );
    }

    const unit = request.nextUrl.searchParams.get('unit') || '';
    const q = request.nextUrl.searchParams.get('q') || '';

    if (!unit.trim() || q.trim().length < 3) {
      return NextResponse.json(
        { members: [] },
        { headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const members = searchServerFormDirectory(form, unit, q, 6);
    return NextResponse.json(
      { members },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    logServerError('conference-forms.public-members-search', err);
    return NextResponse.json({ members: [] }, { status: 500 });
  }
}
