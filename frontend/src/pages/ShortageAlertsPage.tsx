import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { api } from '../api';
import { Alert, Hospital } from '../types';
import { Badge } from '../components/Badge';
import {
  AlertOctagon, AlertTriangle, ShieldCheck, RefreshCw,
  Download, ShoppingBag, ArrowRight, CheckCircle2, Info
} from 'lucide-react';

interface ShortageAlertsPageProps {
  onInitiateRequestForProduct?: (productId: number, suggestedQty: number) => void;
}

export const ShortageAlertsPage: React.FC<ShortageAlertsPageProps> = ({
  onInitiateRequestForProduct,
}) => {
  const { user, selectedHospitalId } = useAuth();
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [hospitals, setHospitals] = useState<Hospital[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedSeverity, setSelectedSeverity] = useState('All');
  const [showResolved, setShowResolved] = useState(false);
  const [selectedFacility, setSelectedFacility] = useState<number | null>(selectedHospitalId);
  const [recalculating, setRecalculating] = useState(false);

  const loadAlerts = async () => {
    try {
      setLoading(true);
      const hospitalScope = user?.role === 'hospital_staff' ? user.organization_id || undefined : selectedFacility || undefined;

      const [alertsRes, hospRes] = await Promise.all([
        api.getAlerts({
          hospital_id: hospitalScope,
          severity: selectedSeverity !== 'All' ? selectedSeverity : undefined,
          is_resolved: showResolved,
        }),
        api.getHospitals(),
      ]);

      setAlerts(alertsRes);
      setHospitals(hospRes);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAlerts();
  }, [selectedSeverity, showResolved, selectedFacility, selectedHospitalId]);

  const handleRecalculate = async () => {
    setRecalculating(true);
    try {
      await api.recalculateAlerts();
      await loadAlerts();
    } catch (e) {
      console.error(e);
    } finally {
      setRecalculating(false);
    }
  };

  const handleResolveAlert = async (alertId: number) => {
    try {
      await api.resolveAlert(alertId);
      await loadAlerts();
    } catch (e) {
      console.error(e);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
        <div>
          <h1 className="text-xl font-bold text-slate-900">System Shortage & Risk Detection</h1>
          <p className="text-xs text-slate-500 mt-1">
            Explainable analytical alerts generated automatically using stock balances, safety thresholds, and daily burn rates.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleRecalculate}
            disabled={recalculating}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl border border-slate-300 text-slate-700 bg-white hover:bg-slate-50 transition-colors shadow-xs"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-teal-600 ${recalculating ? 'animate-spin' : ''}`} />
            {recalculating ? 'Recomputing...' : 'Re-evaluate Rules'}
          </button>

          <a
            href={api.getAlertsCsvUrl()}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl border border-slate-300 text-slate-700 bg-white hover:bg-slate-50 transition-colors shadow-xs"
          >
            <Download className="w-3.5 h-3.5 text-slate-500" />
            Export Alerts CSV
          </a>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          {/* Severity selector */}
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500 font-medium">Severity:</span>
            <select
              value={selectedSeverity}
              onChange={(e) => setSelectedSeverity(e.target.value)}
              className="px-3 py-1.5 text-xs rounded-xl border border-slate-300 bg-white text-slate-700"
            >
              <option value="All">All Severities</option>
              <option value="CRITICAL">Critical Alerts</option>
              <option value="HIGH">High Priority</option>
              <option value="MEDIUM">Medium Advisories</option>
            </select>
          </div>

          {/* Hospital selector if admin */}
          {user?.role === 'admin' && (
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-500 font-medium">Hospital:</span>
              <select
                value={selectedFacility || ''}
                onChange={(e) => setSelectedFacility(e.target.value ? Number(e.target.value) : null)}
                className="px-3 py-1.5 text-xs rounded-xl border border-slate-300 bg-white text-slate-700"
              >
                <option value="">All Demonstration Hospitals</option>
                {hospitals.map((h) => (
                  <option key={h.id} value={h.id}>{h.name}</option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* Status Toggle */}
        <div className="flex items-center gap-2">
          <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
            <input
              type="checkbox"
              checked={showResolved}
              onChange={(e) => setShowResolved(e.target.checked)}
              className="rounded text-teal-600 focus:ring-teal-500"
            />
            Show Resolved / Historical Alerts
          </label>
        </div>
      </div>

      {/* Alerts Cards List */}
      <div className="space-y-4">
        {loading ? (
          <div className="bg-white p-8 rounded-2xl border border-slate-200 text-center text-slate-400 text-xs">
            Evaluating inventory alerts...
          </div>
        ) : alerts.length === 0 ? (
          <div className="bg-white p-12 rounded-2xl border border-slate-200 text-center space-y-2">
            <CheckCircle2 className="w-8 h-8 text-teal-600 mx-auto" />
            <h3 className="font-bold text-slate-800 text-sm">No Active Shortage Alerts</h3>
            <p className="text-xs text-slate-500">
              {showResolved
                ? 'No resolved alert records found.'
                : 'All tracked inventory items currently meet their safety buffer thresholds.'}
            </p>
          </div>
        ) : (
          alerts.map((alert) => {
            const metrics = alert.metrics_snapshot || {};
            const suggestedQty = metrics.suggested_reorder_qty || 50;

            return (
              <div
                key={alert.id}
                className={`bg-white rounded-2xl border transition-all p-5 shadow-xs ${
                  alert.is_resolved
                    ? 'border-slate-200 opacity-70 bg-slate-50/50'
                    : alert.severity === 'CRITICAL'
                    ? 'border-red-300/80 bg-red-50/15 hover:border-red-400'
                    : 'border-amber-300/80 bg-amber-50/15 hover:border-amber-400'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div
                      className={`p-2.5 rounded-xl shrink-0 mt-0.5 ${
                        alert.severity === 'CRITICAL'
                          ? 'bg-red-100 text-red-600'
                          : 'bg-amber-100 text-amber-600'
                      }`}
                    >
                      {alert.severity === 'CRITICAL' ? (
                        <AlertOctagon className="w-5 h-5" />
                      ) : (
                        <AlertTriangle className="w-5 h-5" />
                      )}
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-slate-900 text-sm">{alert.message}</span>
                        <Badge label={alert.severity} variant={alert.severity === 'CRITICAL' ? 'red' : 'amber'} />
                        <span className="text-[11px] text-slate-500 font-medium">({alert.hospital_name})</span>
                      </div>
                      <p className="text-xs text-slate-600 mt-1 leading-relaxed">{alert.explanation}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 self-end sm:self-start shrink-0">
                    {!alert.is_resolved && (user?.role === 'hospital_staff' || user?.role === 'admin') && (
                      <>
                        {onInitiateRequestForProduct && alert.product_id && (
                          <button
                            onClick={() => onInitiateRequestForProduct(alert.product_id, suggestedQty)}
                            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-teal-600 hover:bg-teal-700 text-white shadow-xs"
                          >
                            <ShoppingBag className="w-3.5 h-3.5" />
                            Request Replenishment
                          </button>
                        )}
                        <button
                          onClick={() => handleResolveAlert(alert.id)}
                          className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-300 text-slate-600 hover:bg-slate-100 transition-colors"
                        >
                          Mark Reviewed
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {/* Mathematical Engine Snapshot Box */}
                <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-2 pt-3 border-t border-slate-100 bg-slate-50/70 p-3 rounded-xl text-xs">
                  <div>
                    <span className="text-[10px] text-slate-400 uppercase font-semibold">Usable Balance:</span>
                    <p className="font-bold text-slate-800">{metrics.current_usable_stock ?? 0} units</p>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 uppercase font-semibold">Safety Min:</span>
                    <p className="font-bold text-slate-800">{metrics.min_threshold ?? 'N/A'}</p>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 uppercase font-semibold">Days of Cover:</span>
                    <p className="font-bold text-slate-800">
                      {metrics.days_of_cover !== undefined && metrics.days_of_cover !== null
                        ? `${metrics.days_of_cover} days`
                        : 'Insufficient data'}
                    </p>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 uppercase font-semibold">Recommended Reorder:</span>
                    <p className="font-bold text-teal-700">{suggestedQty} units</p>
                  </div>
                </div>

                {/* Suggested Action Bar */}
                <div className="mt-3 flex items-start gap-2 text-xs bg-white/90 p-2.5 rounded-lg border border-slate-200">
                  <Info className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-semibold text-slate-700">Recommended Action: </span>
                    <span className="text-slate-600">{alert.recommended_action}</span>
                    <span className="block text-[11px] text-slate-400 mt-0.5">
                      Recommendation estimate only. Purchase orders require authorized hospital review.
                    </span>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
