import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { api } from '../api';
import { Supplier, Product } from '../types';
import { Modal } from '../components/Modal';
import { Badge } from '../components/Badge';
import {
  Truck, Search, Phone, Mail, Edit3
} from 'lucide-react';

export const SupplierNetworkPage: React.FC = () => {
  const { user } = useAuth();
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  // Recommendation engine state
  const [selectedProductId, setSelectedProductId] = useState<number>(1);
  const [recommendations, setRecommendations] = useState<any[]>([]);
  const [recommendationsLoading, setRecommendationsLoading] = useState(false);

  // Edit Supplier Profile Modal
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [activeSupplier, setActiveSupplier] = useState<Supplier | null>(null);
  const [editForm, setEditForm] = useState({
    declared_availability_notes: '',
    lead_time_days: 3,
    min_order_value_usd: 150.0,
  });
  const [formMsg, setFormMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const loadData = async () => {
    try {
      setLoading(true);
      const [suppRes, prodRes] = await Promise.all([
        api.getSuppliers(undefined, search || undefined),
        api.getProducts(),
      ]);
      setSuppliers(suppRes);
      setProducts(prodRes);
      if (prodRes.length > 0) {
        setSelectedProductId(prodRes[0].id);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [search]);

  // Load recommendations when selected product changes
  useEffect(() => {
    async function fetchRecommendations() {
      if (!selectedProductId) return;
      try {
        setRecommendationsLoading(true);
        const res = await api.getSupplierRecommendations(selectedProductId);
        setRecommendations(res.suggested_suppliers);
      } catch (e) {
        console.error(e);
      } finally {
        setRecommendationsLoading(false);
      }
    }
    fetchRecommendations();
  }, [selectedProductId]);

  const openEdit = (supp: Supplier) => {
    setActiveSupplier(supp);
    setEditForm({
      declared_availability_notes: supp.declared_availability_notes || '',
      lead_time_days: supp.lead_time_days,
      min_order_value_usd: supp.min_order_value_usd,
    });
    setFormMsg(null);
    setIsEditModalOpen(true);
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSupplier) return;
    try {
      const res = await api.updateSupplierProfile(activeSupplier.id, editForm);
      setFormMsg({ type: 'success', text: res.message });
      setTimeout(() => {
        setIsEditModalOpen(false);
        loadData();
      }, 1200);
    } catch (err: any) {
      setFormMsg({ type: 'error', text: err.message });
    }
  };

  return (
    <div className="space-y-6">
      {/* Title Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Medical Supplier Network & Coordination</h1>
          <p className="text-xs text-slate-500 mt-1">
            Directory of licensed medical suppliers, declared product availability, and explainable sourcing match recommendations.
          </p>
        </div>
      </div>

      {/* Sourcing Match Engine Box (Explainable Recommendations) */}
      <div className="bg-white/70 text-slate-900 p-5 rounded-xl border border-slate-300/80 shadow-sm backdrop-blur-xl space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Truck className="w-5 h-5 text-teal-800" />
            <div>
              <h2 className="text-base font-bold">Supplier matches</h2>
              <p className="text-sm text-slate-600">
                Matches use declared product categories and delivery lead times. Confirm availability with the supplier.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-sm text-slate-700 whitespace-nowrap">Product:</span>
            <select
              value={selectedProductId}
              onChange={(e) => setSelectedProductId(Number(e.target.value))}
              className="min-h-11 px-3 py-1.5 text-sm rounded-md bg-white text-slate-900 border border-slate-300 focus:outline-none focus:border-teal-800"
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>{p.name} ({p.category})</option>
              ))}
            </select>
          </div>
        </div>

        {/* Suggested Suppliers Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2">
          {recommendationsLoading ? (
            <div className="col-span-3 text-sm text-slate-600 py-4" role="status">Checking supplier matches…</div>
          ) : recommendations.length === 0 ? (
            <div className="col-span-3 text-sm text-slate-600 py-4">No sample suppliers match this product category.</div>
          ) : (
            recommendations.map((rec, i) => (
              <div key={i} className="bg-white/70 rounded-lg p-3.5 border border-slate-300 text-sm space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-teal-900">{rec.supplier_name}</span>
                  <span className="text-xs font-mono px-2 py-1 rounded bg-slate-100 text-slate-700 border border-slate-300">
                    Lead: {rec.lead_time_days} days
                  </span>
                </div>
                <p className="text-sm text-slate-700 leading-relaxed bg-slate-50/85 p-2.5 rounded-md border border-slate-200">
                  "{rec.recommendation_reason}"
                </p>
                <div className="flex items-center justify-between text-xs text-slate-600 pt-2 border-t border-slate-200">
                  <span>Min Order: ${rec.min_order_value_usd}</span>
                  <span className="font-mono">{rec.contact_phone}</span>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Suppliers Directory Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search supplier name or category..."
              className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-600"
            />
          </div>
          <span className="text-xs text-slate-400 font-mono">
            {suppliers.length} registered demonstration suppliers
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 uppercase text-[11px] font-semibold border-b border-slate-200 tracking-wider">
              <tr>
                <th className="py-3 px-4">Supplier Name</th>
                <th className="py-3 px-4">Categories Supplied</th>
                <th className="py-3 px-4 text-center">Lead Time</th>
                <th className="py-3 px-4 text-right">Min Order</th>
                <th className="py-3 px-4">Contact Person</th>
                <th className="py-3 px-4">Contact Details</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {suppliers.map((s) => (
                <tr key={s.id} className="hover:bg-slate-50/70 transition-colors">
                  <td className="py-3 px-4">
                    <span className="font-bold text-slate-900 block">{s.name}</span>
                    <span className="text-[10px] text-slate-400 font-mono">{s.code}</span>
                  </td>
                  <td className="py-3 px-4 max-w-xs">
                    <span className="text-slate-600 line-clamp-2">{s.categories_supplied}</span>
                    {s.declared_availability_notes && (
                      <span className="text-[10px] text-teal-700 block italic mt-0.5">
                        "{s.declared_availability_notes}"
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-4 text-center">
                    <Badge label={`${s.lead_time_days} Days`} variant="blue" size="sm" />
                  </td>
                  <td className="py-3 px-4 text-right font-mono font-bold text-slate-800">
                    ${s.min_order_value_usd.toFixed(2)}
                  </td>
                  <td className="py-3 px-4 font-medium text-slate-800">{s.contact_name}</td>
                  <td className="py-3 px-4 text-slate-600 space-y-0.5">
                    <div className="flex items-center gap-1 font-mono">
                      <Phone className="w-3 h-3 text-slate-400" /> {s.contact_phone}
                    </div>
                    <div className="flex items-center gap-1 font-mono text-[11px]">
                      <Mail className="w-3 h-3 text-slate-400" /> {s.contact_email}
                    </div>
                  </td>
                  <td className="py-3 px-4 text-right">
                    {(user?.role === 'admin' || (user?.role === 'supplier' && user.organization_id === s.id)) && (
                      <button
                        onClick={() => openEdit(s)}
                        className="px-2.5 py-1 text-xs font-semibold rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1"
                      >
                        <Edit3 className="w-3 h-3" /> Edit
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal: Edit Supplier Profile */}
      <Modal
        isOpen={isEditModalOpen}
        onClose={() => setIsEditModalOpen(false)}
        title={`Update Supplier Profile: ${activeSupplier?.name}`}
      >
        <form onSubmit={handleEditSubmit} className="space-y-4">
          {formMsg && (
            <div className={`p-3 rounded-lg text-xs ${formMsg.type === 'success' ? 'bg-teal-50 text-teal-800' : 'bg-red-50 text-red-800'}`}>
              {formMsg.text}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Estimated Lead Time (Days)</label>
              <input
                type="number"
                min={1}
                required
                value={editForm.lead_time_days}
                onChange={(e) => setEditForm({ ...editForm, lead_time_days: Number(e.target.value) })}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 font-bold"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Minimum Order Value (USD)</label>
              <input
                type="number"
                min={0}
                required
                value={editForm.min_order_value_usd}
                onChange={(e) => setEditForm({ ...editForm, min_order_value_usd: parseFloat(e.target.value) || 0 })}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 font-bold"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Declared Product Availability Notes</label>
            <textarea
              rows={3}
              value={editForm.declared_availability_notes}
              onChange={(e) => setEditForm({ ...editForm, declared_availability_notes: e.target.value })}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300"
              placeholder="e.g. Weekly refrigerated deliveries operating in Harare & Bulawayo..."
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setIsEditModalOpen(false)}
              className="px-4 py-2 text-xs font-medium rounded-lg text-slate-600 hover:bg-slate-100"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-teal-600 hover:bg-teal-700 text-white shadow-xs"
            >
              Save Profile Updates
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
