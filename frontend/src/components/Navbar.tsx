import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { Activity, LogOut, ChevronDown, Building2, UserCircle } from 'lucide-react';
import { api } from '../api';
import { Hospital as HospitalType } from '../types';

export const Navbar: React.FC = () => {
  const { user, demoLogin, logout, selectedHospitalId, setSelectedHospitalId } = useAuth();
  const [hospitals, setHospitals] = useState<HospitalType[]>([]);
  const [showDemoMenu, setShowDemoMenu] = useState(false);

  useEffect(() => {
    async function fetchHospitals() {
      try {
        const data = await api.getHospitals();
        setHospitals(data);
      } catch (e) {
        console.error('Failed to load hospitals for navbar', e);
      }
    }
    fetchHospitals();
  }, []);

  const demoOptions = [
    { key: 'admin', label: 'System Administrator', role: 'admin', org: 'All Facilities' },
    { key: 'harare', label: 'Dr. Farai Muringani', role: 'hospital_staff', org: 'Harare Central Referral Hospital' },
    { key: 'bulawayo', label: 'Sr. Thandeka Ncube', role: 'hospital_staff', org: 'Bulawayo Metropolitan Hospital' },
    { key: 'zimpharma', label: 'Blessing Moyo', role: 'supplier', org: 'ZimPharma Logistics Ltd' },
    { key: 'chitungwiza', label: 'Tendai Marowa', role: 'supplier', org: 'Chitungwiza Medical Supplies Co.' },
    { key: 'sponsor', label: 'Dr. Amanda Sithole', role: 'sponsor', org: 'African Healthcare Resilience Initiative' },
  ];

  return (
    <header className="sticky top-0 z-40 border-b">
      <div className="px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        {/* Brand */}
        <div className="flex items-center gap-3">
          <div className="h-9 w-9 rounded-md border border-teal-800/20 flex items-center justify-center text-teal-800">
            <Activity className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-bold text-lg tracking-tight text-slate-900">MediStockIQ</span>
              <span className="text-[10px] font-semibold px-2 py-0.5 rounded border border-slate-300 text-slate-600">
                DEMO
              </span>
            </div>
            <p className="text-[11px] text-slate-600 hidden sm:block">Medical supply coordination · Zimbabwe demonstration</p>
          </div>
        </div>

        {/* Center: Hospital filter if admin */}
        {user?.role === 'admin' && (
          <div className="hidden md:flex items-center gap-2 bg-white/60 px-3 py-1.5 rounded-md border border-slate-300">
          <Building2 className="w-4 h-4 text-teal-800" />
            <span className="text-xs text-slate-400">Facility Scope:</span>
            <select
              value={selectedHospitalId || ''}
              onChange={(e) => setSelectedHospitalId(e.target.value ? Number(e.target.value) : null)}
              className="bg-white text-xs text-slate-800 rounded border border-slate-300 px-2 py-1 focus:outline-none focus:border-teal-700"
            >
              <option value="">All Demonstration Hospitals</option>
              {hospitals.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.name} ({h.district})
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Right: User badge & Demo Switcher */}
        <div className="flex items-center gap-3">
          {/* Demo Persona Switcher Dropdown */}
          <div className="relative">
            <button
              onClick={() => setShowDemoMenu(!showDemoMenu)}
              className="flex items-center gap-2 bg-white/65 hover:bg-white px-3 py-1.5 rounded-md border border-slate-300 text-xs transition-colors"
              title="Switch demo persona"
            >
              <UserCircle className="w-4 h-4 text-teal-800" />
              <div className="text-left hidden lg:block">
                <span className="font-medium text-slate-900 block">{user?.full_name}</span>
                <span className="text-[10px] text-slate-400 capitalize block">{user?.role?.replace('_', ' ')}</span>
              </div>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400 ml-1" />
            </button>

            {showDemoMenu && (
              <div className="absolute right-0 mt-2 w-72 bg-white rounded-lg shadow-lg border border-slate-200 py-2 z-50 text-slate-800">
                <div className="px-4 py-2 border-b border-slate-100">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Switch Demonstration Persona
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Test role-based views without re-authenticating
                  </p>
                </div>
                <div className="max-h-64 overflow-y-auto py-1">
                  {demoOptions.map((opt) => (
                    <button
                      key={opt.key}
                      onClick={async () => {
                        setShowDemoMenu(false);
                        await demoLogin(opt.key);
                      }}
                      className={`w-full text-left px-4 py-2 text-xs hover:bg-slate-50 flex items-center justify-between transition-colors ${
                        user?.username === opt.key || (user?.role === opt.role && opt.key === 'admin')
                          ? 'bg-teal-50 font-semibold text-teal-900 border-l-2 border-teal-600'
                          : ''
                      }`}
                    >
                      <div>
                        <p className="font-medium text-slate-800">{opt.label}</p>
                        <p className="text-[10px] text-slate-500">{opt.org}</p>
                      </div>
                      <span className="text-[9px] uppercase px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200 font-mono">
                        {opt.role.replace('_', ' ')}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Logout */}
          <button
            onClick={logout}
            className="p-2 text-slate-600 hover:text-red-700 hover:bg-white rounded-md transition-colors"
            title="Log out"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </header>
  );
};
