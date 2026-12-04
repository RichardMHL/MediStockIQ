import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { api } from '../api';
import { Sponsor } from '../types';
import { Modal } from '../components/Modal';
import { Badge } from '../components/Badge';
import {
  HeartHandshake, ShieldCheck, DollarSign, ArrowRight,
  TrendingUp, AlertTriangle, Building2, CheckCircle2, Info
} from 'lucide-react';

export const SponsorCoordinationPage: React.FC = () => {
  const { user } = useAuth();
  const [sponsors, setSponsors] = useState<Sponsor[]>([]);
  const [needs, setNeeds] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Commitment Modal
  const [isCommitModalOpen, setIsCommitModalOpen] = useState(false);
  const [activeNeed, setActiveNeed] = useState<any | null>(null);
  const [commitForm, setCommitForm] = useState({
    sponsor_id: 1,
    commitment_type: 'Full Sponsorship',
    committed_amount_usd: 500.0,
    notes: 'Humanitarian assistance commitment toward critical facility stockout.',
  });
  const [formMsg, setFormMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const loadData = async () => {
    try {
      setLoading(true);
      const [sponsRes, needsRes] = await Promise.all([
        api.getSponsors(),
        api.getUnmetNeeds(),
      ]);
      setSponsors(sponsRes);
      setNeeds(needsRes);
      if (user?.role === 'sponsor' && user.organization_id) {
        setCommitForm((prev) => ({ ...prev, sponsor_id: user.organization_id! }));
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const openCommitmentModal = (need: any) => {
    setActiveNeed(need);
    setCommitForm({
      sponsor_id: user?.organization_id || 1,
      commitment_type: 'Full Sponsorship',
      committed_amount_usd: need.unfunded_gap_usd || need.estimated_cost_usd,
      notes: `Pledge to support ${need.hospital_name} for requisition ${need.request_number}.`,
    });
    setFormMsg(null);
    setIsCommitModalOpen(true);
  };

  const handleCommitSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeNeed) return;
    try {
      const res = await api.recordSponsorCommitment(activeNeed.request_id, commitForm);
      setFormMsg({ type: 'success', text: res.message });
      setTimeout(() => {
        setIsCommitModalOpen(false);
        loadData();
      }, 1500);
    } catch (err: any) {
      setFormMsg({ type: 'error', text: err.message });
    }
  };

  const totalUnfundedGap = needs.reduce((sum, n) => sum + (n.unfunded_gap_usd || 0), 0);
  const totalPledged = needs.reduce((sum, n) => sum + (n.total_pledged_usd || 0), 0);

  return (
    <div className="space-y-6">
      {/* Title Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Sponsor & Donor Supply Coordination</h1>
          <p className="text-xs text-slate-500 mt-1">
            Connect philanthropic and bilateral funding directly to urgent hospital supply deficits across Zimbabwe.
          </p>
        </div>
      </div>

      {/* Sponsor Governance Notice */}
      <div className="bg-purple-50 border-l-4 border-purple-600 p-4 rounded-r-xl text-xs text-purple-900 leading-relaxed space-y-1">
        <p className="font-bold flex items-center gap-1.5 text-purple-950">
          <ShieldCheck className="w-4 h-4 text-purple-700" />
          Fictional Donor Commitment Separation Protocol
        </p>
        <p>
          MediStockIQ does not process financial payments, wire money, or automatically increase hospital inventory. A sponsorship commitment records a pledged intention to support. Hospital stock records update solely after authorized healthcare staff physically receive and verify deliveries.
        </p>
      </div>

      {/* Aggregate Gap Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-4 rounded-xl border border-red-200 shadow-xs bg-red-50/15">
          <p className="text-xs font-semibold uppercase tracking-wider text-red-700">Total Unfunded Supply Gap</p>
          <p className="text-2xl font-bold text-red-900 mt-1">${totalUnfundedGap.toLocaleString(undefined, { minimumFractionDigits: 2 })}</p>
          <p className="text-[11px] text-red-600 mt-0.5">Across {needs.length} active requisitions</p>
        </div>

        <div className="bg-white p-4 rounded-xl border border-purple-200 shadow-xs bg-purple-50/15">
          <p className="text-xs font-semibold uppercase tracking-wider text-purple-700">Total Pledged Commitments</p>
          <p className="text-2xl font-bold text-purple-900 mt-1">${totalPledged.toLocaleString(undefined, { minimumFractionDigits: 2 })}</p>
          <p className="text-[11px] text-purple-600 mt-0.5">Fictional donor pledges recorded</p>
        </div>

        <div className="bg-white p-4 rounded-xl border border-teal-200 shadow-xs bg-teal-50/15">
          <p className="text-xs font-semibold uppercase tracking-wider text-teal-700">Active Donor Partners</p>
          <p className="text-2xl font-bold text-teal-900 mt-1">{sponsors.length}</p>
          <p className="text-[11px] text-teal-600 mt-0.5">NGOs, Foundations & CSR initiatives</p>
        </div>
      </div>

      {/* Unmet Hospital Requisitions Requiring Sponsor Funding */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
        <div>
          <h2 className="text-sm font-bold text-slate-800">Priority Hospital Supply Requisitions Seeking Support</h2>
          <p className="text-xs text-slate-500">
            Requisitions with unmet funding gaps or acute clinical urgency.
          </p>
        </div>

        <div className="space-y-4">
          {loading ? (
            <div className="p-8 text-center text-slate-400 text-xs">Loading hospital supply needs...</div>
          ) : needs.length === 0 ? (
            <div className="p-8 text-center text-slate-400 text-xs">
              No outstanding requisitions currently seeking donor support.
            </div>
          ) : (
            needs.map((need) => (
              <div
                key={need.request_id}
                className="p-4 rounded-xl border border-slate-200 hover:border-slate-300 transition-all bg-white shadow-xs space-y-3"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-slate-900 text-sm">{need.hospital_name}</span>
                      <span className="text-xs text-slate-500 font-mono">({need.request_number})</span>
                      <Badge label={need.priority} />
                    </div>
                    <p className="text-xs text-slate-600 mt-1 italic">"{need.reason}"</p>
                  </div>

                  <div className="text-right shrink-0">
                    <span className="text-[11px] text-slate-400 uppercase font-semibold">Unfunded Gap</span>
                    <p className="text-lg font-bold text-red-600 font-mono">
                      ${need.unfunded_gap_usd.toFixed(2)}
                    </p>
                    <span className="text-[10px] text-slate-500">
                      Est. Total: ${need.estimated_cost_usd.toFixed(2)}
                    </span>
                  </div>
                </div>

                {/* Items in this request */}
                <div className="bg-slate-50 p-2.5 rounded-lg border border-slate-200/80 flex flex-wrap gap-2 text-xs">
                  <span className="text-slate-500 font-medium">Items Requested:</span>
                  {need.items.map((itm: any, idx: number) => (
                    <span key={idx} className="bg-white px-2 py-0.5 rounded border border-slate-200 font-medium text-slate-800">
                      {itm.requested_quantity}x {itm.product_name} (${itm.total_estimated_usd})
                    </span>
                  ))}
                </div>

                {/* Footer and Sponsor Action */}
                <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs">
                  <div className="text-slate-500">
                    Existing Pledges: <strong className="text-slate-800">${need.total_pledged_usd.toFixed(2)}</strong> ({need.commitments_count} commitment{need.commitments_count === 1 ? '' : 's'})
                  </div>
                  <button
                    onClick={() => openCommitmentModal(need)}
                    className="px-3.5 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-700 text-white font-semibold flex items-center gap-1.5 shadow-xs transition-colors"
                  >
                    <HeartHandshake className="w-3.5 h-3.5" />
                    Pledge Support Commitment
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Registered Sponsors Directory */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
        <div>
          <h2 className="text-sm font-bold text-slate-800">Participating Demonstration Sponsors & Donors</h2>
          <p className="text-xs text-slate-500">Fictional partner organizations supporting healthcare supply resilience in Zimbabwe.</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {sponsors.map((sp) => (
            <div key={sp.id} className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2 text-xs">
              <div className="flex items-start justify-between">
                <div>
                  <span className="font-bold text-slate-900 text-sm">{sp.name}</span>
                  <span className="text-purple-700 block font-medium mt-0.5">{sp.sponsor_type}</span>
                </div>
                <Badge label={`Pledged $${sp.total_pledged_usd.toLocaleString()}`} variant="purple" size="sm" />
              </div>
              <p className="text-slate-600"><strong className="text-slate-700">Focus Areas:</strong> {sp.focus_areas}</p>
              <div className="pt-2 border-t border-slate-200 text-slate-500 flex items-center justify-between text-[11px] font-mono">
                <span>{sp.contact_name}</span>
                <span>{sp.contact_email}</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Modal: Pledge Support Commitment */}
      <Modal
        isOpen={isCommitModalOpen}
        onClose={() => setIsCommitModalOpen(false)}
        title={`Pledge Sponsorship: ${activeNeed?.hospital_name}`}
      >
        <form onSubmit={handleCommitSubmit} className="space-y-4">
          {formMsg && (
            <div className={`p-3 rounded-lg text-xs ${formMsg.type === 'success' ? 'bg-teal-50 text-teal-800' : 'bg-red-50 text-red-800'}`}>
              {formMsg.text}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Sponsoring Organization</label>
            <select
              value={commitForm.sponsor_id}
              onChange={(e) => setCommitForm({ ...commitForm, sponsor_id: Number(e.target.value) })}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300"
            >
              {sponsors.map((s) => (
                <option key={s.id} value={s.id}>{s.name} ({s.sponsor_type})</option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Commitment Type</label>
              <select
                value={commitForm.commitment_type}
                onChange={(e) => setCommitForm({ ...commitForm, commitment_type: e.target.value })}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300"
              >
                <option value="Full Sponsorship">Full Financial Sponsorship</option>
                <option value="Partial Sponsorship">Partial Financial Grant</option>
                <option value="In-Kind Medical Supply">In-Kind Medical Consumables</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Committed Amount (USD)</label>
              <input
                type="number"
                min={0}
                required
                value={commitForm.committed_amount_usd}
                onChange={(e) => setCommitForm({ ...commitForm, committed_amount_usd: parseFloat(e.target.value) || 0 })}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 font-bold"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Commitment Memorandum / Notes</label>
            <textarea
              rows={2}
              value={commitForm.notes}
              onChange={(e) => setCommitForm({ ...commitForm, notes: e.target.value })}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300"
            />
          </div>

          <div className="text-[11px] text-slate-500 bg-slate-50 p-2.5 rounded-lg border border-slate-200">
            Notice: This fictional commitment links to requisition {activeNeed?.request_number}. Stock is only added to hospital records after verified delivery receipt.
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setIsCommitModalOpen(false)}
              className="px-4 py-2 text-xs font-medium rounded-lg text-slate-600 hover:bg-slate-100"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-purple-600 hover:bg-purple-700 text-white shadow-xs"
            >
              Confirm Fictional Commitment
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
