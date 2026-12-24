import logoUrl from '@/assets/institute-logo.png';

// Institute letterhead and A4 page shared by every certificate the portal issues.

export function esc(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function isIsoDate(s: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(s);
}

/** 'yyyy-MM-dd' → 'dd/mm/yyyy'; anything else is returned as it is. */
export function dmy(iso: string): string {
  return isIsoDate(iso) ? iso.split('-').reverse().join('/') : iso;
}

/** 'dd/mm/yyyy' (also d/m/yyyy, dd-mm-yyyy, dd.mm.yyyy, ddmmyyyy) → 'yyyy-MM-dd', or '' if not a real date. */
export function parseDmy(text: string): string {
  const t = text.trim();
  const m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(t) ?? /^(\d{2})(\d{2})(\d{4})$/.exec(t);
  if (!m) return '';
  const [d, mo, y] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (y < 2000 || y > 2100 || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return '';
  return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

export function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const CSS = `
  * { margin: 0; padding: 0; box-sizing: border-box; }
  html, body { background: #fff; color: #000; }
  .page {
    position: relative; width: 210mm; height: 297mm; overflow: hidden;
    page-break-after: always; break-after: page;
    font-family: 'Palatino Linotype', Palatino, 'Book Antiqua', 'Times New Roman', serif;
  }
  .page:last-of-type { page-break-after: auto; break-after: auto; }
  .lh { position: absolute; top: 0; left: 10mm; right: 10mm; height: 44mm; text-align: center; font-family: Arial, Helvetica, sans-serif; border-bottom: 1.3mm double #000; }
  .lh div { position: absolute; left: 0; right: 0; white-space: nowrap; line-height: 1; }
  .lh .code { top: 6mm; left: auto; right: 21mm; font: bold 9pt/1 'Trebuchet MS', Arial, sans-serif; }
  .lh .name { top: 10mm; right: 11mm; font: bold 20pt/1 'Trebuchet MS', Arial, sans-serif; }
  .lh .appr { top: 18.2mm; right: 26mm; font: 8.5pt/1 'Trebuchet MS', Arial, sans-serif; }
  .lh .addr { top: 24mm; font-size: 12pt; }
  .lh .gia  { top: 31mm; font-size: 8pt; }
  .lh .tel  { top: 36.8mm; font-size: 12pt; }
  .lh img { position: absolute; top: 9.5mm; right: 15mm; width: 23mm; height: 23mm; object-fit: contain; filter: brightness(1.03); }
  .refrow { position: absolute; top: 50mm; left: 21mm; right: 24mm; display: flex; justify-content: space-between; font: 10pt/1.2 Arial, Helvetica, sans-serif; }
  .content { position: absolute; top: 70mm; bottom: 34mm; left: 14.5mm; right: 13mm; font-size: 13.5pt; line-height: 1.44; overflow: hidden; }
  .foot { position: absolute; left: 0; right: 0; bottom: 25mm; text-align: center; font: 9pt/1.2 Arial, Helvetica, sans-serif; }
  @page { size: A4 portrait; margin: 0; }
  @media print { body { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }
`;

// Long text steps the font down until the letter fits its page again.
const FIT_SCRIPT = `
function fitPages() {
  document.querySelectorAll('.content').forEach(function (c) {
    var size = 13.5;
    while (c.scrollHeight > c.clientHeight + 1 && size > 8) { size -= 0.25; c.style.fontSize = size + 'pt'; }
  });
}
if (document.readyState === 'complete') fitPages(); else window.addEventListener('load', fitPages);`;

export interface LetterPage {
  refNo: string;
  issueDate: string;
  /** Trusted HTML: escape any user text before it gets here. */
  contentHTML: string;
}

/** One A4 sheet on the institute letterhead. */
export function letterPage(p: LetterPage): string {
  // Print windows and previews don't share the app's base URL, so the logo needs an absolute one.
  const logo = esc(new URL(logoUrl, window.location.origin).href);
  return `<section class="page">
  <div class="lh">
    <div class="code">[Inst. Code: 308]</div>
    <div class="name">Sanjay Memorial Polytechnic</div>
    <div class="appr">(Approved by A.I.C.T.E., New &#8211; Delhi, and running with Grant &#8211; in &#8211; aid of State Govt. of Karnataka)</div>
    <div class="addr">Ikkeri Road, Sagar- 577 401, Shimoga Dist., Karnataka</div>
    <div class="gia">(Grant-in-Aid order No. ED 286 TPE 98 Bangalore Dt: 05/02/2001)</div>
    <div class="tel">Phone: 08183 - &nbsp; 226034</div>
    <img src="${logo}" alt="">
  </div>
  <div class="refrow"><span>Ref: ${esc(p.refNo)}</span><span>Date : ${esc(dmy(p.issueDate))}</span></div>
  <div class="content">${p.contentHTML}</div>
  <div class="foot">Email : smp308ppl@gmail.com, Website : www.smpolytechnic.org.in</div>
</section>`;
}

/** A complete print document from ready-made A4 sheets: `letterPage`s or plain `<section class="page">`s. */
export function buildPrintDocument(title: string, css: string, sheets: string[]): string {
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8"><title>${esc(title)}</title>
<style>${CSS}${css}</style></head>
<body>${sheets.join('\n')}
<script>${FIT_SCRIPT}</script>
</body></html>`;
}

/** A complete print document on the institute letterhead, one A4 sheet per page given. */
export function buildLetterDocument(title: string, css: string, pages: LetterPage[]): string {
  return buildPrintDocument(title, css, pages.map(letterPage));
}
