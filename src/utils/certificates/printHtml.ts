/**
 * Opens a certificate document in its own window, prints it and closes the window.
 * When printing after an await, pass a `target` window opened synchronously in the
 * click handler, otherwise the browser blocks the popup.
 */
export function openPrintHtml(doc: string, target?: Window | null): void {
  const html = doc.replace('</body>', () => `<script>
  window.addEventListener('load', function () {
    window.addEventListener('afterprint', function () { window.close(); });
    setTimeout(function () { window.print(); }, 60);
  });
</script>\n</body>`);
  const url = URL.createObjectURL(new Blob([html], { type: 'text/html; charset=utf-8' }));
  setTimeout(() => URL.revokeObjectURL(url), 60_000);

  if (target && !target.closed) {
    target.location.href = url;
  } else if (!window.open(url, '_blank')) {
    // Popup blocked: a link click is usually still allowed
    const a = document.createElement('a');
    a.href = url;
    a.target = '_blank';
    a.click();
  }
}
