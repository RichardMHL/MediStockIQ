import React, { useState, useEffect } from 'react';
import { api } from '../api';
import { SystemSetting } from '../types';
import { Modal } from '../components/Modal';
import {
  Settings, Sliders, Database, AlertTriangle, CheckCircle2,
  RefreshCw, Info, ShieldCheck
} from 'lucide-react';

export const SettingsPage: React.FC = () => {
  const [settings, setSettings] = useState<SystemSetting[]>([]);
  const [loading, setLoading] = useState(true);
  const [isResetModalOpen, setIsResetModalOpen] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Form states for settings
  const [warningDays, setWarningDays] = useState('14');
  const [expiry30, setExpiry30] = useState('30');
  const [expiry60, setExpiry60] = useState('60');
  const [expiry90, setExpiry90] = useState('90');
  const [saving, setSaving] = useState(false);

  const loadSettings = async () => {
    try {
      setLoading(true);
      const res = await api.getSettings();
      setSettings(res);

      res.forEach((s) => {
        if (s.key === 'LOW_STOCK_WARNING_DAYS') setWarningDays(s.value);
        if (s.key === 'EXPIRY_WARNING_DAYS_1') setExpiry30(s.value);
        if (s.key === 'EXPIRY_WARNING_DAYS_2') setExpiry60(s.value);
        if (s.key === 'EXPIRY_WARNING_DAYS_3') setExpiry90(s.value);
      });
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSettings();
  }, []);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setStatusMsg(null);
    try {
      await api.updateSetting('LOW_STOCK_WARNING_DAYS', warningDays);
      await api.updateSetting('EXPIRY_WARNING_DAYS_1', expiry30);
      await api.updateSetting('EXPIRY_WARNING_DAYS_2', expiry60);
      await api.updateSetting('EXPIRY_WARNING_DAYS_3', expiry90);

      setStatusMsg({ type: 'success', text: 'System settings updated successfully. Analytics rules re-evaluated.' });
      await loadSettings();
    } catch (err: any) {
      setStatusMsg({ type: 'error', text: err.message || 'Failed to update settings' });
    } finally {
      setSaving(false);
    }
  };

  const handleResetData = async () => {
    setResetting(true);
    try {
      await api.resetDemoData();
      setIsResetModalOpen(false);
      setStatusMsg({ type: 'success', text: 'Demonstration database successfully reset to clean initial seed data.' });
      await loadSettings();
    } catch (err: any) {
      setStatusMsg({ type: 'error', text: err.message || 'Failed to reset demonstration data' });
    } finally {
      setResetting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Title Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Platform Settings & Control Panel</h1>
          <p className="text-xs text-slate-500 mt-1">
            Configure analytical thresholds, early warning horizons, and demonstration database state.
          </p>
        </div>
      </div>

      {statusMsg && (
        <div className={`p-4 rounded-xl text-xs flex items-center gap-2 ${statusMsg.type === 'success' ? 'bg-teal-50 text-teal-800 border border-teal-200' : 'bg-red-50 text-red-800 border border-red-200'}`}>
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{statusMsg.text}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Threshold Configuration Form */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
            <Sliders className="w-5 h-5 text-teal-600" />
            <h2 className="text-base font-bold text-slate-800">Explainable Analytical Thresholds</h2>
          </div>

          <form onSubmit={handleSaveSettings} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Low Stock Early Warning Horizon (Days of Projected Burn)
              </label>
              <input
                type="number"
                min={1}
                max={90}
                required
                value={warningDays}
                onChange={(e) => setWarningDays(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-bold focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-600"
              />
              <p className="text-[11px] text-slate-400 mt-1">
                RULE 2: Flags items projected to breach minimum threshold within this duration based on average daily burn.
              </p>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Urgent Expiry (Days)
                </label>
                <input
                  type="number"
                  min={1}
                  required
                  value={expiry30}
                  onChange={(e) => setExpiry30(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-bold focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Warning Expiry (Days)
                </label>
                <input
                  type="number"
                  min={1}
                  required
                  value={expiry60}
                  onChange={(e) => setExpiry60(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-bold focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Advisory Expiry (Days)
                </label>
                <input
                  type="number"
                  min={1}
                  required
                  value={expiry90}
                  onChange={(e) => setExpiry90(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-bold focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-600"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-xs font-semibold rounded-xl bg-teal-600 hover:bg-teal-700 text-white transition-colors shadow-xs"
            >
              {saving ? 'Updating Parameters...' : 'Save & Recompute Rules'}
            </button>
          </form>
        </div>

        {/* Right: Demonstration Data Reset & System Architecture */}
        <div className="lg:col-span-5 space-y-6">
          {/* Reset Demonstration Data Card */}
          <div className="bg-white rounded-2xl border border-red-200 p-6 shadow-xs space-y-3 bg-red-50/10">
            <div className="flex items-center gap-2 text-red-700">
              <Database className="w-5 h-5" />
              <h3 className="font-bold text-sm">Demonstration Dataset Reset</h3>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Reset all inventory transactions, requisitions, and audit entries back to the clean initial seed state. Recommended before demonstration presentations.
            </p>
            <button
              onClick={() => setIsResetModalOpen(true)}
              className="px-4 py-2 text-xs font-bold rounded-xl bg-red-600 hover:bg-red-700 text-white transition-colors shadow-xs"
            >
              Reset Demonstration Data
            </button>
          </div>

          {/* System Specs Box */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-3">
            <h3 className="font-bold text-slate-800 text-sm">System Architecture Information</h3>
            <div className="space-y-1.5 text-xs text-slate-600">
              <div><strong className="text-slate-700">Frontend:</strong> React 19, TypeScript, Vite, Tailwind CSS, Recharts</div>
              <div><strong className="text-slate-700">Backend:</strong> Python 3.14, FastAPI REST API, Pydantic, SQLAlchemy</div>
              <div><strong className="text-slate-700">Database:</strong> SQLite Relational Store with Persistent Batches</div>
              <div><strong className="text-slate-700">Analytics:</strong> Transparent Explainable Rules 1-7</div>
              <div><strong className="text-slate-700">Design Scope:</strong> Complementary System for Zimbabwe Supply Chain</div>
            </div>
          </div>
        </div>
      </div>

      {/* Confirmation Modal: Reset Data */}
      <Modal
        isOpen={isResetModalOpen}
        onClose={() => setIsResetModalOpen(false)}
        title="Confirm Demonstration Data Reset"
      >
        <div className="space-y-4">
          <div className="flex items-start gap-3 bg-red-50 p-3.5 rounded-xl border border-red-200 text-xs text-red-900">
            <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold text-red-950">Warning: Demonstration Reset Action</p>
              <p className="mt-1">
                This will re-initialize all 4 demonstration hospitals, 24 medical supplies, initial stock movements, and requisitions. Any uncommitted manual test transactions will be restored to seed values.
              </p>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              disabled={resetting}
              onClick={() => setIsResetModalOpen(false)}
              className="px-4 py-2 text-xs font-medium rounded-lg text-slate-600 hover:bg-slate-100"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={resetting}
              onClick={handleResetData}
              className="px-4 py-2 text-xs font-bold rounded-lg bg-red-600 hover:bg-red-700 text-white shadow-xs"
            >
              {resetting ? 'Resetting Database...' : 'Confirm Reset to Seed Data'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
