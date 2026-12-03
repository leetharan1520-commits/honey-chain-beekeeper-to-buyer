import { Menu, X } from 'lucide-react';
import { useState } from 'react';
import { t } from '../../shared/i18n';
import { useApp } from '../context/AppContext';

export function TopNav() {
  const { lang, setLang, route, navigate, user, systemStatus, setAuthModalOpen } = useApp();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navItems = [
    { path: '/', label: t(lang, 'navMarketplace') },
    { path: '/workspace', label: t(lang, 'navWorkspace') },
    { path: '/trace/demo-sat-2026-a1', label: t(lang, 'navPassport'), matchPrefix: '/trace/' },
    { path: '/agents', label: t(lang, 'navAgentsLedger') },
    { path: '/setup', label: t(lang, 'navSetupRd') },
  ];

  const isActive = (item: (typeof navItems)[number]) => {
    if (item.matchPrefix) return route.startsWith(item.matchPrefix);
    return route === item.path;
  };

  return (
    <div className="no-print bg-[#FAF9F6] border-b border-[#E6E2D8]">
      {/* Strict 3-zone Top Bar Contract */}
      <header className="max-w-7xl mx-auto px-3 sm:px-6 h-16 flex items-center justify-between gap-2 sm:gap-6 lg:gap-8">
        {/* Zone 1: Single text element wordmark */}
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            navigate('/');
          }}
          className="font-display text-lg sm:text-xl font-bold tracking-tight text-[#1C1917] whitespace-nowrap shrink-0"
        >
          {t(lang, 'brand')}
        </a>

        {/* Zone 2: 5 concise single-line text nav links */}
        <nav className="hidden lg:flex items-center gap-6 text-sm font-medium text-[#57534E]" aria-label="Primary">
          {navItems.map((item) => (
            <a
              key={item.path}
              href={item.path}
              onClick={(e) => {
                e.preventDefault();
                navigate(item.path);
              }}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                isActive(item)
                  ? 'text-[#1C1917] border-[#B45309] font-semibold'
                  : 'border-transparent hover:text-[#1C1917] hover:border-[#D6D3CD]'
              }`}
            >
              {item.label}
            </a>
          ))}
        </nav>

        {/* Zone 3: 1 primary action (plus mobile menu button on small screens) */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setAuthModalOpen(true)}
            className="px-3 sm:px-4 py-2 text-xs sm:text-sm font-medium text-white bg-[#B45309] hover:bg-[#92400E] rounded-lg transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
          >
            {user ? `${user.name.split(' ')[0]} (${user.role})` : t(lang, 'signInAction')}
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="lg:hidden min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg border border-[#E6E2D8] text-[#1C1917]"
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </header>

      {/* Mobile navigation drawer */}
      {mobileMenuOpen && (
        <nav className="lg:hidden border-t border-[#E6E2D8] bg-white px-4 py-3 space-y-1" aria-label="Mobile navigation">
          {navItems.map((item) => (
            <a
              key={item.path}
              href={item.path}
              onClick={(e) => {
                e.preventDefault();
                navigate(item.path);
                setMobileMenuOpen(false);
              }}
              className={`block px-3 py-2.5 rounded-lg text-sm font-medium min-h-[44px] ${
                isActive(item) ? 'bg-[#FEF3C7] text-[#92400E] font-semibold' : 'text-[#1C1917] hover:bg-[#F3F1EC]'
              }`}
            >
              {item.label}
            </a>
          ))}
        </nav>
      )}

      {/* Below-the-fold utility notice strip (outside <header> per Top Bar Contract, non-sticky) */}
      <div className="bg-[#F3F1EC] border-t border-[#E6E2D8]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-3 text-xs text-[#57534E]">
          <p className="font-medium text-[#78350F]">
            {systemStatus?.mode === 'firebase-configured'
              ? 'Production Firebase mode active · Sample demo items remain clearly tagged DEMO DATA'
              : t(lang, 'demoBanner')}
          </p>
          <div className="flex items-center gap-4 shrink-0">
            <button
              type="button"
              onClick={() => setLang(lang === 'en' ? 'ta' : 'en')}
              className="font-semibold text-[#1C1917] underline underline-offset-4 hover:text-[#B45309] min-h-[32px] whitespace-nowrap"
            >
              {t(lang, 'langToggleLabel')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
