import React from 'react';

interface StatCardProps {
  title: string;
  value: number | string;
  subtext?: string;
  icon: React.ReactNode;
  variant?: 'default' | 'danger' | 'warning' | 'success' | 'info';
  onClick?: () => void;
}

export const StatCard: React.FC<StatCardProps> = ({
  title,
  value,
  subtext,
  icon,
  variant = 'default',
  onClick,
}) => {
  const borderStyles = {
    default: 'border-slate-200 hover:border-slate-300',
    danger: 'border-red-200 bg-red-50/30 hover:border-red-300',
    warning: 'border-amber-200 bg-amber-50/30 hover:border-amber-300',
    success: 'border-teal-200 bg-teal-50/30 hover:border-teal-300',
    info: 'border-blue-200 bg-blue-50/30 hover:border-blue-300',
  }[variant];

  const iconStyles = {
    default: 'text-slate-600 bg-slate-100',
    danger: 'text-red-600 bg-red-100',
    warning: 'text-amber-600 bg-amber-100',
    success: 'text-teal-600 bg-teal-100',
    info: 'text-blue-600 bg-blue-100',
  }[variant];

  return (
    <div
      onClick={onClick}
      className={`bg-white rounded-xl border p-4 shadow-xs transition-all ${borderStyles} ${
        onClick ? 'cursor-pointer hover:shadow-md' : ''
      }`}
    >
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">{title}</p>
          <p className="text-2xl font-bold text-slate-900 mt-1">{value}</p>
          {subtext && <p className="text-xs text-slate-500 mt-1">{subtext}</p>}
        </div>
        <div className={`p-3 rounded-lg ${iconStyles}`}>{icon}</div>
      </div>
    </div>
  );
};
