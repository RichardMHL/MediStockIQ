import React from 'react';

interface BadgeProps {
  label: string;
  variant?: 'red' | 'amber' | 'emerald' | 'teal' | 'blue' | 'slate' | 'purple';
  size?: 'sm' | 'md';
}

export const Badge: React.FC<BadgeProps> = ({ label, variant, size = 'md' }) => {
  // Infer variant if not provided
  let computedVariant = variant;
  if (!computedVariant) {
    const l = label.toLowerCase();
    if (l.includes('critical') || l.includes('stockout') || l.includes('expired') || l.includes('emergency') || l.includes('rejected')) {
      computedVariant = 'red';
    } else if (l.includes('warning') || l.includes('expiring') || l.includes('urgent') || l.includes('review') || l.includes('awaiting')) {
      computedVariant = 'amber';
    } else if (l.includes('adequate') || l.includes('fulfilled') || l.includes('accepted') || l.includes('approved')) {
      computedVariant = 'emerald';
    } else if (l.includes('submitted') || l.includes('pledged') || l.includes('transit')) {
      computedVariant = 'blue';
    } else if (l.includes('surplus') || l.includes('hospital')) {
      computedVariant = 'teal';
    } else if (l.includes('supplier') || l.includes('sponsor')) {
      computedVariant = 'purple';
    } else {
      computedVariant = 'slate';
    }
  }

  const colorStyles = {
    red: 'bg-red-100 text-red-800 border-red-200',
    amber: 'bg-amber-100 text-amber-800 border-amber-200',
    emerald: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    teal: 'bg-teal-100 text-teal-800 border-teal-200',
    blue: 'bg-blue-100 text-blue-800 border-blue-200',
    purple: 'bg-purple-100 text-purple-800 border-purple-200',
    slate: 'bg-slate-100 text-slate-700 border-slate-200',
  }[computedVariant];

  const sizeStyles = size === 'sm' ? 'px-1.5 py-0.5 text-[10px]' : 'px-2.5 py-0.5 text-xs';

  return (
    <span className={`inline-flex items-center font-medium rounded-full border ${colorStyles} ${sizeStyles}`}>
      {label}
    </span>
  );
};
