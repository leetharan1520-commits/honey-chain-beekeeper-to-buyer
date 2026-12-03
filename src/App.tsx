import { AppProvider, useApp } from './context/AppContext';
import { TopNav } from './components/TopNav';
import { AuthModal } from './components/AuthModal';
import { LandingMarketplace } from './pages/LandingMarketplace';
import { BeekeeperWorkspace } from './pages/BeekeeperWorkspace';
import { PublicPassport } from './pages/PublicPassport';
import { AgentsAndLedger } from './pages/AgentsAndLedger';
import { SetupAndRd } from './pages/SetupAndRd';

function RouterView() {
  const { route, navigate } = useApp();

  if (route.startsWith('/trace/')) {
    const token = decodeURIComponent(route.slice('/trace/'.length).split('/')[0] || '');
    return <PublicPassport publicToken={token} />;
  }
  if (route.startsWith('/workspace')) {
    return <BeekeeperWorkspace />;
  }
  if (route.startsWith('/agents')) {
    return <AgentsAndLedger />;
  }
  if (route.startsWith('/setup')) {
    return <SetupAndRd />;
  }
  if (route !== '/' && !route.startsWith('/?')) {
    return (
      <main className="max-w-3xl mx-auto px-4 py-12 text-center space-y-3">
        <h1 className="font-display text-2xl font-bold">Page not found</h1>
        <button
          type="button"
          onClick={() => navigate('/')}
          className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#B45309] text-white"
        >
          Return Home
        </button>
      </main>
    );
  }
  return <LandingMarketplace />;
}

function Footer() {
  const { navigate } = useApp();
  return (
    <footer className="no-print border-t border-[#E6E2D8] bg-[#FAF9F6] mt-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[#57534E]">
        <div>
          <span className="font-display font-bold text-sm text-[#1C1917]">Honey Chain: Beekeeper-to-Buyer</span>
          <p className="mt-1">
            Transparent batch evidence, SHA-256 prototype ledger, and privacy-first QR passports.
          </p>
        </div>
        <div className="flex flex-wrap gap-4">
          <button type="button" onClick={() => navigate('/')} className="hover:text-[#1C1917] underline">
            Marketplace
          </button>
          <button type="button" onClick={() => navigate('/workspace')} className="hover:text-[#1C1917] underline">
            Beekeeper Workspace
          </button>
          <button type="button" onClick={() => navigate('/agents')} className="hover:text-[#1C1917] underline">
            Agents & Ledger
          </button>
          <button type="button" onClick={() => navigate('/setup')} className="hover:text-[#1C1917] underline">
            Setup & R&D
          </button>
        </div>
      </div>
    </footer>
  );
}

export default function App() {
  return (
    <AppProvider>
      <div className="min-h-screen flex flex-col bg-[#FAF9F6] text-[#1C1917]">
        <TopNav />
        <div className="flex-1">
          <RouterView />
        </div>
        <Footer />
        <AuthModal />
      </div>
    </AppProvider>
  );
}
