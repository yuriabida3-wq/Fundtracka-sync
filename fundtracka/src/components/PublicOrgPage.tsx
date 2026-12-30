import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  MapPin,
  Minus,
  Plus,
  QrCode,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Ticket,
  Wallet,
  X,
} from 'lucide-react';
import {
  confirmSandboxPayment,
  fetchPaymentStatus,
  fetchPublicOrg,
  initiatePublicPayment,
} from '../services/api';
import type { Campaign, EventTicket, PublicOrgPayload, Transaction } from '../types/fundtracka';
import {
  buildBrandHeroGradient,
  getContrastTextColor,
  hexToRgba,
  normalizeBrandHex,
} from '../utils/brandTheme';
import { formatKes, isValidKenyanPhone } from '../utils/fees';
import { BrandedReceiptCard } from './BrandedReceiptCard';
import { QrPosterCard } from './QrCodePoster';
import { getProductStockLeft, StoreCartDrawer } from './StoreCartDrawer';
import type { AppRoute } from './TopBar';

interface PublicOrgPageProps {
  slug: string;
  onNavigate: (route: AppRoute) => void;
}

function computeSeatsLeft(camp: Campaign): number | null {
  if (camp.itemType !== 'ticket' || !camp.ticketCapacity) return null;
  if (typeof camp.ticketsRemaining === 'number') return Math.max(0, camp.ticketsRemaining);
  return Math.max(0, camp.ticketCapacity - (camp.ticketsSold || 0));
}

export function PublicOrgPage({ slug, onNavigate }: PublicOrgPageProps) {
  const [data, setData] = useState<PublicOrgPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [qrCampaign, setQrCampaign] = useState<Campaign | null | undefined>(undefined);
  const [checkoutCampaign, setCheckoutCampaign] = useState<Campaign | null>(null);
  const [activeImageByCamp, setActiveImageByCamp] = useState<Record<string, number>>({});
  const [expandedDescByCamp, setExpandedDescByCamp] = useState<Record<string, boolean>>({});
  const [cartQtyById, setCartQtyById] = useState<Record<string, number>>({});
  const [cartOpen, setCartOpen] = useState(false);

  // Checkout state
  const [amountKes, setAmountKes] = useState<number>(1000);
  const [quantity, setQuantity] = useState<number>(1);
  const [payerName, setPayerName] = useState('');
  const [payerPhone, setPayerPhone] = useState('');
  const [unitRef, setUnitRef] = useState('');
  const [customUnitMode, setCustomUnitMode] = useState(false);
  const [stkBusy, setStkBusy] = useState(false);
  const [stkError, setStkError] = useState<string | null>(null);
  const [activeTx, setActiveTx] = useState<Transaction | null>(null);
  const [issuedTickets, setIssuedTickets] = useState<EventTicket[]>([]);
  const [stkMessage, setStkMessage] = useState('');
  const [waDetail, setWaDetail] = useState('');

  const loadOrg = () => {
    setLoading(true);
    setError(null);
    fetchPublicOrg(slug)
      .then((payload) => {
        setData(payload);
        const org = payload.organization;
        const pageTitle = `${org.name} — Pay via M-Pesa & Event Tickets | FundTracka`;
        const pageDesc = `${org.tagline}. Click and pay via M-Pesa directly to ${org.name}.`;
        const canonicalHref = `https://fundtracka.store/c/${encodeURIComponent(org.slug)}`;
        document.title = pageTitle;
        const setMeta = (selector: string, content: string) => {
          const el = document.querySelector(selector);
          if (el) el.setAttribute('content', content);
        };
        setMeta('meta[name="description"]', pageDesc);
        setMeta('meta[property="og:title"]', pageTitle);
        setMeta('meta[property="og:description"]', pageDesc);
        setMeta('meta[property="og:url"]', canonicalHref);
        if (org.logoUrl || org.heroImageUrl) {
          setMeta('meta[property="og:image"]', org.logoUrl || org.heroImageUrl || '');
        }
        const canonical = document.querySelector('link[rel="canonical"]');
        if (canonical) canonical.setAttribute('href', canonicalHref);

        // Emit Event JSON-LD for active ticket events with real capacity & availability
        const existingLd = document.getElementById('ft-dynamic-event-ld');
        if (existingLd) existingLd.remove();
        const ticketCamps = payload.campaigns.filter((c) => c.itemType === 'ticket' && c.published);
        if (ticketCamps.length > 0) {
          const ld = document.createElement('script');
          ld.id = 'ft-dynamic-event-ld';
          ld.type = 'application/ld+json';
          ld.textContent = JSON.stringify(
            ticketCamps.map((c) => {
              const seats = computeSeatsLeft(c);
              const avail =
                seats === 0
                  ? 'https://schema.org/SoldOut'
                  : seats !== null && seats <= 10
                  ? 'https://schema.org/LimitedAvailability'
                  : 'https://schema.org/InStock';
              return {
                '@context': 'https://schema.org',
                '@type': 'Event',
                name: c.title,
                description: c.summary,
                startDate: c.eventDateIso || undefined,
                maximumAttendeeCapacity: c.ticketCapacity || undefined,
                remainingAttendeeCapacity: seats !== null ? seats : undefined,
                location: c.eventVenue
                  ? { '@type': 'Place', name: c.eventVenue, address: org.location }
                  : { '@type': 'Place', name: org.location },
                image: c.imageUrls?.[0] || c.imageUrl,
                organizer: { '@type': 'Organization', name: org.name, url: canonicalHref },
                offers: {
                  '@type': 'Offer',
                  price: String(c.unitAmountKes || 0),
                  priceCurrency: 'KES',
                  availability: avail,
                  url: canonicalHref,
                },
              };
            })
          );
          document.head.appendChild(ld);
        }
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load organization.'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadOrg();
    return () => {
      document.title = 'FundTracka — M-Pesa Payment Links, Event Tickets & QR Check-in';
      const existingLd = document.getElementById('ft-dynamic-event-ld');
      if (existingLd) existingLd.remove();
    };
  }, [slug]);

  useEffect(() => {
    if (!activeTx || activeTx.status !== 'pending' || activeTx.mode === 'sandbox') return;
    let polls = 0;
    const timer = window.setInterval(() => {
      polls += 1;
      if (polls > 25) {
        window.clearInterval(timer);
        return;
      }
      fetchPaymentStatus(activeTx.id)
        .then((res) => {
          if (res.transaction.status !== 'pending') {
            setActiveTx(res.transaction);
            if (res.tickets?.length) setIssuedTickets(res.tickets);
            loadOrg();
          }
        })
        .catch(() => undefined);
    }, 4000);
    return () => window.clearInterval(timer);
  }, [activeTx]);

  const openCheckout = (campaign: Campaign) => {
    setCheckoutCampaign(campaign);
    setQuantity(1);
    const isFreeTicket = campaign.itemType === 'ticket' && campaign.unitAmountKes === 0;
    setAmountKes(isFreeTicket ? 0 : campaign.unitAmountKes || campaign.suggestedAmountsKes[0] || 1000);
    setPayerName('');
    setPayerPhone('');
    setUnitRef(campaign.unitsList?.[0] || '');
    setCustomUnitMode(false);
    setStkError(null);
    setActiveTx(null);
    setIssuedTickets([]);
    setStkMessage('');
    setWaDetail('');
  };

  const isTicketCampaign = checkoutCampaign?.itemType === 'ticket';
  const isFreeRsvp = Boolean(isTicketCampaign && checkoutCampaign?.unitAmountKes === 0);
  const checkoutSeatsLeft = checkoutCampaign ? computeSeatsLeft(checkoutCampaign) : null;
  const maxTicketQty =
    checkoutSeatsLeft !== null ? Math.min(10, Math.max(1, checkoutSeatsLeft)) : 10;
  const safeQuantity = Math.max(1, Math.min(quantity, maxTicketQty));

  const totalCheckoutKes = isFreeRsvp
    ? 0
    : isTicketCampaign && checkoutCampaign?.pricingMode === 'fixed'
    ? Math.round((checkoutCampaign.unitAmountKes || 0) * safeQuantity)
    : amountKes;

  const handleInitiate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!checkoutCampaign || !data) return;
    setStkError(null);
    if (!isValidKenyanPhone(payerPhone)) {
      setStkError('Enter a valid Kenyan M-Pesa number (e.g. 0712 345 678).');
      return;
    }
    if (checkoutSeatsLeft !== null && checkoutSeatsLeft <= 0) {
      setStkError('This event is sold out.');
      return;
    }
    if (checkoutSeatsLeft !== null && safeQuantity > checkoutSeatsLeft) {
      setStkError(`Only ${checkoutSeatsLeft} ticket${checkoutSeatsLeft === 1 ? '' : 's'} remaining.`);
      return;
    }
    if (!isFreeRsvp && totalCheckoutKes < 10) {
      setStkError('Minimum payment is KES 10.');
      return;
    }
    setStkBusy(true);
    try {
      const res = await initiatePublicPayment({
        orgSlug: data.organization.slug,
        campaignId: checkoutCampaign.id,
        amountKes: totalCheckoutKes,
        payerName: payerName.trim() || 'Supporter',
        payerPhone,
        unitRef: unitRef.trim() || undefined,
        quantity: isTicketCampaign ? safeQuantity : 1,
      });
      setActiveTx(res.transaction);
      if (res.tickets?.length) setIssuedTickets(res.tickets);
      if (res.whatsappDetail) setWaDetail(res.whatsappDetail);
      setStkMessage(res.stk.message);
      if (res.transaction.status === 'paid') {
        loadOrg();
      }
    } catch (err) {
      setStkError(err instanceof Error ? err.message : 'Unable to send M-Pesa prompt.');
    } finally {
      setStkBusy(false);
    }
  };

  const handleConfirmSandbox = async () => {
    if (!activeTx) return;
    setStkBusy(true);
    try {
      const res = await confirmSandboxPayment(activeTx.id);
      setActiveTx(res.transaction);
      if (res.tickets?.length) setIssuedTickets(res.tickets);
      setWaDetail(res.whatsappDetail || '');
      loadOrg();
    } catch (err) {
      setStkError(err instanceof Error ? err.message : 'Confirmation failed.');
    } finally {
      setStkBusy(false);
    }
  };

  if (loading && !data) {
    return (
      <main className="max-w-5xl mx-auto px-5 sm:px-8 py-14">
        <div className="h-44 rounded-3xl bg-slate-200/70 dark:bg-slate-800/70 animate-pulse mb-6" />
        <div className="grid md:grid-cols-2 gap-6">
          <div className="h-72 rounded-3xl bg-slate-200/70 dark:bg-slate-800/70 animate-pulse" />
          <div className="h-72 rounded-3xl bg-slate-200/70 dark:bg-slate-800/70 animate-pulse" />
        </div>
      </main>
    );
  }

  if (error || !data) {
    return (
      <main className="max-w-lg mx-auto px-5 py-24 text-center">
        <h1 className="font-display text-3xl font-bold text-[#0B1026] dark:text-white">Page not found</h1>
        <p className="text-sm text-slate-600 dark:text-slate-300 mt-2">{error || 'This FundTracka link does not exist.'}</p>
        <button
          type="button"
          onClick={() => onNavigate({ name: 'home' })}
          className="mt-6 px-5 py-2.5 rounded-xl bg-[#2563EB] text-white text-sm font-semibold cursor-pointer"
        >
          Back to FundTracka
        </button>
      </main>
    );
  }

  const { organization: org, campaigns, recentContributors, stats } = data;
  const orgShareUrl = `${window.location.origin}/c/${encodeURIComponent(org.slug)}`;
  const showPublicTotals = Boolean(org.showPublicTotals && stats.totalRaisedKes !== undefined);
  const showExpenses = Boolean(showPublicTotals && org.showPublicExpenses && stats.totalExpensesKes !== undefined);
  const isOrgLive = org.isLive !== false && Boolean(org.destination.shortCode.trim());
  const isTrialExpired = org.pausedReason === 'trial_expired';
  const brandHex = normalizeBrandHex(org.brandColor);
  const brandCtaText = getContrastTextColor(brandHex);
  const heroGradient = buildBrandHeroGradient(brandHex);
  const linkStyle = org.linkStyle || 'classic';

  const destLabel = org.destination.shortCode.trim()
    ? `${org.destination.type === 'paybill' ? 'Paybill' : 'Till'} ${org.destination.shortCode}${
        org.destination.accountNumber ? ` · Acc: ${org.destination.accountNumber}` : ''
      }`
    : 'Payout destination pending';

  const ticketTotals = campaigns.reduce(
    (acc, c) => {
      const cap = c.ticketCapacity || 0;
      const left = computeSeatsLeft(c);
      if (c.itemType === 'ticket' && cap > 0 && left !== null) {
        acc.cap += cap;
        acc.left += left;
      }
      return acc;
    },
    { cap: 0, left: 0 }
  );

  return (
    <main className="max-w-6xl mx-auto px-5 sm:px-8 py-8 lg:py-12">
      <button
        type="button"
        onClick={() => onNavigate({ name: 'home' })}
        className="ft-tap inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 dark:text-slate-400 hover:text-[#0B1026] dark:hover:text-white mb-6 cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        FundTracka home
      </button>

      {!isOrgLive && (
        <div
          role="status"
          className="mb-6 rounded-2xl border border-amber-300 dark:border-amber-700/60 bg-amber-50 dark:bg-amber-950/30 px-4 py-3.5 text-xs sm:text-sm text-amber-900 dark:text-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
        >
          <span>
            {isTrialExpired ? (
              <>
                <strong>Payments paused:</strong> This page&apos;s free trial has ended. The organizer needs to activate a FundTracka plan to re-enable M-Pesa checkout and ticket sales.
              </>
            ) : (
              <>
                <strong>Setup preview:</strong> This page is still being configured. Live M-Pesa payments are disabled until the organizer links their Till or Paybill.
              </>
            )}
          </span>
          <button
            type="button"
            onClick={() => onNavigate({ name: 'dashboard' })}
            className="shrink-0 px-3.5 py-1.5 rounded-xl bg-amber-900 dark:bg-amber-300 text-white dark:text-[#0B1026] text-xs font-semibold cursor-pointer w-fit"
          >
            {isTrialExpired ? 'Organizer sign in' : 'Go to Setup'}
          </button>
        </div>
      )}

      {/* Customizable Org Header Banner */}
      <section
        className={`relative animate-ft-rise text-white rounded-3xl shadow-xl overflow-hidden ${
          linkStyle === 'minimal' ? 'p-5 sm:p-6' : 'p-6 sm:p-9'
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
            <div className="absolute inset-0 bg-gradient-to-t from-[#070B19]/90 via-[#070B19]/65 to-[#070B19]/35" />
          </>
        )}

        <div
          className={`relative flex gap-6 ${
            linkStyle === 'spotlight'
              ? 'flex-col items-center text-center'
              : 'flex-col lg:flex-row lg:items-end justify-between'
          }`}
        >
          <div className={linkStyle === 'spotlight' ? 'max-w-2xl' : 'max-w-2xl min-w-0'}>
            <div
              className={`flex gap-3.5 sm:gap-4 ${
                linkStyle === 'spotlight' ? 'flex-col items-center' : 'items-start'
              }`}
            >
              {org.logoUrl && (
                <img
                  src={org.logoUrl}
                  alt={`${org.name} logo`}
                  className={`rounded-2xl bg-white object-contain p-1.5 shrink-0 shadow-md ${
                    linkStyle === 'spotlight' ? 'w-16 h-16 sm:w-20 sm:h-20' : 'w-14 h-14 sm:w-16 sm:h-16'
                  }`}
                />
              )}
              <div className="min-w-0">
                <p className="text-xs font-semibold text-white/85 mb-1 break-words">{destLabel}</p>
                <h1 className="font-display text-2xl sm:text-4xl font-bold tracking-tight break-words">
                  {org.name}
                </h1>
              </div>
            </div>
            <p className="mt-2.5 text-sm sm:text-base text-white/85 leading-relaxed break-words">
              {org.description || org.tagline}
            </p>
            <div
              className={`mt-4 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-white/80 ${
                linkStyle === 'spotlight' ? 'justify-center' : ''
              }`}
            >
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 shrink-0 text-white/90" />
                {org.location}
              </span>
              <span className="hidden sm:inline">·</span>
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 shrink-0 text-white/90" />
                Direct M-Pesa STK checkout
              </span>
            </div>
          </div>

          <div
            className={`flex shrink-0 gap-4 ${
              linkStyle === 'spotlight'
                ? 'flex-col sm:flex-row items-center'
                : 'flex-col sm:flex-row lg:flex-col items-start sm:items-center lg:items-end'
            }`}
          >
            {showPublicTotals ? (
              <div className={linkStyle === 'spotlight' ? 'text-center' : 'text-left lg:text-right'}>
                <p className="text-xs text-white/75">Total verified</p>
                <p className="font-mono-num text-2xl sm:text-3xl font-bold text-[#2DD4BF]">
                  {formatKes(stats.totalRaisedKes ?? 0)}
                </p>
                <p className="text-xs text-white/75 font-mono-num mt-0.5">
                  {stats.totalContributors} verified payments
                </p>
              </div>
            ) : (
              <div className={linkStyle === 'spotlight' ? 'text-center' : 'text-left lg:text-right'}>
                <p className="text-xs text-white/75">Instant confirmation</p>
                <p className="font-display text-lg font-bold text-white">
                  Click &amp; pay via M-Pesa
                </p>
                {ticketTotals.cap > 0 && (
                  <p className="text-xs text-white/90 font-mono-num mt-0.5">
                    {ticketTotals.left === 0
                      ? 'All event passes sold out'
                      : `${ticketTotals.left} of ${ticketTotals.cap} tickets remaining`}
                  </p>
                )}
              </div>
            )}
            <button
              type="button"
              onClick={() => setQrCampaign(null)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white text-[#0B1026] hover:bg-slate-100 text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap shadow-sm"
            >
              <QrCode className="w-4 h-4 shrink-0" style={{ color: brandHex }} />
              Share QR Poster
            </button>
          </div>
        </div>
      </section>

      {/* Optional Public Transparency Summary (ONLY when organizer explicitly turns on public totals & expenses) */}
      {showExpenses && (
        <section className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-2xl p-5 bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-800">
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Total raised</p>
            <p className="font-mono-num text-2xl font-bold text-[#0D9488] dark:text-[#2DD4BF] mt-1">
              {formatKes(stats.totalRaisedKes ?? 0)}
            </p>
          </div>
          <div className="rounded-2xl p-5 bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-800">
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Logged expenses</p>
            <p className="font-mono-num text-2xl font-bold text-amber-600 dark:text-amber-400 mt-1">
              {formatKes(stats.totalExpensesKes || 0)}
            </p>
          </div>
          <div className="rounded-2xl p-5 bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-800">
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <Wallet className="w-3.5 h-3.5" style={{ color: brandHex }} />
              Net remaining
            </p>
            <p className="font-mono-num text-2xl font-bold text-[#0B1026] dark:text-white mt-1">
              {formatKes(stats.netBalanceKes ?? (stats.totalRaisedKes ?? 0) - (stats.totalExpensesKes || 0))}
            </p>
          </div>
        </section>
      )}

      {/* Payment Items / Event Tickets + Checkout Info */}
      <div className="mt-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className={linkStyle === 'minimal' ? 'lg:col-span-8 min-w-0 space-y-4' : 'lg:col-span-8 min-w-0 space-y-6'}>
          <h2 className="font-display text-2xl font-bold text-[#0B1026] dark:text-white break-words">
            {campaigns.some((c) => c.itemType === 'product') &&
            !campaigns.some((c) => c.itemType !== 'product')
              ? 'Shop products'
              : campaigns.some((c) => c.itemType === 'product')
              ? 'Products, tickets & payment links'
              : campaigns.some((c) => c.itemType === 'ticket')
              ? 'Available tickets & payment links'
              : 'Available payment items'}
          </h2>

          {campaigns.length === 0 ? (
            <div className="bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-800 rounded-3xl p-10 text-center">
              <p className="text-sm text-slate-500 dark:text-slate-400">No published items yet.</p>
            </div>
          ) : (
            <div className="space-y-8">
              {/* E-commerce Product Catalog Grid */}
              {campaigns.some((c) => c.itemType === 'product') && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                  {campaigns
                    .filter((c) => c.itemType === 'product')
                    .map((prod) => {
                      const prodImages = Array.from(
                        new Set(
                          (prod.imageUrls && prod.imageUrls.length > 0 ? prod.imageUrls : [prod.imageUrl])
                            .map((u) => String(u || '').trim())
                            .filter(Boolean)
                        )
                      ).slice(0, 3);
                      const imgIdx = Math.min(activeImageByCamp[prod.id] || 0, Math.max(0, prodImages.length - 1));
                      const stockLeft = getProductStockLeft(prod);
                      const outOfStock = stockLeft === 0;
                      const inBagQty = cartQtyById[prod.id] || 0;
                      const maxQty = stockLeft !== null ? Math.min(50, stockLeft) : 50;

                      return (
                        <article
                          key={prod.id}
                          className="group bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden flex flex-col"
                        >
                          <div className="relative aspect-[4/3] bg-slate-100 dark:bg-slate-900 overflow-hidden">
                            <img
                              src={prodImages[imgIdx] || prod.imageUrl}
                              alt={prod.title}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                            />
                            {prodImages.length > 1 && (
                              <div className="absolute bottom-2 left-1/2 -translate-x-1/2 flex gap-1.5">
                                {prodImages.map((_, idx) => (
                                  <button
                                    key={`${prod.id}-dot-${idx}`}
                                    type="button"
                                    aria-label={`Photo ${idx + 1} for ${prod.title}`}
                                    onClick={() =>
                                      setActiveImageByCamp((prev) => ({ ...prev, [prod.id]: idx }))
                                    }
                                    className={`w-1.5 h-1.5 rounded-full cursor-pointer ${
                                      idx === imgIdx ? 'bg-white' : 'bg-white/45'
                                    }`}
                                  />
                                ))}
                              </div>
                            )}
                          </div>
                          <div className="p-4 flex-1 flex flex-col">
                            <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400 truncate">
                              {prod.categoryLabel}
                            </p>
                            <h3 className="font-display text-sm font-semibold text-[#0B1026] dark:text-white mt-0.5 line-clamp-2">
                              {prod.title}
                            </h3>
                            <p className="font-mono-num text-sm font-bold text-[#0B1026] dark:text-slate-100 mt-1.5">
                              {formatKes(prod.unitAmountKes)}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 flex-1">
                              {outOfStock
                                ? 'Out of stock'
                                : stockLeft !== null
                                ? `${stockLeft} in stock`
                                : [prod.allowPickup !== false ? 'Pickup' : '', prod.allowDelivery !== false ? 'Delivery' : '']
                                    .filter(Boolean)
                                    .join(' · ') || 'Available'}
                            </p>

                            {inBagQty > 0 ? (
                              <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F7F8FC] dark:bg-[#0B1122] p-1">
                                <button
                                  type="button"
                                  aria-label={`Remove one ${prod.title}`}
                                  onClick={() =>
                                    setCartQtyById((prev) => {
                                      const next = { ...prev };
                                      if (inBagQty <= 1) delete next[prod.id];
                                      else next[prod.id] = inBagQty - 1;
                                      return next;
                                    })
                                  }
                                  className="w-8 h-8 rounded-lg bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-700 flex items-center justify-center cursor-pointer"
                                >
                                  <Minus className="w-3.5 h-3.5" />
                                </button>
                                <span className="font-mono-num text-xs font-bold text-[#0B1026] dark:text-white">
                                  {inBagQty} in bag
                                </span>
                                <button
                                  type="button"
                                  aria-label={`Add one more ${prod.title}`}
                                  disabled={inBagQty >= maxQty || !isOrgLive}
                                  onClick={() =>
                                    setCartQtyById((prev) => ({
                                      ...prev,
                                      [prod.id]: Math.min(maxQty, inBagQty + 1),
                                    }))
                                  }
                                  className="w-8 h-8 rounded-lg bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-700 flex items-center justify-center disabled:opacity-40 cursor-pointer"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                disabled={outOfStock || !isOrgLive}
                                onClick={() =>
                                  setCartQtyById((prev) => ({ ...prev, [prod.id]: 1 }))
                                }
                                className="mt-3 w-full py-2.5 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-45 cursor-pointer"
                                style={{ backgroundColor: brandHex, color: brandCtaText }}
                              >
                                <ShoppingBag className="w-3.5 h-3.5" />
                                {!isOrgLive
                                  ? isTrialExpired
                                    ? 'Paused'
                                    : 'Preview'
                                  : outOfStock
                                  ? 'Out of Stock'
                                  : 'Add to bag'}
                              </button>
                            )}
                          </div>
                        </article>
                      );
                    })}
                </div>
              )}

              {/* Non-product Campaigns / Tickets / Rent */}
              {campaigns.some((c) => c.itemType !== 'product') && (
            <div
              className={
                linkStyle === 'spotlight' && campaigns.filter((c) => c.itemType !== 'product').length > 1
                  ? 'grid grid-cols-1 md:grid-cols-2 gap-6'
                  : 'space-y-5'
              }
            >
              {campaigns.filter((c) => c.itemType !== 'product').map((camp) => {
                const pct =
                  camp.goalAmountKes > 0
                    ? Math.min(100, Math.round((camp.raisedAmountKes / camp.goalAmountKes) * 100))
                    : 0;
                const isTicket = camp.itemType === 'ticket';
                const isFree = isTicket && camp.unitAmountKes === 0;
                const seatsLeft = computeSeatsLeft(camp);
                const cap = camp.ticketCapacity || 0;
                const soldOut = seatsLeft === 0;
                const availPct =
                  seatsLeft !== null && cap > 0
                    ? Math.max(0, Math.min(100, Math.round((seatsLeft / cap) * 100)))
                    : 0;

                const campImages = Array.from(
                  new Set(
                    (camp.imageUrls && camp.imageUrls.length > 0 ? camp.imageUrls : [camp.imageUrl])
                      .map((u) => String(u || '').trim())
                      .filter(Boolean)
                  )
                ).slice(0, 3);
                const activeImgIdx = Math.min(activeImageByCamp[camp.id] || 0, Math.max(0, campImages.length - 1));
                const activeImgUrl = campImages[activeImgIdx] || camp.imageUrl;
                const fullDesc = camp.description?.trim();
                const isExpanded = Boolean(expandedDescByCamp[camp.id]);

                if (linkStyle === 'minimal') {
                  return (
                    <article
                      key={camp.id}
                      className="bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center gap-4 shadow-xs"
                    >
                      <img
                        src={activeImgUrl}
                        alt={camp.title}
                        referrerPolicy="no-referrer"
                        className="w-full sm:w-24 h-40 sm:h-24 rounded-xl object-cover shrink-0 bg-slate-100 dark:bg-slate-800"
                      />
                      <div className="min-w-0 flex-1 space-y-1">
                        <p className="text-xs font-bold" style={{ color: brandHex }}>
                          {camp.categoryLabel} ·{' '}
                          {isFree
                            ? 'Free RSVP Pass'
                            : camp.pricingMode === 'fixed'
                            ? formatKes(camp.unitAmountKes)
                            : 'Flexible amount'}
                        </p>
                        <h3 className="font-display text-lg font-bold text-[#0B1026] dark:text-white break-words">
                          {camp.title}
                        </h3>
                        {camp.summary && (
                          <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">{camp.summary}</p>
                        )}
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400 pt-0.5">
                          {isTicket && (camp.eventDateIso || camp.eventVenue) && (
                            <span className="inline-flex items-center gap-1">
                              <Calendar className="w-3.5 h-3.5 shrink-0" style={{ color: brandHex }} />
                              {camp.eventDateIso
                                ? new Date(camp.eventDateIso).toLocaleDateString('en-KE', {
                                    month: 'short',
                                    day: 'numeric',
                                  })
                                : ''}
                              {camp.eventDateIso && camp.eventVenue ? ' · ' : ''}
                              {camp.eventVenue || ''}
                            </span>
                          )}
                          {seatsLeft !== null && (
                            <span
                              className={`font-mono-num font-semibold ${
                                soldOut ? 'text-red-600 dark:text-red-400' : 'text-[#0B1026] dark:text-slate-200'
                              }`}
                            >
                              {soldOut ? 'Sold out' : `${seatsLeft} of ${cap} tickets remaining`}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={soldOut || !isOrgLive}
                          onClick={() => openCheckout(camp)}
                          className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl disabled:opacity-50 text-xs sm:text-sm font-semibold cursor-pointer whitespace-nowrap"
                          style={{ backgroundColor: brandHex, color: brandCtaText }}
                        >
                          {isTicket ? <Ticket className="w-4 h-4 shrink-0" /> : <Smartphone className="w-4 h-4 shrink-0" />}
                          {!isOrgLive
                            ? isTrialExpired
                              ? 'Paused'
                              : 'Preview'
                            : soldOut
                            ? 'Sold Out'
                            : isFree
                            ? 'Claim Pass'
                            : isTicket
                            ? 'Buy Ticket'
                            : 'Pay M-Pesa'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setQrCampaign(camp)}
                          aria-label={`QR code for ${camp.title}`}
                          className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-[#0B1026] dark:text-white cursor-pointer"
                        >
                          <QrCode className="w-4 h-4" />
                        </button>
                      </div>
                    </article>
                  );
                }

                const isSpotlightGrid = linkStyle === 'spotlight' && campaigns.length > 1;

                return (
                  <article
                    key={camp.id}
                    className={`bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-800 rounded-3xl overflow-hidden shadow-xs min-w-0 ${
                      isSpotlightGrid ? 'flex flex-col' : 'grid grid-cols-1 sm:grid-cols-12 items-stretch'
                    }`}
                  >
                    <div
                      className={`${
                        isSpotlightGrid ? 'w-full' : 'sm:col-span-5'
                      } min-w-0 bg-slate-100 dark:bg-slate-800 flex flex-col`}
                    >
                      <div
                        className={`relative overflow-hidden ${
                          isSpotlightGrid ? 'h-52' : 'flex-1 min-h-[13rem] sm:min-h-[15rem]'
                        }`}
                      >
                        <img
                          src={activeImgUrl}
                          alt={`${camp.title} photo ${activeImgIdx + 1}`}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                        {seatsLeft !== null && (
                          <span
                            className="absolute bottom-2.5 left-2.5 px-2.5 py-1 rounded-lg text-[11px] font-mono-num font-bold shadow-sm"
                            style={{
                              backgroundColor: hexToRgba('#070B19', 0.84),
                              color: soldOut ? '#FCA5A5' : '#FFFFFF',
                            }}
                          >
                            {soldOut ? 'Sold Out' : `${seatsLeft} of ${cap} tickets left`}
                          </span>
                        )}
                        {campImages.length > 1 && (
                          <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-lg bg-[#070B19]/75 text-white text-[10px] font-bold font-mono-num">
                            {activeImgIdx + 1} / {campImages.length}
                          </span>
                        )}
                      </div>
                      {campImages.length > 1 && (
                        <div className="grid grid-cols-3 gap-1.5 p-2 bg-slate-50 dark:bg-[#0B1122] border-t border-slate-200 dark:border-slate-800">
                          {campImages.map((imgUrl, imgIdx) => (
                            <button
                              key={`${camp.id}-thumb-${imgIdx}`}
                              type="button"
                              aria-label={`View photo ${imgIdx + 1} of ${camp.title}`}
                              onClick={() =>
                                setActiveImageByCamp((prev) => ({ ...prev, [camp.id]: imgIdx }))
                              }
                              className={`h-12 rounded-lg overflow-hidden border-2 transition-all cursor-pointer ${
                                imgIdx === activeImgIdx
                                  ? 'opacity-100'
                                  : 'border-transparent opacity-65 hover:opacity-100'
                              }`}
                              style={imgIdx === activeImgIdx ? { borderColor: brandHex } : undefined}
                            >
                              <img
                                src={imgUrl}
                                alt=""
                                className="w-full h-full object-cover"
                              />
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                    <div
                      className={`${
                        isSpotlightGrid ? 'flex-1' : 'sm:col-span-7'
                      } min-w-0 p-5 sm:p-6 flex flex-col`}
                    >
                      <p className="text-xs font-bold break-words" style={{ color: brandHex }}>
                        {camp.categoryLabel} ·{' '}
                        {isFree
                          ? 'Free RSVP Pass'
                          : camp.pricingMode === 'fixed'
                          ? formatKes(camp.unitAmountKes)
                          : 'Flexible amount'}
                        {isTicket ? ' · Single-Use QR Ticket' : ''}
                      </p>
                      <h3 className="font-display text-xl font-bold text-[#0B1026] dark:text-white mt-1 break-words">
                        {camp.title}
                      </h3>
                      <div className="mt-1.5 flex-1 space-y-1.5">
                        {camp.summary && (
                          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed break-words">
                            {camp.summary}
                          </p>
                        )}
                        {fullDesc && fullDesc !== camp.summary?.trim() && (
                          <div>
                            <p
                              className={`text-xs text-slate-500 dark:text-slate-400 leading-relaxed whitespace-pre-line break-words ${
                                isExpanded ? '' : 'line-clamp-2'
                              }`}
                            >
                              {fullDesc}
                            </p>
                            {fullDesc.length > 110 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedDescByCamp((prev) => ({
                                    ...prev,
                                    [camp.id]: !prev[camp.id],
                                  }))
                                }
                                className="mt-1 text-[11px] font-semibold hover:underline cursor-pointer"
                                style={{ color: brandHex }}
                              >
                                {isExpanded ? 'Show less' : 'Read full details'}
                              </button>
                            )}
                          </div>
                        )}
                      </div>

                      {(isTicket || (camp.unitsList && camp.unitsList.length > 0)) && (
                        <div className="mt-3 text-xs text-slate-500 dark:text-slate-400 space-y-2">
                          {isTicket && (camp.eventDateIso || camp.eventVenue) && (
                            <p className="flex items-start gap-1.5 font-medium text-[#0B1026] dark:text-slate-200">
                              <Calendar className="w-3.5 h-3.5 shrink-0 mt-0.5" style={{ color: brandHex }} />
                              <span className="break-words leading-snug">
                                {camp.eventDateIso
                                  ? new Date(camp.eventDateIso).toLocaleDateString('en-KE', {
                                      month: 'short',
                                      day: 'numeric',
                                      year: 'numeric',
                                    })
                                  : ''}
                                {camp.eventDateIso && camp.eventVenue ? ' · ' : ''}
                                {camp.eventVenue || ''}
                              </span>
                            </p>
                          )}
                          {seatsLeft !== null && cap > 0 && (
                            <div className="space-y-1">
                              <div className="flex items-center justify-between font-mono-num">
                                <span
                                  className={`font-semibold ${
                                    soldOut
                                      ? 'text-red-600 dark:text-red-400'
                                      : 'text-[#0B1026] dark:text-slate-200'
                                  }`}
                                >
                                  {soldOut ? 'Sold out' : `${seatsLeft} of ${cap} tickets remaining`}
                                </span>
                                <span className="text-slate-400 dark:text-slate-500">
                                  {camp.ticketsSold || 0} sold
                                </span>
                              </div>
                              <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                                <div
                                  className="h-full rounded-full transition-all duration-500"
                                  style={{ width: `${availPct}%`, backgroundColor: brandHex }}
                                />
                              </div>
                            </div>
                          )}
                          {camp.unitsList && camp.unitsList.length > 0 && (
                            <p className="font-mono-num break-words" style={{ color: brandHex }}>
                              {camp.unitsList.length} house/unit doors ready for instant selection
                            </p>
                          )}
                        </div>
                      )}

                      {showPublicTotals && camp.goalAmountKes > 0 && (
                        <div className="mt-4">
                          <div className="flex flex-wrap justify-between gap-x-3 gap-y-0.5 text-xs mb-1.5 font-mono-num">
                            <span className="font-semibold text-[#0B1026] dark:text-white">
                              {formatKes(camp.raisedAmountKes)} raised
                            </span>
                            <span className="text-slate-500 dark:text-slate-400">
                              {pct}% of {formatKes(camp.goalAmountKes)}
                            </span>
                          </div>
                          <div className="h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                            <div
                              className="h-full rounded-full transition-all duration-500"
                              style={{ width: `${pct}%`, backgroundColor: brandHex }}
                            />
                          </div>
                        </div>
                      )}

                      <div className="mt-5 flex items-center gap-2.5 sm:gap-3 min-w-0">
                        <button
                          type="button"
                          disabled={soldOut || !isOrgLive}
                          onClick={() => openCheckout(camp)}
                          className="flex-1 min-w-0 inline-flex items-center justify-center gap-2 px-3 sm:px-4 py-2.5 rounded-xl disabled:opacity-50 text-xs sm:text-sm font-semibold transition-opacity hover:opacity-95 cursor-pointer text-center"
                          style={{ backgroundColor: brandHex, color: brandCtaText }}
                        >
                          {isTicket ? <Ticket className="w-4 h-4 shrink-0" /> : <Smartphone className="w-4 h-4 shrink-0" />}
                          <span className="leading-tight">
                            {!isOrgLive
                              ? isTrialExpired
                                ? 'Payments Paused'
                                : 'Setup Preview Only'
                              : soldOut
                              ? 'Sold Out'
                              : isFree
                              ? 'Get Free RSVP Pass'
                              : isTicket
                              ? 'Buy QR Ticket'
                              : 'Pay via M-Pesa'}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setQrCampaign(camp)}
                          aria-label={`QR code for ${camp.title}`}
                          className="shrink-0 p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-[#0B1026] dark:text-white cursor-pointer"
                        >
                          <QrCode className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
              )}
            </div>
          )}
        </div>

        {/* Sidebar: Public feed ONLY when organizer opts in; otherwise clean 3-step checkout guide */}
        <aside className="lg:col-span-4 min-w-0 space-y-5">
          {showPublicTotals ? (
            <div className="bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 min-w-0">
              <h3 className="font-display text-lg font-bold text-[#0B1026] dark:text-white">
                Recent verified payments
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 break-words">
                Live payment log for {org.destination.accountName}.
              </p>
              <div className="mt-4 divide-y divide-slate-200 dark:divide-slate-800">
                {recentContributors.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400 py-4">Be the first to pay.</p>
                ) : (
                  recentContributors.slice(0, 8).map((c) => (
                    <div key={c.id} className="py-3 flex items-start justify-between gap-3 text-sm min-w-0">
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-[#0B1026] dark:text-white break-words leading-snug">
                          {c.payerName}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 break-words leading-snug mt-0.5">
                          {c.unitRef ? `${c.unitRef} · ` : ''}
                          {c.campaignTitle}
                        </p>
                      </div>
                      <p className="font-mono-num text-xs font-semibold shrink-0 whitespace-nowrap pt-0.5" style={{ color: brandHex }}>
                        {formatKes(c.amountKes)}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </div>
          ) : (
            <div className="bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 space-y-4 min-w-0">
              <h3 className="font-display text-lg font-bold text-[#0B1026] dark:text-white">
                How to pay in seconds
              </h3>
              <ol className="space-y-3 text-sm text-slate-600 dark:text-slate-300">
                <li className="flex items-start gap-2.5">
                  <span className="font-mono-num text-xs font-bold mt-0.5" style={{ color: brandHex }}>1.</span>
                  <span>Pick an item or event ticket and enter your M-Pesa phone number.</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="font-mono-num text-xs font-bold mt-0.5" style={{ color: brandHex }}>2.</span>
                  <span>Approve the M-Pesa PIN prompt straight to {org.name}&apos;s own Till or Paybill.</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="font-mono-num text-xs font-bold mt-0.5" style={{ color: brandHex }}>3.</span>
                  <span>Receive your verified receipt or single-use QR ticket immediately.</span>
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setQrCampaign(null)}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-[#0B1026] dark:text-white cursor-pointer"
              >
                <QrCode className="w-4 h-4" style={{ color: brandHex }} />
                Download shareable QR poster
              </button>
            </div>
          )}

          {/* Branded Powered-by Strip */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-[#0F1629]/80 px-4 py-3.5 flex items-center justify-between gap-3 text-xs">
            <span className="text-slate-500 dark:text-slate-400">
              Want a direct M-Pesa link like this?
            </span>
            <button
              type="button"
              onClick={() => onNavigate({ name: 'onboarding' })}
              className="font-semibold hover:underline cursor-pointer shrink-0"
              style={{ color: brandHex }}
            >
              Start 7-day trial →
            </button>
          </div>
        </aside>
      </div>

      {/* QR Poster Modal */}
      {qrCampaign !== undefined && (
        <QrPosterCard
          asModal
          org={org}
          campaign={qrCampaign || undefined}
          shareUrl={orgShareUrl}
          onClose={() => setQrCampaign(undefined)}
        />
      )}

      {/* M-Pesa STK & QR Ticket Checkout Modal */}
      {checkoutCampaign && (
        <div
          className="fixed inset-0 z-50 bg-[#070B19]/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 animate-ft-fade overflow-y-auto"
          onClick={() => setCheckoutCampaign(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-700 rounded-3xl max-w-md w-full min-w-0 max-h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100dvh-2rem)] flex flex-col overflow-hidden animate-ft-rise shadow-2xl my-auto"
          >
            <div
              className="shrink-0 px-5 sm:px-6 py-4 text-white flex items-start justify-between gap-3"
              style={{ background: heroGradient }}
            >
              <div className="min-w-0">
                <p className="text-xs font-semibold text-white/80">
                  {activeTx?.status === 'paid'
                    ? issuedTickets.length > 0
                      ? 'Official QR Ticket Receipt'
                      : 'Official Payment Receipt'
                    : activeTx?.status === 'failed'
                    ? 'Payment Not Completed'
                    : isTicketCampaign
                    ? 'Direct Event Ticket Checkout'
                    : 'Direct M-Pesa Checkout'}
                </p>
                <h3 className="font-display text-lg font-bold leading-tight mt-0.5 break-words">
                  {org.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setCheckoutCampaign(null)}
                className="shrink-0 p-1 rounded-lg text-white/80 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 sm:p-6 min-w-0">
              {!activeTx ? (
                <form onSubmit={handleInitiate} className="space-y-4">
                  {isTicketCampaign && (
                    <div className="rounded-2xl p-3.5 bg-[#F7F8FC] dark:bg-[#0B1122] border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-3">
                      <div>
                        <p className="text-xs font-semibold text-[#0B1026] dark:text-white">
                          Ticket Quantity
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {isFreeRsvp
                            ? 'Free single-use QR pass'
                            : `${formatKes(checkoutCampaign.unitAmountKes)} each · 1 QR per guest`}
                        </p>
                        {checkoutSeatsLeft !== null && checkoutCampaign.ticketCapacity && (
                          <p className="font-mono-num text-[11px] font-semibold mt-0.5" style={{ color: brandHex }}>
                            {checkoutSeatsLeft} of {checkoutCampaign.ticketCapacity} tickets remaining
                          </p>
                        )}
                      </div>
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                          className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F1629] font-bold text-sm cursor-pointer"
                        >
                          −
                        </button>
                        <span className="font-mono-num text-sm font-bold w-6 text-center text-[#0B1026] dark:text-white">
                          {safeQuantity}
                        </span>
                        <button
                          type="button"
                          disabled={safeQuantity >= maxTicketQty}
                          onClick={() => setQuantity((q) => Math.min(maxTicketQty, q + 1))}
                          className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F1629] disabled:opacity-45 font-bold text-sm cursor-pointer"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  )}

                  {checkoutCampaign.pricingMode === 'flexible' && !isFreeRsvp && (
                    <div>
                      <p className="text-xs font-semibold text-[#0B1026] dark:text-slate-200 mb-2">Quick amount</p>
                      <div className="flex flex-wrap gap-2">
                        {checkoutCampaign.suggestedAmountsKes.map((amt) => (
                          <button
                            key={amt}
                            type="button"
                            onClick={() => setAmountKes(amt)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-mono-num font-semibold border transition-colors cursor-pointer ${
                              amountKes === amt
                                ? ''
                                : 'bg-[#F7F8FC] dark:bg-[#0B1122] text-[#0B1026] dark:text-slate-200 border-slate-200 dark:border-slate-700'
                            }`}
                            style={
                              amountKes === amt
                                ? { backgroundColor: brandHex, borderColor: brandHex, color: brandCtaText }
                                : undefined
                            }
                          >
                            {formatKes(amt)}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {!isFreeRsvp && (
                    <div>
                      <label className="block text-xs font-semibold text-[#0B1026] dark:text-slate-200 mb-1.5">
                        {isTicketCampaign ? 'Total Amount (KES)' : 'Amount (KES)'}
                      </label>
                      <input
                        type="number"
                        min={10}
                        max={500000}
                        readOnly={checkoutCampaign.pricingMode === 'fixed'}
                        value={totalCheckoutKes}
                        onChange={(e) => setAmountKes(Number(e.target.value))}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F7F8FC] dark:bg-[#0B1122] font-mono-num text-base font-semibold text-[#0B1026] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                      />
                    </div>
                  )}

                  {/* Landlord Unit Selector when unitsList is configured */}
                  {checkoutCampaign.unitsList && checkoutCampaign.unitsList.length > 0 && (
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label className="text-xs font-semibold text-[#0B1026] dark:text-slate-200">
                          {checkoutCampaign.unitPromptLabel || 'Select House / Unit Door'}
                        </label>
                        <button
                          type="button"
                          onClick={() => setCustomUnitMode((v) => !v)}
                          className="text-[11px] font-semibold hover:underline cursor-pointer"
                          style={{ color: brandHex }}
                        >
                          {customUnitMode ? 'Pick from list' : 'Other door?'}
                        </button>
                      </div>
                      {!customUnitMode ? (
                        <div className="flex flex-wrap gap-1.5">
                          {checkoutCampaign.unitsList.map((u) => (
                            <button
                              key={u}
                              type="button"
                              onClick={() => setUnitRef(u)}
                              className={`px-2.5 py-1.5 rounded-lg text-xs font-mono-num font-semibold border transition-colors cursor-pointer ${
                                unitRef === u
                                  ? ''
                                  : 'bg-[#F7F8FC] dark:bg-[#0B1122] text-[#0B1026] dark:text-slate-200 border-slate-200 dark:border-slate-700'
                              }`}
                              style={
                                unitRef === u
                                  ? { backgroundColor: brandHex, borderColor: brandHex, color: brandCtaText }
                                  : undefined
                              }
                            >
                              {u}
                            </button>
                          ))}
                        </div>
                      ) : (
                        <input
                          type="text"
                          value={unitRef}
                          onChange={(e) => setUnitRef(e.target.value)}
                          placeholder="Enter house or shop number"
                          className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F7F8FC] dark:bg-[#0B1122] text-sm text-[#0B1026] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                        />
                      )}
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-semibold text-[#0B1026] dark:text-slate-200 mb-1.5">
                      {isFreeRsvp ? 'Phone Number (for WhatsApp pass)' : 'M-Pesa Phone Number'}
                    </label>
                    <input
                      type="tel"
                      required
                      value={payerPhone}
                      onChange={(e) => setPayerPhone(e.target.value)}
                      placeholder="0712 345 678"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F7F8FC] dark:bg-[#0B1122] font-mono-num text-sm text-[#0B1026] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                    />
                  </div>

                  <div className={checkoutCampaign.unitsList?.length ? '' : 'grid sm:grid-cols-2 gap-3'}>
                    <div>
                      <label className="block text-xs font-semibold text-[#0B1026] dark:text-slate-200 mb-1.5">
                        {isTicketCampaign ? 'Attendee Full Name' : 'Your Name'}
                      </label>
                      <input
                        type="text"
                        required={isTicketCampaign}
                        value={payerName}
                        onChange={(e) => setPayerName(e.target.value)}
                        placeholder={isTicketCampaign ? 'Printed on gate ticket' : 'Optional'}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F7F8FC] dark:bg-[#0B1122] text-sm text-[#0B1026] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                      />
                    </div>
                    {!(checkoutCampaign.unitsList && checkoutCampaign.unitsList.length > 0) && (
                      <div>
                        <label className="block text-xs font-semibold text-[#0B1026] dark:text-slate-200 mb-1.5">
                          {checkoutCampaign.unitPromptLabel || 'Reference Note'}
                        </label>
                        <input
                          type="text"
                          value={unitRef}
                          onChange={(e) => setUnitRef(e.target.value)}
                          placeholder={isTicketCampaign ? 'e.g. Regular · VIP' : 'e.g. Unit B-204'}
                          className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F7F8FC] dark:bg-[#0B1122] text-sm text-[#0B1026] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                        />
                      </div>
                    )}
                  </div>

                  {stkError && (
                    <p className="text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 rounded-xl p-2.5">
                      {stkError}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={stkBusy}
                    className="w-full py-3 rounded-xl disabled:opacity-60 text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-opacity hover:opacity-95"
                    style={{ backgroundColor: brandHex, color: brandCtaText }}
                  >
                    {isTicketCampaign ? <Ticket className="w-4 h-4" /> : <Smartphone className="w-4 h-4" />}
                    {stkBusy
                      ? 'Processing...'
                      : isFreeRsvp
                      ? `Claim ${safeQuantity} Free QR Pass${safeQuantity > 1 ? 'es' : ''}`
                      : `Pay ${formatKes(totalCheckoutKes)} via M-Pesa`}
                  </button>
                  <p className="text-center text-xs text-slate-500 dark:text-slate-400">
                    {isFreeRsvp
                      ? 'Free RSVP · Zero charges · Instant QR entry pass'
                      : `${org.destination.type === 'paybill' ? 'Paybill' : 'Till'} ${org.destination.shortCode}`}
                  </p>
                </form>
              ) : activeTx.status === 'pending' ? (
                <div className="text-center py-4 space-y-4">
                  <div className="relative w-16 h-16 mx-auto">
                    <div className="w-16 h-16 rounded-full bg-[#0D9488]/15 flex items-center justify-center">
                      <Smartphone className="w-7 h-7 text-[#0D9488] dark:text-[#2DD4BF]" />
                    </div>
                    <span className="absolute inset-0 rounded-full border-2 border-[#0D9488]/40 animate-ft-ring" />
                  </div>
                  <div>
                    <h4 className="font-display text-xl font-bold text-[#0B1026] dark:text-white">
                      Check your phone
                    </h4>
                    <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">{stkMessage}</p>
                    <p className="font-mono-num text-xs text-[#0B1026] dark:text-slate-200 mt-2">
                      Ref: {activeTx.reference}
                    </p>
                  </div>
                  {activeTx.mode === 'sandbox' && (
                    <button
                      type="button"
                      disabled={stkBusy}
                      onClick={handleConfirmSandbox}
                      className="w-full py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold cursor-pointer"
                    >
                      {stkBusy ? 'Verifying Receipt...' : 'Simulate M-Pesa PIN Confirmation'}
                    </button>
                  )}
                </div>
              ) : activeTx.status === 'failed' ? (
                <div className="text-center py-5 space-y-4">
                  <div className="w-14 h-14 mx-auto rounded-full bg-red-500/12 text-red-600 dark:text-red-400 flex items-center justify-center">
                    <X className="w-7 h-7" />
                  </div>
                  <div>
                    <h4 className="font-display text-xl font-bold text-[#0B1026] dark:text-white">
                      Payment Not Completed
                    </h4>
                    <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
                      {activeTx.failureReason ||
                        'The M-Pesa prompt was cancelled or timed out before PIN confirmation.'}
                    </p>
                    <p className="font-mono-num text-xs text-slate-500 dark:text-slate-400 mt-2">
                      Ref: {activeTx.reference}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTx(null);
                      setStkError(null);
                    }}
                    className="w-full py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold cursor-pointer"
                  >
                    Try Payment Again
                  </button>
                </div>
              ) : (
                <BrandedReceiptCard
                  org={org}
                  campaign={checkoutCampaign}
                  tx={activeTx}
                  tickets={issuedTickets}
                  shareUrl={orgShareUrl}
                  waDetail={waDetail}
                  onDone={() => setCheckoutCampaign(null)}
                />
              )}
            </div>
          </div>
        </div>
      )}

      {/* Floating Bag Action Button */}
      {(() => {
        const cartEntries = Object.entries(cartQtyById)
          .map(([cid, qty]) => {
            const camp = campaigns.find((c) => c.id === cid && c.itemType === 'product');
            return camp && qty > 0 ? { campaign: camp, quantity: qty } : null;
          })
          .filter((x): x is { campaign: Campaign; quantity: number } => Boolean(x));
        const bagCount = cartEntries.reduce((s, e) => s + e.quantity, 0);
        const bagTotal = cartEntries.reduce((s, e) => s + e.campaign.unitAmountKes * e.quantity, 0);

        return (
          <>
            {bagCount > 0 && !cartOpen && (
              <button
                type="button"
                onClick={() => setCartOpen(true)}
                className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2.5 px-5 py-3 rounded-2xl shadow-xl font-semibold text-sm cursor-pointer"
                style={{ backgroundColor: brandHex, color: brandCtaText }}
              >
                <ShoppingBag className="w-4 h-4" />
                <span>View Bag ({bagCount})</span>
                <span className="font-mono-num opacity-90">{formatKes(bagTotal)}</span>
              </button>
            )}
            {cartOpen && (
              <StoreCartDrawer
                org={org}
                entries={cartEntries}
                shareUrl={orgShareUrl}
                onUpdateQty={(cid, nextQty) =>
                  setCartQtyById((prev) => {
                    const next = { ...prev };
                    if (nextQty <= 0) delete next[cid];
                    else next[cid] = nextQty;
                    return next;
                  })
                }
                onClearCart={() => setCartQtyById({})}
                onOrderPaid={loadOrg}
                onClose={() => setCartOpen(false)}
              />
            )}
          </>
        );
      })()}
    </main>
  );
}
