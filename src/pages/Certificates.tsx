import type React from 'react';
import { useSearchParams } from 'react-router-dom';
import { RelievingOrdersView } from '@/components/certificates/RelievingOrdersView';
import { StaffDetailsView } from '@/components/certificates/StaffDetailsView';

// Each certificate the portal issues is one tab. The tab is kept in the URL (?tab=).
const CERT_TABS: { key: string; label: string; View: React.ComponentType }[] = [
  { key: 'relieving', label: 'Relieving Orders', View: RelievingOrdersView },
  { key: 'staff-details', label: 'Details of Staff', View: StaffDetailsView },
];

export default function Certificates() {
  const [params, setParams] = useSearchParams();
  const active = CERT_TABS.find((t) => t.key === params.get('tab')) ?? CERT_TABS[0];

  return (
    <div className="h-full flex flex-col gap-3">
      <div className="flex-shrink-0 flex gap-1 border-b border-sky-100">
        {CERT_TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => setParams({ tab: t.key })}
            className={`px-3 py-2 text-xs font-semibold border-b-2 -mb-px cursor-pointer transition-colors ${
              t === active ? 'border-sky-500 text-sky-600' : 'border-transparent text-gray-500 hover:text-gray-700'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>
      <active.View />
    </div>
  );
}
