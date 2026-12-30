import type { MouseEvent } from 'react';
import { Mail, ShieldCheck } from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import type { AppRoute } from './TopBar';

interface SiteFooterProps {
  supportEmail?: string;
  description?: string;
  onNavigate: (route: AppRoute) => void;
  onJumpSection?: (sectionId: string) => void;
}

export function SiteFooter({
  supportEmail = 'support@fundtracka.store',
  description = 'Direct M-Pesa payment links, printable QR posters, expense tracking, and custom team permissions for businesses and communities.',
  onNavigate,
  onJumpSection,
}: SiteFooterProps) {
  const handleLink = (route: AppRoute) => (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    onNavigate(route);
  };

  const handleSection = (sectionId: string) => (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    if (onJumpSection) {
      onJumpSection(sectionId);
    } else {
      onNavigate({ name: 'home', section: sectionId });
    }
  };

  return (
    <footer className="no-print border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#070B19]">
      <div className="max-w-6xl mx-auto px-5 sm:px-8 py-14 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-10">
        {/* Col 1: Brand */}
        <div className="sm:col-span-2 lg:col-span-1 space-y-3 min-w-0">
          <a href="/" onClick={handleLink({ name: 'home' })} className="inline-block">
            <BrandLogo />
          </a>
          <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed max-w-xs">
            {description}
          </p>
          <a
            href={`mailto:${supportEmail}`}
            className="inline-flex items-center gap-2 text-xs font-semibold text-[#2563EB] dark:text-[#60A5FA] hover:underline break-all"
          >
            <Mail className="w-3.5 h-3.5 shrink-0" />
            {supportEmail}
          </a>
        </div>

        {/* Col 2: Product & Tools */}
        <div>
          <h3 className="font-display text-sm font-bold text-[#0B1026] dark:text-white mb-3.5">
            Product &amp; Tools
          </h3>
          <ul className="space-y-2.5 text-sm text-slate-600 dark:text-slate-400">
            <li>
              <a
                href="/tools/mpesa-qr-poster"
                onClick={handleLink({ name: 'qrTool' })}
                className="hover:text-[#2563EB] dark:hover:text-[#60A5FA]"
              >
                Free M-Pesa QR Poster
              </a>
            </li>
            <li>
              <a
                href="/guides"
                onClick={handleLink({ name: 'guides' })}
                className="hover:text-[#2563EB] dark:hover:text-[#60A5FA]"
              >
                Guides
              </a>
            </li>
            <li>
              <a
                href="/guides/sell-event-tickets-mpesa-qr-kenya"
                onClick={handleLink({ name: 'guide', slug: 'sell-event-tickets-mpesa-qr-kenya' })}
                className="hover:text-[#2563EB] dark:hover:text-[#60A5FA]"
              >
                Event Tickets &amp; QR Guide
              </a>
            </li>
            <li>
              <a
                href="/guides/mpesa-payment-link-kenya"
                onClick={handleLink({ name: 'guide', slug: 'mpesa-payment-link-kenya' })}
                className="hover:text-[#2563EB] dark:hover:text-[#60A5FA]"
              >
                M-Pesa Payment Link Guide
              </a>
            </li>
            <li>
              <a
                href="/guides/church-fundraising-mpesa-qr"
                onClick={handleLink({ name: 'guide', slug: 'church-fundraising-mpesa-qr' })}
                className="hover:text-[#2563EB] dark:hover:text-[#60A5FA]"
              >
                Church Fundraising QR Guide
              </a>
            </li>
            <li>
              <a
                href="/guides/track-rent-paid-by-mpesa"
                onClick={handleLink({ name: 'guide', slug: 'track-rent-paid-by-mpesa' })}
                className="hover:text-[#2563EB] dark:hover:text-[#60A5FA]"
              >
                Track M-Pesa Rent Guide
              </a>
            </li>
            <li>
              <a
                href="/pricing"
                onClick={handleLink({ name: 'pricing' })}
                className="hover:text-[#2563EB] dark:hover:text-[#60A5FA]"
              >
                Pricing Plans
              </a>
            </li>
            <li>
              <a
                href="/journey"
                onClick={handleSection('journey')}
                className="hover:text-[#2563EB] dark:hover:text-[#60A5FA]"
              >
                How It Works
              </a>
            </li>
            <li>
              <a
                href="/simulator"
                onClick={handleSection('simulator')}
                className="hover:text-[#2563EB] dark:hover:text-[#60A5FA]"
              >
                Live Simulator
              </a>
            </li>
            <li>
              <a
                href="/c/grace-chapel-karen"
                onClick={handleLink({ name: 'publicOrg', slug: 'grace-chapel-karen' })}
                className="hover:text-[#2563EB] dark:hover:text-[#60A5FA]"
              >
                Live Example Page
              </a>
            </li>
          </ul>
        </div>

        {/* Col 3: Company */}
        <div>
          <h3 className="font-display text-sm font-bold text-[#0B1026] dark:text-white mb-3.5">
            Company
          </h3>
          <ul className="space-y-2.5 text-sm text-slate-600 dark:text-slate-400">
            <li>
              <a
                href="/about"
                onClick={handleLink({ name: 'about' })}
                className="hover:text-[#2563EB] dark:hover:text-[#60A5FA]"
              >
                About FundTracka
              </a>
            </li>
            <li>
              <a
                href="/contact"
                onClick={handleLink({ name: 'contact' })}
                className="hover:text-[#2563EB] dark:hover:text-[#60A5FA]"
              >
                Contact Support
              </a>
            </li>
            <li>
              <a
                href="/businesses"
                onClick={handleSection('businesses')}
                className="hover:text-[#2563EB] dark:hover:text-[#60A5FA]"
              >
                Churches, Shops &amp; Landlords
              </a>
            </li>
            <li>
              <a
                href="/start"
                onClick={handleLink({ name: 'onboarding' })}
                className="hover:text-[#2563EB] dark:hover:text-[#60A5FA]"
              >
                Create Your Page
              </a>
            </li>
          </ul>
        </div>

        {/* Col 4: Trust & Legal */}
        <div>
          <h3 className="font-display text-sm font-bold text-[#0B1026] dark:text-white mb-3.5">
            Trust &amp; Legal
          </h3>
          <ul className="space-y-2.5 text-sm text-slate-600 dark:text-slate-400">
            <li>
              <a
                href="/privacy"
                onClick={handleLink({ name: 'privacy' })}
                className="hover:text-[#2563EB] dark:hover:text-[#60A5FA]"
              >
                Privacy Policy
              </a>
            </li>
            <li>
              <a
                href="/login"
                onClick={handleLink({ name: 'login' })}
                className="hover:text-[#2563EB] dark:hover:text-[#60A5FA]"
              >
                Sign In
              </a>
            </li>
            <li>
              <a
                href={`mailto:${supportEmail}`}
                className="hover:text-[#2563EB] dark:hover:text-[#60A5FA]"
              >
                {supportEmail}
              </a>
            </li>
          </ul>
        </div>
      </div>

      <div className="border-t border-slate-200/80 dark:border-slate-800/80">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 py-5 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
          <p>© {new Date().getFullYear()} FundTracka (fundtracka.store). All rights reserved.</p>
          <p className="inline-flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-[#0D9488] dark:text-[#2DD4BF]" />
            Powered by FundTracka
          </p>
        </div>
      </div>
    </footer>
  );
}
