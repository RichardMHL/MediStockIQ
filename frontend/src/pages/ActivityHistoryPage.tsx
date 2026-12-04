import React, { useState, useEffect } from 'react';
import { api } from '../api';
import { ActivityLog } from '../types';
import { Badge } from '../components/Badge';
import { History, Filter, Search, User } from 'lucide-react';

export const ActivityHistoryPage: React.FC = () => {
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionFilter, setActionFilter] = useState('All');
  const [roleFilter, setRoleFilter] = useState('All');

  const loadLogs = async () => {
    try {
      setLoading(true);
      const res = await api.getLogs(
        actionFilter !== 'All' ? actionFilter : undefined,
        roleFilter !== 'All' ? roleFilter : undefined
      );
      setLogs(res);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLogs();
  }, [actionFilter, roleFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Activity History & Audit Trail</h1>
          <p className="text-xs text-slate-500 mt-1">
            Chronological audit log tracking stock receipts, issues, requisitions, supplier responses, and sponsor pledges.
          </p>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-slate-600">Action Type:</span>
          <select
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
            className="px-3 py-1.5 text-xs rounded-xl border border-slate-300 bg-white text-slate-700"
          >
            <option value="All">All Recorded Actions</option>
            <option value="STOCK_RECEIPT">Stock Receipts</option>
            <option value="STOCK_ISSUE">Stock Issues</option>
            <option value="STOCK_ADJUSTMENT">Adjustments</option>
            <option value="REQUEST_CREATED">Requisitions Created</option>
            <option value="SUPPLIER_RESPONSE">Supplier Responses</option>
            <option value="SPONSOR_COMMITMENT">Sponsor Commitments</option>
            <option value="DELIVERY_CONFIRMED">Delivery Confirmed</option>
            <option value="LOGIN">User Logins</option>
          </select>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-slate-600">Stakeholder Role:</span>
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="px-3 py-1.5 text-xs rounded-xl border border-slate-300 bg-white text-slate-700"
          >
            <option value="All">All Stakeholder Roles</option>
            <option value="admin">Administrator</option>
            <option value="hospital_staff">Hospital Staff</option>
            <option value="supplier">Medical Supplier</option>
            <option value="sponsor">Sponsor / Donor</option>
          </select>
        </div>

        <span className="text-xs text-slate-400 font-mono ml-auto">
          {logs.length} audit entries
        </span>
      </div>

      {/* Logs Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 uppercase text-[11px] font-semibold border-b border-slate-200 tracking-wider">
              <tr>
                <th className="py-3 px-4">Timestamp</th>
                <th className="py-3 px-4">Action Type</th>
                <th className="py-3 px-4">Stakeholder</th>
                <th className="py-3 px-4">Role</th>
                <th className="py-3 px-4">Target Entity</th>
                <th className="py-3 px-4">Action Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-400">Loading audit records...</td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-400">No activity logs recorded matching filters.</td>
                </tr>
              ) : (
                logs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-4 text-slate-500 whitespace-nowrap font-mono text-[11px]">
                      {new Date(log.timestamp).toLocaleDateString()}{' '}
                      <span className="text-slate-400">{new Date(log.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                    </td>
                    <td className="py-3 px-4">
                      <Badge label={log.action_type.replace(/_/g, ' ')} size="sm" />
                    </td>
                    <td className="py-3 px-4 font-semibold text-slate-900">{log.user_name}</td>
                    <td className="py-3 px-4 capitalize text-slate-600 font-medium">
                      {log.user_role.replace('_', ' ')}
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-500">
                      {log.entity_type} {log.entity_id ? `(${log.entity_id})` : ''}
                    </td>
                    <td className="py-3 px-4 text-slate-700 max-w-md">{log.details}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
