import type { SiteContent } from '../types/fundtracka';

export const DEFAULT_SITE_CONTENT: SiteContent = {
  heroImageUrl: '/images/event-gathering.jpg',
  heroBadge: 'Direct to your own M-Pesa Till or Paybill',
  heroTitle: 'One link to get paid',
  heroHighlight: 'and sell event tickets.',
  heroSubtitle:
    'Share a single link or QR poster so customers click and pay via M-Pesa straight to your Till or Paybill. Issue scannable event tickets, branded receipts, and start free for 7 days.',
  heroCtaPrimary: 'Start 7-Day Free Trial',
  heroCtaSecondary: 'Try Checkout Preview',
  heroCardTitle: 'Nairobi Impact Gala · Door Pass',
  heroCardBadge: 'QR Check-in Ready',
  simChurchImageUrl: '/images/church-project.jpg',
  simShopImageUrl: '/images/hero-qr.jpg',
  simLandlordImageUrl: '/images/landlord-apartments.jpg',
  simEventImageUrl: '/images/event-gathering.jpg',
  simFreelanceImageUrl: '/images/hero-qr.jpg',
  eventSpotlightImageUrl: '/images/event-gathering.jpg',
  qrShowcaseImageUrl: '/images/hero-qr.jpg',
  aboutBannerImageUrl: '/images/landlord-apartments.jpg',
  guidesBannerImageUrl: '/images/church-project.jpg',
  ogShareImageUrl: '/images/event-gathering.jpg',
  ctaTitle: 'Share your link and get paid today.',
  ctaSubtitle:
    'Set up your Till or Paybill with the guided wizard, add your items or event tickets, and go live free for 7 days.',
  ctaButtonLabel: 'Start 7-Day Free Trial',
  supportEmail: 'support@fundtracka.store',
  footerDescription:
    'Click-and-pay M-Pesa payment links, event ticketing with QR door check-in, and branded receipts straight into your own Till or Paybill.',
};

export interface SiteImageFieldMeta {
  key: keyof Pick<
    SiteContent,
    | 'heroImageUrl'
    | 'eventSpotlightImageUrl'
    | 'qrShowcaseImageUrl'
    | 'simEventImageUrl'
    | 'simShopImageUrl'
    | 'simChurchImageUrl'
    | 'simLandlordImageUrl'
    | 'simFreelanceImageUrl'
    | 'aboutBannerImageUrl'
    | 'guidesBannerImageUrl'
    | 'ogShareImageUrl'
  >;
  label: string;
  description: string;
  group: 'Home Page' | 'Simulator' | 'Brand & Pages';
}

export const SITE_IMAGE_FIELDS: SiteImageFieldMeta[] = [
  {
    key: 'heroImageUrl',
    label: 'Main Hero Picture',
    description: 'Large showcase image at the top right of the home page.',
    group: 'Home Page',
  },
  {
    key: 'eventSpotlightImageUrl',
    label: 'Events & Ticketing Spotlight',
    description: 'Featured photo in the Events & QR Door Check-in section on the home page.',
    group: 'Home Page',
  },
  {
    key: 'qrShowcaseImageUrl',
    label: 'Click-and-Pay Link & QR Picture',
    description: 'Photo shown in the shareable payment link and printable QR poster section.',
    group: 'Home Page',
  },
  {
    key: 'simEventImageUrl',
    label: 'Event Preview Picture',
    description: 'Photo shown when visitors select Event Tickets in the checkout preview.',
    group: 'Simulator',
  },
  {
    key: 'simShopImageUrl',
    label: 'Retail Shop Preview Picture',
    description: 'Photo shown when visitors select Retail Shop in the checkout preview.',
    group: 'Simulator',
  },
  {
    key: 'simChurchImageUrl',
    label: 'Church Preview Picture',
    description: 'Photo shown when visitors select Church in the checkout preview.',
    group: 'Simulator',
  },
  {
    key: 'simLandlordImageUrl',
    label: 'Landlord Preview Picture',
    description: 'Photo shown when visitors select Landlord in the checkout preview.',
    group: 'Simulator',
  },
  {
    key: 'simFreelanceImageUrl',
    label: 'Freelance Preview Picture',
    description: 'Photo shown when visitors select Freelance in the checkout preview.',
    group: 'Simulator',
  },
  {
    key: 'aboutBannerImageUrl',
    label: 'About Page Banner',
    description: 'Header photo displayed on the About FundTracka page.',
    group: 'Brand & Pages',
  },
  {
    key: 'guidesBannerImageUrl',
    label: 'Guides Page Banner',
    description: 'Header photo displayed on the FundTracka Guides index.',
    group: 'Brand & Pages',
  },
  {
    key: 'ogShareImageUrl',
    label: 'Social Share / WhatsApp Preview Card',
    description: 'Image used when links are shared on WhatsApp, X, Facebook, and search previews.',
    group: 'Brand & Pages',
  },
];

export const BUILTIN_SITE_IMAGES = [
  { label: 'Event Gathering', url: '/images/event-gathering.jpg' },
  { label: 'QR Counter', url: '/images/hero-qr.jpg' },
  { label: 'Apartments', url: '/images/landlord-apartments.jpg' },
  { label: 'Church Project', url: '/images/church-project.jpg' },
  { label: 'Square Logo', url: '/logo-square.png' },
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
