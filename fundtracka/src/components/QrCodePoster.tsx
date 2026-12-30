import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, Download, Printer, ShieldCheck, X } from 'lucide-react';
import type { Campaign, Organization, PublicOrganization } from '../types/fundtracka';
import {
  buildBrandHeroGradient,
  getContrastTextColor,
  normalizeBrandHex,
} from '../utils/brandTheme';

interface QrPosterProps {
  org: Organization | PublicOrganization;
  campaign?: Campaign;
  shareUrl: string;
  onClose?: () => void;
  asModal?: boolean;
}

export function QrCodeGraphic({ value, size = 200 }: { value: string; size?: number }) {
  const [dataUrl, setDataUrl] = useState<string>('');

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(value, {
      width: size * 2,
      margin: 1,
      color: {
        dark: '#0B1026',
        light: '#FFFFFF',
      },
      errorCorrectionLevel: 'M',
    })
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [value, size]);

  if (!dataUrl) {
    return (
      <div
        style={{ width: size, height: size, maxWidth: '100%' }}
        className="aspect-square rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 animate-pulse mx-auto"
      />
    );
  }

  return (
    <img
      src={dataUrl}
      alt={`QR code for ${value}`}
      width={size}
      height={size}
      className="block max-w-full h-auto rounded-xl mx-auto bg-white p-2 border border-slate-200"
    />
  );
}

export function QrPosterCard({ org, campaign, shareUrl, onClose, asModal = false }: QrPosterProps) {
  const [copied, setCopied] = useState(false);
  const [downloadUrl, setDownloadUrl] = useState('');

  useEffect(() => {
    QRCode.toDataURL(shareUrl, {
      width: 900,
      margin: 2,
      color: { dark: '#0B1026', light: '#FFFFFF' },
      errorCorrectionLevel: 'H',
    })
      .then(setDownloadUrl)
      .catch(() => undefined);
  }, [shareUrl]);

  const handleCopy = () => {
    navigator.clipboard?.writeText(shareUrl).catch(() => undefined);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const handleDownload = () => {
    if (!downloadUrl) return;
    const link = document.createElement('a');
    link.href = downloadUrl;
    link.download = `fundtracka-${org.slug}${campaign ? `-${campaign.slug}` : ''}-qr.png`;
    link.click();
  };

  const brandHex = normalizeBrandHex(org.brandColor);
  const brandCtaText = getContrastTextColor(brandHex);
  const headerGradient = buildBrandHeroGradient(brandHex);

  const content = (
    <div className="bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-700 rounded-3xl overflow-hidden max-w-md w-full min-w-0 max-h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100dvh-2rem)] flex flex-col print-surface shadow-2xl">
      <div
        className="shrink-0 text-white px-4 sm:px-6 py-4 flex items-start justify-between gap-3"
        style={{ background: headerGradient }}
      >
        <div className="flex items-center gap-3 min-w-0">
          {org.logoUrl && (
            <img
              src={org.logoUrl}
              alt={`${org.name} logo`}
              className="w-11 h-11 rounded-xl bg-white object-contain p-1 shrink-0 shadow-sm"
            />
          )}
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wider text-white/80 mb-0.5">
              FundTracka Direct Pay Poster
            </p>
            <h3 className="font-display text-lg sm:text-xl font-bold leading-tight text-white break-words">
              {org.name}
            </h3>
            {campaign && (
              <p className="text-xs sm:text-sm text-white/85 mt-0.5 break-words">{campaign.title}</p>
            )}
          </div>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close QR poster"
            className="no-print shrink-0 p-1.5 rounded-lg text-white/80 hover:text-white hover:bg-white/15 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-4 sm:p-6 text-center bg-[#F7F8FC] dark:bg-[#0B1122] min-w-0">
        <div className="bg-white rounded-2xl p-3.5 sm:p-5 border border-slate-200 inline-block max-w-full shadow-sm">
          <div className="w-[164px] sm:w-[188px] max-w-full mx-auto">
            <QrCodeGraphic value={shareUrl} size={188} />
          </div>
          <p className="mt-2.5 text-xs font-semibold text-[#0B1026]">
            Scan with phone camera to pay via M-Pesa
          </p>
        </div>

        <div className="mt-4 flex items-center justify-center gap-1.5 text-xs text-[#0D9488] dark:text-[#2DD4BF] font-semibold">
          <ShieldCheck className="w-4 h-4 shrink-0" />
          <span className="break-words">
            {org.destination.shortCode.trim()
              ? `${org.destination.type.toUpperCase()} ${org.destination.shortCode}${org.destination.accountNumber ? ` · Acc: ${org.destination.accountNumber}` : ''}`
              : 'Setup preview · Add Till or Paybill in Setup'}
          </span>
        </div>

        <div className="mt-3 px-3 py-2 bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-700 rounded-xl flex items-center justify-between gap-2 text-left min-w-0 w-full">
          <span className="font-mono-num text-xs text-slate-600 dark:text-slate-300 truncate min-w-0 flex-1">
            {shareUrl}
          </span>
          <button
            type="button"
            onClick={handleCopy}
            className="no-print shrink-0 inline-flex items-center gap-1 text-xs font-bold text-[#2563EB] dark:text-[#60A5FA] hover:underline cursor-pointer whitespace-nowrap"
          >
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>

        <div className="no-print mt-4 grid grid-cols-1 min-[360px]:grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition-opacity hover:opacity-95 cursor-pointer whitespace-nowrap"
            style={{ backgroundColor: brandHex, color: brandCtaText }}
          >
            <Download className="w-4 h-4 shrink-0" />
            Download QR
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-white dark:bg-[#0F1629] hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[#0B1026] dark:text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
          >
            <Printer className="w-4 h-4 shrink-0" />
            Print Poster
          </button>
        </div>
      </div>
    </div>
  );

  if (!asModal) return content;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#070B19]/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto animate-ft-fade"
      onClick={onClose}
    >
      <div onClick={(e) => e.stopPropagation()} className="w-full max-w-md my-auto min-w-0 animate-ft-rise">
        {content}
      </div>
    </div>
  );
}
