import React from 'react';
import { Info } from 'lucide-react';

export const DisclaimerBanner: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  return (
    <div className={`bg-amber-50/75 border border-amber-300 text-amber-950 ${compact ? 'p-2 text-xs' : 'p-3 text-sm'} rounded-md`}>
      <div className="flex items-start gap-2">
        <Info className="w-4 h-4 text-amber-600 mt-0.5 shrink-0" />
        <div>
          <span className="font-semibold text-amber-950 block md:inline md:mr-1">
            Fictional demonstration data:
          </span>
          <span>
            Facilities, stock, requests, and activity shown here are sample records. No live hospital system is
            connected. Verify information independently. Not for patient care or operational procurement.
          </span>
        </div>
      </div>
    </div>
  );
};
