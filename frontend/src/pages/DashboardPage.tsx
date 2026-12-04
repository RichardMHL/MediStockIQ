import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { api } from '../api';
import { DashboardStats, Alert, SupplyRequest } from '../types';
import { StatCard } from '../components/StatCard';
import { Badge } from '../components/Badge';
import {
  Package, AlertTriangle, AlertOctagon, Clock, ShoppingBag,
  TrendingDown, ShieldAlert, ArrowUpRight, RefreshCw, PlusCircle,
  Truck, CheckCircle, FileText
} from 'lucide-react';
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend
} from 'recharts';

interface DashboardPageProps {
  onNavigate: (tab: string) => void;
  onOpenReceiptModal?: () => void;
  onOpenIssueModal?: () => void;
  onOpenRequestModal?: () => void;
}

export const DashboardPage: React.FC<DashboardPageProps> = ({
  onNavigate,
  onOpenReceiptModal,
  onOpenIssueModal,
  onOpenRequestModal,
}) => {
  const { user, selectedHospitalId } = useAuth();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [requests, setRequests] = useState<SupplyRequest[]>([]);
  const [categoryData, setCategoryData] = useState<any[]>([]);
  const [expiryData, setExpiryData] = useState<any[]>([]);
  const [demandSupplyData, setDemandSupplyData] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [recalculating, setRecalculating] = useState(false);

  const loadDashboardData = async () => {
    try {
      setLoading(true);
      const hospitalScope = user?.role === 'hospital_staff' ? user.organization_id || undefined : selectedHospitalId || undefined;

      const [statsRes, alertsRes, reqsRes, catRes, expRes, demSuppRes] = await Promise.all([
        api.getDashboardSummary(hospitalScope),
        api.getAlerts({ hospital_id: hospitalScope, is_resolved: false }),
        api.getRequests({ hospital_id: hospitalScope }),
        api.getCategoryDistribution(hospitalScope),
        api.getExpiryTimeline(hospitalScope),
        api.getDemandVsSupply(),
      ]);

      setStats(statsRes);
      setAlerts(alertsRes.slice(0, 5));
      setRequests(reqsRes.slice(0, 5));
      setCategoryData(catRes);
      setExpiryData(expRes);
      setDemandSupplyData(demSuppRes);
    } catch (e) {
      console.error('Failed to load dashboard data', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboardData();
  }, [selectedHospitalId, user]);

  const handleRecalculate = async () => {
    setRecalculating(true);
    try {
      await api.recalculateAlerts();
      await loadDashboardData();
    } catch (e) {
      console.error(e);
    } finally {
      setRecalculating(false);
    }
  };

  // Pie chart colors for stock health
  const PIE_COLORS = ['#0D9488', '#D97706', '#EF4444', '#7F1D1D'];
  const stockHealthData = [
    { name: 'Adequate Stock', value: Math.max(0, (stats?.total_products_tracked || 0) - (stats?.products_below_threshold || 0) - (stats?.stockouts_count || 0)) },
    { name: 'Below Threshold', value: stats?.products_below_threshold || 0 },
    { name: 'Complete Stockout', value: stats?.stockouts_count || 0 },
  ];

  return (
    <div className="space-y-6">
      {/* Header bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            {user?.role === 'hospital_staff' ? 'Hospital inventory overview' : 'Supply coordination overview'}
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Sample facility and supply records for demonstration. This view is not connected to live inventory.
          </p>
        </div>

        {/* Quick action buttons */}
        <div className="flex flex-wrap items-center gap-2">
          {user?.role !== 'sponsor' && (
            <button
              onClick={handleRecalculate}
              disabled={recalculating}
              className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-xl border border-slate-300 text-slate-700 bg-white hover:bg-slate-50 transition-colors shadow-xs"
              title="Force re-evaluate shortage and expiry rules on live inventory"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-teal-600 ${recalculating ? 'animate-spin' : ''}`} />
              {recalculating ? 'Evaluating Rules...' : 'Re-evaluate Rules'}
            </button>
          )}

          {(user?.role === 'hospital_staff' || user?.role === 'admin') && (
            <>
              {onOpenReceiptModal && (
                <button
                  onClick={onOpenReceiptModal}
                  className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl bg-teal-600 hover:bg-teal-700 text-white transition-colors shadow-xs"
                >
                  <PlusCircle className="w-3.5 h-3.5" />
                  Receive Stock
                </button>
              )}
              {onOpenRequestModal && (
                <button
                  onClick={onOpenRequestModal}
                  className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl bg-navy-900 hover:bg-navy-800 text-white transition-colors shadow-xs"
                >
                  <ShoppingBag className="w-3.5 h-3.5" />
                  New Requisition
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {/* 8 Primary Executive Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Total Products"
          value={stats?.total_products_tracked ?? '--'}
          subtext="Catalogued essential lines"
          icon={<Package className="w-5 h-5" />}
          variant="default"
          onClick={() => onNavigate('inventory')}
        />
        <StatCard
          title="Usable Stock Units"
          value={stats?.total_stock_units.toLocaleString() ?? '--'}
          subtext="Excludes expired batches"
          icon={<CheckCircle className="w-5 h-5" />}
          variant="success"
          onClick={() => onNavigate('inventory')}
        />
        <StatCard
          title="Below Threshold"
          value={stats?.products_below_threshold ?? '--'}
          subtext="Safety buffer breached"
          icon={<AlertTriangle className="w-5 h-5" />}
          variant="warning"
          onClick={() => onNavigate('alerts')}
        />
        <StatCard
          title="Stockouts (Zero)"
          value={stats?.stockouts_count ?? '--'}
          subtext="Immediate clinical stockout"
          icon={<AlertOctagon className="w-5 h-5" />}
          variant="danger"
          onClick={() => onNavigate('alerts')}
        />
        <StatCard
          title="Expiring <= 90 Days"
          value={stats?.products_expiring_soon.toLocaleString() ?? '--'}
          subtext="Actionable FEFO window"
          icon={<Clock className="w-5 h-5" />}
          variant="warning"
          onClick={() => onNavigate('expiry')}
        />
        <StatCard
          title="Expired Stock"
          value={stats?.products_expired.toLocaleString() ?? '--'}
          subtext="Quarantined from dispensing"
          icon={<ShieldAlert className="w-5 h-5" />}
          variant="danger"
          onClick={() => onNavigate('expiry')}
        />
        <StatCard
          title="Open Requisitions"
          value={stats?.open_requests_count ?? '--'}
          subtext="Submitted or under review"
          icon={<ShoppingBag className="w-5 h-5" />}
          variant="info"
          onClick={() => onNavigate('requests')}
        />
        <StatCard
          title="Supply Deficit Gaps"
          value={stats?.potential_supply_gaps_count ?? '--'}
          subtext="Unmet supplier availability"
          icon={<TrendingDown className="w-5 h-5" />}
          variant="danger"
          onClick={() => onNavigate('sponsors')}
        />
      </div>

      {/* Interactive Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Chart 1: Stock Usable by Category */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-bold text-slate-800 text-sm">Usable Inventory Units by Category</h3>
              <p className="text-xs text-slate-500">Distribution across essential therapeutic and consumable groups</p>
            </div>
            <button
              onClick={() => onNavigate('inventory')}
              className="text-xs text-teal-600 hover:text-teal-700 font-semibold flex items-center gap-1"
            >
              View Inventory <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={categoryData} margin={{ top: 10, right: 10, left: -20, bottom: 25 }}>
                <XAxis dataKey="category" angle={-25} textAnchor="end" interval={0} tick={{ fontSize: 10, fill: '#64748b' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip
                  formatter={(value: any) => [`${value} units`, 'Usable Stock']}
                  contentStyle={{ backgroundColor: '#0f172a', color: '#fff', borderRadius: '8px', fontSize: '12px' }}
                />
                <Bar dataKey="total_usable_stock" fill="#0D9488" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Chart 2: Expiry Risk Timeline */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-bold text-slate-800 text-sm">Batch Expiry Monitoring Timeline</h3>
              <p className="text-xs text-slate-500">Quantities grouped by expiration horizon</p>
            </div>
            <button
              onClick={() => onNavigate('expiry')}
              className="text-xs text-teal-600 hover:text-teal-700 font-semibold flex items-center gap-1"
            >
              Expiry Details <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={expiryData} margin={{ top: 10, right: 10, left: -20, bottom: 25 }}>
                <XAxis dataKey="timeframe" angle={-15} textAnchor="end" tick={{ fontSize: 10, fill: '#64748b' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip
                  formatter={(value: any) => [`${value} units`, 'Quantity']}
                  contentStyle={{ backgroundColor: '#0f172a', color: '#fff', borderRadius: '8px', fontSize: '12px' }}
                />
                <Bar dataKey="units" fill="#D97706" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Chart 3: Demand vs Declared Supplier Availability */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-bold text-slate-800 text-sm">Hospital Demand vs Declared Supplier Supply</h3>
              <p className="text-xs text-slate-500">Requested quantities vs supplier accepted availability</p>
            </div>
            <button
              onClick={() => onNavigate('requests')}
              className="text-xs text-teal-600 hover:text-teal-700 font-semibold flex items-center gap-1"
            >
              All Requests <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={demandSupplyData} margin={{ top: 10, right: 10, left: -20, bottom: 25 }}>
                <XAxis dataKey="product_name" angle={-20} textAnchor="end" tick={{ fontSize: 9, fill: '#64748b' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip contentStyle={{ backgroundColor: '#0f172a', color: '#fff', borderRadius: '8px', fontSize: '12px' }} />
                <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '10px' }} />
                <Bar dataKey="requested" name="Requested Qty" fill="#3A506B" radius={[4, 4, 0, 0]} />
                <Bar dataKey="declared_supply" name="Declared Supplier Supply" fill="#0D9488" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Chart 4: Overall Stock Status Distribution (Donut) */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-bold text-slate-800 text-sm">Inventory Safety Status Breakdown</h3>
              <p className="text-xs text-slate-500">Distribution of product lines according to safety thresholds</p>
            </div>
          </div>
          <div className="h-64 flex items-center justify-center">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={stockHealthData}
                  cx="50%"
                  cy="50%"
                  innerRadius={60}
                  outerRadius={85}
                  paddingAngle={5}
                  dataKey="value"
                >
                  {stockHealthData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={PIE_COLORS[index % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip contentStyle={{ backgroundColor: '#0f172a', color: '#fff', borderRadius: '8px', fontSize: '12px' }} />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Two Column Feeds: Recent Alerts & Recent Supply Requests */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent Alerts Feed */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <AlertOctagon className="w-4 h-4 text-red-600" />
              <h3 className="font-bold text-slate-800 text-sm">System-Generated Shortage Alerts</h3>
            </div>
            <button
              onClick={() => onNavigate('alerts')}
              className="text-xs text-teal-600 hover:text-teal-700 font-semibold flex items-center gap-1"
            >
              View All ({alerts.length}) <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="space-y-3">
            {alerts.length === 0 ? (
              <p className="text-xs text-slate-400 py-4 text-center">No active shortage alerts.</p>
            ) : (
              alerts.map((alert) => (
                <div
                  key={alert.id}
                  onClick={() => onNavigate('alerts')}
                  className="p-3 rounded-xl border border-slate-200 hover:border-slate-300 hover:bg-slate-50/50 cursor-pointer transition-all text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-semibold text-slate-800 line-clamp-1">{alert.message}</p>
                    <Badge label={alert.severity} variant={alert.severity === 'CRITICAL' ? 'red' : 'amber'} size="sm" />
                  </div>
                  <p className="text-slate-500 mt-1 line-clamp-2">{alert.explanation}</p>
                  <div className="flex items-center justify-between mt-2 pt-2 border-t border-slate-100 text-[11px] text-slate-400">
                    <span>{alert.hospital_name}</span>
                    <span>{new Date(alert.created_at).toLocaleDateString()}</span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Recent Requests Feed */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <ShoppingBag className="w-4 h-4 text-blue-600" />
              <h3 className="font-bold text-slate-800 text-sm">Recent Supply Requisitions</h3>
            </div>
            <button
              onClick={() => onNavigate('requests')}
              className="text-xs text-teal-600 hover:text-teal-700 font-semibold flex items-center gap-1"
            >
              View All ({requests.length}) <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="space-y-3">
            {requests.length === 0 ? (
              <p className="text-xs text-slate-400 py-4 text-center">No supply requisitions recorded.</p>
            ) : (
              requests.map((req) => (
                <div
                  key={req.id}
                  onClick={() => onNavigate('requests')}
                  className="p-3 rounded-xl border border-slate-200 hover:border-slate-300 hover:bg-slate-50/50 cursor-pointer transition-all text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="font-mono font-semibold text-slate-800">{req.request_number}</span>
                      <p className="text-slate-500 mt-0.5">{req.hospital_name}</p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Badge label={req.priority} size="sm" />
                      <Badge label={req.status} size="sm" />
                    </div>
                  </div>
                  <p className="text-slate-600 mt-1.5 line-clamp-1 italic">"{req.reason}"</p>
                  <div className="flex items-center justify-between mt-2 pt-2 border-t border-slate-100 text-[11px] text-slate-400">
                    <span>Est. Cost: ${req.estimated_cost_usd.toFixed(2)}</span>
                    <span>{new Date(req.created_at).toLocaleDateString()}</span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
