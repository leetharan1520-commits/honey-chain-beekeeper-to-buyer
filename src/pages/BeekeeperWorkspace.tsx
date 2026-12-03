import { useState } from 'react';
import {
  Activity,
  ClipboardCheck,
  Cpu,
  LayoutDashboard,
  MapPin,
  PackageCheck,
  Sprout,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { DashboardTab } from '../workspace/DashboardTab';
import { ApiariesHivesTab } from '../workspace/ApiariesHivesTab';
import { IoTDevicesTab } from '../workspace/IoTDevicesTab';
import { HarvestTab } from '../workspace/HarvestTab';
import { ProcessingFacilitiesTab } from '../workspace/ProcessingFacilitiesTab';
import { InventoryOrdersTab } from '../workspace/InventoryOrdersTab';

const TABS = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'apiaries', label: 'Apiaries & Hives', icon: MapPin },
  { id: 'iot', label: 'IoT Devices', icon: Cpu },
  { id: 'harvest', label: 'Harvest Planner & Capture', icon: Sprout },
  { id: 'processing', label: 'Processing & Facilities', icon: ClipboardCheck },
  { id: 'inventory', label: 'Inventory, Orders & Labels', icon: PackageCheck },
] as const;

export function BeekeeperWorkspace() {
  const { user, workspace, loadingWorkspace, demoSignIn, setAuthModalOpen, navigate } = useApp();
  const [activeTab, setActiveTab] = useState<string>('dashboard');
  const [recentBatchId, setRecentBatchId] = useState<string | undefined>(undefined);

  if (!user) {
    return (
      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-12">
        <div className="bg-white border border-[#E6E2D8] rounded-xl p-8 space-y-5 text-center">
          <h1 className="font-display text-2xl font-bold text-[#1C1917]">Beekeeper & Coordinator Workspace</h1>
          <p className="text-sm text-[#57534E]">
            Sign in with your Beekeeper or Cluster Coordinator account, or launch a Demo Preview role to test the full hive-to-jar workflow.
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => demoSignIn('bk-karthik')}
              className="px-5 py-2.5 text-sm font-semibold rounded-lg bg-[#B45309] text-white hover:bg-[#92400E]"
            >
              Enter Demo Beekeeper (Karthik)
            </button>
            <button
              type="button"
              onClick={() => demoSignIn('coord-selvam')}
              className="px-5 py-2.5 text-sm font-semibold rounded-lg border border-[#D6D3CD] bg-white hover:bg-[#F3F1EC]"
            >
              Enter Demo Coordinator (Selvam)
            </button>
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              className="px-5 py-2.5 text-sm font-semibold rounded-lg border border-[#D6D3CD] bg-white hover:bg-[#F3F1EC]"
            >
              Sign In / Register
            </button>
          </div>
        </div>
      </main>
    );
  }

  if (user.role === 'buyer') {
    return (
      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-12">
        <div className="bg-white border border-[#E6E2D8] rounded-xl p-8 space-y-4">
          <h1 className="font-display text-2xl font-bold text-[#1C1917]">Access Restricted to Beekeeper & Coordinator Roles</h1>
          <p className="text-sm text-[#57534E]">
            You are currently signed in as a <strong>Buyer</strong> ({user.email}). Role permissions are enforced on the server; buyers browse marketplace listings and public QR passports.
          </p>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => navigate('/')}
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#B45309] text-white"
            >
              Return to Marketplace
            </button>
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              className="px-4 py-2 text-xs font-semibold rounded-lg border border-[#D6D3CD]"
            >
              Switch Demo Role
            </button>
          </div>
        </div>
      </main>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6">
      <div className="flex flex-col lg:flex-row gap-6">
        {/* Sidebar Navigation (Desktop) + Horizontal Scroll Tabs (Mobile) */}
        <aside className="no-print lg:w-64 shrink-0">
          <nav
            aria-label="Workspace sections"
            className="flex lg:flex-col gap-1.5 overflow-x-auto pb-2 lg:pb-0"
          >
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 transition-colors min-h-[44px] ${
                    active
                      ? 'bg-[#1C1917] text-white font-semibold'
                      : 'bg-white border border-[#E6E2D8] text-[#57534E] hover:text-[#1C1917] hover:bg-[#F3F1EC]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => navigate('/agents')}
              className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 bg-white border border-[#E6E2D8] text-[#57534E] hover:text-[#1C1917] hover:bg-[#F3F1EC] min-h-[44px]"
            >
              <Activity className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Agent Activity & Ledger</span>
            </button>
          </nav>
        </aside>

        {/* Main Workspace Content */}
        <main className="flex-1 min-w-0">
          {loadingWorkspace && !workspace ? (
            <div className="p-8 bg-white border border-[#E6E2D8] rounded-xl text-sm text-[#57534E]">
              Loading workspace records...
            </div>
          ) : (
            <>
              {activeTab === 'dashboard' && <DashboardTab onSelectTab={setActiveTab} />}
              {activeTab === 'apiaries' && <ApiariesHivesTab />}
              {activeTab === 'iot' && <IoTDevicesTab />}
              {activeTab === 'harvest' && (
                <HarvestTab
                  onBatchCreated={(bid) => {
                    setRecentBatchId(bid);
                    setActiveTab('processing');
                  }}
                />
              )}
              {activeTab === 'processing' && <ProcessingFacilitiesTab initialBatchId={recentBatchId} />}
              {activeTab === 'inventory' && <InventoryOrdersTab />}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
