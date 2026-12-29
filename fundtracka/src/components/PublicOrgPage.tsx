import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  MapPin,
  QrCode,
  ShieldCheck,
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
import { formatKes, isValidKenyanPhone } from '../utils/fees';
import { useRevealSnap } from '../utils/useRevealSnap';
import { BrandedReceiptCard } from './BrandedReceiptCard';
import { QrPosterCard } from './QrCodePoster';
import type { AppRoute } from './TopBar';

interface PublicOrgPageProps {
  slug: string;
  onNavigate: (route: AppRoute) => void;
}

export function PublicOrgPage({ slug, onNavigate }: PublicOrgPageProps) {
  const [data, setData] = useState<PublicOrgPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const mainRef = useRef<HTMLElement | null>(null);
  useRevealSnap(mainRef, [data?.organization.slug, data?.campaigns.length]);

  const [qrCampaign, setQrCampaign] = useState<Campaign | null | undefined>(undefined);
  const [checkoutCampaign, setCheckoutCampaign] = useState<Campaign | null>(null);
  const [activeImageByCamp, setActiveImageByCamp] = useState<Record<string, number>>({});
  const [expandedDescByCamp, setExpandedDescByCamp] = useState<Record<string, boolean>>({});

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
        document.title = `${payload.organization.name} — Pay via M-Pesa | FundTracka`;
        const metaDesc = document.querySelector('meta[name="description"]');
        if (metaDesc) {
          metaDesc.setAttribute(
            'content',
            `${payload.organization.tagline}. Pay easily via M-Pesa on FundTracka.`
          );
        }
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load organization.'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadOrg();
    return () => {
      document.title = 'FundTracka — Direct M-Pesa Collections & Live Fund Tracking';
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
  const totalCheckoutKes = isFreeRsvp
    ? 0
    : isTicketCampaign && checkoutCampaign?.pricingMode === 'fixed'
    ? Math.round((checkoutCampaign.unitAmountKes || 0) * quantity)
    : amountKes;

  const handleInitiate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!checkoutCampaign || !data) return;
    setStkError(null);
    if (!isValidKenyanPhone(payerPhone)) {
      setStkError('Enter a valid Kenyan M-Pesa number (e.g. 0712 345 678).');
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
        quantity: isTicketCampaign ? quantity : 1,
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
  const showExpenses = Boolean(org.showPublicExpenses && stats.totalExpensesKes !== undefined);
  const isOrgLive = org.isLive !== false && Boolean(org.destination.shortCode.trim());

  return (
    <main ref={mainRef} className="max-w-6xl mx-auto px-5 sm:px-8 py-8 lg:py-12">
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
            <strong>Setup Preview Mode:</strong> This page is still being configured. Live M-Pesa payments are disabled until the owner finishes Setup and activates a FundTracka plan.
          </span>
          <button
            type="button"
            onClick={() => onNavigate({ name: 'dashboard' })}
            className="shrink-0 px-3.5 py-1.5 rounded-xl bg-amber-900 dark:bg-amber-300 text-white dark:text-[#0B1026] text-xs font-semibold cursor-pointer w-fit"
          >
            Go to Setup
          </button>
        </div>
      )}

      {/* Org Header Banner */}
      <section className="animate-ft-rise bg-gradient-to-br from-[#0B1026] via-[#132049] to-[#0D3B46] text-white rounded-3xl p-5 sm:p-8 flex flex-col lg:flex-row lg:items-end justify-between gap-6 shadow-xl overflow-hidden">
        <div className="max-w-2xl min-w-0">
          <div className="flex items-start gap-3.5 sm:gap-4">
            {org.logoUrl && (
              <img
                src={org.logoUrl}
                alt={`${org.name} logo`}
                className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-white object-contain p-1.5 shrink-0 shadow-md"
              />
            )}
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#2DD4BF] mb-1.5 break-words">
                {org.destination.shortCode.trim()
                  ? `${org.destination.type.toUpperCase()} ${org.destination.shortCode}${org.destination.accountNumber ? ` · Acc: ${org.destination.accountNumber}` : ''}`
                  : 'Setup Preview · Payout destination pending'}
              </p>
              <h1 className="font-display text-2xl sm:text-4xl font-bold tracking-tight break-words">
                {org.name}
              </h1>
            </div>
          </div>
          <p className="mt-2.5 text-sm sm:text-base text-white/80 leading-relaxed break-words">
            {org.description}
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-white/75">
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-[#2DD4BF] shrink-0" />
              {org.location}
            </span>
            <span className="hidden sm:inline">·</span>
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-[#2DD4BF] shrink-0" />
              Verified page
            </span>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row lg:flex-col items-start sm:items-center lg:items-end gap-4 shrink-0">
          <div className="text-left lg:text-right">
            <p className="text-xs text-white/70">Total verified</p>
            <p className="font-mono-num text-2xl sm:text-3xl font-bold text-[#2DD4BF]">
              {formatKes(stats.totalRaisedKes)}
            </p>
            <p className="text-xs text-white/70 font-mono-num mt-0.5">
              {stats.totalContributors} verified payments
            </p>
          </div>
          <button
            type="button"
            onClick={() => setQrCampaign(null)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white text-[#0B1026] hover:bg-slate-100 text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap shadow-sm"
          >
            <QrCode className="w-4 h-4 text-[#2563EB] shrink-0" />
            Share QR Poster
          </button>
        </div>
      </section>

      {/* Optional Public Transparency Summary (when leader enables it) */}
      {showExpenses && (
        <section className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div data-reveal="card" data-reveal-delay="1" className="ft-snap-card rounded-2xl p-5 bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-800">
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Total Raised</p>
            <p className="font-mono-num text-2xl font-bold text-[#0D9488] dark:text-[#2DD4BF] mt-1">
              {formatKes(stats.totalRaisedKes)}
            </p>
          </div>
          <div data-reveal="card" data-reveal-delay="2" className="ft-snap-card rounded-2xl p-5 bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-800">
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Logged Expenses</p>
            <p className="font-mono-num text-2xl font-bold text-amber-600 dark:text-amber-400 mt-1">
              {formatKes(stats.totalExpensesKes || 0)}
            </p>
          </div>
          <div data-reveal="card" data-reveal-delay="3" className="ft-snap-card rounded-2xl p-5 bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-800">
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <Wallet className="w-3.5 h-3.5 text-[#2563EB]" />
              Net Remaining
            </p>
            <p className="font-mono-num text-2xl font-bold text-[#0B1026] dark:text-white mt-1">
              {formatKes(stats.netBalanceKes ?? stats.totalRaisedKes - (stats.totalExpensesKes || 0))}
            </p>
          </div>
        </section>
      )}

      {/* Campaign Cards & Transparency Feed */}
      <div className="mt-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-8 min-w-0 space-y-6">
          <h2 className="font-display text-2xl font-bold text-[#0B1026] dark:text-white break-words">
            Active projects &amp; payment items
          </h2>

          {campaigns.length === 0 ? (
            <div className="bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-800 rounded-3xl p-10 text-center">
              <p className="text-sm text-slate-500 dark:text-slate-400">No published items yet.</p>
            </div>
          ) : (
            campaigns.map((camp, idx) => {
              const pct =
                camp.goalAmountKes > 0
                  ? Math.min(100, Math.round((camp.raisedAmountKes / camp.goalAmountKes) * 100))
                  : 0;
              const isTicket = camp.itemType === 'ticket';
              const isFree = isTicket && camp.unitAmountKes === 0;
              const seatsLeft =
                isTicket && camp.ticketCapacity
                  ? Math.max(0, camp.ticketCapacity - (camp.ticketsSold || 0))
                  : null;
              const soldOut = seatsLeft === 0;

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

              return (
                <article
                  key={camp.id}
                  data-reveal="card"
                  data-reveal-delay={((idx % 3) + 1) as 1 | 2 | 3}
                  className="ft-snap-card bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-800 rounded-3xl overflow-hidden grid grid-cols-1 sm:grid-cols-12 items-stretch shadow-xs hover:border-[#2563EB]/40 min-w-0"
                >
                  <div className="sm:col-span-5 min-w-0 bg-slate-100 dark:bg-slate-800 flex flex-col">
                    <div className="relative flex-1 min-h-[13rem] sm:min-h-[15rem] overflow-hidden">
                      <img
                        src={activeImgUrl}
                        alt={`${camp.title} photo ${activeImgIdx + 1}`}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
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
                                ? 'border-[#2563EB] opacity-100'
                                : 'border-transparent opacity-65 hover:opacity-100'
                            }`}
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
                  <div className="sm:col-span-7 min-w-0 p-5 sm:p-6 flex flex-col">
                    <p className="text-xs font-bold text-[#2563EB] dark:text-[#60A5FA] break-words">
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
                              className="mt-1 text-[11px] font-semibold text-[#2563EB] dark:text-[#60A5FA] hover:underline cursor-pointer"
                            >
                              {isExpanded ? 'Show less' : 'Read full details'}
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    {(isTicket || (camp.unitsList && camp.unitsList.length > 0)) && (
                      <div className="mt-3 text-xs text-slate-500 dark:text-slate-400 space-y-1">
                        {isTicket && (camp.eventDateIso || camp.eventVenue) && (
                          <p className="flex items-start gap-1.5 font-medium text-[#0B1026] dark:text-slate-200">
                            <Calendar className="w-3.5 h-3.5 text-[#0D9488] dark:text-[#2DD4BF] shrink-0 mt-0.5" />
                            <span className="break-words leading-snug">
                              {camp.eventDateIso ? new Date(camp.eventDateIso).toLocaleDateString('en-KE', { month: 'short', day: 'numeric', year: 'numeric' }) : ''}
                              {camp.eventDateIso && camp.eventVenue ? ' · ' : ''}
                              {camp.eventVenue || ''}
                            </span>
                          </p>
                        )}
                        {seatsLeft !== null && (
                          <p className="font-mono-num">
                            {camp.ticketsSold || 0} sold · {soldOut ? 'Sold out' : `${seatsLeft} passes remaining`}
                          </p>
                        )}
                        {camp.unitsList && camp.unitsList.length > 0 && (
                          <p className="font-mono-num text-[#2563EB] dark:text-[#60A5FA] break-words">
                            {camp.unitsList.length} house/unit doors pre-loaded for instant selection
                          </p>
                        )}
                      </div>
                    )}

                    {camp.goalAmountKes > 0 && (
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
                            className="h-full rounded-full bg-gradient-to-r from-[#2563EB] to-[#0D9488] transition-all duration-500"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    )}

                    <div className="mt-5 flex items-center gap-2.5 sm:gap-3 min-w-0">
                      <button
                        type="button"
                        disabled={soldOut || !isOrgLive}
                        onClick={() => openCheckout(camp)}
                        className="flex-1 min-w-0 inline-flex items-center justify-center gap-2 px-3 sm:px-4 py-2.5 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] disabled:opacity-50 text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer text-center"
                      >
                        {isTicket ? <Ticket className="w-4 h-4 shrink-0" /> : <Smartphone className="w-4 h-4 shrink-0" />}
                        <span className="leading-tight">
                          {!isOrgLive
                            ? 'Setup Preview Only'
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
            })
          )}
        </div>

        {/* Public Accountability Feed */}
        <aside data-reveal="right" data-reveal-delay="1" className="lg:col-span-4 min-w-0 space-y-5">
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
                    <p className="font-mono-num text-xs font-semibold text-[#0D9488] dark:text-[#2DD4BF] shrink-0 whitespace-nowrap pt-0.5">
                      {formatKes(c.amountKes)}
                    </p>
                  </div>
                ))
              )}
            </div>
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
            <div className="shrink-0 px-5 sm:px-6 py-4 bg-gradient-to-r from-[#2563EB] to-[#0D9488] text-white flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-blue-100">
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
                          {quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => setQuantity((q) => Math.min(10, q + 1))}
                          className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F1629] font-bold text-sm cursor-pointer"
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
                                ? 'bg-[#2563EB] text-white border-[#2563EB]'
                                : 'bg-[#F7F8FC] dark:bg-[#0B1122] text-[#0B1026] dark:text-slate-200 border-slate-200 dark:border-slate-700'
                            }`}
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
                          className="text-[11px] font-semibold text-[#2563EB] dark:text-[#60A5FA] hover:underline cursor-pointer"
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
                                  ? 'bg-[#2563EB] text-white border-[#2563EB]'
                                  : 'bg-[#F7F8FC] dark:bg-[#0B1122] text-[#0B1026] dark:text-slate-200 border-slate-200 dark:border-slate-700'
                              }`}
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
                    className="w-full py-3 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {isTicketCampaign ? <Ticket className="w-4 h-4" /> : <Smartphone className="w-4 h-4" />}
                    {stkBusy
                      ? 'Processing...'
                      : isFreeRsvp
                      ? `Claim ${quantity} Free QR Pass${quantity > 1 ? 'es' : ''}`
                      : `Pay ${formatKes(totalCheckoutKes)} via M-Pesa`}
                  </button>
                  <p className="text-center text-xs text-slate-500 dark:text-slate-400">
                    {isFreeRsvp
                      ? 'Free RSVP · Zero charges · Instant QR entry pass'
                      : `${org.destination.type.toUpperCase()} ${org.destination.shortCode}`}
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
    </main>
  );
}
