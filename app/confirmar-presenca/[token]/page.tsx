import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { getServerFormByToken } from '@/lib/server/conference-forms-store';
import { toPublicConferenceForm } from '@/lib/services/conference-confirmation-forms';
import { selectConferenceOgImagePath } from '@/lib/utils/image-optimization';
import { PublicConferenceFormClient } from './PublicConferenceFormClient';

export const dynamic = 'force-dynamic';

async function resolveAbsoluteOrigin(): Promise<string> {
  const configuredUrl = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (configuredUrl) {
    return configuredUrl.replace(/\/+$/, '');
  }
  const h = await headers();
  const host = h.get('x-forwarded-host') || h.get('host');
  const proto = h.get('x-forwarded-proto') || 'http';
  if (host) {
    return `${proto}://${host}`;
  }
  return '';
}

function buildSessionsDescription(
  form: NonNullable<Awaited<ReturnType<typeof getServerFormByToken>>>
): string {
  if (form.description?.trim()) return form.description.trim();
  if (form.sessionsSnapshot.length > 0) {
    const names = form.sessionsSnapshot.map((s) => s.title).join(' · ');
    return `${form.stakeName} · ${form.conferenceTitle} — ${names}`;
  }
  return `${form.stakeName} · ${form.conferenceTitle} — Confirme sua presença.`;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ token: string }>;
}): Promise<Metadata> {
  const { token } = await params;
  const form = await getServerFormByToken(token).catch(() => null);
  const origin = await resolveAbsoluteOrigin();

  const title = form?.title || 'Confirmação de Presença — Conferência da Estaca';
  const description = form
    ? buildSessionsDescription(form)
    : 'Confirme sua presença na Conferência da Estaca.';

  const pageUrl = origin
    ? `${origin}/confirmar-presenca/${encodeURIComponent(token)}`
    : undefined;

  const ogImagePath = selectConferenceOgImagePath(token, form);

  const ogImageUrl = origin ? `${origin}${ogImagePath}` : ogImagePath;

  return {
    title,
    description,
    robots: {
      index: false,
      follow: false,
    },
    referrer: 'no-referrer',
    openGraph: {
      title,
      description,
      type: 'website',
      ...(pageUrl ? { url: pageUrl } : {}),
      images: [
        {
          url: ogImageUrl,
          width: 1200,
          height: 630,
          alt: title,
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [ogImageUrl],
    },
  };
}

export default async function PublicConferenceConfirmationPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const serverForm = await getServerFormByToken(token).catch(() => null);
  const initialForm = serverForm ? toPublicConferenceForm(serverForm) : null;

  return <PublicConferenceFormClient token={token} initialForm={initialForm} />;
}
