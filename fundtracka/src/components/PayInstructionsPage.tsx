import { useMemo, useState } from 'react';
import { Check, Copy, QrCode, Smartphone } from 'lucide-react';
import type { PlatformSettings } from '../types/fundtracka';
import { resolveSiteContent } from '../utils/siteContent';
import { SiteFooter } from './SiteFooter';
import type { AppRoute } from './TopBar';

interface PayInstructionsPageProps {
  search?: string;
  settings?: PlatformSettings | null;
  onNavigate: (route: AppRoute) => void;
}

export function PayInstructionsPage({ search, settings, onNavigate }: PayInstructionsPageProps) {
  const site = resolveSiteContent(settings?.siteContent);
  const [copiedField, setCopiedField] = useState<'code' | 'acc' | null>(null);

  const info = useMemo(() => {
    const rawSearch = search ?? (typeof window !== 'undefined' ? window.location.search : '');
    const params = new URLSearchParams(rawSearch.startsWith('?') ? rawSearch : `?${rawSearch}`);
    const name = (params.get('name') || 'Business').trim().slice(0, 80) || 'Business';
    const type: 'till' | 'paybill' =
      (params.get('type') || '').toLowerCase() === 'paybill' ? 'paybill' : 'till';
    const code = (params.get('code') || '').replace(/[^\d]/g, '').slice(0, 12);
    const acc = type === 'paybill' ? (params.get('acc') || '').trim().slice(0, 40) : '';
    return { name, type, code, acc };
  }, [search]);

  const copyValue = (val: string, field: 'code' | 'acc') => {
    if (!val) return;
    navigator.clipboard?.writeText(val).catch(() => undefined);
    setCopiedField(field);
    window.setTimeout(() => setCopiedField(null), 1800);
  };

  const steps =
    info.type === 'paybill'
      ? [
          'Open the M-Pesa app or dial *334# on your phone.',
          'Select Lipa na M-Pesa, then choose Pay Bill.',
          `Enter Business Number: ${info.code || 'shown on the poster'}.`,
          `Enter Account Number: ${info.acc || 'your invoice or reference number'}.`,
          'Enter the amount and your M-Pesa PIN.',
          `Confirm the recipient name matches ${info.name} before approving.`,
        ]
      : [
          'Open the M-Pesa app or dial *334# on your phone.',
          'Select Lipa na M-Pesa, then choose Buy Goods and Services.',
          `Enter Till Number: ${info.code || 'shown on the poster'}.`,
          'Enter the amount and your M-Pesa PIN.',
          `Confirm the recipient name matches ${info.name} before approving.`,
        ];

  return (
    <div className="flex flex-col min-h-[calc(100vh-5rem)]">
      <main className="flex-1 max-w-lg w-full mx-auto px-4 sm:px-6 py-8 sm:py-14">
        <p className="text-xs font-bold uppercase tracking-wider text-[#2563EB] dark:text-[#60A5FA]">
          {info.type === 'paybill' ? 'Lipa na M-Pesa · Pay Bill' : 'Lipa na M-Pesa · Buy Goods'}
        </p>
        <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-[#0B1026] dark:text-white break-words">
          Pay {info.name}
        </h1>

        <div className="mt-5 rounded-3xl bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-4 shadow-xs">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {info.type === 'paybill' ? 'Paybill Business Number' : 'Till Number'}
              </p>
              <p className="mt-0.5 font-mono-num text-3xl font-bold text-[#0B1026] dark:text-white break-all">
                {info.code || 'Not provided'}
              </p>
            </div>
            {info.code && (
              <button
                type="button"
                onClick={() => copyValue(info.code, 'code')}
                className="shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold cursor-pointer"
              >
                {copiedField === 'code' ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    Copy
                  </>
                )}
              </button>
            )}
          </div>

          {info.type === 'paybill' && info.acc && (
            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Account Number
                </p>
                <p className="mt-0.5 font-mono-num text-xl font-bold text-[#0D9488] dark:text-[#2DD4BF] break-all">
                  {info.acc}
                </p>
              </div>
              <button
                type="button"
                onClick={() => copyValue(info.acc, 'acc')}
                className="shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold cursor-pointer"
              >
                {copiedField === 'acc' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#0D9488]" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    Copy
                  </>
                )}
              </button>
            </div>
          )}
        </div>

        <section className="mt-5 rounded-3xl bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-800 p-5 sm:p-6">
          <div className="flex items-center gap-2 mb-3">
            <Smartphone className="w-4 h-4 text-[#0D9488] dark:text-[#2DD4BF]" />
            <h2 className="font-display text-base font-bold text-[#0B1026] dark:text-white">
              How to Pay Step by Step
            </h2>
          </div>
          <ol className="space-y-2.5 text-sm text-slate-700 dark:text-slate-200 list-decimal list-inside leading-relaxed">
            {steps.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ol>
        </section>

        <div className="mt-5 text-center space-y-3">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Independent payment guide — not an official Safaricom service.
          </p>
          <p className="text-xs font-bold text-[#2563EB] dark:text-[#60A5FA]">
            Powered by FundTracka
          </p>
          <button
            type="button"
            onClick={() => onNavigate({ name: 'qrTool' })}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F1629] hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold cursor-pointer"
          >
            <QrCode className="w-3.5 h-3.5 text-[#0D9488]" />
            Create your own M-Pesa QR poster
          </button>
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
