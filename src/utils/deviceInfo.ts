import type { DeviceCategory } from '../types';

export interface VisitorDeviceInfo {
  deviceName: string;
  deviceType: DeviceCategory;
  os: string;
  browser: string;
}

interface NavigatorUAData {
  mobile?: boolean;
  platform?: string;
  getHighEntropyValues?: (hints: string[]) => Promise<{
    model?: string;
    platform?: string;
    platformVersion?: string;
  }>;
}

function detectBrowser(ua: string): string {
  if (/SamsungBrowser/i.test(ua)) return 'Samsung Internet';
  if (/EdgA|EdgiOS|Edg\//i.test(ua)) return 'Microsoft Edge';
  if (/OPR\/|Opera/i.test(ua)) return 'Opera';
  if (/FBAN|FBAV|Instagram|Messenger/i.test(ua)) return 'In-App Browser';
  if (/Firefox|FxiOS/i.test(ua)) return 'Firefox';
  if (/Chrome|CriOS/i.test(ua) && !/Edg/i.test(ua)) return 'Chrome';
  if (/Safari/i.test(ua) && !/Chrome|CriOS/i.test(ua)) return 'Safari';
  return 'Web Browser';
}

function formatAndroidModelBrand(rawModel: string): string {
  const clean = rawModel.replace(/;?\s*wv$/i, '').replace(/Build\/.*$/i, '').trim();
  if (!clean || clean === 'K') return '';
  if (/^SM-/i.test(clean)) return `Samsung ${clean}`;
  if (/^Pixel/i.test(clean)) return `Google ${clean}`;
  if (/^(Redmi|POCO|Mi\s|M2\d|22\d|23\d|24\d)/i.test(clean)) {
    return /^Xiaomi/i.test(clean) ? clean : `Xiaomi ${clean}`;
  }
  if (/^RMX/i.test(clean)) return `Realme ${clean}`;
  if (/^CPH/i.test(clean)) return `OPPO ${clean}`;
  if (/^(V2\d|vivo)/i.test(clean)) return /^vivo/i.test(clean) ? clean : `Vivo ${clean}`;
  if (/^(moto|XT\d)/i.test(clean)) return `Motorola ${clean}`;
  if (/^(TECNO|Infinix|itel)/i.test(clean)) return clean;
  if (/^(OnePlus|CPH2|LE2|NE2|KB2)/i.test(clean)) {
    return /^OnePlus/i.test(clean) ? clean : `OnePlus ${clean}`;
  }
  return clean;
}

function parseAndroidModelFromUA(ua: string): string {
  const match = /Android[^;)]*;\s*([^)]+)\)/i.exec(ua);
  if (!match) return '';
  const segments = match[1]
    .split(';')
    .map((s) => s.trim())
    .filter((s) => s && !/^(wv|U|Mobile|Linux|arm.*|aarch64|en-[a-z]{2})$/i.test(s));
  if (segments.length === 0) return '';
  const candidate = segments[segments.length - 1];
  return formatAndroidModelBrand(candidate);
}

export async function detectVisitorDeviceInfo(): Promise<VisitorDeviceInfo> {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
  const browser = detectBrowser(ua);
  const navWithUA = navigator as Navigator & { userAgentData?: NavigatorUAData };

  let highEntropyModel = '';
  let highEntropyPlatform = '';
  try {
    if (navWithUA.userAgentData?.getHighEntropyValues) {
      const vals = await navWithUA.userAgentData.getHighEntropyValues(['model', 'platform']);
      highEntropyModel = (vals.model || '').trim();
      highEntropyPlatform = (vals.platform || '').trim();
    }
  } catch {
    // Ignore restricted UA client hints
  }

  let os = 'Unknown OS';
  let deviceType: DeviceCategory = 'Desktop';
  let deviceName = `Desktop (${browser})`;

  const isIPadOS =
    /iPad/i.test(ua) ||
    (/Macintosh/i.test(ua) && typeof navigator !== 'undefined' && (navigator.maxTouchPoints || 0) > 1);

  if (/iPhone/i.test(ua)) {
    os = 'iOS';
    deviceType = 'Mobile';
    deviceName = `Apple iPhone (${browser})`;
  } else if (isIPadOS) {
    os = 'iPadOS';
    deviceType = 'Tablet';
    deviceName = `Apple iPad (${browser})`;
  } else if (/Android/i.test(ua) || /Android/i.test(highEntropyPlatform)) {
    os = 'Android';
    const isTablet = !/Mobile/i.test(ua) && navWithUA.userAgentData?.mobile !== true;
    deviceType = isTablet ? 'Tablet' : 'Mobile';
    const modelLabel =
      formatAndroidModelBrand(highEntropyModel) || parseAndroidModelFromUA(ua);
    deviceName = modelLabel
      ? `${modelLabel} (Android)`
      : isTablet
        ? `Android Tablet (${browser})`
        : `Android Phone (${browser})`;
  } else if (/Windows/i.test(ua) || /Windows/i.test(highEntropyPlatform)) {
    os = 'Windows';
    deviceType = 'Desktop';
    deviceName = `Windows PC (${browser})`;
  } else if (/Macintosh|Mac OS X/i.test(ua) || /macOS/i.test(highEntropyPlatform)) {
    os = 'macOS';
    deviceType = 'Desktop';
    deviceName = `Apple Mac (${browser})`;
  } else if (/CrOS/i.test(ua) || /Chrome OS/i.test(highEntropyPlatform)) {
    os = 'ChromeOS';
    deviceType = 'Desktop';
    deviceName = `Chromebook (${browser})`;
  } else if (/Linux/i.test(ua) || /Linux/i.test(highEntropyPlatform)) {
    os = 'Linux';
    deviceType = 'Desktop';
    deviceName = `Linux PC (${browser})`;
  }

  return {
    deviceName: deviceName.slice(0, 120),
    deviceType,
    os: os.slice(0, 40),
    browser: browser.slice(0, 40),
  };
}

function randomHex(byteLen = 8): string {
  const bytes = new Uint8Array(byteLen);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function getOrCreateVisitorKey(): string {
  const STORAGE_KEY = 'mda_visitor_id';
  try {
    const existing = window.localStorage.getItem(STORAGE_KEY);
    if (existing && /^[a-zA-Z0-9_-]{8,64}$/.test(existing)) {
      return existing;
    }
    const created = `VKEY-${randomHex(8)}`;
    window.localStorage.setItem(STORAGE_KEY, created);
    return created;
  } catch {
    return `VKEY-${randomHex(8)}`;
  }
}

export function generateVisitId(): string {
  return `VIS-${randomHex(8)}`;
}
