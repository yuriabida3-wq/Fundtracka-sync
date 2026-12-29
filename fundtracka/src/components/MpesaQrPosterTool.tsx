import { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, Download, ExternalLink, Printer, QrCode } from 'lucide-react';
import type { PlatformSettings } from '../types/fundtracka';
import { resolveSiteContent } from '../utils/siteContent';
import { SiteFooter } from './SiteFooter';
import type { AppRoute } from './TopBar';

interface MpesaQrPosterToolProps {
  settings?: PlatformSettings | null;
  onNavigate: (route: AppRoute) => void;
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 2
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [''];
  const lines: string[] = [];
  let current = words[0];
  for (let i = 1; i < words.length; i++) {
    const next = `${current} ${words[i]}`;
    if (ctx.measureText(next).width <= maxWidth) {
      current = next;
    } else {
      lines.push(current);
      current = words[i];
      if (lines.length === maxLines - 1) break;
    }
  }
  lines.push(current);
  return lines.slice(0, maxLines);
}

export function MpesaQrPosterTool({ settings, onNavigate }: MpesaQrPosterToolProps) {
  const site = resolveSiteContent(settings?.siteContent);
  const [businessName, setBusinessName] = useState('');
  const [payType, setPayType] = useState<'till' | 'paybill'>('till');
  const [numberCode, setNumberCode] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [copied, setCopied] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const cleanName = businessName.trim().slice(0, 80) || 'Your Business Name';
  const cleanCode = numberCode.replace(/[^\d]/g, '').slice(0, 12);
  const cleanAcc = payType === 'paybill' ? accountNumber.trim().slice(0, 40) : '';
  const hasRequired = businessName.trim().length > 0 && cleanCode.length >= 4;

  const payPath = useMemo(() => {
    const params = new URLSearchParams();
    params.set('name', cleanName);
    params.set('type', payType);
    params.set('code', cleanCode || '5482910');
    if (cleanAcc) params.set('acc', cleanAcc);
    return `/pay?${params.toString()}`;
  }, [cleanName, payType, cleanCode, cleanAcc]);

  const payUrl = useMemo(() => {
    const origin =
      typeof window !== 'undefined' && window.location.origin
        ? window.location.origin
        : 'https://fundtracka.store';
    return `${origin}${payPath}`;
  }, [payPath]);

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(payUrl, {
      width: 560,
      margin: 2,
      color: { dark: '#0B1026', light: '#FFFFFF' },
      errorCorrectionLevel: 'M',
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [payUrl]);

  const handleCopy = () => {
    navigator.clipboard?.writeText(payUrl).catch(() => undefined);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const handleDownloadPoster = async () => {
    setDownloading(true);
    try {
      const qrHighRes = await QRCode.toDataURL(payUrl, {
        width: 720,
        margin: 2,
        color: { dark: '#0B1026', light: '#FFFFFF' },
        errorCorrectionLevel: 'H',
      });
      const qrImg = await new Promise<HTMLImageElement>((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error('QR load failed'));
        img.src = qrHighRes;
      });

      const canvas = document.createElement('canvas');
      canvas.width = 1080;
      canvas.height = 1440;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // White poster background
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Top brand header gradient
      const headerGrad = ctx.createLinearGradient(0, 0, 1080, 0);
      headerGrad.addColorStop(0, '#2563EB');
      headerGrad.addColorStop(1, '#0D9488');
      ctx.fillStyle = headerGrad;
      ctx.fillRect(0, 0, 1080, 290);

      // Subheading badge
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.font = 'bold 30px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(
        payType === 'paybill' ? 'LIPA NA M-PESA · PAY BILL' : 'LIPA NA M-PESA · BUY GOODS TILL',
        540,
        88
      );

      // Business name
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 62px sans-serif';
      const nameLines = wrapCanvasText(ctx, cleanName, 960, 2);
      const startY = nameLines.length === 1 ? 190 : 162;
      nameLines.forEach((line, idx) => {
        ctx.fillText(line, 540, startY + idx * 70);
      });

      // QR card border
      ctx.fillStyle = '#F8FAFC';
      ctx.strokeStyle = '#CBD5E1';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.roundRect(220, 345, 640, 640, 36);
      ctx.fill();
      ctx.stroke();

      // QR code image
      ctx.drawImage(qrImg, 255, 380, 570, 570);

      // Scan prompt
      ctx.fillStyle = '#0B1026';
      ctx.font = 'bold 32px sans-serif';
      ctx.fillText('Scan with your phone camera for payment steps', 540, 1045);

      // Number display box
      ctx.fillStyle = '#F1F5F9';
      ctx.beginPath();
      ctx.roundRect(120, 1090, 840, cleanAcc ? 185 : 145, 28);
      ctx.fill();

      ctx.fillStyle = '#475569';
      ctx.font = 'bold 26px sans-serif';
      ctx.fillText(payType === 'paybill' ? 'PAYBILL BUSINESS NUMBER' : 'TILL NUMBER', 540, 1140);

      ctx.fillStyle = '#0B1026';
      ctx.font = 'bold 64px monospace';
      ctx.fillText(cleanCode || '5482910', 540, 1212);

      if (cleanAcc) {
        ctx.fillStyle = '#0D9488';
        ctx.font = 'bold 30px monospace';
        ctx.fillText(`ACCOUNT: ${cleanAcc}`, 540, 1258);
      }

      // Disclaimer + Powered by FundTracka
      ctx.fillStyle = '#64748B';
      ctx.font = '24px sans-serif';
      ctx.fillText('Independent printable payment poster — not an official Safaricom QR.', 540, 1348);

      ctx.fillStyle = '#2563EB';
      ctx.font = 'bold 30px sans-serif';
      ctx.fillText('Powered by FundTracka · fundtracka.store', 540, 1396);

      const pngUrl = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      const slugName = cleanName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 32);
      a.href = pngUrl;
      a.download = `mpesa-qr-poster-${slugName || 'business'}.png`;
      a.click();
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="flex flex-col min-h-[calc(100vh-5rem)]">
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-8 py-8 sm:py-14">
        <div className="no-print max-w-2xl mb-8">
          <p className="text-xs font-bold uppercase tracking-wider text-[#2563EB] dark:text-[#60A5FA]">
            Free Printable Tool
          </p>
          <h1 className="mt-1.5 font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#0B1026] dark:text-white">
            M-Pesa QR Poster Generator
          </h1>
          <p className="mt-2.5 text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
            Enter your business name and Till or Paybill number, then download a printable counter
            poster. When a customer scans the QR code, it opens a mobile page showing how to pay.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Form Column */}
          <div className="no-print lg:col-span-6 bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-7 space-y-5 shadow-xs min-w-0">
            <div>
              <label
                htmlFor="qr-biz-name"
                className="block text-xs font-semibold text-[#0B1026] dark:text-slate-200 mb-1.5"
              >
                Business or Organization Name
              </label>
              <input
                id="qr-biz-name"
                type="text"
                maxLength={80}
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                placeholder="e.g. Karibu Mini Mart"
                className="w-full min-w-0 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F7F8FC] dark:bg-[#0B1122] text-sm text-[#0B1026] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
              />
            </div>

            <div>
              <p className="text-xs font-semibold text-[#0B1026] dark:text-slate-200 mb-1.5">
                Payment Type
              </p>
              <div className="grid grid-cols-2 gap-2.5">
                {(['till', 'paybill'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setPayType(t)}
                    className={`py-2.5 rounded-xl border text-sm font-semibold cursor-pointer transition-colors ${
                      payType === t
                        ? 'border-[#2563EB] bg-[#2563EB]/10 dark:bg-[#3B82F6]/20 text-[#2563EB] dark:text-[#60A5FA]'
                        : 'border-slate-200 dark:border-slate-700 bg-[#F7F8FC] dark:bg-[#0B1122] text-[#0B1026] dark:text-slate-200'
                    }`}
                  >
                    {t === 'till' ? 'Buy Goods Till' : 'Paybill'}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label
                htmlFor="qr-code-num"
                className="block text-xs font-semibold text-[#0B1026] dark:text-slate-200 mb-1.5"
              >
                {payType === 'paybill' ? 'Paybill Business Number' : 'Till Number'}
              </label>
              <input
                id="qr-code-num"
                type="text"
                inputMode="numeric"
                maxLength={12}
                value={numberCode}
                onChange={(e) => setNumberCode(e.target.value.replace(/[^\d]/g, '').slice(0, 12))}
                placeholder={payType === 'paybill' ? 'e.g. 400200' : 'e.g. 5482910'}
                className="w-full min-w-0 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F7F8FC] dark:bg-[#0B1122] text-sm font-mono-num text-[#0B1026] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
              />
            </div>

            {payType === 'paybill' && (
              <div>
                <label
                  htmlFor="qr-acc-num"
                  className="block text-xs font-semibold text-[#0B1026] dark:text-slate-200 mb-1.5"
                >
                  Account Number (optional)
                </label>
                <input
                  id="qr-acc-num"
                  type="text"
                  maxLength={40}
                  value={accountNumber}
                  onChange={(e) => setAccountNumber(e.target.value)}
                  placeholder="e.g. RENT or leave blank"
                  className="w-full min-w-0 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F7F8FC] dark:bg-[#0B1122] text-sm font-mono-num text-[#0B1026] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                />
              </div>
            )}

            <div className="pt-2 space-y-2.5">
              <button
                type="button"
                disabled={!hasRequired || downloading}
                onClick={handleDownloadPoster}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-50 text-white text-sm font-semibold cursor-pointer shadow-sm"
              >
                <Download className="w-4 h-4" />
                {downloading ? 'Preparing PNG Poster...' : 'Download Printable Poster (PNG)'}
              </button>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1122] hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-semibold cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  Print Poster
                </button>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1122] hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-semibold cursor-pointer"
                >
                  {copied ? (
                    <>
                      <Check className="w-4 h-4 text-[#0D9488]" />
                      Copied Link
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4" />
                      Copy Pay Link
                    </>
                  )}
                </button>
              </div>

              <a
                href={payPath}
                onClick={(e) => {
                  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                  e.preventDefault();
                  onNavigate({ name: 'pay', search: payPath.slice('/pay'.length) });
                }}
                className="w-full inline-flex items-center justify-center gap-1.5 py-2 text-xs font-semibold text-[#2563EB] dark:text-[#60A5FA] hover:underline"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Preview the payment instructions page
              </a>
            </div>

            {!hasRequired && (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Enter your business name and at least a 4-digit Till or Paybill number to enable
                downloading.
              </p>
            )}

            <p className="text-xs text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800/60 rounded-xl p-3 leading-relaxed">
              This tool creates an independent printable guide and is{' '}
              <strong>not an official Safaricom M-Pesa QR code</strong>. Scanning the QR opens a
              page with your number and payment steps.
            </p>
          </div>

          {/* Live Poster Preview Column */}
          <div className="lg:col-span-6 flex justify-center min-w-0">
            <div className="print-surface w-full max-w-md bg-white border border-slate-200 rounded-3xl overflow-hidden shadow-lg text-center">
              <div className="bg-gradient-to-r from-[#2563EB] to-[#0D9488] text-white px-5 py-6">
                <p className="text-[11px] font-bold uppercase tracking-widest text-blue-100">
                  {payType === 'paybill'
                    ? 'Lipa na M-Pesa · Pay Bill'
                    : 'Lipa na M-Pesa · Buy Goods Till'}
                </p>
                <h2 className="mt-1.5 font-display text-2xl font-bold leading-tight break-words">
                  {cleanName}
                </h2>
              </div>

              <div className="p-5 sm:p-7 space-y-4">
                <div className="inline-block bg-slate-50 border border-slate-200 rounded-2xl p-4 max-w-full">
                  {qrDataUrl ? (
                    <img
                      src={qrDataUrl}
                      alt={`QR code opening M-Pesa payment steps for ${cleanName}`}
                      width={210}
                      height={210}
                      className="block w-[180px] sm:w-[210px] max-w-full h-auto mx-auto rounded-lg"
                    />
                  ) : (
                    <div className="w-[180px] h-[180px] rounded-lg bg-slate-200 animate-pulse flex items-center justify-center">
                      <QrCode className="w-8 h-8 text-slate-400" />
                    </div>
                  )}
                  <p className="mt-2.5 text-xs font-semibold text-[#0B1026]">
                    Scan with phone camera for payment steps
                  </p>
                </div>

                <div className="rounded-2xl bg-slate-100 px-4 py-4">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    {payType === 'paybill' ? 'Paybill Business Number' : 'Till Number'}
                  </p>
                  <p className="mt-1 font-mono-num text-3xl font-bold text-[#0B1026] break-all">
                    {cleanCode || '5482910'}
                  </p>
                  {payType === 'paybill' && cleanAcc && (
                    <p className="mt-1.5 font-mono-num text-sm font-bold text-[#0D9488] break-all">
                      Account: {cleanAcc}
                    </p>
                  )}
                </div>

                <div className="pt-1 space-y-1">
                  <p className="text-[11px] text-slate-500">
                    Independent payment guide — not an official Safaricom QR.
                  </p>
                  <p className="text-xs font-bold text-[#2563EB]">
                    Powered by FundTracka
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>
      <SiteFooter
        supportEmail={site.supportEmail}
        description={site.footerDescription}
        onNavigate={onNavigate}
      />
    </div>
  );
}
