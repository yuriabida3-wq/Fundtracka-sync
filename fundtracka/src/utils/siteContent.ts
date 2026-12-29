import type { SiteContent } from '../types/fundtracka';

export const DEFAULT_SITE_CONTENT: SiteContent = {
  heroImageUrl: '/images/hero-qr.jpg',
  heroBadge: 'Zero custody · Settles directly to your own Till or Paybill',
  heroTitle: 'One link. Every payment.',
  heroHighlight: 'Straight to your account.',
  heroSubtitle:
    'Turn any Till, Paybill, or Bank into a live QR payment page with goal bars, expense tracking, and custom team access—built for every business and community.',
  heroCtaPrimary: 'Sign Up Free',
  heroCtaSecondary: 'Try Live Simulator',
  heroCardTitle: 'Your Own Till · Live Goal',
  heroCardBadge: '78% goal',
  simChurchImageUrl: '/images/church-project.jpg',
  simShopImageUrl: '/images/hero-qr.jpg',
  simLandlordImageUrl: '/images/landlord-apartments.jpg',
  simEventImageUrl: '/images/event-gathering.jpg',
  simFreelanceImageUrl: '/images/hero-qr.jpg',
  ctaTitle: 'Ready to track every shilling clearly?',
  ctaSubtitle:
    'Launch your direct-settlement QR page in under 2 minutes with email OTP verification.',
  ctaButtonLabel: 'Start Free Now',
  supportEmail: 'support@fundtracka.store',
  footerDescription:
    'Direct M-Pesa payment links, printable QR posters, expense tracking, and custom team permissions for businesses and communities.',
};

export interface SiteImageFieldMeta {
  key: keyof Pick<
    SiteContent,
    | 'heroImageUrl'
    | 'simChurchImageUrl'
    | 'simShopImageUrl'
    | 'simLandlordImageUrl'
    | 'simEventImageUrl'
    | 'simFreelanceImageUrl'
  >;
  label: string;
  description: string;
}

export const SITE_IMAGE_FIELDS: SiteImageFieldMeta[] = [
  {
    key: 'heroImageUrl',
    label: 'Main Hero Picture',
    description: 'Large showcase image at the top right of the home page.',
  },
  {
    key: 'simChurchImageUrl',
    label: 'Church Preview Picture',
    description: 'Photo shown when visitors select Church in the interactive simulator.',
  },
  {
    key: 'simShopImageUrl',
    label: 'Retail Shop Preview Picture',
    description: 'Photo shown when visitors select Retail Shop in the simulator.',
  },
  {
    key: 'simLandlordImageUrl',
    label: 'Landlord Preview Picture',
    description: 'Photo shown when visitors select Landlord in the simulator.',
  },
  {
    key: 'simEventImageUrl',
    label: 'Event Preview Picture',
    description: 'Photo shown when visitors select Event in the simulator.',
  },
  {
    key: 'simFreelanceImageUrl',
    label: 'Freelance Preview Picture',
    description: 'Photo shown when visitors select Freelance in the simulator.',
  },
];

export const BUILTIN_SITE_IMAGES = [
  { label: 'QR Counter', url: '/images/hero-qr.jpg' },
  { label: 'Church Project', url: '/images/church-project.jpg' },
  { label: 'Apartments', url: '/images/landlord-apartments.jpg' },
  { label: 'Event Gathering', url: '/images/event-gathering.jpg' },
];

export function resolveSiteContent(partial?: Partial<SiteContent> | null): SiteContent {
  if (!partial) return { ...DEFAULT_SITE_CONTENT };
  const merged = { ...DEFAULT_SITE_CONTENT };
  (Object.keys(DEFAULT_SITE_CONTENT) as Array<keyof SiteContent>).forEach((key) => {
    const val = partial[key];
    if (typeof val === 'string' && val.trim().length > 0) {
      merged[key] = val.trim();
    }
  });
  return merged;
}
