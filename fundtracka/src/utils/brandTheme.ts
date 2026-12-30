export interface BrandColorPreset {
  name: string;
  hex: string;
}

export const BRAND_COLOR_PRESETS: BrandColorPreset[] = [
  { name: 'Cobalt Blue', hex: '#2563EB' },
  { name: 'Emerald Teal', hex: '#0D9488' },
  { name: 'Midnight Slate', hex: '#1E293B' },
  { name: 'Terracotta', hex: '#EA580C' },
  { name: 'Royal Plum', hex: '#7C3AED' },
  { name: 'Crimson Rose', hex: '#BE123C' },
  { name: 'Forest Pine', hex: '#15803D' },
  { name: 'Warm Ochre', hex: '#B45309' },
];

export const COVER_BANNER_PRESETS: Array<{ label: string; url: string }> = [
  { label: 'No Banner (Gradient)', url: '' },
  { label: 'Event & Tickets', url: '/images/event-gathering.jpg' },
  { label: 'Store & M-Pesa QR', url: '/images/hero-qr.jpg' },
  { label: 'Real Estate & Units', url: '/images/landlord-apartments.jpg' },
  { label: 'Community & Ministry', url: '/images/church-project.jpg' },
];

export function normalizeBrandHex(raw?: string): string {
  const s = String(raw || '').trim();
  if (/^#[0-9a-fA-F]{6}$/.test(s)) return s.toUpperCase();
  if (/^#[0-9a-fA-F]{3}$/.test(s)) {
    const [, r, g, b] = s;
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  return '#2563EB';
}

function parseRgb(hex: string): { r: number; g: number; b: number } {
  const clean = normalizeBrandHex(hex).slice(1);
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
  };
}

export function hexToRgba(hex: string, alpha: number): string {
  const { r, g, b } = parseRgb(hex);
  const clamped = Math.max(0, Math.min(1, alpha));
  return `rgba(${r}, ${g}, ${b}, ${clamped})`;
}

export function darkenHex(hex: string, factor = 0.35): string {
  const { r, g, b } = parseRgb(hex);
  const scale = Math.max(0, Math.min(1, 1 - factor));
  const dr = Math.round(r * scale);
  const dg = Math.round(g * scale);
  const db = Math.round(b * scale);
  return `#${[dr, dg, db].map((n) => n.toString(16).padStart(2, '0')).join('')}`;
}

export function getContrastTextColor(hex: string): '#FFFFFF' | '#0B1026' {
  const { r, g, b } = parseRgb(hex);
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum > 0.62 ? '#0B1026' : '#FFFFFF';
}

export function buildBrandHeroGradient(hex?: string): string {
  const base = normalizeBrandHex(hex);
  const deep = darkenHex(base, 0.58);
  const mid = darkenHex(base, 0.32);
  return `linear-gradient(135deg, ${deep} 0%, ${mid} 52%, ${base} 100%)`;
}
