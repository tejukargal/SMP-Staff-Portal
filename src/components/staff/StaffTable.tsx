import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Eye, Pencil, Trash2, CalendarDays, ShieldCheck, FileText, FileOutput, ClipboardList } from 'lucide-react';
import { Table, Thead, Th, Tr, Td } from '@/components/ui/Table';
import { DeptBadge, StatusBadge } from '@/components/ui/Badge';
import { SkeletonRow } from '@/components/ui/Spinner';
import { formatDate, computeDOR } from '@/utils/dateUtils';
import type { StaffRecord } from '@/types';

interface Props {
  staff: StaffRecord[];
  loading: boolean;
  isAdmin: boolean;
  onDelete: (staff: StaffRecord) => void;
  onLeave: (staff: StaffRecord) => void;
  onLic?: (staff: StaffRecord) => void;
  onCertificate?: (staff: StaffRecord) => void;
  onRelieve?: (staff: StaffRecord) => void;
  onStaffDetails?: (staff: StaffRecord) => void;
  startIndex?: number;
  className?: string;
}

interface ContextMenu {
  x: number;
  y: number;
  record: StaffRecord;
}

export function StaffTable({ staff, loading, isAdmin, onDelete, onLeave, onLic, onCertificate, onRelieve, onStaffDetails, startIndex = 1, className }: Props) {
  const navigate = useNavigate();
  const [ctx, setCtx] = useState<ContextMenu | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  // Close on outside click, Escape, or scroll
  useEffect(() => {
    if (!ctx) return;
    const close = (e: MouseEvent) => {
      if (menuRef.current && menuRef.current.contains(e.target as Node)) return;
      setCtx(null);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setCtx(null); };
    document.addEventListener('mousedown', close);
    document.addEventListener('scroll', close as EventListener, true);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('scroll', close as EventListener, true);
      document.removeEventListener('keydown', onKey);
    };
  }, [ctx]);

  function openCtx(e: React.MouseEvent, record: StaffRecord) {
    e.preventDefault();
    // Clamp so menu doesn't overflow viewport
    const menuW = 180;
    const menuH = isAdmin ? 330 : 80;
    const x = Math.min(e.clientX, window.innerWidth  - menuW - 8);
    const y = Math.min(e.clientY, window.innerHeight - menuH - 8);
    setCtx({ x, y, record });
  }

  return (
    <>
      <Table className={className}>
        <Thead>
          <tr>
            <Th>Sl</Th>
            <Th>Name</Th>
            <Th>Emp ID</Th>
            <Th>Designation</Th>
            <Th>Type</Th>
            <Th>Dept</Th>
            <Th>Status</Th>
            <Th className="text-center">DOE</Th>
            <Th className="text-center">DOR</Th>
          </tr>
        </Thead>
        <tbody>
          {loading
            ? Array.from({ length: 5 }).map((_, i) => <SkeletonRow key={i} cols={9} />)
            : staff.length === 0
            ? (
              <tr>
                <td colSpan={9} className="px-3 py-12 text-center text-sm text-[#6B7280]">
                  No staff records found
                </td>
              </tr>
            )
            : staff.map((s, i) => (
              <Tr
                key={s.id}
                onContextMenu={(e) => openCtx(e, s)}
                className="cursor-context-menu select-none"
              >
                <Td className="font-mono text-xs text-[#6B7280] w-10">{startIndex + i}</Td>
                <Td><span className="font-medium">{s.name}</span></Td>
                <Td className="font-mono text-xs font-bold">{s.empId}</Td>
                <Td className="text-xs font-bold">{s.designation}</Td>
                <Td className="text-xs text-[#6B7280]">{s.type}</Td>
                <Td><DeptBadge dept={s.dept} /></Td>
                <Td><StatusBadge status={s.status} /></Td>
                <Td className="text-xs text-[#6B7280] text-center">{formatDate(s.doe)}</Td>
                <Td className="text-xs text-[#6B7280] text-center">{formatDate(computeDOR(s.dob) || s.dor)}</Td>
              </Tr>
            ))}
        </tbody>
      </Table>

      {/* Context menu */}
      {ctx && (
        <div
          ref={menuRef}
          className="fixed z-50 min-w-40 rounded-lg border border-[#E2E5EA] bg-white shadow-xl py-1 text-sm"
          style={{ top: ctx.y, left: ctx.x, animation: 'modal-enter 0.12s ease-out' }}
        >
          <button
            onClick={() => { navigate(`/staff/${ctx.record.id}`); setCtx(null); }}
            className="w-full flex items-center gap-2.5 px-3 py-2 text-left text-[#374151] hover:bg-[#F7F8FA] transition-colors"
          >
            <Eye className="w-3.5 h-3.5 text-[#6B7280]" />
            View
          </button>
          <button
            onClick={() => { onCertificate?.(ctx.record); setCtx(null); }}
            className="w-full flex items-center gap-2.5 px-3 py-2 text-left text-[#374151] hover:bg-[#F7F8FA] transition-colors"
          >
            <FileText className="w-3.5 h-3.5 text-[#6B7280]" />
            Sal Cert Appln
          </button>
          {isAdmin && (
            <>
              {onRelieve && ctx.record.status === 'IN SERVICE' && (
                <button
                  onClick={() => { onRelieve(ctx.record); setCtx(null); }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-left text-[#374151] hover:bg-[#F7F8FA] transition-colors"
                >
                  <FileOutput className="w-3.5 h-3.5 text-[#6B7280]" />
                  Relieving Order
                </button>
              )}
              {onStaffDetails && ctx.record.status === 'IN SERVICE' && (
                <button
                  onClick={() => { onStaffDetails(ctx.record); setCtx(null); }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-left text-[#374151] hover:bg-[#F7F8FA] transition-colors"
                >
                  <ClipboardList className="w-3.5 h-3.5 text-[#6B7280]" />
                  Details of Staff
                </button>
              )}
              <button
                onClick={() => { navigate(`/staff/${ctx.record.id}/edit`); setCtx(null); }}
                className="w-full flex items-center gap-2.5 px-3 py-2 text-left text-[#374151] hover:bg-[#F7F8FA] transition-colors"
              >
                <Pencil className="w-3.5 h-3.5 text-[#6B7280]" />
                Edit
              </button>
              <button
                onClick={() => { onLeave(ctx.record); setCtx(null); }}
                className="w-full flex items-center gap-2.5 px-3 py-2 text-left text-[#374151] hover:bg-[#F7F8FA] transition-colors"
              >
                <CalendarDays className="w-3.5 h-3.5 text-[#6B7280]" />
                Leave Balances
              </button>
              <button
                onClick={() => { onLic?.(ctx.record); setCtx(null); }}
                className="w-full flex items-center gap-2.5 px-3 py-2 text-left text-[#374151] hover:bg-[#F7F8FA] transition-colors"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-[#6B7280]" />
                LIC Policy
              </button>
              <div className="my-1 border-t border-[#F3F4F6]" />
              <button
                onClick={() => { onDelete(ctx.record); setCtx(null); }}
                className="w-full flex items-center gap-2.5 px-3 py-2 text-left text-[#DC2626] hover:bg-[#FEF2F2] transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete
              </button>
            </>
          )}
        </div>
      )}
    </>
  );
}
