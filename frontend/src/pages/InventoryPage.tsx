import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { api } from '../api';
import { InventoryItem, Product, Hospital, StockMovement } from '../types';
import { Badge } from '../components/Badge';
import { Modal } from '../components/Modal';
import {
  Package, Search, Filter, Plus, ArrowDownLeft, ArrowUpRight,
  Sliders, History, ChevronRight, ChevronDown, AlertTriangle,
  CheckCircle, Download, RefreshCw
} from 'lucide-react';

export const InventoryPage: React.FC = () => {
  const { user, selectedHospitalId } = useAuth();
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [hospitals, setHospitals] = useState<Hospital[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [selectedStatus, setSelectedStatus] = useState('All');
  const [selectedFacility, setSelectedFacility] = useState<number | null>(selectedHospitalId);

  // Expanded batch rows
  const [expandedRow, setExpandedRow] = useState<number | null>(null);

  // Modals state
  const [isReceiptModalOpen, setIsReceiptModalOpen] = useState(false);
  const [isIssueModalOpen, setIsIssueModalOpen] = useState(false);
  const [isAdjustmentModalOpen, setIsAdjustmentModalOpen] = useState(false);
  const [isThresholdModalOpen, setIsThresholdModalOpen] = useState(false);
  const [isHistoryModalOpen, setIsHistoryModalOpen] = useState(false);

  // Selected item for modals
  const [activeItem, setActiveItem] = useState<InventoryItem | null>(null);
  const [movements, setMovements] = useState<StockMovement[]>([]);

  // Form states
  const [receiptForm, setReceiptForm] = useState({
    hospital_id: 1,
    product_id: 1,
    batch_number: '',
    quantity: 50,
    expiry_date: '',
    storage_location: 'Main Pharmacy Store Shelf A',
    reason: 'Standard Supplier Replenishment',
  });

  const [issueForm, setIssueForm] = useState({
    hospital_id: 1,
    product_id: 1,
    batch_id: undefined as number | undefined,
    quantity: 10,
    recipient_department: 'Outpatient Dispensary',
    reason: 'Prescription dispensing to wards',
  });

  const [adjustmentForm, setAdjustmentForm] = useState({
    hospital_id: 1,
    product_id: 1,
    adjusted_usable_stock: 0,
    reason: 'Routine physical count verification',
  });

  const [thresholdForm, setThresholdForm] = useState({
    min_stock_threshold: 40,
    target_stock_level: 160,
    avg_daily_consumption: 5.0,
  });

  const [formMsg, setFormMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const loadData = async () => {
    try {
      setLoading(true);
      const hospitalScope = user?.role === 'hospital_staff' ? user.organization_id || undefined : selectedFacility || undefined;

      const [invRes, prodRes, hospRes, catRes] = await Promise.all([
        api.getInventory({
          hospital_id: hospitalScope,
          category: selectedCategory !== 'All' ? selectedCategory : undefined,
          stock_status: selectedStatus !== 'All' ? selectedStatus : undefined,
          search: search || undefined,
        }),
        api.getProducts(),
        api.getHospitals(),
        api.getCategories(),
      ]);

      setInventory(invRes);
      setProducts(prodRes);
      setHospitals(hospRes);
      setCategories(catRes);

      if (user?.role === 'hospital_staff' && user.organization_id) {
        setReceiptForm((prev) => ({ ...prev, hospital_id: user.organization_id! }));
        setIssueForm((prev) => ({ ...prev, hospital_id: user.organization_id! }));
        setAdjustmentForm((prev) => ({ ...prev, hospital_id: user.organization_id! }));
      }
    } catch (e: any) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [selectedCategory, selectedStatus, selectedFacility, selectedHospitalId]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    loadData();
  };

  const openReceiptFor = (item: InventoryItem) => {
    setActiveItem(item);
    setReceiptForm({
      hospital_id: item.hospital_id,
      product_id: item.product_id,
      batch_number: `BAT-${item.product.code.slice(0, 5)}-${Math.floor(100 + Math.random() * 900)}`,
      quantity: 50,
      expiry_date: '',
      storage_location: 'Main Pharmacy Store',
      reason: 'Scheduled Procurement Delivery',
    });
    setFormMsg(null);
    setIsReceiptModalOpen(true);
  };

  const openIssueFor = (item: InventoryItem) => {
    setActiveItem(item);
    setIssueForm({
      hospital_id: item.hospital_id,
      product_id: item.product_id,
      batch_id: undefined,
      quantity: Math.min(10, item.current_usable_stock || 1),
      recipient_department: 'Inpatient Ward / Acute Care',
      reason: 'Clinical Dispensing',
    });
    setFormMsg(null);
    setIsIssueModalOpen(true);
  };

  const openAdjustmentFor = (item: InventoryItem) => {
    setActiveItem(item);
    setAdjustmentForm({
      hospital_id: item.hospital_id,
      product_id: item.product_id,
      adjusted_usable_stock: item.current_usable_stock,
      reason: 'Physical Audit Reconciliation',
    });
    setFormMsg(null);
    setIsAdjustmentModalOpen(true);
  };

  const openThresholdsFor = (item: InventoryItem) => {
    setActiveItem(item);
    setThresholdForm({
      min_stock_threshold: item.min_stock_threshold,
      target_stock_level: item.target_stock_level,
      avg_daily_consumption: item.avg_daily_consumption || 1.0,
    });
    setFormMsg(null);
    setIsThresholdModalOpen(true);
  };

  const openHistory = async (item?: InventoryItem) => {
    try {
      const history = await api.getMovements({
        hospital_id: item ? item.hospital_id : selectedFacility || undefined,
        product_id: item ? item.product_id : undefined,
      });
      setMovements(history);
      setIsHistoryModalOpen(true);
    } catch (e) {
      console.error(e);
    }
  };

  // Submit Handlers
  const handleReceiptSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await api.recordReceipt(receiptForm);
      setFormMsg({ type: 'success', text: res.message });
      setTimeout(() => {
        setIsReceiptModalOpen(false);
        loadData();
      }, 1200);
    } catch (err: any) {
      setFormMsg({ type: 'error', text: err.message });
    }
  };

  const handleIssueSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await api.recordIssue(issueForm);
      setFormMsg({ type: 'success', text: res.message });
      setTimeout(() => {
        setIsIssueModalOpen(false);
        loadData();
      }, 1200);
    } catch (err: any) {
      setFormMsg({ type: 'error', text: err.message });
    }
  };

  const handleAdjustmentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await api.recordAdjustment(adjustmentForm);
      setFormMsg({ type: 'success', text: res.message });
      setTimeout(() => {
        setIsAdjustmentModalOpen(false);
        loadData();
      }, 1200);
    } catch (err: any) {
      setFormMsg({ type: 'error', text: err.message });
    }
  };

  const handleThresholdSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeItem) return;
    try {
      const res = await api.updateThresholds(activeItem.id, thresholdForm);
      setFormMsg({ type: 'success', text: res.message });
      setTimeout(() => {
        setIsThresholdModalOpen(false);
        loadData();
      }, 1200);
    } catch (err: any) {
      setFormMsg({ type: 'error', text: err.message });
    }
  };

  return (
    <div className="space-y-6">
      {/* Title & Controls Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Medical Inventory Management</h1>
          <p className="text-xs text-slate-500 mt-1">
            Track usable stock levels, batch-level expirations, and daily consumption burn rates.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => openHistory()}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl border border-slate-300 text-slate-700 bg-white hover:bg-slate-50 transition-colors shadow-xs"
          >
            <History className="w-3.5 h-3.5 text-slate-500" />
            Movement History
          </button>

          <a
            href={api.getInventoryCsvUrl()}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl border border-slate-300 text-slate-700 bg-white hover:bg-slate-50 transition-colors shadow-xs"
          >
            <Download className="w-3.5 h-3.5 text-slate-500" />
            Export CSV
          </a>

          {(user?.role === 'hospital_staff' || user?.role === 'admin') && (
            <button
              onClick={() => {
                setActiveItem(null);
                setFormMsg(null);
                setIsReceiptModalOpen(true);
              }}
              className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl bg-teal-600 hover:bg-teal-700 text-white transition-colors shadow-xs"
            >
              <Plus className="w-3.5 h-3.5" />
              Receive New Stock
            </button>
          )}
        </div>
      </div>

      {/* Filter and Search Panel */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {/* Search Input */}
          <form onSubmit={handleSearchSubmit} className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search product, generic, code..."
              className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-600"
            />
          </form>

          {/* Category Filter */}
          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-600 text-slate-700"
          >
            <option value="All">All Product Categories</option>
            {categories.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>

          {/* Status Filter */}
          <select
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value)}
            className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-600 text-slate-700"
          >
            <option value="All">All Stock Statuses</option>
            <option value="Stockout">Complete Stockout (Zero)</option>
            <option value="Critical Low">Critical Low (Below Min)</option>
            <option value="Low Warning">Low Warning (Breach in 14d)</option>
            <option value="Adequate">Adequate Stock</option>
          </select>

          {/* Hospital Filter (For Admins) */}
          {user?.role === 'admin' && (
            <select
              value={selectedFacility || ''}
              onChange={(e) => setSelectedFacility(e.target.value ? Number(e.target.value) : null)}
              className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-600 text-slate-700"
            >
              <option value="">All Demonstration Hospitals</option>
              {hospitals.map((h) => (
                <option key={h.id} value={h.id}>{h.name}</option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* Inventory Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 border-b border-slate-200 uppercase font-semibold text-[11px] tracking-wider">
              <tr>
                <th className="py-3 px-4 w-6"></th>
                <th className="py-3 px-4">Product Details</th>
                <th className="py-3 px-4">Hospital Facility</th>
                <th className="py-3 px-4 text-right">Usable Stock</th>
                <th className="py-3 px-4 text-right">Safety Threshold</th>
                <th className="py-3 px-4 text-right">Days of Cover</th>
                <th className="py-3 px-4 text-center">Stock Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-400">Loading inventory data...</td>
                </tr>
              ) : inventory.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-400">
                    No matching inventory items found for selected filters.
                  </td>
                </tr>
              ) : (
                inventory.map((item) => {
                  const isExpanded = expandedRow === item.id;
                  return (
                    <React.Fragment key={item.id}>
                      <tr className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3 px-4">
                          <button
                            onClick={() => setExpandedRow(isExpanded ? null : item.id)}
                            className="p-1 text-slate-400 hover:text-slate-600 rounded"
                            title="Toggle batch breakdown"
                          >
                            {isExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                          </button>
                        </td>
                        <td className="py-3 px-4">
                          <div>
                            <span className="font-semibold text-slate-900 block">{item.product.name}</span>
                            <span className="text-[11px] text-slate-500 font-mono">{item.product.code}</span>
                            <span className="text-[11px] text-teal-800 ml-2">({item.product.category})</span>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-slate-600 font-medium">
                          {item.hospital_name}
                        </td>
                        <td className="py-3 px-4 text-right font-bold text-slate-900">
                          {item.current_usable_stock.toLocaleString()}{' '}
                          <span className="text-[10px] text-slate-500 font-normal">{item.product.unit_of_measure}</span>
                        </td>
                        <td className="py-3 px-4 text-right text-slate-600 font-mono">
                          {item.min_stock_threshold} / {item.target_stock_level}
                        </td>
                        <td className="py-3 px-4 text-right font-medium">
                          {item.days_of_cover !== null && item.days_of_cover !== undefined ? (
                            <span className={item.days_of_cover < 7 ? 'text-red-600 font-bold' : item.days_of_cover < 15 ? 'text-amber-600 font-bold' : 'text-slate-700'}>
                              {item.days_of_cover} days
                            </span>
                          ) : (
                            <span className="text-slate-400 italic text-[11px]">Insufficient data</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-center">
                          <Badge label={item.status_label} />
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            {(user?.role === 'hospital_staff' || user?.role === 'admin') && (
                              <>
                                <button
                                  onClick={() => openReceiptFor(item)}
                                  className="p-1.5 text-teal-700 hover:bg-teal-50 rounded-lg transition-colors"
                                  title="Receive stock"
                                >
                                  <ArrowDownLeft className="w-4 h-4" />
                                </button>
                                <button
                                  onClick={() => openIssueFor(item)}
                                  className="p-1.5 text-blue-700 hover:bg-blue-50 rounded-lg transition-colors"
                                  title="Issue / dispense stock"
                                >
                                  <ArrowUpRight className="w-4 h-4" />
                                </button>
                                <button
                                  onClick={() => openAdjustmentFor(item)}
                                  className="p-1.5 text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
                                  title="Audit adjustment"
                                >
                                  <Package className="w-4 h-4" />
                                </button>
                              </>
                            )}
                            <button
                              onClick={() => openThresholdsFor(item)}
                              className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg transition-colors"
                              title="Configure threshold parameters"
                            >
                              <Sliders className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>

                      {/* Expanded Batches Breakdown Row */}
                      {isExpanded && (
                        <tr className="bg-slate-50/80">
                          <td colSpan={8} className="px-8 py-3">
                            <div className="bg-white rounded-xl border border-slate-200 p-3 shadow-xs">
                              <p className="text-xs font-bold text-slate-800 mb-2">
                                Registered Batches & Expiry Dates for {item.product.name}
                              </p>
                              {item.batches.length === 0 ? (
                                <p className="text-xs text-slate-400 py-2">No physical batches registered.</p>
                              ) : (
                                <table className="w-full text-left text-xs">
                                  <thead className="text-[10px] text-slate-400 uppercase border-b border-slate-100">
                                    <tr>
                                      <th className="py-1 px-2">Batch Number</th>
                                      <th className="py-1 px-2">Storage Location</th>
                                      <th className="py-1 px-2 text-right">Quantity</th>
                                      <th className="py-1 px-2">Expiry Date</th>
                                      <th className="py-1 px-2 text-center">Batch Status</th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-slate-100">
                                    {item.batches.map((b) => (
                                      <tr key={b.id} className={b.status === 'expired' ? 'bg-red-50/50 text-red-900' : ''}>
                                        <td className="py-1.5 px-2 font-mono font-medium">{b.batch_number}</td>
                                        <td className="py-1.5 px-2 text-slate-500">{b.storage_location}</td>
                                        <td className="py-1.5 px-2 text-right font-bold">{b.quantity}</td>
                                        <td className="py-1.5 px-2">
                                          {b.expiry_date ? new Date(b.expiry_date).toLocaleDateString() : 'N/A'}
                                        </td>
                                        <td className="py-1.5 px-2 text-center">
                                          <Badge
                                            label={b.status.replace('_', ' ').toUpperCase()}
                                            size="sm"
                                          />
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              )}
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal 1: Record Stock Received */}
      <Modal
        isOpen={isReceiptModalOpen}
        onClose={() => setIsReceiptModalOpen(false)}
        title={`Record Stock Received ${activeItem ? `- ${activeItem.product.name}` : ''}`}
      >
        <form onSubmit={handleReceiptSubmit} className="space-y-4">
          {formMsg && (
            <div className={`p-3 rounded-lg text-xs ${formMsg.type === 'success' ? 'bg-teal-50 text-teal-800' : 'bg-red-50 text-red-800'}`}>
              {formMsg.text}
            </div>
          )}

          {!activeItem && (
            <div className="space-y-3">
              {user?.role === 'admin' && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Target Hospital Facility</label>
                  <select
                    value={receiptForm.hospital_id}
                    onChange={(e) => setReceiptForm({ ...receiptForm, hospital_id: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300"
                  >
                    {hospitals.map((h) => (
                      <option key={h.id} value={h.id}>{h.name}</option>
                    ))}
                  </select>
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Select Product</label>
                <select
                  value={receiptForm.product_id}
                  onChange={(e) => setReceiptForm({ ...receiptForm, product_id: Number(e.target.value) })}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300"
                >
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>{p.name} ({p.code})</option>
                  ))}
                </select>
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Batch / Lot Number</label>
              <input
                type="text"
                required
                value={receiptForm.batch_number}
                onChange={(e) => setReceiptForm({ ...receiptForm, batch_number: e.target.value })}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 font-mono"
                placeholder="BAT-2026-001"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Quantity Received</label>
              <input
                type="number"
                min={1}
                required
                value={receiptForm.quantity}
                onChange={(e) => setReceiptForm({ ...receiptForm, quantity: Number(e.target.value) })}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 font-bold"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Expiry Date</label>
              <input
                type="date"
                value={receiptForm.expiry_date}
                onChange={(e) => setReceiptForm({ ...receiptForm, expiry_date: e.target.value })}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Storage Location</label>
              <input
                type="text"
                value={receiptForm.storage_location}
                onChange={(e) => setReceiptForm({ ...receiptForm, storage_location: e.target.value })}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300"
                placeholder="Main Pharmacy Store"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Delivery / Receipt Notes</label>
            <textarea
              rows={2}
              value={receiptForm.reason}
              onChange={(e) => setReceiptForm({ ...receiptForm, reason: e.target.value })}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setIsReceiptModalOpen(false)}
              className="px-4 py-2 text-xs font-medium rounded-lg text-slate-600 hover:bg-slate-100"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-teal-600 hover:bg-teal-700 text-white shadow-xs"
            >
              Confirm Receipt
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal 2: Record Stock Issued */}
      <Modal
        isOpen={isIssueModalOpen}
        onClose={() => setIsIssueModalOpen(false)}
        title={`Issue Medical Stock ${activeItem ? `- ${activeItem.product.name}` : ''}`}
      >
        <form onSubmit={handleIssueSubmit} className="space-y-4">
          {formMsg && (
            <div className={`p-3 rounded-lg text-xs ${formMsg.type === 'success' ? 'bg-teal-50 text-teal-800' : 'bg-red-50 text-red-800'}`}>
              {formMsg.text}
            </div>
          )}

          {activeItem && (
            <div className="bg-slate-50 p-3 rounded-lg border border-slate-200 text-xs">
              <p className="font-semibold text-slate-800">Available Usable Stock: {activeItem.current_usable_stock} {activeItem.product.unit_of_measure}</p>
              <p className="text-slate-500 mt-0.5">Dispensing automatically deducts using First-Expired, First-Out (FEFO) rules.</p>
            </div>
          )}

          {activeItem && activeItem.batches.length > 0 && (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Source Batch (Optional)</label>
              <select
                value={issueForm.batch_id || ''}
                onChange={(e) => setIssueForm({ ...issueForm, batch_id: e.target.value ? Number(e.target.value) : undefined })}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300"
              >
                <option value="">Automatic FEFO (First-Expired, First-Out Recommended)</option>
                {activeItem.batches
                  .filter((b) => b.status !== 'expired' && b.quantity > 0)
                  .map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.batch_number} ({b.quantity} available, Exp: {b.expiry_date ? new Date(b.expiry_date).toLocaleDateString() : 'N/A'})
                    </option>
                  ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Quantity to Issue</label>
              <input
                type="number"
                min={1}
                max={activeItem ? activeItem.current_usable_stock : undefined}
                required
                value={issueForm.quantity}
                onChange={(e) => setIssueForm({ ...issueForm, quantity: Number(e.target.value) })}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 font-bold"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Recipient Unit / Ward</label>
              <input
                type="text"
                required
                value={issueForm.recipient_department}
                onChange={(e) => setIssueForm({ ...issueForm, recipient_department: e.target.value })}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300"
                placeholder="e.g. ICU / Outpatient"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Clinical Dispensing Justification</label>
            <textarea
              rows={2}
              required
              value={issueForm.reason}
              onChange={(e) => setIssueForm({ ...issueForm, reason: e.target.value })}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setIsIssueModalOpen(false)}
              className="px-4 py-2 text-xs font-medium rounded-lg text-slate-600 hover:bg-slate-100"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-navy-900 hover:bg-navy-800 text-white shadow-xs"
            >
              Confirm Issue
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal 3: Physical Audit Adjustment */}
      <Modal
        isOpen={isAdjustmentModalOpen}
        onClose={() => setIsAdjustmentModalOpen(false)}
        title={`Audit Stock Adjustment ${activeItem ? `- ${activeItem.product.name}` : ''}`}
      >
        <form onSubmit={handleAdjustmentSubmit} className="space-y-4">
          {formMsg && (
            <div className={`p-3 rounded-lg text-xs ${formMsg.type === 'success' ? 'bg-teal-50 text-teal-800' : 'bg-red-50 text-red-800'}`}>
              {formMsg.text}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Reconciled Physical Stock (Usable)</label>
            <input
              type="number"
              min={0}
              required
              value={adjustmentForm.adjusted_usable_stock}
              onChange={(e) => setAdjustmentForm({ ...adjustmentForm, adjusted_usable_stock: Number(e.target.value) })}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 font-bold"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Mandatory Audit Justification</label>
            <textarea
              rows={3}
              required
              value={adjustmentForm.reason}
              onChange={(e) => setAdjustmentForm({ ...adjustmentForm, reason: e.target.value })}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300"
              placeholder="Explain physical variance discovered during inventory cycle count..."
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setIsAdjustmentModalOpen(false)}
              className="px-4 py-2 text-xs font-medium rounded-lg text-slate-600 hover:bg-slate-100"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-amber-600 hover:bg-amber-700 text-white shadow-xs"
            >
              Save Reconciled Stock
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal 4: Configure Detection Thresholds */}
      <Modal
        isOpen={isThresholdModalOpen}
        onClose={() => setIsThresholdModalOpen(false)}
        title={`Configure Safety Thresholds ${activeItem ? `- ${activeItem.product.name}` : ''}`}
      >
        <form onSubmit={handleThresholdSubmit} className="space-y-4">
          {formMsg && (
            <div className={`p-3 rounded-lg text-xs ${formMsg.type === 'success' ? 'bg-teal-50 text-teal-800' : 'bg-red-50 text-red-800'}`}>
              {formMsg.text}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Minimum Safety Threshold</label>
              <input
                type="number"
                min={0}
                required
                value={thresholdForm.min_stock_threshold}
                onChange={(e) => setThresholdForm({ ...thresholdForm, min_stock_threshold: Number(e.target.value) })}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 font-bold"
              />
              <p className="text-[10px] text-slate-400 mt-1">Triggers Critical Shortage Alert when breached</p>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Target Buffer Level</label>
              <input
                type="number"
                min={0}
                required
                value={thresholdForm.target_stock_level}
                onChange={(e) => setThresholdForm({ ...thresholdForm, target_stock_level: Number(e.target.value) })}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 font-bold"
              />
              <p className="text-[10px] text-slate-400 mt-1">Suggested Reorder Target quantity</p>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Average Daily Consumption (Units / Day)</label>
            <input
              type="number"
              step="0.1"
              min={0}
              value={thresholdForm.avg_daily_consumption}
              onChange={(e) => setThresholdForm({ ...thresholdForm, avg_daily_consumption: parseFloat(e.target.value) || 0 })}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 font-mono"
            />
            <p className="text-[10px] text-slate-400 mt-1">Used to compute Days of Cover & Projected Stockout</p>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setIsThresholdModalOpen(false)}
              className="px-4 py-2 text-xs font-medium rounded-lg text-slate-600 hover:bg-slate-100"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-teal-600 hover:bg-teal-700 text-white shadow-xs"
            >
              Save & Recompute Alerts
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal 5: Stock Movement History */}
      <Modal
        isOpen={isHistoryModalOpen}
        onClose={() => setIsHistoryModalOpen(false)}
        title="Stock Movement & Dispensing Audit Trail"
        maxWidth="2xl"
      >
        <div className="overflow-x-auto max-h-96">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] border-b border-slate-200">
              <tr>
                <th className="py-2 px-3">Date</th>
                <th className="py-2 px-3">Type</th>
                <th className="py-2 px-3">Product</th>
                <th className="py-2 px-3 text-right">Qty</th>
                <th className="py-2 px-3 text-right">Balance</th>
                <th className="py-2 px-3">Performed By</th>
                <th className="py-2 px-3">Reason</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {movements.map((m) => (
                <tr key={m.id} className="hover:bg-slate-50">
                  <td className="py-2 px-3 text-slate-500 whitespace-nowrap">
                    {new Date(m.performed_at).toLocaleDateString()}{' '}
                    <span className="text-[10px] text-slate-400">{new Date(m.performed_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                  </td>
                  <td className="py-2 px-3">
                    <Badge label={m.movement_type} size="sm" />
                  </td>
                  <td className="py-2 px-3 font-medium text-slate-800">{m.product_name}</td>
                  <td className="py-2 px-3 text-right font-bold">
                    {m.movement_type === 'ISSUE' ? `-${m.quantity}` : `+${m.quantity}`}
                  </td>
                  <td className="py-2 px-3 text-right font-mono text-slate-500">
                    {m.previous_stock} → {m.new_stock}
                  </td>
                  <td className="py-2 px-3 text-slate-600">{m.performed_by_user}</td>
                  <td className="py-2 px-3 text-slate-500 italic max-w-xs truncate">{m.reason}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Modal>
    </div>
  );
};
