import { useState } from 'react';
import QRCode from 'qrcode';
import {
  Calendar,
  CheckCircle2,
  Download,
  ExternalLink,
  MapPin,
  MessageCircle,
  Package,
  Printer,
  ShieldCheck,
  Ticket,
  Truck,
} from 'lucide-react';
import type { Campaign, EventTicket, Organization, PublicOrganization, Transaction } from '../types/fundtracka';
import { darkenHex, getContrastTextColor, hexToRgba, normalizeBrandHex } from '../utils/brandTheme';
import { formatKes } from '../utils/fees';
import { QrCodeGraphic } from './QrCodePoster';

interface BrandedReceiptCardProps {
  org: Organization | PublicOrganization;
  campaign: Campaign;
  tx: Transaction;
  tickets: EventTicket[];
  shareUrl: string;
  waDetail?: string | null;
  onDone: () => void;
}

function loadCanvasImage(src: string, crossOrigin = false): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    if (crossOrigin) img.crossOrigin = 'anonymous';
    const timer = window.setTimeout(() => resolve(null), 3500);
    img.onload = () => {
      window.clearTimeout(timer);
      resolve(img);
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      resolve(null);
    };
    img.src = src;
  });
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines) break;
    }
  }
  if (current && lines.length < maxLines) lines.push(current);
  return lines;
}

async function renderBrandedReceiptPng(params: {
  org: Organization | PublicOrganization;
  campaign: Campaign;
  tx: Transaction;
  ticket?: EventTicket;
  ticketIndex?: number;
  ticketTotal?: number;
  shareUrl: string;
}): Promise<string> {
  const { org, campaign, tx, ticket, ticketIndex, ticketTotal, shareUrl } = params;
  const width = 880;
  const height = 1160;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // Base white surface
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);

  const brandHex = normalizeBrandHex(org.brandColor);
  const brandDeep = darkenHex(brandHex, 0.58);
  const brandMid = darkenHex(brandHex, 0.3);

  // Header cover banner with campaign image + dark scrim
  const headerH = 290;
  const sameOrigin = campaign.imageUrl.startsWith('/') || campaign.imageUrl.startsWith('data:');
  const coverImg = await loadCanvasImage(campaign.imageUrl, !sameOrigin);
  if (coverImg && coverImg.width > 0 && coverImg.height > 0) {
    const scale = Math.max(width / coverImg.width, headerH / coverImg.height);
    const drawW = coverImg.width * scale;
    const drawH = coverImg.height * scale;
    ctx.drawImage(coverImg, (width - drawW) / 2, (headerH - drawH) / 2, drawW, drawH);
  } else {
    const fallbackGrad = ctx.createLinearGradient(0, 0, width, headerH);
    fallbackGrad.addColorStop(0, brandDeep);
    fallbackGrad.addColorStop(0.55, brandMid);
    fallbackGrad.addColorStop(1, brandHex);
    ctx.fillStyle = fallbackGrad;
    ctx.fillRect(0, 0, width, headerH);
  }

  const scrim = ctx.createLinearGradient(0, 0, 0, headerH);
  scrim.addColorStop(0, 'rgba(7, 11, 25, 0.56)');
  scrim.addColorStop(1, 'rgba(7, 11, 25, 0.90)');
  ctx.fillStyle = scrim;
  ctx.fillRect(0, 0, width, headerH);

  // Branded top bar with optional organization logo
  let brandTextX = 48;
  if (org.logoUrl) {
    const logoSameOrigin = org.logoUrl.startsWith('/') || org.logoUrl.startsWith('data:');
    const logoImg = await loadCanvasImage(org.logoUrl, !logoSameOrigin);
    if (logoImg && logoImg.width > 0 && logoImg.height > 0) {
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.roundRect(48, 30, 62, 62, 14);
      ctx.fill();
      const logoScale = Math.min(50 / logoImg.width, 50 / logoImg.height);
      const lW = logoImg.width * logoScale;
      const lH = logoImg.height * logoScale;
      ctx.drawImage(logoImg, 48 + (62 - lW) / 2, 30 + (62 - lH) / 2, lW, lH);
      brandTextX = 126;
    }
  }

  ctx.fillStyle = '#93C5FD';
  ctx.font = '700 20px system-ui, -apple-system, sans-serif';
  ctx.fillText(`${org.name.toUpperCase()}  ·  ${campaign.categoryLabel.toUpperCase()}`, brandTextX, 68);

  const badgeLabel = ticket
    ? 'OFFICIAL QR PASS'
    : tx.grossAmountKes === 0
    ? 'FREE RSVP PASS'
    : 'VERIFIED RECEIPT';
  ctx.fillStyle = '#2DD4BF';
  ctx.font = '700 18px system-ui, -apple-system, sans-serif';
  const badgeW = ctx.measureText(badgeLabel).width;
  ctx.fillText(badgeLabel, width - 48 - badgeW, 68);

  // Campaign / Event Title
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 38px system-ui, -apple-system, sans-serif';
  const titleLines = wrapLines(ctx, campaign.title, width - 96, 2);
  titleLines.forEach((line, i) => {
    ctx.fillText(line, 48, 165 + i * 46);
  });

  // Location / Venue subtitle
  ctx.fillStyle = 'rgba(255,255,255,0.82)';
  ctx.font = '500 20px system-ui, -apple-system, sans-serif';
  const subParts = [org.location];
  if (campaign.eventVenue) subParts.push(campaign.eventVenue);
  if (campaign.eventDateIso) {
    subParts.push(
      new Date(campaign.eventDateIso).toLocaleDateString('en-KE', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      })
    );
  }
  ctx.fillText(subParts.filter(Boolean).join('  ·  '), 48, 255);

  // Amount & Receipt Ref Row
  ctx.fillStyle = '#0D9488';
  ctx.font = '800 44px system-ui, -apple-system, sans-serif';
  const amountText = tx.grossAmountKes === 0 ? 'Free RSVP' : formatKes(tx.grossAmountKes);
  ctx.fillText(amountText, 48, 368);

  const receiptCode = tx.mpesaReceipt || tx.reference;
  ctx.fillStyle = '#0B1026';
  ctx.font = '700 22px monospace';
  const refLabel = `Ref: ${receiptCode}`;
  ctx.fillText(refLabel, width - 48 - ctx.measureText(refLabel).width, 355);

  ctx.fillStyle = '#64748B';
  ctx.font = '500 18px system-ui, -apple-system, sans-serif';
  const dateText = new Date(tx.verifiedAtMs || tx.createdAtMs).toLocaleString('en-KE', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
  ctx.fillText(dateText, width - 48 - ctx.measureText(dateText).width, 385);

  // Dashed divider
  ctx.save();
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 2;
  ctx.setLineDash([8, 8]);
  ctx.beginPath();
  ctx.moveTo(48, 418);
  ctx.lineTo(width - 48, 418);
  ctx.stroke();
  ctx.restore();

  // Receipt Details Block
  const drawField = (label: string, value: string, x: number, y: number, maxW: number) => {
    ctx.fillStyle = '#64748B';
    ctx.font = '700 16px system-ui, -apple-system, sans-serif';
    ctx.fillText(label.toUpperCase(), x, y);
    ctx.fillStyle = '#0B1026';
    ctx.font = '600 22px system-ui, -apple-system, sans-serif';
    const lines = wrapLines(ctx, value, maxW, 2);
    lines.forEach((l, idx) => ctx.fillText(l, x, y + 30 + idx * 28));
  };

  drawField(
    ticket ? 'Pass Holder' : 'Paid By',
    `${ticket?.holderName || tx.payerName || 'Verified Payer'} · ${tx.payerPhone}`,
    48,
    466,
    370
  );
  drawField(
    'Paid To',
    `${org.name} (${org.destination.type.toUpperCase()} ${org.destination.shortCode})`,
    450,
    466,
    380
  );

  if (tx.unitRef) {
    drawField(campaign.unitPromptLabel || 'Door / Unit / Note', tx.unitRef, 48, 566, 370);
  } else {
    drawField('Item / Campaign', `${campaign.title} (${campaign.categoryLabel})`, 48, 566, 370);
  }

  if (tx.isProductOrder) {
    const modeLabel = tx.fulfillmentMode === 'delivery' ? 'Delivery' : 'Store Pickup';
    const destText =
      tx.fulfillmentMode === 'delivery'
        ? tx.deliveryAddress || 'Address provided'
        : org.storePickupAddress || org.location || 'See store details';
    drawField(modeLabel, destText, 450, 566, 380);
  } else if (campaign.eventVenue || campaign.eventDateIso) {
    const venueParts = [
      campaign.eventDateIso
        ? new Date(campaign.eventDateIso).toLocaleDateString('en-KE', {
            weekday: 'short',
            month: 'short',
            day: 'numeric',
          })
        : '',
      campaign.eventVenue || '',
    ].filter(Boolean);
    drawField('Event Gate Info', venueParts.join(' · '), 450, 566, 380);
  } else {
    drawField('Verification Mode', 'Instant M-Pesa Direct Receipt', 450, 566, 380);
  }

  // QR Container Card
  ctx.fillStyle = '#F7F8FC';
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(48, 665, width - 96, 380, 24);
  ctx.fill();
  ctx.stroke();

  const qrValue = ticket
    ? ticket.code
    : `${shareUrl}${shareUrl.includes('?') ? '&' : '?'}receipt=${encodeURIComponent(receiptCode)}`;
  const qrDataUrl = await QRCode.toDataURL(qrValue, {
    width: 300,
    margin: 1,
    color: { dark: '#0B1026', light: '#FFFFFF' },
    errorCorrectionLevel: 'M',
  });
  const qrImg = await loadCanvasImage(qrDataUrl);
  if (qrImg) {
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.roundRect(82, 710, 290, 290, 18);
    ctx.fill();
    ctx.drawImage(qrImg, 97, 725, 260, 260);
  }

  // QR right-side text
  const textX = 412;
  const textMaxW = width - 48 - 30 - textX;
  ctx.fillStyle = brandHex;
  ctx.font = '800 20px system-ui, -apple-system, sans-serif';
  if (ticket) {
    ctx.fillText(
      `PASS ${(ticketIndex ?? 0) + 1} OF ${ticketTotal ?? 1}  ·  ${ticket.shortCode}`,
      textX,
      748
    );
    ctx.fillStyle = '#0B1026';
    ctx.font = '800 30px system-ui, -apple-system, sans-serif';
    ctx.fillText('Single-Use Gate Pass', textX, 792);
    ctx.fillStyle = '#475569';
    ctx.font = '500 21px system-ui, -apple-system, sans-serif';
    const noteLines = wrapLines(
      ctx,
      'Present this branded QR pass at the gate. Once scanned it locks immediately and duplicates cannot enter.',
      textMaxW,
      4
    );
    noteLines.forEach((l, idx) => ctx.fillText(l, textX, 840 + idx * 30));
    ctx.fillStyle = '#0D9488';
    ctx.font = '700 20px system-ui, -apple-system, sans-serif';
    ctx.fillText(`Tier: ${ticket.tierLabel}`, textX, 982);
  } else {
    ctx.fillText(`OFFICIAL RECEIPT  ·  ${receiptCode}`, textX, 748);
    ctx.fillStyle = '#0B1026';
    ctx.font = '800 30px system-ui, -apple-system, sans-serif';
    ctx.fillText(org.name, textX, 792);
    ctx.fillStyle = '#475569';
    ctx.font = '500 21px system-ui, -apple-system, sans-serif';
    const noteLines = wrapLines(
      ctx,
      `Scan to view ${org.name}'s payment page or verify this receipt.`,
      textMaxW,
      4
    );
    noteLines.forEach((l, idx) => ctx.fillText(l, textX, 840 + idx * 30));
    ctx.fillStyle = '#0D9488';
    ctx.font = '700 20px system-ui, -apple-system, sans-serif';
    ctx.fillText('Verified M-Pesa Receipt', textX, 982);
  }

  // Footer
  ctx.fillStyle = '#64748B';
  ctx.font = '600 18px system-ui, -apple-system, sans-serif';
  ctx.fillText('Powered by FundTracka · Verified M-Pesa Receipt', 48, 1106);

  return canvas.toDataURL('image/png');
}

export function BrandedReceiptCard({
  org,
  campaign,
  tx,
  tickets,
  shareUrl,
  waDetail,
  onDone,
}: BrandedReceiptCardProps) {
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);
  const brandHex = normalizeBrandHex(org.brandColor);
  const brandCtaText = getContrastTextColor(brandHex);

  const receiptCode = tx.mpesaReceipt || tx.reference;
  const formattedTime = new Date(tx.verifiedAtMs || tx.createdAtMs).toLocaleString('en-KE', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
  const receiptVerifyQr = `${shareUrl}${shareUrl.includes('?') ? '&' : '?'}receipt=${encodeURIComponent(
    receiptCode
  )}`;

  const handleDownloadPng = async (ticket?: EventTicket, idx?: number) => {
    const key = ticket ? ticket.id : 'receipt';
    setDownloadingKey(key);
    try {
      const dataUrl = await renderBrandedReceiptPng({
        org,
        campaign,
        tx,
        ticket,
        ticketIndex: idx,
        ticketTotal: tickets.length,
        shareUrl,
      });
      if (!dataUrl) return;
      const link = document.createElement('a');
      link.href = dataUrl;
      link.download = ticket
        ? `ticket-${org.slug}-${ticket.shortCode}.png`
        : `receipt-${org.slug}-${receiptCode}.png`;
      link.click();
    } finally {
      setDownloadingKey(null);
    }
  };

  return (
    <div className="space-y-4 print-surface">
      {/* Branded Receipt Card */}
      <div className="rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1122] shadow-sm text-left">
        {/* Top Picture & Org Branding Header */}
        <div className="relative min-h-[8rem] w-full overflow-hidden bg-[#0B1026] flex flex-col justify-between p-4 gap-4">
          <img
            src={campaign.imageUrl}
            alt={campaign.title}
            className="absolute inset-0 h-full w-full object-cover opacity-75"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#070B19]/95 via-[#070B19]/60 to-[#070B19]/30" />
          <div className="relative flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold">
            <span className="inline-flex items-center gap-2 text-blue-200 break-words min-w-0">
              {org.logoUrl && (
                <img
                  src={org.logoUrl}
                  alt={`${org.name} logo`}
                  className="w-8 h-8 rounded-lg bg-white object-contain p-0.5 shrink-0 shadow-sm"
                />
              )}
              <span className="truncate">
                {org.name} · {campaign.categoryLabel}
              </span>
            </span>
            <span className="inline-flex items-center gap-1 text-[#2DD4BF] shrink-0">
              <CheckCircle2 className="w-3.5 h-3.5 animate-ft-check" />
              {tickets.length > 0 ? 'QR Pass Issued' : 'Verified Paid'}
            </span>
          </div>
          <div className="relative">
            <h4 className="font-display text-lg font-bold text-white leading-tight break-words">
              {campaign.title}
            </h4>
            <p className="text-[11px] text-white/80 flex items-start gap-1.5 mt-1 leading-snug">
              <MapPin className="w-3 h-3 text-[#2DD4BF] shrink-0 mt-0.5" />
              <span className="break-words">
                {campaign.eventVenue || org.location}
                {campaign.eventDateIso
                  ? ` · ${new Date(campaign.eventDateIso).toLocaleDateString('en-KE', {
                      month: 'short',
                      day: 'numeric',
                      year: 'numeric',
                    })}`
                  : ''}
              </span>
            </p>
          </div>
        </div>

        {/* Amount & M-Pesa Code Strip */}
        <div className="p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-dashed border-slate-200 dark:border-slate-700">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {tx.grossAmountKes === 0 ? 'Pass Status' : 'Amount Paid'}
              </p>
              <p className="font-mono-num text-xl font-bold text-[#0D9488] dark:text-[#2DD4BF]">
                {tx.grossAmountKes === 0 ? 'Free RSVP' : formatKes(tx.grossAmountKes)}
              </p>
            </div>
            <div className="text-right">
              <p className="font-mono-num text-xs font-bold text-[#0B1026] dark:text-white">
                Ref: {receiptCode}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">{formattedTime}</p>
            </div>
          </div>

          {/* Branded Detail Metadata */}
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400">
                {tickets.length > 0 ? 'Attendee' : 'Paid By'}
              </p>
              <p className="font-semibold text-[#0B1026] dark:text-white truncate">
                {tx.payerName || 'Verified Payer'}
              </p>
              <p className="font-mono-num text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {tx.payerPhone}
              </p>
            </div>
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400">
                Paid To
              </p>
              <p className="font-semibold text-[#0B1026] dark:text-white truncate">{org.name}</p>
              <p className="font-mono-num text-[11px] text-[#0D9488] dark:text-[#2DD4BF] truncate">
                {org.destination.type.toUpperCase()} {org.destination.shortCode}
              </p>
            </div>
            {tx.unitRef && (
              <div className="col-span-2 px-3 py-2 rounded-xl bg-[#F7F8FC] dark:bg-[#0F1629] border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  {campaign.unitPromptLabel || 'Door / Unit / Ref'}
                </span>
                <span className="font-mono-num text-xs font-bold text-[#0B1026] dark:text-white truncate">
                  {tx.unitRef}
                </span>
              </div>
            )}
          </div>

          {/* Product Order Items & Pickup/Delivery Summary */}
          {tx.isProductOrder && (
            <div className="rounded-2xl p-3.5 bg-[#F7F8FC] dark:bg-[#0F1629] border border-slate-200 dark:border-slate-700 space-y-2.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-bold text-[#0B1026] dark:text-white">
                  {tx.fulfillmentMode === 'delivery' ? (
                    <Truck className="w-3.5 h-3.5 text-[#0D9488] dark:text-[#2DD4BF]" />
                  ) : (
                    <Package className="w-3.5 h-3.5 text-[#0D9488] dark:text-[#2DD4BF]" />
                  )}
                  {tx.fulfillmentMode === 'delivery' ? 'Delivery Order' : 'Store Pickup Order'}
                </span>
                <span className="font-mono-num text-[11px] font-semibold text-slate-500 dark:text-slate-400 capitalize">
                  {(tx.fulfillmentStatus || 'pending').replaceAll('_', ' ')}
                </span>
              </div>

              {tx.orderItems && tx.orderItems.length > 0 && (
                <ul className="divide-y divide-slate-200 dark:divide-slate-800 border-t border-b border-slate-200 dark:border-slate-800">
                  {tx.orderItems.map((line) => (
                    <li key={line.campaignId} className="py-1.5 flex items-center justify-between gap-2">
                      <span className="text-[#0B1026] dark:text-slate-200 truncate">
                        <span className="font-mono-num font-bold">{line.quantity}×</span> {line.title}
                      </span>
                      <span className="font-mono-num font-semibold text-[#0B1026] dark:text-white shrink-0">
                        {formatKes(line.lineTotalKes)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}

              <div className="space-y-1 text-[11px]">
                {typeof tx.subtotalKes === 'number' && (
                  <div className="flex justify-between text-slate-500 dark:text-slate-400">
                    <span>Subtotal</span>
                    <span className="font-mono-num">{formatKes(tx.subtotalKes)}</span>
                  </div>
                )}
                {tx.fulfillmentMode === 'delivery' && (
                  <div className="flex justify-between text-slate-500 dark:text-slate-400">
                    <span>Delivery fee</span>
                    <span className="font-mono-num">
                      {(tx.deliveryFeeKes || 0) === 0 ? 'Free' : formatKes(tx.deliveryFeeKes || 0)}
                    </span>
                  </div>
                )}
              </div>

              {tx.fulfillmentMode === 'delivery' && (
                <div className="pt-1 border-t border-slate-200 dark:border-slate-800 space-y-1">
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 flex items-start gap-1.5">
                    <MapPin className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#0D9488] dark:text-[#2DD4BF]" />
                    <span className="break-words">{tx.deliveryAddress || 'Address provided'}</span>
                  </p>
                  {tx.deliveryNotes && (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 pl-5">
                      Note: {tx.deliveryNotes}
                    </p>
                  )}
                  {typeof tx.deliveryLat === 'number' &&
                    typeof tx.deliveryLng === 'number' &&
                    Number.isFinite(tx.deliveryLat) &&
                    Number.isFinite(tx.deliveryLng) && (
                      <a
                        href={`https://www.google.com/maps/search/?api=1&query=${tx.deliveryLat.toFixed(6)},${tx.deliveryLng.toFixed(6)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="no-print pl-5 inline-flex items-center gap-1 text-[11px] font-semibold text-[#2563EB] dark:text-blue-400 hover:underline"
                      >
                        Open pinned location in Google Maps
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                </div>
              )}

              {tx.fulfillmentMode !== 'delivery' && org.storePickupAddress && (
                <p className="pt-1 border-t border-slate-200 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-300">
                  Pickup at: <span className="font-semibold text-[#0B1026] dark:text-white">{org.storePickupAddress}</span>
                  {org.storePickupHours ? ` (${org.storePickupHours})` : ''}
                </p>
              )}
            </div>
          )}

          {/* QR Passes OR Branded Receipt Verification QR */}
          {tickets.length > 0 ? (
            <div className="space-y-3 pt-1">
              {tickets.map((t, idx) => (
                <div
                  key={t.id}
                  className="rounded-2xl p-3.5 bg-[#F7F8FC] dark:bg-[#0F1629] border-2 border-dashed space-y-2.5"
                  style={{ borderColor: hexToRgba(brandHex, 0.5) }}
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-mono-num font-bold inline-flex items-center gap-1" style={{ color: brandHex }}>
                      <Ticket className="w-3.5 h-3.5" />
                      PASS {idx + 1} OF {tickets.length} · {t.shortCode}
                    </span>
                    <span className="text-[11px] font-bold text-[#0D9488] dark:text-[#2DD4BF]">
                      SINGLE-USE QR
                    </span>
                  </div>
                  <div className="flex justify-center">
                    <QrCodeGraphic value={t.code} size={146} />
                  </div>
                  <div className="text-center text-xs space-y-0.5">
                    <p className="font-bold text-[#0B1026] dark:text-white">{t.holderName}</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center justify-center gap-1">
                      {t.eventDateIso && (
                        <>
                          <Calendar className="w-3 h-3" />
                          <span>
                            {new Date(t.eventDateIso).toLocaleDateString('en-KE', {
                              month: 'short',
                              day: 'numeric',
                            })}
                          </span>
                        </>
                      )}
                      {t.eventVenue && <span>· {t.eventVenue}</span>}
                    </p>
                    <p className="text-[11px] text-amber-700 dark:text-amber-300 font-semibold pt-1">
                      Valid for 1 scan at check-in. Screenshots cannot re-enter once scanned.
                    </p>
                  </div>
                  {tickets.length > 1 && (
                    <button
                      type="button"
                      disabled={downloadingKey === t.id}
                      onClick={() => void handleDownloadPng(t, idx)}
                      className="no-print w-full py-2 rounded-xl bg-white dark:bg-[#0B1122] hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-[#0B1026] dark:text-white inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5 text-[#2563EB]" />
                      {downloadingKey === t.id ? 'Rendering PNG...' : `Download Pass ${idx + 1} (${t.shortCode})`}
                    </button>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-2xl p-3.5 bg-[#F7F8FC] dark:bg-[#0F1629] border border-slate-200 dark:border-slate-700 flex items-center gap-3.5">
              <div className="shrink-0">
                <QrCodeGraphic value={receiptVerifyQr} size={84} />
              </div>
              <div className="min-w-0 space-y-1 text-xs">
                <p className="font-bold text-[#0B1026] dark:text-white flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#0D9488] dark:text-[#2DD4BF] shrink-0" />
                  Official {org.name} Receipt
                </p>
                <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                  Branded receipt for <span className="font-semibold">{campaign.title}</span>. Verified directly on{' '}
                  <span className="font-mono-num">{org.destination.shortCode}</span>.
                </p>
              </div>
            </div>
          )}

          {(waDetail || ('whatsappEnabled' in org && org.whatsappEnabled)) && (
            <p className="text-xs text-[#0D9488] dark:text-[#2DD4BF] flex items-center gap-1.5 px-1">
              <MessageCircle className="w-3.5 h-3.5 shrink-0" />
              <span>{waDetail || 'WhatsApp confirmation receipt queued.'}</span>
            </p>
          )}
        </div>
      </div>

      {/* Action Buttons */}
      <div className="no-print grid grid-cols-2 gap-2.5">
        <button
          type="button"
          disabled={downloadingKey !== null}
          onClick={() => void handleDownloadPng(tickets[0], 0)}
          className="py-2.5 px-3 rounded-xl bg-white dark:bg-[#0F1629] hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[#0B1026] dark:text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Download className="w-4 h-4 text-[#2563EB]" />
          {downloadingKey ? 'Generating...' : tickets.length > 0 ? 'Save Ticket PNG' : 'Save Receipt PNG'}
        </button>
        <button
          type="button"
          onClick={() => window.print()}
          className="py-2.5 px-3 rounded-xl bg-white dark:bg-[#0F1629] hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[#0B1026] dark:text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Printer className="w-4 h-4" />
          Print
        </button>
      </div>

      <button
        type="button"
        onClick={onDone}
        className="no-print w-full py-2.5 rounded-xl text-sm font-semibold cursor-pointer transition-opacity hover:opacity-95"
        style={{ backgroundColor: brandHex, color: brandCtaText }}
      >
        Done
      </button>
    </div>
  );
}
