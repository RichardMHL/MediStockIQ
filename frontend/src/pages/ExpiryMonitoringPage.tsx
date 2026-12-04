import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { api } from '../api';
import { InventoryItem, TransferRecommendation, Hospital } from '../types';
import { Badge } from '../components/Badge';
import {
  Clock, ShieldAlert, AlertTriangle, ArrowRightLeft,
  Calendar, CheckCircle, Info, Building2
} from 'lucide-react';

export const ExpiryMonitoringPage: React.FC = () => {
  const { user, selectedHospitalId } = useAuth();
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [transfers, setTransfers] = useState<TransferRecommendation[]>([]);
  const [hospitals, setHospitals] = useState<Hospital[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedHorizon, setSelectedHorizon] = useState('All');
  const [selectedFacility, setSelectedFacility] = useState<number | null>(selectedHospitalId);

  const loadData = async () => {
    try {
      setLoading(true);
      const hospitalScope = user?.role === 'hospital_staff' ? user.organization_id || undefined : selectedFacility || undefined;

      const [invRes, transfersRes, hospRes] = await Promise.all([
        api.getInventory({ hospital_id: hospitalScope }),
        api.getTransferRecommendations(),
        api.getHospitals(),
      ]);

      setInventory(invRes);
      setTransfers(transfersRes);
      setHospitals(hospRes);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [selectedFacility, selectedHospitalId]);

  // Flatten batches for batch-level table
  const allBatches: {
    batchId: number;
    batchNumber: string;
    productName: string;
    category: string;
    unit: string;
    hospitalName: string;
    quantity: number;
    expiryDate: string | null;
    status: string;
    storageLocation: string;
    daysRemaining: number | null;
  }[] = [];

  const now = new Date();

  inventory.forEach((inv) => {
    inv.batches.forEach((b) => {
      let daysRemaining: number | null = null;
      if (b.expiry_date) {
        const exp = new Date(b.expiry_date);
        daysRemaining = Math.ceil((exp.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
      }

      allBatches.push({
        batchId: b.id,
        batchNumber: b.batch_number,
        productName: inv.product.name,
        category: inv.product.category,
        unit: inv.product.unit_of_measure,
        hospitalName: inv.hospital_name || 'Hospital',
        quantity: b.quantity,
        expiryDate: b.expiry_date || null,
        status: b.status,
        storageLocation: b.storage_location,
        daysRemaining,
      });
    });
  });

  // Filter batches by selected horizon
  const filteredBatches = allBatches.filter((b) => {
    if (selectedHorizon === 'Expired') return b.daysRemaining !== null && b.daysRemaining < 0;
    if (selectedHorizon === '30') return b.daysRemaining !== null && b.daysRemaining >= 0 && b.daysRemaining <= 30;
    if (selectedHorizon === '60') return b.daysRemaining !== null && b.daysRemaining > 30 && b.daysRemaining <= 60;
    if (selectedHorizon === '90') return b.daysRemaining !== null && b.daysRemaining > 60 && b.daysRemaining <= 90;
    if (selectedHorizon === 'NoExpiry') return b.expiryDate === null;
    return true;
  });

  // Totals affected
  const totalExpiredUnits = allBatches
    .filter((b) => b.daysRemaining !== null && b.daysRemaining < 0)
    .reduce((sum, b) => sum + b.quantity, 0);

  const totalExpiring30Units = allBatches
    .filter((b) => b.daysRemaining !== null && b.daysRemaining >= 0 && b.daysRemaining <= 30)
    .reduce((sum, b) => sum + b.quantity, 0);

  const totalExpiring60Units = allBatches
    .filter((b) => b.daysRemaining !== null && b.daysRemaining > 30 && b.daysRemaining <= 60)
    .reduce((sum, b) => sum + b.quantity, 0);

  return (
    <div className="space-y-6">
      {/* Title Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Medical Expiry & Wastage Monitoring</h1>
          <p className="text-xs text-slate-500 mt-1">
            Track batch expiration dates, exclude expired items from usable stock, and discover inter-hospital transfer opportunities.
          </p>
        </div>
      </div>

      {/* Metrics Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-4 rounded-xl border border-red-200 bg-red-50/20 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-red-700">Expired Stock (Quarantined)</p>
            <p className="text-2xl font-bold text-red-900 mt-1">{totalExpiredUnits.toLocaleString()}</p>
            <p className="text-[11px] text-red-600 mt-0.5">Excluded from usable dispensing balance</p>
          </div>
          <ShieldAlert className="w-8 h-8 text-red-500" />
        </div>

        <div className="bg-white p-4 rounded-xl border border-amber-200 bg-amber-50/20 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-amber-700">Expiring Within 30 Days</p>
            <p className="text-2xl font-bold text-amber-900 mt-1">{totalExpiring30Units.toLocaleString()}</p>
            <p className="text-[11px] text-amber-600 mt-0.5">Priority FEFO dispensing recommended</p>
          </div>
          <Clock className="w-8 h-8 text-amber-500" />
        </div>

        <div className="bg-white p-4 rounded-xl border border-blue-200 bg-blue-50/20 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-blue-700">Expiring 31-60 Days</p>
            <p className="text-2xl font-bold text-blue-900 mt-1">{totalExpiring60Units.toLocaleString()}</p>
            <p className="text-[11px] text-blue-600 mt-0.5">Early review for inter-hospital transfer</p>
          </div>
          <Calendar className="w-8 h-8 text-blue-500" />
        </div>
      </div>

      {/* Inter-Hospital Transfer Recommendations Section (Critical Requirement) */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
        <div className="flex items-center gap-2">
          <ArrowRightLeft className="w-5 h-5 text-teal-600" />
          <div>
            <h3 className="font-bold text-slate-800 text-sm">
              Authorised Inter-Facility Stock Transfer Recommendations
            </h3>
            <p className="text-xs text-slate-500">
              System identifies medicines approaching expiry at one hospital while another hospital is in a critical shortage.
            </p>
          </div>
        </div>

        {transfers.length === 0 ? (
          <div className="p-6 rounded-xl border border-dashed border-slate-200 text-center text-xs text-slate-500">
            No inter-hospital transfer opportunities currently recommended based on active shortage balances.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {transfers.map((t, idx) => (
              <div key={idx} className="p-4 rounded-xl border border-teal-200 bg-teal-50/20 shadow-xs space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="font-bold text-sm text-slate-900">{t.product_name}</span>
                    <span className="text-[11px] text-slate-500 block font-mono">Batch: {t.donor_batch_number}</span>
                  </div>
                  <Badge label={`${t.batch_quantity} units expiring in ${t.days_until_expiry}d`} variant="amber" />
                </div>

                <div className="flex items-center gap-3 text-xs bg-white p-2.5 rounded-lg border border-slate-200">
                  <div className="flex-1">
                    <span className="text-[10px] text-slate-400 uppercase font-semibold">Origin (Donor):</span>
                    <p className="font-semibold text-slate-800">{t.donor_hospital_name}</p>
                  </div>
                  <ArrowRightLeft className="w-4 h-4 text-teal-600 shrink-0" />
                  <div className="flex-1">
                    <span className="text-[10px] text-slate-400 uppercase font-semibold">Recipient (Shortage):</span>
                    <p className="font-semibold text-red-700">{t.recipient_hospital_name}</p>
                    <p className="text-[10px] text-slate-500 font-mono">Stock: {t.recipient_current_stock} / Min: {t.recipient_min_threshold}</p>
                  </div>
                </div>

                <div className="text-xs text-slate-600 bg-teal-50/60 p-2.5 rounded-lg border border-teal-100/80 leading-relaxed">
                  <p className="font-semibold text-teal-900 mb-1 flex items-center gap-1">
                    <Info className="w-3.5 h-3.5 text-teal-700" />
                    Recommendation Logic:
                  </p>
                  {t.recommendation_reason}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Batch Level Expiry Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        {/* Table Filters */}
        <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-xs font-medium text-slate-600">Filter Expiry Horizon:</span>
            <select
              value={selectedHorizon}
              onChange={(e) => setSelectedHorizon(e.target.value)}
              className="px-3 py-1.5 text-xs rounded-xl border border-slate-300 bg-white text-slate-700"
            >
              <option value="All">All Registered Batches</option>
              <option value="Expired">Already Expired (Past Date)</option>
              <option value="30">Expiring in &le; 30 Days (Urgent)</option>
              <option value="60">Expiring in 31 - 60 Days (Warning)</option>
              <option value="90">Expiring in 61 - 90 Days (Advisory)</option>
              <option value="NoExpiry">No Expiry Date (Non-expirable)</option>
            </select>

            {user?.role === 'admin' && (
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
            )}
          </div>
          <span className="text-xs text-slate-400 font-mono">
            Showing {filteredBatches.length} batch records
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 uppercase text-[11px] font-semibold border-b border-slate-200 tracking-wider">
              <tr>
                <th className="py-3 px-4">Batch Number</th>
                <th className="py-3 px-4">Medical Product</th>
                <th className="py-3 px-4">Hospital Facility</th>
                <th className="py-3 px-4 text-right">Physical Quantity</th>
                <th className="py-3 px-4">Storage Location</th>
                <th className="py-3 px-4">Expiry Date</th>
                <th className="py-3 px-4 text-right">Time to Expiry</th>
                <th className="py-3 px-4 text-center">Batch Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {filteredBatches.map((b) => {
                const isExpired = b.daysRemaining !== null && b.daysRemaining < 0;
                const isUrgent = b.daysRemaining !== null && b.daysRemaining >= 0 && b.daysRemaining <= 30;

                return (
                  <tr
                    key={b.batchId}
                    className={`hover:bg-slate-50/70 transition-colors ${
                      isExpired ? 'bg-red-50/40 text-red-950 font-medium' : isUrgent ? 'bg-amber-50/30' : ''
                    }`}
                  >
                    <td className="py-3 px-4 font-mono font-semibold">{b.batchNumber}</td>
                    <td className="py-3 px-4">
                      <span className="font-medium text-slate-900 block">{b.productName}</span>
                      <span className="text-[10px] text-slate-500">{b.category}</span>
                    </td>
                    <td className="py-3 px-4 text-slate-600">{b.hospitalName}</td>
                    <td className="py-3 px-4 text-right font-bold">
                      {b.quantity.toLocaleString()} <span className="text-[10px] font-normal text-slate-500">{b.unit}</span>
                    </td>
                    <td className="py-3 px-4 text-slate-500">{b.storageLocation}</td>
                    <td className="py-3 px-4 font-medium">
                      {b.expiryDate ? new Date(b.expiryDate).toLocaleDateString() : 'N/A'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-medium">
                      {b.daysRemaining !== null ? (
                        <span className={isExpired ? 'text-red-600 font-bold' : isUrgent ? 'text-amber-600 font-bold' : 'text-slate-700'}>
                          {isExpired ? `Expired (${Math.abs(b.daysRemaining)}d ago)` : `${b.daysRemaining} days`}
                        </span>
                      ) : (
                        <span className="text-slate-400">Non-expirable</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-center">
                      <Badge
                        label={isExpired ? 'EXPIRED' : isUrgent ? 'EXPIRING 30D' : b.status.toUpperCase()}
                        variant={isExpired ? 'red' : isUrgent ? 'amber' : 'emerald'}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
