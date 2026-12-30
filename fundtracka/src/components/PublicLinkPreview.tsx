import { useState } from 'react';
import {
  Calendar,
  Check,
  Copy,
  ExternalLink,
  EyeOff,
  MapPin,
  Monitor,
  Palette,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Ticket,
  X,
} from 'lucide-react';
import type { Campaign, Organization } from '../types/fundtracka';
import {
  buildBrandHeroGradient,
  getContrastTextColor,
  hexToRgba,
  normalizeBrandHex,
} from '../utils/brandTheme';
import { formatKes } from '../utils/fees';

interface PublicLinkPreviewProps {
  org: Organization;
  campaigns: Campaign[];
  shareUrl: string;
  onClose: () => void;
  onOpenLive?: () => void;
  onOpenSettings?: () => void;
  onCustomizeAppearance?: () => void;
}

export function PublicLinkPreview({
  org,
  campaigns,
  shareUrl,
  onClose,
  onOpenLive,
  onOpenSettings,
  onCustomizeAppearance,
}: PublicLinkPreviewProps) {
  const [viewport, setViewport] = useState<'mobile' | 'desktop'>('mobile');
  const [copied, setCopied] = useState(false);

  const activeItems = campaigns.filter((c) => c.published);
  const showTotals = Boolean(org.showPublicTotals);
  const brandHex = normalizeBrandHex(org.brandColor);
  const brandCtaText = getContrastTextColor(brandHex);
  const heroGradient = buildBrandHeroGradient(brandHex);
  const linkStyle = org.linkStyle || 'classic';

  const destLabel = org.destination.shortCode.trim()
    ? `${org.destination.type === 'paybill' ? 'Paybill' : 'Till'} ${org.destination.shortCode}${
        org.destination.accountNumber ? ` · Acc: ${org.destination.accountNumber}` : ''
      }`
    : 'Payout Till/Paybill not linked yet';

  const handleCopy = () => {
    navigator.clipboard?.writeText(shareUrl).catch(() => undefined);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#070B19]/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-5xl max-h-[calc(100dvh-2rem)] bg-[#F4F6FB] dark:bg-[#080E1E] border border-slate-200 dark:border-slate-700 rounded-3xl shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Top Preview Toolbar */}
        <div className="shrink-0 px-4 sm:px-6 py-3.5 bg-white dark:bg-[#0F1629] border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-display text-base font-bold text-[#0B1026] dark:text-white truncate">
              Public link preview · {linkStyle.charAt(0).toUpperCase() + linkStyle.slice(1)} style
            </h2>
            <p className="font-mono-num text-xs text-slate-500 dark:text-slate-400 truncate max-w-md">
              {shareUrl}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F7F8FC] dark:bg-[#0B1122] p-0.5">
              <button
                type="button"
                onClick={() => setViewport('mobile')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  viewport === 'mobile'
                    ? 'bg-white dark:bg-[#0F1629] text-[#0B1026] dark:text-white shadow-xs'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <Smartphone className="w-3.5 h-3.5" />
                Mobile
              </button>
              <button
                type="button"
                onClick={() => setViewport('desktop')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  viewport === 'desktop'
                    ? 'bg-white dark:bg-[#0F1629] text-[#0B1026] dark:text-white shadow-xs'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <Monitor className="w-3.5 h-3.5" />
                Desktop
              </button>
            </div>

            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F1629] text-xs font-semibold text-[#0B1026] dark:text-white hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-[#0D9488]" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copied' : 'Copy link'}
            </button>

            {onOpenLive && (
              <button
                type="button"
                onClick={onOpenLive}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer"
                style={{ backgroundColor: brandHex, color: brandCtaText }}
              >
                Open live page
                <ExternalLink className="w-3.5 h-3.5" />
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label="Close preview"
              className="p-1.5 rounded-lg text-slate-500 hover:text-[#0B1026] dark:hover:text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Privacy Notice Bar */}
        <div className="shrink-0 px-4 sm:px-6 py-2 bg-slate-100/90 dark:bg-[#0B1122] border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300">
          <span className="inline-flex items-center gap-1.5">
            <EyeOff className="w-3.5 h-3.5 text-[#0D9488] dark:text-[#2DD4BF] shrink-0" />
            {showTotals
              ? 'Public collected totals are currently turned on.'
              : 'Collected money totals & analytics stay private—visitors only see prices and remaining tickets.'}
          </span>
          <div className="flex items-center gap-3">
            {onCustomizeAppearance && (
              <button
                type="button"
                onClick={onCustomizeAppearance}
                className="inline-flex items-center gap-1 font-semibold text-[#2563EB] dark:text-[#60A5FA] hover:underline cursor-pointer"
              >
                <Palette className="w-3.5 h-3.5" />
                Customize look
              </button>
            )}
            {onOpenSettings && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenSettings();
                }}
                className="font-semibold text-slate-600 dark:text-slate-300 hover:underline cursor-pointer"
              >
                Settings
              </button>
            )}
          </div>
        </div>

        {/* Preview Stage */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 flex justify-center">
          <div
            className={`w-full transition-all duration-200 ${
              viewport === 'mobile'
                ? 'max-w-[390px] rounded-[2rem] border-[6px] border-slate-900 dark:border-slate-700 bg-[#F7F8FC] dark:bg-[#070B19] overflow-hidden shadow-xl'
                : 'max-w-4xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#F7F8FC] dark:bg-[#070B19] overflow-hidden shadow-md'
            }`}
          >
            {/* Dynamic Brand Header */}
            <div
              className={`relative text-white overflow-hidden ${
                linkStyle === 'minimal' ? 'p-4 sm:p-5' : 'p-5 sm:p-6'
              }`}
              style={{ background: heroGradient }}
            >
              {org.heroImageUrl && linkStyle !== 'minimal' && (
                <>
                  <img
                    src={org.heroImageUrl}
                    alt=""
                    className="absolute inset-0 w-full h-full object-cover opacity-35"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#070B19]/90 via-[#070B19]/65 to-[#070B19]/40" />
                </>
              )}
              <div
                className={`relative flex gap-3.5 ${
                  linkStyle === 'spotlight'
                    ? 'flex-col items-center text-center py-2'
                    : 'items-start'
                }`}
              >
                {org.logoUrl && (
                  <img
                    src={org.logoUrl}
                    alt={`${org.name} logo`}
                    className={`rounded-xl bg-white object-contain p-1 shrink-0 shadow-md ${
                      linkStyle === 'spotlight' ? 'w-14 h-14' : 'w-12 h-12'
                    }`}
                  />
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-semibold text-white/85 truncate">{destLabel}</p>
                  <h3 className="font-display text-lg sm:text-2xl font-bold leading-tight mt-0.5 break-words">
                    {org.name}
                  </h3>
                  <p className="text-xs text-white/80 mt-1 leading-relaxed line-clamp-2">
                    {org.tagline || org.description}
                  </p>
                  <div
                    className={`mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-white/80 ${
                      linkStyle === 'spotlight' ? 'justify-center' : ''
                    }`}
                  >
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3 h-3 text-white/90" />
                      {org.location}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <ShieldCheck className="w-3 h-3 text-white/90" />
                      Direct M-Pesa checkout
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Mock Items Grid */}
            <div className="p-4 sm:p-6 space-y-4">
              <p className="text-sm font-bold text-[#0B1026] dark:text-white">
                {activeItems.length === 1 ? 'Available item' : `Available items (${activeItems.length})`}
              </p>

              {activeItems.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1629] p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                  Add an event ticket, product, or payment link to see it previewed here.
                </div>
              ) : (
                <div
                  className={
                    linkStyle === 'minimal' || viewport === 'mobile'
                      ? 'space-y-3'
                      : 'grid grid-cols-2 gap-4'
                  }
                >
                  {activeItems.map((item) => {
                    const isTicket = item.itemType === 'ticket';
                    const isProduct = item.itemType === 'product';
                    const isFree = isTicket && item.unitAmountKes === 0;
                    const cap = item.ticketCapacity || 0;
                    const sold = item.ticketsSold || 0;
                    const seatsLeft =
                      isTicket && cap > 0
                        ? item.ticketsRemaining ?? Math.max(0, cap - sold)
                        : null;
                    const stockLeft =
                      isProduct && typeof item.stockQuantity === 'number'
                        ? item.stockRemaining ?? Math.max(0, item.stockQuantity - (item.stockSold || 0))
                        : null;
                    const availPct =
                      seatsLeft !== null && cap > 0
                        ? Math.max(0, Math.min(100, Math.round((seatsLeft / cap) * 100)))
                        : 0;

                    if (linkStyle === 'minimal') {
                      return (
                        <div
                          key={item.id}
                          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1629] p-3.5 flex items-center gap-3.5"
                        >
                          <img
                            src={item.imageUrls?.[0] || item.imageUrl}
                            alt={item.title}
                            className="w-16 h-16 rounded-xl object-cover shrink-0 bg-slate-100 dark:bg-slate-800"
                          />
                          <div className="min-w-0 flex-1">
                            <h4 className="font-display text-sm font-bold text-[#0B1026] dark:text-white truncate">
                              {item.title}
                            </h4>
                            <p className="font-mono-num text-xs font-bold mt-0.5" style={{ color: brandHex }}>
                              {isFree
                                ? 'Free RSVP'
                                : item.pricingMode === 'fixed'
                                ? formatKes(item.unitAmountKes)
                                : 'Flexible amount'}
                            </p>
                            {seatsLeft !== null && (
                              <p className="font-mono-num text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                {seatsLeft === 0 ? 'Sold out' : `${seatsLeft} of ${cap} tickets left`}
                              </p>
                            )}
                            {stockLeft !== null && (
                              <p className="font-mono-num text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                {stockLeft === 0 ? 'Out of stock' : `${stockLeft} in stock`}
                              </p>
                            )}
                          </div>
                          <button
                            type="button"
                            disabled
                            className="shrink-0 px-3 py-2 rounded-xl text-xs font-semibold opacity-95"
                            style={{ backgroundColor: brandHex, color: brandCtaText }}
                          >
                            {isFree ? 'Claim' : isProduct ? 'Add' : isTicket ? 'Buy' : 'Pay'}
                          </button>
                        </div>
                      );
                    }

                    return (
                      <div
                        key={item.id}
                        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1629] overflow-hidden flex flex-col"
                      >
                        <div className="relative h-36 bg-slate-100 dark:bg-slate-800 overflow-hidden">
                          <img
                            src={item.imageUrls?.[0] || item.imageUrl}
                            alt={item.title}
                            className="w-full h-full object-cover"
                          />
                          {seatsLeft !== null && (
                            <span
                              className="absolute bottom-2 left-2 px-2.5 py-0.5 rounded-lg text-[11px] font-mono-num font-bold shadow-sm"
                              style={{
                                backgroundColor: hexToRgba('#070B19', 0.82),
                                color: seatsLeft === 0 ? '#FCA5A5' : '#FFFFFF',
                              }}
                            >
                              {seatsLeft === 0 ? 'Sold out' : `${seatsLeft} / ${cap} tickets left`}
                            </span>
                          )}
                        </div>
                        <div className="p-4 flex-1 flex flex-col">
                          <p className="text-[11px] font-bold" style={{ color: brandHex }}>
                            {item.categoryLabel} ·{' '}
                            {isFree
                              ? 'Free RSVP'
                              : item.pricingMode === 'fixed'
                              ? formatKes(item.unitAmountKes)
                              : 'Flexible amount'}
                          </p>
                          <h4 className="font-display text-base font-bold text-[#0B1026] dark:text-white mt-0.5 leading-snug">
                            {item.title}
                          </h4>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-2 flex-1">
                            {item.summary}
                          </p>
                          {isTicket && (item.eventDateIso || item.eventVenue) && (
                            <p className="mt-2.5 flex items-center gap-1 text-[11px] text-slate-600 dark:text-slate-300">
                              <Calendar className="w-3 h-3 shrink-0" style={{ color: brandHex }} />
                              <span className="truncate">
                                {item.eventDateIso
                                  ? new Date(item.eventDateIso).toLocaleDateString('en-KE', {
                                      month: 'short',
                                      day: 'numeric',
                                      year: 'numeric',
                                    })
                                  : ''}
                                {item.eventDateIso && item.eventVenue ? ' · ' : ''}
                                {item.eventVenue || ''}
                              </span>
                            </p>
                          )}
                          {seatsLeft !== null && cap > 0 && (
                            <div className="mt-2.5 space-y-1">
                              <div className="flex justify-between text-[11px] font-mono-num text-slate-500 dark:text-slate-400">
                                <span>{seatsLeft === 0 ? 'Sold out' : `${seatsLeft} tickets remaining`}</span>
                                <span>{cap} total</span>
                              </div>
                              <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                                <div
                                  className="h-full rounded-full"
                                  style={{ width: `${availPct}%`, backgroundColor: brandHex }}
                                />
                              </div>
                            </div>
                          )}
                          {isProduct && (
                            <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
                              {[item.allowPickup !== false ? 'Pickup' : '', item.allowDelivery !== false ? 'Delivery' : '']
                                .filter(Boolean)
                                .join(' · ')}
                              {stockLeft !== null ? ` · ${stockLeft === 0 ? 'Out of stock' : `${stockLeft} left`}` : ''}
                            </p>
                          )}
                          <button
                            type="button"
                            disabled
                            className="mt-3.5 w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold opacity-95"
                            style={{ backgroundColor: brandHex, color: brandCtaText }}
                          >
                            {isProduct ? (
                              <ShoppingBag className="w-3.5 h-3.5" />
                            ) : isTicket ? (
                              <Ticket className="w-3.5 h-3.5" />
                            ) : (
                              <Smartphone className="w-3.5 h-3.5" />
                            )}
                            {isFree
                              ? 'Get Free RSVP Pass'
                              : isProduct
                              ? 'Add to bag'
                              : isTicket
                              ? 'Buy QR Ticket'
                              : 'Pay via M-Pesa'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
