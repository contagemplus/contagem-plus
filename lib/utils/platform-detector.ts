export type BrandName =
  | 'youtube'
  | 'zoom'
  | 'googlemeet'
  | 'microsoftteams'
  | 'facebook'
  | 'instagram'
  | 'whatsapp';

export interface PlatformInfo {
  name: string;
  iconName?: string;
  brandName?: BrandName;
  iconType: 'material' | 'brand';
  brandColor?: string;
  isValidUrl: boolean;
  normalizedUrl?: string;
  actionLabel: string;
}

const DISALLOWED_SCHEMES_REGEX = /^(javascript|data|vbscript|file|mailto|tel|ftp):/i;
const BARE_DOMAIN_REGEX = /^[a-z0-9-]+(\.[a-z0-9-]+)+(\/.*|\?.*|#.*)?$/i;

function matchDomain(hostname: string, domain: string): boolean {
  return hostname === domain || hostname.endsWith('.' + domain);
}

/**
 * Normaliza e valida uma URL externa (somente HTTP/HTTPS).
 * Aceita URLs coladas sem protocolo quando possuem domínio válido (ex.: youtu.be/abc).
 */
export function normalizeExternalUrl(raw?: string): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (DISALLOWED_SCHEMES_REGEX.test(trimmed)) {
    return null;
  }

  let candidate = trimmed;
  if (!/^https?:\/\//i.test(candidate)) {
    if (trimmed.includes(' ') || !BARE_DOMAIN_REGEX.test(trimmed)) {
      return null;
    }
    candidate = `https://${trimmed}`;
  }

  try {
    const urlObj = new URL(candidate);
    if (urlObj.protocol !== 'http:' && urlObj.protocol !== 'https:') {
      return null;
    }
    if (!urlObj.hostname || !urlObj.hostname.includes('.')) {
      return null;
    }
    return urlObj.toString();
  } catch {
    return null;
  }
}

export function detectPlatform(url?: string): PlatformInfo {
  if (!url || !url.trim()) {
    return {
      name: 'Reunião Online',
      iconName: 'videocam',
      iconType: 'material',
      isValidUrl: false,
      actionLabel: 'Abrir reunião',
    };
  }

  const normalizedUrl = normalizeExternalUrl(url);
  if (!normalizedUrl) {
    return {
      name: 'Link inválido',
      iconName: 'error_outline',
      iconType: 'material',
      isValidUrl: false,
      actionLabel: 'Abrir reunião',
    };
  }

  try {
    const urlObj = new URL(normalizedUrl);
    const hostname = urlObj.hostname.toLowerCase();
    const pathname = urlObj.pathname.toLowerCase();

    if (matchDomain(hostname, 'youtube.com') || matchDomain(hostname, 'youtu.be')) {
      return {
        name: 'YouTube',
        brandName: 'youtube',
        iconType: 'brand',
        brandColor: '#FF0000',
        isValidUrl: true,
        normalizedUrl,
        actionLabel: 'Assistir no YouTube',
      };
    }
    if (
      matchDomain(hostname, 'zoom.us') ||
      matchDomain(hostname, 'zoom.com') ||
      matchDomain(hostname, 'zoom.churchofjesuschrist.org')
    ) {
      return {
        name: 'Zoom',
        brandName: 'zoom',
        iconType: 'brand',
        brandColor: '#2D8CFF',
        isValidUrl: true,
        normalizedUrl,
        actionLabel: 'Participar pelo Zoom',
      };
    }
    if (
      matchDomain(hostname, 'meet.google.com') ||
      (matchDomain(hostname, 'g.co') && pathname.startsWith('/meet'))
    ) {
      return {
        name: 'Google Meet',
        brandName: 'googlemeet',
        iconType: 'brand',
        brandColor: '#00832D',
        isValidUrl: true,
        normalizedUrl,
        actionLabel: 'Participar pelo Google Meet',
      };
    }
    if (matchDomain(hostname, 'teams.microsoft.com') || matchDomain(hostname, 'teams.live.com')) {
      return {
        name: 'Microsoft Teams',
        brandName: 'microsoftteams',
        iconType: 'brand',
        brandColor: '#6264A7',
        isValidUrl: true,
        normalizedUrl,
        actionLabel: 'Participar pelo Microsoft Teams',
      };
    }
    if (
      matchDomain(hostname, 'facebook.com') ||
      matchDomain(hostname, 'fb.watch') ||
      matchDomain(hostname, 'fb.me')
    ) {
      return {
        name: 'Facebook',
        brandName: 'facebook',
        iconType: 'brand',
        brandColor: '#1877F2',
        isValidUrl: true,
        normalizedUrl,
        actionLabel: 'Assistir no Facebook',
      };
    }
    if (matchDomain(hostname, 'instagram.com') || matchDomain(hostname, 'instagr.am')) {
      return {
        name: 'Instagram',
        brandName: 'instagram',
        iconType: 'brand',
        brandColor: '#E1306C',
        isValidUrl: true,
        normalizedUrl,
        actionLabel: 'Abrir no Instagram',
      };
    }
    if (matchDomain(hostname, 'churchofjesuschrist.org')) {
      return {
        name: 'Transmissão da Igreja',
        iconName: 'live_tv',
        iconType: 'material',
        isValidUrl: true,
        normalizedUrl,
        actionLabel: 'Transmissão da Igreja',
      };
    }

    // Fallbacks para plataformas sem SVG de marca dedicado
    if (matchDomain(hostname, 'meet.jit.si')) {
      return {
        name: 'Jitsi Meet',
        iconName: 'videocam',
        iconType: 'material',
        isValidUrl: true,
        normalizedUrl,
        actionLabel: 'Participar pelo Jitsi Meet',
      };
    }
    if (matchDomain(hostname, 'gotomeeting.com') || matchDomain(hostname, 'goto.com')) {
      return {
        name: 'GoTo',
        iconName: 'videocam',
        iconType: 'material',
        isValidUrl: true,
        normalizedUrl,
        actionLabel: 'Participar pelo GoTo',
      };
    }
    if (matchDomain(hostname, 'discord.com') || matchDomain(hostname, 'discord.gg')) {
      return {
        name: 'Discord',
        iconName: 'forum',
        iconType: 'material',
        isValidUrl: true,
        normalizedUrl,
        actionLabel: 'Entrar no Discord',
      };
    }
    if (matchDomain(hostname, 'webex.com')) {
      return {
        name: 'Webex',
        iconName: 'videocam',
        iconType: 'material',
        isValidUrl: true,
        normalizedUrl,
        actionLabel: 'Participar pelo Webex',
      };
    }
    if (matchDomain(hostname, 'vimeo.com')) {
      return {
        name: 'Vimeo',
        iconName: 'play_arrow',
        iconType: 'material',
        isValidUrl: true,
        normalizedUrl,
        actionLabel: 'Assistir no Vimeo',
      };
    }
    if (matchDomain(hostname, 'twitch.tv')) {
      return {
        name: 'Twitch',
        iconName: 'play_arrow',
        iconType: 'material',
        isValidUrl: true,
        normalizedUrl,
        actionLabel: 'Assistir na Twitch',
      };
    }
    if (matchDomain(hostname, 'streamyard.com')) {
      return {
        name: 'StreamYard',
        iconName: 'live_tv',
        iconType: 'material',
        isValidUrl: true,
        normalizedUrl,
        actionLabel: 'Assistir no StreamYard',
      };
    }

    return {
      name: 'Transmissão Online',
      iconName: 'videocam',
      iconType: 'material',
      isValidUrl: true,
      normalizedUrl,
      actionLabel: 'Abrir transmissão',
    };
  } catch {
    return {
      name: 'Link inválido',
      iconName: 'error_outline',
      iconType: 'material',
      isValidUrl: false,
      actionLabel: 'Abrir reunião',
    };
  }
}
