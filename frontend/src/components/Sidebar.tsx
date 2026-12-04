import React from 'react';
import { useAuth } from '../context/AuthContext';
import {
  LayoutDashboard, Package, AlertOctagon, Clock, ShoppingBag,
  Truck, HeartHandshake, BarChart3, History, Settings, Network
} from 'lucide-react';

interface SidebarProps {
  currentTab: string;
  setCurrentTab: (tab: string) => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ currentTab, setCurrentTab }) => {
  const { user } = useAuth();
  const role = user?.role || 'hospital_staff';

  const navItems = [
    {
      id: 'dashboard',
      label: 'Dashboard',
      icon: LayoutDashboard,
      roles: ['admin', 'hospital_staff', 'supplier', 'sponsor'],
    },
    {
      id: 'inventory',
      label: 'Inventory',
      icon: Package,
      roles: ['admin', 'hospital_staff'],
    },
    {
      id: 'alerts',
      label: 'Shortage Alerts',
      icon: AlertOctagon,
      roles: ['admin', 'hospital_staff'],
    },
    {
      id: 'network',
      label: 'Hospital Network',
      icon: Network,
      roles: ['admin', 'hospital_staff', 'sponsor'],
    },
    {
      id: 'expiry',
      label: 'Expiry Monitoring',
      icon: Clock,
      roles: ['admin', 'hospital_staff'],
    },
    {
      id: 'requests',
      label: 'Supply Requests',
      icon: ShoppingBag,
      roles: ['admin', 'hospital_staff', 'supplier', 'sponsor'],
    },
    {
      id: 'suppliers',
      label: 'Supplier Network',
      icon: Truck,
      roles: ['admin', 'hospital_staff', 'supplier'],
    },
    {
      id: 'sponsors',
      label: 'Sponsor Coordination',
      icon: HeartHandshake,
      roles: ['admin', 'sponsor'],
    },
    {
      id: 'analytics',
      label: 'Analytics & Reports',
      icon: BarChart3,
      roles: ['admin', 'sponsor'],
    },
    {
      id: 'history',
      label: 'Activity History',
      icon: History,
      roles: ['admin', 'hospital_staff', 'supplier', 'sponsor'],
    },
    {
      id: 'settings',
      label: 'Settings',
      icon: Settings,
      roles: ['admin'],
    },
  ];

  const visibleItems = navItems.filter((item) => item.roles.includes(role));

  return (
    <aside className="w-64 flex flex-col shrink-0 border-r select-none">
      <div className="p-4 border-b border-slate-300/70">
        <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Navigation</p>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        {visibleItems.map((item) => {
          const Icon = item.icon;
          const isActive = currentTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setCurrentTab(item.id)}
              aria-label={item.label}
              title={item.label}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-medium transition-all ${
                isActive
                  ? 'bg-teal-800 text-white font-semibold shadow-sm'
                    : 'text-slate-600 hover:text-slate-950 hover:bg-white/70'
              }`}
            >
              <Icon className={`w-4 h-4 ${isActive ? 'text-white' : 'text-slate-500'}`} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Role info badge at bottom */}
      <div className="p-4 border-t border-slate-300/70 bg-white/35">
        <div className="text-[11px] text-slate-600">
          <p className="font-semibold text-slate-800 capitalize">{role.replace('_', ' ')} mode</p>
          <p className="truncate text-slate-600 mt-0.5">{user?.email}</p>
        </div>
      </div>
    </aside>
  );
};
