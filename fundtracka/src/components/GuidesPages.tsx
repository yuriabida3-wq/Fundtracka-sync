import type { MouseEvent } from 'react';
import { ArrowRight, BookOpen, CheckCircle2, QrCode } from 'lucide-react';
import type { PlatformSettings } from '../types/fundtracka';
import { getGuideBySlug, GUIDES } from '../utils/guides';
import { resolveSiteContent } from '../utils/siteContent';
import { SiteFooter } from './SiteFooter';
import type { AppRoute } from './TopBar';

interface GuidesIndexPageProps {
  settings?: PlatformSettings | null;
  onNavigate: (route: AppRoute) => void;
}

interface GuideArticlePageProps {
  slug: string;
  settings?: PlatformSettings | null;
  onNavigate: (route: AppRoute) => void;
}

export function GuidesIndexPage({ settings, onNavigate }: GuidesIndexPageProps) {
  const site = resolveSiteContent(settings?.siteContent);
  const handleLink = (route: AppRoute) => (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    onNavigate(route);
  };

  return (
    <div className="flex flex-col min-h-[calc(100vh-5rem)]">
      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-8 py-8 sm:py-14">
        <nav aria-label="Breadcrumb" className="text-xs text-slate-500 dark:text-slate-400 mb-4">
          <a href="/" onClick={handleLink({ name: 'home' })} className="hover:text-[#2563EB]">
            Home
          </a>{' '}
          / <span className="text-[#0B1026] dark:text-white font-semibold">Guides</span>
        </nav>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
          <div className="md:col-span-7">
            <p className="text-xs font-semibold text-[#2563EB] dark:text-[#60A5FA]">
              Step-by-step guides
            </p>
            <h1 className="mt-1.5 font-display text-3xl sm:text-5xl font-bold tracking-tight text-[#0B1026] dark:text-white">
              FundTracka Guides
            </h1>
            <p className="mt-3 text-base text-slate-600 dark:text-slate-300 max-w-2xl leading-relaxed">
              Practical guides for Kenyan event organizers, shops, churches, and landlords selling
              event tickets and collecting M-Pesa payments through one shareable link.
            </p>
          </div>
          <div className="md:col-span-5 rounded-3xl overflow-hidden border border-slate-200 dark:border-slate-800 h-44 sm:h-52 bg-slate-100 dark:bg-slate-800">
            <img
              src={site.guidesBannerImageUrl}
              alt="FundTracka M-Pesa payment links and event ticketing guides"
              className="w-full h-full object-cover"
            />
          </div>
        </div>

        <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 gap-5">
          {GUIDES.map((g) => (
            <article
              key={g.slug}
              className="p-6 rounded-3xl bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col min-w-0"
            >
              <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#2563EB] dark:text-[#60A5FA]">
                <BookOpen className="w-3.5 h-3.5 shrink-0" />
                {g.kicker}
              </div>
              <h2 className="mt-2 font-display text-xl font-bold text-[#0B1026] dark:text-white leading-snug">
                <a
                  href={g.path}
                  onClick={handleLink({ name: 'guide', slug: g.slug })}
                  className="hover:text-[#2563EB] dark:hover:text-[#60A5FA]"
                >
                  {g.title}
                </a>
              </h2>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed flex-1">
                {g.description}
              </p>
              <a
                href={g.path}
                onClick={handleLink({ name: 'guide', slug: g.slug })}
                className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-[#2563EB] dark:text-[#60A5FA] hover:underline"
              >
                Read guide
                <ArrowRight className="w-4 h-4" />
              </a>
            </article>
          ))}
        </div>

        <section className="mt-10 p-6 rounded-3xl bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 className="font-display text-lg font-bold text-[#0B1026] dark:text-white">
              Ready to try it on your phone?
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Print a quick M-Pesa QR poster or start your 7-day free trial on a full FundTracka page. Paid plans start at KES 800.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5 shrink-0">
            <a
              href="/tools/mpesa-qr-poster"
              onClick={handleLink({ name: 'qrTool' })}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold text-[#0B1026] dark:text-white hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <QrCode className="w-4 h-4 text-[#0D9488]" />
              QR Poster Tool
            </a>
            <a
              href="/start"
              onClick={handleLink({ name: 'onboarding' })}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold"
            >
              Start Free
              <ArrowRight className="w-4 h-4" />
            </a>
          </div>
        </section>
      </main>
      <SiteFooter
        supportEmail={site.supportEmail}
        description={site.footerDescription}
        onNavigate={onNavigate}
      />
    </div>
  );
}

export function GuideArticlePage({ slug, settings, onNavigate }: GuideArticlePageProps) {
  const site = resolveSiteContent(settings?.siteContent);
  const guide = getGuideBySlug(slug);
  const handleLink = (route: AppRoute) => (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    onNavigate(route);
  };

  if (!guide) {
    return (
      <div className="flex flex-col min-h-[calc(100vh-5rem)]">
        <main className="flex-1 max-w-3xl w-full mx-auto px-5 py-16">
          <h1 className="font-display text-3xl font-bold text-[#0B1026] dark:text-white">
            Guide not found
          </h1>
          <p className="mt-3 text-slate-600 dark:text-slate-300">
            This guide could not be found. Browse all FundTracka guides below.
          </p>
          <a
            href="/guides"
            onClick={handleLink({ name: 'guides' })}
            className="mt-5 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#2563EB] text-white text-sm font-semibold"
          >
            View All Guides
          </a>
        </main>
        <SiteFooter
          supportEmail={site.supportEmail}
          description={site.footerDescription}
          onNavigate={onNavigate}
        />
      </div>
    );
  }

  const related = getGuideBySlug(guide.relatedSlug);

  return (
    <div className="flex flex-col min-h-[calc(100vh-5rem)]">
      <main className="flex-1 max-w-3xl w-full mx-auto px-4 sm:px-8 py-8 sm:py-14">
        <article className="min-w-0">
          <nav
            aria-label="Breadcrumb"
            className="text-xs text-slate-500 dark:text-slate-400 mb-4 break-words"
          >
            <a href="/" onClick={handleLink({ name: 'home' })} className="hover:text-[#2563EB]">
              Home
            </a>{' '}
            /{' '}
            <a
              href="/guides"
              onClick={handleLink({ name: 'guides' })}
              className="hover:text-[#2563EB]"
            >
              Guides
            </a>{' '}
            / <span className="text-[#0B1026] dark:text-white font-semibold">{guide.kicker}</span>
          </nav>

          <p className="text-xs font-bold uppercase tracking-wider text-[#2563EB] dark:text-[#60A5FA]">
            {guide.kicker}
          </p>
          <h1 className="mt-2 font-display text-3xl sm:text-4xl font-bold tracking-tight leading-tight text-[#0B1026] dark:text-white break-words">
            {guide.title}
          </h1>

          {/* Direct Answer box for fast phone reading and AEO */}
          <section
            aria-label="Short answer"
            className="mt-5 p-5 rounded-2xl bg-[#ECFDF5] dark:bg-emerald-950/35 border border-[#A7F3D0] dark:border-emerald-800/60"
          >
            <p className="text-xs font-bold uppercase tracking-wider text-[#065F46] dark:text-emerald-300">
              Short Answer
            </p>
            <p className="mt-1.5 text-sm sm:text-base text-[#064E3B] dark:text-emerald-100 leading-relaxed">
              {guide.directAnswer}
            </p>
          </section>

          <section className="mt-8">
            <h2 className="font-display text-xl font-bold text-[#0B1026] dark:text-white mb-3">
              Why This Helps
            </h2>
            <ul className="space-y-2.5 text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
              {guide.whyItHelps.map((pt) => (
                <li key={pt} className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-[#0D9488] dark:text-[#2DD4BF] mt-0.5 shrink-0" />
                  <span>{pt}</span>
                </li>
              ))}
            </ul>
          </section>

          <section className="mt-8">
            <h2 className="font-display text-xl font-bold text-[#0B1026] dark:text-white mb-3">
              Step-by-Step Setup
            </h2>
            <ol className="space-y-3">
              {guide.steps.map((s, idx) => (
                <li
                  key={s.title}
                  className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-800"
                >
                  <h3 className="font-bold text-base text-[#0B1026] dark:text-white">
                    {idx + 1}. {s.title}
                  </h3>
                  <p className="mt-1 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    {s.body}
                  </p>
                </li>
              ))}
            </ol>
          </section>

          {/* Action CTA linking to QR poster tool and /start */}
          <section className="mt-8 p-5 sm:p-6 rounded-3xl bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="min-w-0">
              <h2 className="font-display text-lg font-bold text-[#0B1026] dark:text-white">
                Try it on your phone
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300">
                Print a free QR poster or start your 7-day free trial with a customizable payment link. Paid plans start at KES 800.
              </p>
            </div>
            <div className="flex flex-wrap gap-2.5 shrink-0">
              <a
                href="/tools/mpesa-qr-poster"
                onClick={handleLink({ name: 'qrTool' })}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold text-[#0B1026] dark:text-white hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <QrCode className="w-4 h-4 text-[#0D9488]" />
                Free QR Poster Tool
              </a>
              <a
                href="/start"
                onClick={handleLink({ name: 'onboarding' })}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold"
              >
                {guide.ctaLabel}
                <ArrowRight className="w-4 h-4" />
              </a>
            </div>
          </section>

          <section className="mt-8">
            <h2 className="font-display text-xl font-bold text-[#0B1026] dark:text-white mb-3">
              Common Questions
            </h2>
            <div className="space-y-3">
              {guide.faqs.map((f) => (
                <div
                  key={f.question}
                  className="p-5 rounded-2xl bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-800"
                >
                  <h3 className="font-bold text-base text-[#0B1026] dark:text-white">
                    {f.question}
                  </h3>
                  <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    {f.answer}
                  </p>
                </div>
              ))}
            </div>
          </section>

          {related && (
            <section className="mt-8 pt-6 border-t border-slate-200 dark:border-slate-800 text-sm">
              <p className="text-slate-500 dark:text-slate-400">Next guide:</p>
              <a
                href={related.path}
                onClick={handleLink({ name: 'guide', slug: related.slug })}
                className="mt-1 inline-flex items-center gap-1.5 font-bold text-[#2563EB] dark:text-[#60A5FA] hover:underline"
              >
                {related.title}
                <ArrowRight className="w-4 h-4" />
              </a>
            </section>
          )}
        </article>
      </main>
      <SiteFooter
        supportEmail={site.supportEmail}
        description={site.footerDescription}
        onNavigate={onNavigate}
      />
    </div>
  );
}
