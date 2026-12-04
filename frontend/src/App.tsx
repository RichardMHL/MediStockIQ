import React, { useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { LoginPage } from './pages/LoginPage';
import { Navbar } from './components/Navbar';
import { Sidebar } from './components/Sidebar';
import { DisclaimerBanner } from './components/DisclaimerBanner';
import { DashboardPage } from './pages/DashboardPage';
import { InventoryPage } from './pages/InventoryPage';
import { ShortageAlertsPage } from './pages/ShortageAlertsPage';
import { ExpiryMonitoringPage } from './pages/ExpiryMonitoringPage';
import { SupplyRequestsPage } from './pages/SupplyRequestsPage';
import { SupplierNetworkPage } from './pages/SupplierNetworkPage';
import { SponsorCoordinationPage } from './pages/SponsorCoordinationPage';
import { AnalyticsReportsPage } from './pages/AnalyticsReportsPage';
import { ActivityHistoryPage } from './pages/ActivityHistoryPage';
import { SettingsPage } from './pages/SettingsPage';
import { LegalPage } from './pages/LegalPage';
import { HospitalNetworkPage } from './pages/HospitalNetworkPage';

const AppContent: React.FC = () => {
  const { user, isLoading } = useAuth();
  const [currentTab, setCurrentTab] = useState<string>('dashboard');
  const [prefilledRequest, setPrefilledRequest] = useState<{ productId?: number; qty?: number }>({});
  const requestedPage = new URLSearchParams(window.location.search).get('page');

  if (requestedPage === 'privacy' || requestedPage === 'terms') {
    return <LegalPage page={requestedPage} />;
  }

  if (isLoading) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center text-white">
        <div className="text-center space-y-3">
          <div className="w-10 h-10 border-4 border-teal-500 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-xs text-slate-400 font-medium tracking-wider uppercase">Loading MediStockIQ Platform...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <LoginPage />;
  }

  const handleInitiateRequest = (productId: number, suggestedQty: number) => {
    setPrefilledRequest({ productId, qty: suggestedQty });
    setCurrentTab('requests');
  };

  return (
    <div className="min-h-screen bg-transparent flex flex-col">
      {/* Persistent Navigation Bar */}
      <Navbar />

      <div className="flex-1 flex overflow-hidden">
        {/* Persistent 10-Item Sidebar */}
        <Sidebar currentTab={currentTab} setCurrentTab={setCurrentTab} />

        {/* Main Content Area */}
        <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8 space-y-4">
          {/* Mandatory Prototype Disclaimer Ribbon */}
          <DisclaimerBanner compact />

          {/* Render Active View */}
          {currentTab === 'dashboard' && (
            <DashboardPage
              onNavigate={(tab) => setCurrentTab(tab)}
              onOpenReceiptModal={() => setCurrentTab('inventory')}
              onOpenRequestModal={() => setCurrentTab('requests')}
            />
          )}

          {currentTab === 'inventory' && <InventoryPage />}

          {currentTab === 'alerts' && (
            <ShortageAlertsPage
              onInitiateRequestForProduct={(prodId, qty) => handleInitiateRequest(prodId, qty)}
            />
          )}

          {currentTab === 'network' && <HospitalNetworkPage />}

          {currentTab === 'expiry' && <ExpiryMonitoringPage />}

          {currentTab === 'requests' && (
            <SupplyRequestsPage
              initialProductId={prefilledRequest.productId}
              initialQuantity={prefilledRequest.qty}
            />
          )}

          {currentTab === 'suppliers' && <SupplierNetworkPage />}

          {currentTab === 'sponsors' && <SponsorCoordinationPage />}

          {currentTab === 'analytics' && <AnalyticsReportsPage />}

          {currentTab === 'history' && <ActivityHistoryPage />}

          {currentTab === 'settings' && <SettingsPage />}

          <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-300/70 py-4 text-xs text-slate-600">
            <span>Fictional demonstration data only. Not for operational use.</span>
            <nav aria-label="Legal" className="flex items-center gap-3">
              <a href="/?page=privacy" className="underline underline-offset-4">Privacy</a>
              <a href="/?page=terms" className="underline underline-offset-4">Terms</a>
            </nav>
          </footer>
        </main>
      </div>
    </div>
  );
};

export function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  );
}

export default App;
