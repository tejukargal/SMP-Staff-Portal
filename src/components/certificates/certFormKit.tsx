import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type React from 'react';
import { dmy, isIsoDate, parseDmy } from '@/utils/certificates/letterhead';

// Form pieces shared by the certificate modals.

// A4 at 96 dpi
const A4_W = 794;
const A4_H = 1123;

export const FIELD =
  'block w-full border border-[#E5E7EB] rounded-lg px-2.5 py-1.5 text-xs text-[#374151] bg-white placeholder:text-[#9CA3AF] ' +
  'focus:outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-500';

export function Label({ children, hint }: { children: React.ReactNode; hint?: string }) {
  return (
    <span className="flex items-baseline justify-between gap-2 mb-1 text-[10px]">
      <span className="font-medium text-[#6B7280]">{children}</span>
      {hint && <span className="text-[#9CA3AF]">{hint}</span>}
    </span>
  );
}

export function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h3 className="text-[11px] font-semibold text-[#374151] uppercase tracking-wide mb-2" style={{ fontFamily: 'inherit' }}>{title}</h3>
      <div className="space-y-2.5">{children}</div>
    </section>
  );
}

export function Segmented<T extends string>({ value, options, onChange }: {
  value: T; options: { value: T; label: string }[]; onChange: (v: T) => void;
}) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
          className={`px-2.5 py-1 rounded-full text-[11px] font-medium border transition-colors cursor-pointer ${
            o.value === value ? 'border-sky-600 bg-sky-50 text-sky-700' : 'border-[#E5E7EB] text-[#6B7280] hover:bg-[#F3F4F6]'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/**
 * Typed dd/mm/yyyy field. `value` is 'yyyy-MM-dd' once the date is complete; until then it is
 * the raw text, so that forms can refuse a half-typed date instead of silently dropping it.
 */
export function DmyDateInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [text, setText] = useState(() => dmy(value));
  const [blurred, setBlurred] = useState(false);

  // Follow outside changes without fighting the user's typing
  useEffect(() => {
    setText((t) => ((parseDmy(t) || t) === value ? t : dmy(value)));
  }, [value]);

  const invalid = blurred && value !== '' && !isIsoDate(value);
  return (
    <input
      className={`${FIELD} tabular-nums ${invalid ? '!border-red-500' : ''}`}
      inputMode="numeric"
      placeholder="dd/mm/yyyy"
      maxLength={10}
      value={text}
      onChange={(e) => {
        const v = e.target.value.replace(/[^\d/.-]/g, '');
        setText(v);
        setBlurred(false);
        onChange(parseDmy(v) || v);
      }}
      onBlur={() => { setBlurred(true); setText(dmy(value)); }}
    />
  );
}

/** An A4 document rendered at print size in an iframe, scaled to the column width. */
export function ScaledPreview({ html }: { html: string }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.6);

  useLayoutEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    // Rounded so that sub-pixel jitter can't keep re-triggering the observer
    const update = () => setScale(Math.min(1, Math.floor((el.clientWidth / A4_W) * 1000) / 1000));
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  return (
    <div ref={boxRef} className="w-full">
      <div className="relative overflow-hidden rounded-md bg-white shadow-md ring-1 ring-black/5" style={{ height: A4_H * scale, width: A4_W * scale }}>
        <iframe
          title="Certificate preview"
          srcDoc={html}
          sandbox="allow-scripts"
          className="absolute left-0 top-0 border-0 origin-top-left pointer-events-none"
          style={{ width: A4_W, height: A4_H, transform: `scale(${scale})` }}
        />
      </div>
    </div>
  );
}
