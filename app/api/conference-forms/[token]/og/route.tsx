import { ImageResponse } from 'next/og';
import { NextResponse } from 'next/server';
import { getClientIp } from '@/lib/server/conference-forms-security';
import { checkDistributedRateLimit } from '@/lib/server/distributed-rate-limit';
import { getServerFormByToken } from '@/lib/server/conference-forms-store';
import { getEffectiveConferenceFormStatus } from '@/lib/services/conference-confirmation-forms';
import { buildConferenceThemeCssVars } from '@/lib/services/conference-form-theme';

export const runtime = 'nodejs';

function formatShortDate(dateIso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateIso);
  if (!match) return dateIso;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

export async function GET(
  request: Request,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  if (!token || token.length > 128) {
    return NextResponse.json({ error: 'Token inválido.' }, { status: 400, headers: { 'Cache-Control': 'no-store' } });
  }

  const ip = getClientIp(request as unknown as Parameters<typeof getClientIp>[0]);
  const limit = await checkDistributedRateLimit(`cf-og:${ip}`, 30, 5 * 60 * 1000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: 'Muitas solicitações de prévia em sequência.' },
      { status: 429, headers: { 'Cache-Control': 'no-store', 'Retry-After': String(limit.retryAfterSec) } }
    );
  }

  const form = await getServerFormByToken(token).catch(() => null);

  const stakeName = form?.stakeName || 'Conferência da Estaca';
  const title = form?.title || 'Confirmação de Presença';
  const conferenceTitle = form?.conferenceTitle || 'Formulário de Participação';
  const sessions = form?.sessionsSnapshot?.slice(0, 3) || [];
  const themeVars = buildConferenceThemeCssVars(form?.themeColor, form?.themeBackgroundTone);
  const bgPrimary = themeVars['--color-primary'];
  const bgDeep = themeVars['--color-primary-deep'];
  const fgColor = themeVars['--color-on-primary'];

  return new ImageResponse(
    (
      <div
        style={{
          width: '1200px',
          height: '630px',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          background: `linear-gradient(135deg, ${bgDeep} 0%, ${bgPrimary} 100%)`,
          padding: '56px 64px',
          color: fgColor,
          fontFamily: 'sans-serif',
        }}
      >
        {/* Barra superior com identificação da Estaca */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            width: '100%',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              backgroundColor: 'rgba(255, 255, 255, 0.16)',
              border: '1px solid rgba(255, 255, 255, 0.28)',
              borderRadius: '9999px',
              padding: '10px 24px',
              fontSize: '24px',
              fontWeight: 700,
              letterSpacing: '0.02em',
            }}
          >
            {stakeName}
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              backgroundColor: '#DCFCE7',
              color: '#166534',
              borderRadius: '9999px',
              padding: '10px 22px',
              fontSize: '20px',
              fontWeight: 700,
            }}
          >
            {form && getEffectiveConferenceFormStatus(form) === 'closed'
              ? 'Encerrado'
              : 'Confirmação Aberta'}
          </div>
        </div>

        {/* Conteúdo central */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '18px',
          }}
        >
          <div
            style={{
              display: 'flex',
              fontSize: '26px',
              fontWeight: 600,
              color: '#D5E5F4',
            }}
          >
            {conferenceTitle}
          </div>
          <div
            style={{
              display: 'flex',
              fontSize: '54px',
              fontWeight: 800,
              lineHeight: 1.12,
              maxWidth: '1040px',
            }}
          >
            {title}
          </div>
        </div>

        {/* Rodapé com datas das sessões */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderTop: '1px solid rgba(255, 255, 255, 0.22)',
            paddingTop: '24px',
            width: '100%',
          }}
        >
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: '12px',
            }}
          >
            {sessions.length > 0 ? (
              sessions.map((s) => (
                <div
                  key={s.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    backgroundColor: 'rgba(255, 255, 255, 0.14)',
                    borderRadius: '14px',
                    padding: '10px 18px',
                    fontSize: '20px',
                    fontWeight: 600,
                  }}
                >
                  {`${s.title} · ${formatShortDate(s.date)}${s.startTime ? ` (${s.startTime})` : ''}`}
                </div>
              ))
            ) : (
              <div
                style={{
                  display: 'flex',
                  fontSize: '22px',
                  fontWeight: 600,
                  color: '#E5EDF4',
                }}
              >
                Confirme sua presença nas sessões da conferência
              </div>
            )}
          </div>
        </div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
      headers: {
        'Cache-Control': 'public, max-age=300, s-maxage=3600, stale-while-revalidate=86400',
      },
    }
  );
}
