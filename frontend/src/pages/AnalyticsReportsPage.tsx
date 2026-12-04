import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { api } from '../api';
import { Hospital, TransferRecommendation } from '../types';
import { Badge } from '../components/Badge';
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend, LineChart, Line
} from 'recharts';
import {
  BarChart3, Download, RefreshCw, Filter, Calendar,
  TrendingDown, ShieldAlert, ArrowRightLeft, FileSpreadsheet
} from 'lucide-react';

export const AnalyticsReportsPage: React.FC = () => {
  const { user, selectedHospitalId } = useAuth();
  const [hospitals, setHospitals] = useState<Hospital[]>([]);
  const [selectedFacility, setSelectedFacility] = useState<number | null>(selectedHospitalId);
  const [loading, setLoading] = useState(true);

  // Chart datasets from API
  const [categoryData, setCategoryData] = useState<any[]>([]);
  const [shortagesByCategory, setShortagesByCategory] = useState<any[]>([]);
  const [expiryTimeline, setExpiryTimeline] = useState<any[]>([]);
  const [demandSupply, setDemandSupply] = useState<any[]>([]);
  const [requestStatus, setRequestStatus] = useState<any[]>([]);
  const [transfers, setTransfers] = useState<TransferRecommendation[]>([]);

  const loadAnalytics = async () => {
    try {
      setLoading(true);
      const hospitalScope = user?.role === 'hospital_staff' ? user.organization_id || undefined : selectedFacility || undefined;

      const [catRes, shortRes, expRes, demRes, statusRes, transRes, hospRes] = await Promise.all([
        api.getCategoryDistribution(hospitalScope),
        api.getShortagesByCategory(hospitalScope),
        api.getExpiryTimeline(hospitalScope),
        api.getDemandVsSupply(),
        api.getRequestStatusBreakdown(hospitalScope),
        api.getTransferRecommendations(),
        api.getHospitals(),
      ]);

      setCategoryData(catRes);
      setShortagesByCategory(shortRes);
      setExpiryTimeline(expRes);
      setDemandSupply(demRes);
      setRequestStatus(statusRes);
      setTransfers(transRes);
      setHospitals(hospRes);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAnalytics();
  }, [selectedFacility, selectedHospitalId]);

  const PIE_COLORS = ['#0D9488', '#3A506B', '#D97706', '#0284C7', '#E11D48', '#8B5CF6'];

  return (
    <div className="space-y-6">
      {/* Title Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Health Supply Chain Analytics & Reporting</h1>
          <p className="text-xs text-slate-500 mt-1">
            Aggregated decision-support metrics, stockout frequency, and multi-facility supply-demand balance.
          </p>
        </div>

        {/* CSV Export Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          <a
            href={api.getInventoryCsvUrl()}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl border border-slate-300 text-slate-700 bg-white hover:bg-slate-50 transition-colors shadow-xs"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-teal-600" />
            Inventory CSV
          </a>
          <a
            href={api.getAlertsCsvUrl()}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl border border-slate-300 text-slate-700 bg-white hover:bg-slate-50 transition-colors shadow-xs"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-red-600" />
            Alerts CSV
          </a>
          <a
            href={api.getRequestsCsvUrl()}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl border border-slate-300 text-slate-700 bg-white hover:bg-slate-50 transition-colors shadow-xs"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-blue-600" />
            Requests CSV
          </a>
        </div>
      </div>

      {/* Facility Filter if Admin */}
      {user?.role === 'admin' && (
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="text-xs font-semibold text-slate-700">Analytics Scope:</span>
            <select
              value={selectedFacility || ''}
              onChange={(e) => setSelectedFacility(e.target.value ? Number(e.target.value) : null)}
              className="px-3 py-1.5 text-xs rounded-xl border border-slate-300 bg-white text-slate-700"
            >
              <option value="">National Overview (All 4 Demonstration Hospitals)</option>
              {hospitals.map((h) => (
                <option key={h.id} value={h.id}>{h.name}</option>
              ))}
            </select>
          </div>
          <button
            onClick={loadAnalytics}
            className="text-xs text-teal-600 font-semibold flex items-center gap-1 hover:text-teal-700"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Refresh Analytics
          </button>
        </div>
      )}

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Chart 1: Stock Usable by Category */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
          <div className="mb-4">
            <h3 className="font-bold text-slate-800 text-sm">Usable Inventory Units by Product Category</h3>
            <p className="text-xs text-slate-500">Real-time balances excluding expired and quarantined stock</p>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={categoryData} margin={{ top: 10, right: 10, left: -20, bottom: 25 }}>
                <XAxis dataKey="category" angle={-20} textAnchor="end" tick={{ fontSize: 9, fill: '#64748b' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip
                  formatter={(val: any) => [`${val} units`, 'Usable Stock']}
                  contentStyle={{ backgroundColor: '#0f172a', color: '#fff', borderRadius: '8px', fontSize: '12px' }}
                />
                <Bar dataKey="total_usable_stock" fill="#0D9488" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Chart 2: Shortages by Product Category */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
          <div className="mb-4">
            <h3 className="font-bold text-slate-800 text-sm">Active Shortage Alerts by Category</h3>
            <p className="text-xs text-slate-500">Critical stockouts vs low stock safety warnings</p>
          </div>
          <div className="h-64">
            {shortagesByCategory.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">
                No active shortages in selected facility scope.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={shortagesByCategory} margin={{ top: 10, right: 10, left: -20, bottom: 25 }}>
                  <XAxis dataKey="category" angle={-20} textAnchor="end" tick={{ fontSize: 9, fill: '#64748b' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                  <Tooltip contentStyle={{ backgroundColor: '#0f172a', color: '#fff', borderRadius: '8px', fontSize: '12px' }} />
                  <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '10px' }} />
                  <Bar dataKey="critical" name="Critical Shortage (Stockout / &le; Min)" fill="#EF4444" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="warning" name="Low Stock Warning (14d Burn)" fill="#D97706" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Chart 3: Hospital Demand vs Declared Supplier Availability */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
          <div className="mb-4">
            <h3 className="font-bold text-slate-800 text-sm">Hospital Demand Compared with Declared Supplier Availability</h3>
            <p className="text-xs text-slate-500">Highlights supply deficits and potential procurement bottlenecks</p>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={demandSupply} margin={{ top: 10, right: 10, left: -20, bottom: 25 }}>
                <XAxis dataKey="product_name" angle={-20} textAnchor="end" tick={{ fontSize: 9, fill: '#64748b' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip contentStyle={{ backgroundColor: '#0f172a', color: '#fff', borderRadius: '8px', fontSize: '12px' }} />
                <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '10px' }} />
                <Bar dataKey="requested" name="Requested by Hospitals" fill="#3A506B" radius={[4, 4, 0, 0]} />
                <Bar dataKey="declared_supply" name="Declared Supplier Availability" fill="#0D9488" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Chart 4: Request Status Breakdown */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
          <div className="mb-4">
            <h3 className="font-bold text-slate-800 text-sm">Requisition Status Distribution</h3>
            <p className="text-xs text-slate-500">Breakdown of hospital requests across procurement stages</p>
          </div>
          <div className="h-64 flex items-center justify-center">
            {requestStatus.length === 0 ? (
              <p className="text-xs text-slate-400">No requisition data available.</p>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={requestStatus}
                    cx="50%"
                    cy="50%"
                    innerRadius={50}
                    outerRadius={80}
                    paddingAngle={4}
                    dataKey="count"
                    nameKey="status"
                  >
                    {requestStatus.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={PIE_COLORS[index % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={{ backgroundColor: '#0f172a', color: '#fff', borderRadius: '8px', fontSize: '12px' }} />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {/* Avoidable Expiry Wastage Summary Table */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-3">
        <h3 className="font-bold text-slate-800 text-sm">
          Inter-Facility Transfer Feasibility Analysis (Avoidable Expiry Wastage)
        </h3>
        <p className="text-xs text-slate-500">
          Cross-institutional visibility allows authorized pharmacy directors to identify where impending stock expirations coincide with stockouts elsewhere.
        </p>

        {transfers.length === 0 ? (
          <p className="text-xs text-slate-400 py-4 italic">No matching transfer pairs identified in current dataset.</p>
        ) : (
          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-[10px] text-slate-500 uppercase border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-3">Product Name</th>
                  <th className="py-2.5 px-3">Origin Facility (Expiring)</th>
                  <th className="py-2.5 px-3">Batch & Days Left</th>
                  <th className="py-2.5 px-3">Destination Facility (Shortage)</th>
                  <th className="py-2.5 px-3 text-right">Recipient Stock vs Min</th>
                  <th className="py-2.5 px-3 text-right">Transfer Recommendation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {transfers.map((t, idx) => (
                  <tr key={idx} className="hover:bg-slate-50">
                    <td className="py-2.5 px-3 font-semibold text-slate-900">{t.product_name}</td>
                    <td className="py-2.5 px-3 text-slate-700">{t.donor_hospital_name}</td>
                    <td className="py-2.5 px-3 font-mono text-amber-700">
                      {t.donor_batch_number} ({t.days_until_expiry}d left)
                    </td>
                    <td className="py-2.5 px-3 text-red-700 font-medium">{t.recipient_hospital_name}</td>
                    <td className="py-2.5 px-3 text-right font-mono text-slate-600">
                      {t.recipient_current_stock} / {t.recipient_min_threshold}
                    </td>
                    <td className="py-2.5 px-3 text-right font-bold text-teal-800">
                      {t.suggested_transfer_quantity} units
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
