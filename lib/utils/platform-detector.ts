import { BrandName } from '@/components/BrandIcon';

interface PlatformInfo {
  name: string;
  iconName?: string;
  brandName?: BrandName;
  iconType: 'material' | 'brand';
  brandColor?: string;
}

function matchDomain(hostname: string, domain: string): boolean {
  return hostname === domain || hostname.endsWith('.' + domain);
}

export function detectPlatform(url?: string): PlatformInfo {
  if (!url) {
    return { name: 'Reunião Online', iconName: 'videocam', iconType: 'material' };
  }

  try {
    const urlObj = new URL(url);
    const hostname = urlObj.hostname.toLowerCase();

    if (matchDomain(hostname, 'youtube.com') || matchDomain(hostname, 'youtu.be')) {
      return { name: 'YouTube', brandName: 'youtube', iconType: 'brand', brandColor: '#FF0000' };
    }
    if (matchDomain(hostname, 'zoom.us')) {
      return { name: 'Zoom', brandName: 'zoom', iconType: 'brand', brandColor: '#2D8CFF' };
    }
    if (matchDomain(hostname, 'meet.google.com')) {
      return { name: 'Google Meet', brandName: 'googlemeet', iconType: 'brand', brandColor: '#00832D' };
    }
    if (matchDomain(hostname, 'teams.microsoft.com') || matchDomain(hostname, 'teams.live.com')) {
      return { name: 'Microsoft Teams', brandName: 'microsoftteams', iconType: 'brand', brandColor: '#6264A7' };
    }
    if (matchDomain(hostname, 'facebook.com') || matchDomain(hostname, 'fb.watch')) {
      return { name: 'Facebook', brandName: 'facebook', iconType: 'brand', brandColor: '#1877F2' };
    }
    
    // Fallbacks para marcas não incluídas no SVGs leves:
    if (matchDomain(hostname, 'meet.jit.si')) {
      return { name: 'Jitsi Meet', iconName: 'videocam', iconType: 'material' };
    }
    if (matchDomain(hostname, 'gotomeeting.com') || matchDomain(hostname, 'goto.com')) {
      return { name: 'GoTo', iconName: 'videocam', iconType: 'material' };
    }
    if (matchDomain(hostname, 'discord.com') || matchDomain(hostname, 'discord.gg')) {
      return { name: 'Discord', iconName: 'forum', iconType: 'material' };
    }
    if (matchDomain(hostname, 'webex.com')) {
      return { name: 'Webex', iconName: 'videocam', iconType: 'material' };
    }
    if (matchDomain(hostname, 'vimeo.com')) {
      return { name: 'Vimeo', iconName: 'play_arrow', iconType: 'material' };
    }
    if (matchDomain(hostname, 'twitch.tv')) {
      return { name: 'Twitch', iconName: 'play_arrow', iconType: 'material' };
    }
    if (matchDomain(hostname, 'churchofjesuschrist.org')) {
      return { name: 'Igreja', iconName: 'temple_buddhist', iconType: 'material' }; 
    }

    return { name: 'Abrir reunião', iconName: 'videocam', iconType: 'material' };
  } catch {
    return { name: 'Abrir reunião', iconName: 'videocam', iconType: 'material' };
  }
}
