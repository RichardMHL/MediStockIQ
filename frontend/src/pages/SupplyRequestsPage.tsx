import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { api } from '../api';
import { SupplyRequest, Product, Hospital, Supplier, Sponsor } from '../types';
import { Badge } from '../components/Badge';
import { Modal } from '../components/Modal';
import {
  ShoppingBag, Plus, Filter, Eye, Truck, HeartHandshake,
  CheckCircle, ArrowRight, Download, AlertTriangle, PackageCheck
} from 'lucide-react';

interface SupplyRequestsPageProps {
  initialProductId?: number;
  initialQuantity?: number;
}

export const SupplyRequestsPage: React.FC<SupplyRequestsPageProps> = ({
  initialProductId,
  initialQuantity,
}) => {
  const { user, selectedHospitalId } = useAuth();
  const [requests, setRequests] = useState<SupplyRequest[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [hospitals, setHospitals] = useState<Hospital[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [sponsors, setSponsors] = useState<Sponsor[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [statusFilter, setStatusFilter] = useState('All');
  const [priorityFilter, setPriorityFilter] = useState('All');
  const [selectedFacility, setSelectedFacility] = useState<number | null>(selectedHospitalId);

  // Modals
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);
  const [isSupplierModalOpen, setIsSupplierModalOpen] = useState(false);
  const [isSponsorModalOpen, setIsSponsorModalOpen] = useState(false);
  const [isConfirmReceiptModalOpen, setIsConfirmReceiptModalOpen] = useState(false);
  const [selectedRequest, setSelectedRequest] = useState<SupplyRequest | null>(null);

  // Create Request Form
  const [requestForm, setRequestForm] = useState({
    hospital_id: 1,
    priority: 'Routine',
    reason: '',
    items: [{ product_id: 1, requested_quantity: 50, unit_price_estimate_usd: 5.0 }],
  });

  // Supplier Response Form
  const [supplierForm, setSupplierForm] = useState({
    supplier_id: 1,
    response_status: 'Accepted',
    declared_available_quantity: 50,
    estimated_lead_time_days: 3,
    supplier_notes: 'Available in distribution center inventory.',
  });

  // Sponsor Commitment Form
  const [sponsorForm, setSponsorForm] = useState({
    sponsor_id: 1,
    commitment_type: 'Full Sponsorship',
    committed_amount_usd: 500.0,
    notes: 'Emergency medical assistance grant approved.',
  });

  // Confirm Receipt Form
  const [confirmForm, setConfirmForm] = useState({
    product_id: 1,
    delivered_quantity: 50,
    batch_number: '',
    expiry_date: '',
  });

  const [formMsg, setFormMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const loadRequests = async () => {
    try {
      setLoading(true);
      const hospitalScope = user?.role === 'hospital_staff' ? user.organization_id || undefined : selectedFacility || undefined;

      const [reqsRes, prodRes, hospRes, suppRes, sponRes] = await Promise.all([
        api.getRequests({
          hospital_id: hospitalScope,
          status: statusFilter !== 'All' ? statusFilter : undefined,
          priority: priorityFilter !== 'All' ? priorityFilter : undefined,
        }),
        api.getProducts(),
        api.getHospitals(),
        api.getSuppliers(),
        api.getSponsors(),
      ]);

      setRequests(reqsRes);
      setProducts(prodRes);
      setHospitals(hospRes);
      setSuppliers(suppRes);
      setSponsors(sponRes);

      if (user?.role === 'hospital_staff' && user.organization_id) {
        setRequestForm((prev) => ({ ...prev, hospital_id: user.organization_id! }));
      }
      if (user?.role === 'supplier' && user.organization_id) {
        setSupplierForm((prev) => ({ ...prev, supplier_id: user.organization_id! }));
      }
      if (user?.role === 'sponsor' && user.organization_id) {
        setSponsorForm((prev) => ({ ...prev, sponsor_id: user.organization_id! }));
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRequests();
  }, [statusFilter, priorityFilter, selectedFacility, selectedHospitalId]);

  // Handle pre-population if passed from shortage alerts
  useEffect(() => {
    if (initialProductId) {
      setRequestForm({
        hospital_id: user?.organization_id || 1,
        priority: 'Critical Emergency',
        reason: 'Automated requisition triggered from critical inventory shortage alert.',
        items: [{ product_id: initialProductId, requested_quantity: initialQuantity || 50, unit_price_estimate_usd: 5.0 }],
      });
      setIsCreateModalOpen(true);
    }
  }, [initialProductId, initialQuantity]);

  // Add Item Line to Requisition Form
  const handleAddItemLine = () => {
    setRequestForm({
      ...requestForm,
      items: [...requestForm.items, { product_id: products[0]?.id || 1, requested_quantity: 50, unit_price_estimate_usd: 5.0 }],
    });
  };

  const handleRemoveItemLine = (idx: number) => {
    setRequestForm({
      ...requestForm,
      items: requestForm.items.filter((_, i) => i !== idx),
    });
  };

  const handleItemChange = (idx: number, field: string, val: any) => {
    const updated = [...requestForm.items];
    updated[idx] = { ...updated[idx], [field]: val };
    if (field === 'product_id') {
      const prod = products.find((p) => p.id === Number(val));
      if (prod) {
        updated[idx].unit_price_estimate_usd = prod.unit_price_estimate_usd;
      }
    }
    setRequestForm({ ...requestForm, items: updated });
  };

  // Submit Requisition
  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const created = await api.createRequest(requestForm);
      setFormMsg({ type: 'success', text: `Requisition ${created.request_number} submitted successfully.` });
      setTimeout(() => {
        setIsCreateModalOpen(false);
        loadRequests();
      }, 1200);
    } catch (err: any) {
      setFormMsg({ type: 'error', text: err.message });
    }
  };

  // Submit Supplier Response
  const handleSupplierSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRequest) return;
    try {
      const res = await api.recordSupplierResponse(selectedRequest.id, supplierForm);
      setFormMsg({ type: 'success', text: res.message });
      setTimeout(() => {
        setIsSupplierModalOpen(false);
        setIsDetailModalOpen(false);
        loadRequests();
      }, 1200);
    } catch (err: any) {
      setFormMsg({ type: 'error', text: err.message });
    }
  };

  // Submit Sponsor Commitment
  const handleSponsorSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRequest) return;
    try {
      const res = await api.recordSponsorCommitment(selectedRequest.id, sponsorForm);
      setFormMsg({ type: 'success', text: res.message });
      setTimeout(() => {
        setIsSponsorModalOpen(false);
        setIsDetailModalOpen(false);
        loadRequests();
      }, 1200);
    } catch (err: any) {
      setFormMsg({ type: 'error', text: err.message });
    }
  };

  // Submit Confirmed Delivery Receipt
  const handleConfirmReceiptSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRequest) return;
    try {
      const res = await api.confirmDeliveryReceipt(selectedRequest.id, confirmForm);
      setFormMsg({ type: 'success', text: res.message });
      setTimeout(() => {
        setIsConfirmReceiptModalOpen(false);
        setIsDetailModalOpen(false);
        loadRequests();
      }, 1200);
    } catch (err: any) {
      setFormMsg({ type: 'error', text: err.message });
    }
  };

  const openDetail = (req: SupplyRequest) => {
    setSelectedRequest(req);
    setIsDetailModalOpen(true);
  };

  return (
    <div className="space-y-6">
      {/* Title Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Hospital Supply Requisitions & Fulfillment</h1>
          <p className="text-xs text-slate-500 mt-1">
            End-to-end procurement workflow: Requisition &rarr; Supplier Declaration &rarr; Sponsor Commitment &rarr; Confirmed Physical Receipt.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href={api.getRequestsCsvUrl()}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl border border-slate-300 text-slate-700 bg-white hover:bg-slate-50 transition-colors shadow-xs"
          >
            <Download className="w-3.5 h-3.5 text-slate-500" />
            Export Requests CSV
          </a>

          {(user?.role === 'hospital_staff' || user?.role === 'admin') && (
            <button
              onClick={() => {
                setFormMsg(null);
                setIsCreateModalOpen(true);
              }}
              className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl bg-teal-600 hover:bg-teal-700 text-white transition-colors shadow-xs"
            >
              <Plus className="w-3.5 h-3.5" />
              Submit Supply Requisition
            </button>
          )}
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-1.5 text-xs rounded-xl border border-slate-300 bg-white text-slate-700"
          >
            <option value="All">All Request Statuses</option>
            <option value="Submitted">Submitted</option>
            <option value="Under Review">Under Review</option>
            <option value="Awaiting Supplier Response">Awaiting Supplier Response</option>
            <option value="Partially Fulfilled">Partially Fulfilled</option>
            <option value="Fulfilled">Fulfilled</option>
            <option value="Cancelled">Cancelled</option>
          </select>

          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            className="px-3 py-1.5 text-xs rounded-xl border border-slate-300 bg-white text-slate-700"
          >
            <option value="All">All Priority Levels</option>
            <option value="Critical Emergency">Critical Emergency</option>
            <option value="Urgent">Urgent</option>
            <option value="Routine">Routine</option>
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
          Showing {requests.length} requisitions
        </span>
      </div>

      {/* Requests Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 uppercase text-[11px] font-semibold border-b border-slate-200 tracking-wider">
              <tr>
                <th className="py-3 px-4">Request #</th>
                <th className="py-3 px-4">Hospital Facility</th>
                <th className="py-3 px-4">Requested Items</th>
                <th className="py-3 px-4">Urgency / Priority</th>
                <th className="py-3 px-4 text-right">Est. Cost (USD)</th>
                <th className="py-3 px-4 text-center">Workflow Status</th>
                <th className="py-3 px-4">Submitted Date</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-400">Loading supply requisitions...</td>
                </tr>
              ) : requests.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-400">No supply requisitions match the selected filters.</td>
                </tr>
              ) : (
                requests.map((req) => (
                  <tr key={req.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-4 font-mono font-bold text-slate-900">{req.request_number}</td>
                    <td className="py-3 px-4 font-medium text-slate-800">{req.hospital_name}</td>
                    <td className="py-3 px-4 max-w-xs">
                      <div className="space-y-0.5">
                        {req.items.map((i) => (
                          <span key={i.id} className="block text-slate-800 line-clamp-1">
                            • <span className="font-semibold">{i.requested_quantity}x</span> {i.product.name}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <Badge label={req.priority} />
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold text-slate-900">
                      ${req.estimated_cost_usd.toFixed(2)}
                    </td>
                    <td className="py-3 px-4 text-center">
                      <Badge label={req.status} />
                    </td>
                    <td className="py-3 px-4 text-slate-500 whitespace-nowrap">
                      {new Date(req.created_at).toLocaleDateString()}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        onClick={() => openDetail(req)}
                        className="px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-navy-50 hover:bg-navy-100 text-navy-900 transition-colors inline-flex items-center gap-1"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Details
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal 1: Create Supply Requisition */}
      <Modal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        title="Submit Medical Supply Requisition"
        maxWidth="xl"
      >
        <form onSubmit={handleCreateSubmit} className="space-y-4">
          {formMsg && (
            <div className={`p-3 rounded-lg text-xs ${formMsg.type === 'success' ? 'bg-teal-50 text-teal-800' : 'bg-red-50 text-red-800'}`}>
              {formMsg.text}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Requesting Hospital</label>
              <select
                disabled={user?.role === 'hospital_staff'}
                value={requestForm.hospital_id}
                onChange={(e) => setRequestForm({ ...requestForm, hospital_id: Number(e.target.value) })}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300"
              >
                {hospitals.map((h) => (
                  <option key={h.id} value={h.id}>{h.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Priority / Urgency</label>
              <select
                value={requestForm.priority}
                onChange={(e) => setRequestForm({ ...requestForm, priority: e.target.value })}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300"
              >
                <option value="Routine">Routine (Buffer restocking)</option>
                <option value="Urgent">Urgent (Safety threshold breach)</option>
                <option value="Critical Emergency">Critical Emergency (Immediate Stockout)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Requisition Justification / Reason</label>
            <textarea
              required
              rows={2}
              value={requestForm.reason}
              onChange={(e) => setRequestForm({ ...requestForm, reason: e.target.value })}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300"
              placeholder="Clinical reason, department affected, or seasonal surge description..."
            />
          </div>

          {/* Line Items */}
          <div className="border border-slate-200 rounded-xl p-3 bg-slate-50/50 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800">Requested Medical Products</span>
              <button
                type="button"
                onClick={handleAddItemLine}
                className="text-xs text-teal-600 hover:text-teal-700 font-semibold flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" /> Add Product
              </button>
            </div>

            {requestForm.items.map((line, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2 items-center bg-white p-2.5 rounded-lg border border-slate-200 text-xs">
                <div className="col-span-7">
                  <select
                    value={line.product_id}
                    onChange={(e) => handleItemChange(idx, 'product_id', e.target.value)}
                    className="w-full px-2 py-1.5 text-xs rounded border border-slate-300"
                  >
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>{p.name} (${p.unit_price_estimate_usd}/{p.unit_of_measure})</option>
                    ))}
                  </select>
                </div>
                <div className="col-span-3">
                  <input
                    type="number"
                    min={1}
                    value={line.requested_quantity}
                    onChange={(e) => handleItemChange(idx, 'requested_quantity', Number(e.target.value))}
                    className="w-full px-2 py-1.5 text-xs rounded border border-slate-300 font-bold"
                    placeholder="Qty"
                  />
                </div>
                <div className="col-span-2 text-right">
                  {requestForm.items.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveItemLine(idx)}
                      className="text-red-500 hover:text-red-700 font-semibold text-xs"
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setIsCreateModalOpen(false)}
              className="px-4 py-2 text-xs font-medium rounded-lg text-slate-600 hover:bg-slate-100"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-teal-600 hover:bg-teal-700 text-white shadow-xs"
            >
              Submit Requisition
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal 2: Detailed Requisition View & Workflow Step Triggers */}
      {selectedRequest && (
        <Modal
          isOpen={isDetailModalOpen}
          onClose={() => setIsDetailModalOpen(false)}
          title={`Requisition Details: ${selectedRequest.request_number}`}
          maxWidth="2xl"
        >
          <div className="space-y-4">
            {/* Summary Banner */}
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div>
                <span className="text-[10px] text-slate-400 uppercase font-semibold">Hospital</span>
                <p className="font-bold text-slate-800">{selectedRequest.hospital_name}</p>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 uppercase font-semibold">Status</span>
                <p><Badge label={selectedRequest.status} /></p>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 uppercase font-semibold">Priority</span>
                <p><Badge label={selectedRequest.priority} /></p>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 uppercase font-semibold">Est. Cost</span>
                <p className="font-bold text-slate-900">${selectedRequest.estimated_cost_usd.toFixed(2)}</p>
              </div>
            </div>

            <div>
              <span className="text-xs font-semibold text-slate-700">Justification: </span>
              <span className="text-xs text-slate-600 italic">"{selectedRequest.reason}"</span>
            </div>

            {/* Requested Items List */}
            <div>
              <p className="text-xs font-bold text-slate-800 mb-2">Requested Product Lines & Fulfillment Progress</p>
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-[10px] text-slate-400 uppercase border-b border-slate-200">
                    <tr>
                      <th className="py-2 px-3">Product Name</th>
                      <th className="py-2 px-3 text-right">Requested</th>
                      <th className="py-2 px-3 text-right">Fulfilled</th>
                      <th className="py-2 px-3 text-right">Remaining Gap</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {selectedRequest.items.map((i) => {
                      const gap = Math.max(0, i.requested_quantity - i.fulfilled_quantity);
                      return (
                        <tr key={i.id}>
                          <td className="py-2 px-3 font-medium text-slate-800">
                            {i.product.name} ({i.product.unit_of_measure})
                          </td>
                          <td className="py-2 px-3 text-right font-bold">{i.requested_quantity}</td>
                          <td className="py-2 px-3 text-right font-bold text-teal-700">{i.fulfilled_quantity}</td>
                          <td className="py-2 px-3 text-right font-bold text-red-600">{gap}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Supplier Responses Section */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <p className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <Truck className="w-4 h-4 text-blue-600" />
                  Supplier Declared Availability
                </p>
                {(user?.role === 'supplier' || user?.role === 'admin') && (
                  <button
                    onClick={() => {
                      setFormMsg(null);
                      setIsSupplierModalOpen(true);
                    }}
                    className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-blue-600 hover:bg-blue-700 text-white"
                  >
                    Respond as Supplier
                  </button>
                )}
              </div>

              {selectedRequest.supplier_responses.length === 0 ? (
                <p className="text-xs text-slate-400 italic bg-slate-50 p-3 rounded-lg border border-slate-200">
                  No suppliers have submitted declared availability for this requisition yet.
                </p>
              ) : (
                <div className="space-y-2">
                  {selectedRequest.supplier_responses.map((resp) => (
                    <div key={resp.id} className="p-3 rounded-xl border border-blue-200 bg-blue-50/20 text-xs flex items-center justify-between">
                      <div>
                        <span className="font-semibold text-slate-900">{resp.supplier_name}</span>
                        <p className="text-slate-600 mt-0.5">
                          Declared Available: <strong className="text-blue-900">{resp.declared_available_quantity} units</strong> • Est. Lead Time: {resp.estimated_lead_time_days} days
                        </p>
                        {resp.supplier_notes && <p className="text-slate-500 italic mt-0.5">"{resp.supplier_notes}"</p>}
                      </div>
                      <Badge label={resp.response_status} />
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Sponsor Commitments Section */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <p className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <HeartHandshake className="w-4 h-4 text-purple-600" />
                  Sponsor & Donor Commitments
                </p>
                {(user?.role === 'sponsor' || user?.role === 'admin') && (
                  <button
                    onClick={() => {
                      setFormMsg(null);
                      setIsSponsorModalOpen(true);
                    }}
                    className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-purple-600 hover:bg-purple-700 text-white"
                  >
                    Pledge Support
                  </button>
                )}
              </div>

              {selectedRequest.sponsor_commitments.length === 0 ? (
                <p className="text-xs text-slate-400 italic bg-slate-50 p-3 rounded-lg border border-slate-200">
                  No sponsor commitments registered for this requisition yet.
                </p>
              ) : (
                <div className="space-y-2">
                  {selectedRequest.sponsor_commitments.map((comm) => (
                    <div key={comm.id} className="p-3 rounded-xl border border-purple-200 bg-purple-50/20 text-xs flex items-center justify-between">
                      <div>
                        <span className="font-semibold text-slate-900">{comm.sponsor_name}</span>
                        <p className="text-slate-600 mt-0.5">
                          Commitment: <strong className="text-purple-900">${comm.committed_amount_usd.toFixed(2)}</strong> ({comm.commitment_type})
                        </p>
                        {comm.notes && <p className="text-slate-500 italic mt-0.5">"{comm.notes}"</p>}
                      </div>
                      <Badge label={comm.status} />
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Status Management Actions (Hospital Staff / Admin) */}
            {(user?.role === 'hospital_staff' || user?.role === 'admin') && selectedRequest.status !== 'Fulfilled' && selectedRequest.status !== 'Cancelled' && (
              <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
                <span className="text-slate-500 font-medium">Workflow Actions:</span>
                <div className="flex items-center gap-2">
                  {selectedRequest.status === 'Submitted' && (
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await api.updateRequestStatus(selectedRequest.id, 'Under Review', 'Moved to review by authorized staff');
                          setIsDetailModalOpen(false);
                          loadRequests();
                        } catch (err: any) {
                          alert(err.message);
                        }
                      }}
                      className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors"
                    >
                      Move to Under Review
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={async () => {
                      if (window.confirm(`Are you sure you want to cancel requisition ${selectedRequest.request_number}?`)) {
                        try {
                          await api.updateRequestStatus(selectedRequest.id, 'Cancelled', 'Cancelled by authorized user');
                          setIsDetailModalOpen(false);
                          loadRequests();
                        } catch (err: any) {
                          alert(err.message);
                        }
                      }
                    }}
                    className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-red-50 hover:bg-red-100 text-red-700 transition-colors"
                  >
                    Cancel Requisition
                  </button>
                </div>
              </div>
            )}

            {/* Confirm Physical Receipt Action (Hospital Staff) */}
            {(user?.role === 'hospital_staff' || user?.role === 'admin') && selectedRequest.status !== 'Fulfilled' && selectedRequest.status !== 'Cancelled' && (
              <div className="pt-3 border-t border-slate-200 flex items-center justify-between bg-teal-50/30 p-3 rounded-xl">
                <div>
                  <p className="text-xs font-bold text-teal-900">Physical Stock Arrival Confirmation</p>
                  <p className="text-[11px] text-teal-700">Authorised hospital step to update usable inventory upon delivery.</p>
                </div>
                <button
                  onClick={() => {
                    setConfirmForm({
                      product_id: selectedRequest.items[0]?.product_id || 1,
                      delivered_quantity: selectedRequest.items[0]?.requested_quantity || 10,
                      batch_number: `BAT-DELIV-${Math.floor(1000 + Math.random() * 9000)}`,
                      expiry_date: '',
                    });
                    setFormMsg(null);
                    setIsConfirmReceiptModalOpen(true);
                  }}
                  className="px-3.5 py-1.5 text-xs font-bold rounded-lg bg-teal-700 hover:bg-teal-800 text-white shadow-xs"
                >
                  Confirm Physical Receipt
                </button>
              </div>
            )}
          </div>
        </Modal>
      )}

      {/* Modal 3: Record Supplier Response */}
      <Modal
        isOpen={isSupplierModalOpen}
        onClose={() => setIsSupplierModalOpen(false)}
        title="Declare Supplier Availability"
      >
        <form onSubmit={handleSupplierSubmit} className="space-y-4">
          {formMsg && (
            <div className={`p-3 rounded-lg text-xs ${formMsg.type === 'success' ? 'bg-teal-50 text-teal-800' : 'bg-red-50 text-red-800'}`}>
              {formMsg.text}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Select Supplier Company</label>
            <select
              disabled={user?.role === 'supplier'}
              value={supplierForm.supplier_id}
              onChange={(e) => setSupplierForm({ ...supplierForm, supplier_id: Number(e.target.value) })}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300"
            >
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Declared Available Qty</label>
              <input
                type="number"
                min={0}
                required
                value={supplierForm.declared_available_quantity}
                onChange={(e) => setSupplierForm({ ...supplierForm, declared_available_quantity: Number(e.target.value) })}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 font-bold"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Estimated Lead Time (Days)</label>
              <input
                type="number"
                min={1}
                required
                value={supplierForm.estimated_lead_time_days}
                onChange={(e) => setSupplierForm({ ...supplierForm, estimated_lead_time_days: Number(e.target.value) })}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 font-bold"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Supplier Logistics Notes</label>
            <textarea
              rows={2}
              value={supplierForm.supplier_notes}
              onChange={(e) => setSupplierForm({ ...supplierForm, supplier_notes: e.target.value })}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setIsSupplierModalOpen(false)}
              className="px-4 py-2 text-xs font-medium rounded-lg text-slate-600 hover:bg-slate-100"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-blue-600 hover:bg-blue-700 text-white shadow-xs"
            >
              Submit Supplier Declaration
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal 4: Record Sponsor Commitment */}
      <Modal
        isOpen={isSponsorModalOpen}
        onClose={() => setIsSponsorModalOpen(false)}
        title="Record Sponsor Support Commitment"
      >
        <form onSubmit={handleSponsorSubmit} className="space-y-4">
          {formMsg && (
            <div className={`p-3 rounded-lg text-xs ${formMsg.type === 'success' ? 'bg-teal-50 text-teal-800' : 'bg-red-50 text-red-800'}`}>
              {formMsg.text}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Sponsor Organization</label>
            <select
              disabled={user?.role === 'sponsor'}
              value={sponsorForm.sponsor_id}
              onChange={(e) => setSponsorForm({ ...sponsorForm, sponsor_id: Number(e.target.value) })}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300"
            >
              {sponsors.map((sp) => (
                <option key={sp.id} value={sp.id}>{sp.name}</option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Commitment Type</label>
              <select
                value={sponsorForm.commitment_type}
                onChange={(e) => setSponsorForm({ ...sponsorForm, commitment_type: e.target.value })}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300"
              >
                <option value="Full Sponsorship">Full Sponsorship (Financial)</option>
                <option value="Partial Sponsorship">Partial Sponsorship (Financial)</option>
                <option value="In-Kind Medical Supply">In-Kind Medical Supply</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Committed Amount (USD)</label>
              <input
                type="number"
                min={0}
                required
                value={sponsorForm.committed_amount_usd}
                onChange={(e) => setSponsorForm({ ...sponsorForm, committed_amount_usd: parseFloat(e.target.value) || 0 })}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 font-bold"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Commitment Notes</label>
            <textarea
              rows={2}
              value={sponsorForm.notes}
              onChange={(e) => setSponsorForm({ ...sponsorForm, notes: e.target.value })}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300"
            />
          </div>

          <div className="text-[11px] text-slate-500 bg-slate-50 p-2.5 rounded-lg border border-slate-200">
            Note: This is a fictional commitment record. It does not process monetary transfers or alter hospital stock until confirmed physical arrival.
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setIsSponsorModalOpen(false)}
              className="px-4 py-2 text-xs font-medium rounded-lg text-slate-600 hover:bg-slate-100"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-purple-600 hover:bg-purple-700 text-white shadow-xs"
            >
              Record Commitment
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal 5: Confirm Delivery Receipt */}
      <Modal
        isOpen={isConfirmReceiptModalOpen}
        onClose={() => setIsConfirmReceiptModalOpen(false)}
        title="Confirm Physical Delivery Arrival"
      >
        <form onSubmit={handleConfirmReceiptSubmit} className="space-y-4">
          {formMsg && (
            <div className={`p-3 rounded-lg text-xs ${formMsg.type === 'success' ? 'bg-teal-50 text-teal-800' : 'bg-red-50 text-red-800'}`}>
              {formMsg.text}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Item Being Received</label>
            <select
              value={confirmForm.product_id}
              onChange={(e) => setConfirmForm({ ...confirmForm, product_id: Number(e.target.value) })}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300"
            >
              {selectedRequest?.items.map((i) => (
                <option key={i.product_id} value={i.product_id}>{i.product.name}</option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Delivered Quantity</label>
              <input
                type="number"
                min={1}
                required
                value={confirmForm.delivered_quantity}
                onChange={(e) => setConfirmForm({ ...confirmForm, delivered_quantity: Number(e.target.value) })}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 font-bold"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Delivered Batch Number</label>
              <input
                type="text"
                required
                value={confirmForm.batch_number}
                onChange={(e) => setConfirmForm({ ...confirmForm, batch_number: e.target.value })}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 font-mono"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Expiry Date on Packaging</label>
            <input
              type="date"
              value={confirmForm.expiry_date}
              onChange={(e) => setConfirmForm({ ...confirmForm, expiry_date: e.target.value })}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setIsConfirmReceiptModalOpen(false)}
              className="px-4 py-2 text-xs font-medium rounded-lg text-slate-600 hover:bg-slate-100"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-teal-600 hover:bg-teal-700 text-white shadow-xs"
            >
              Confirm & Update Inventory
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
