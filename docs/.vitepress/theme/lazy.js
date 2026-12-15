// <umlimator-map> elements load their module only when one comes within a screen of view (audit 2026-12-15: every page
// fetched the element and the map module, 218 KB gzip, and the home page the all-types bundle, 1.1 MB, on first paint).
// Until then an element keeps its height, so nothing moves when it draws. Pages change without a reload, so new
// elements are watched for too. Returns a function that stops watching.
export function lazyElements(doc, load, IO = globalThis.IntersectionObserver, MO = globalThis.MutationObserver) {
  let loaded = false;
  const go = () => { if (loaded) return; loaded = true; stop(); load(); };
  const io = IO ? new IO(es => { if (es.some(e => e.isIntersecting)) go(); }, { rootMargin: '100% 0px' }) : null;
  const scan = () => {
    for (const el of doc.querySelectorAll('umlimator-map:not([data-um-watched])')) {
      el.setAttribute('data-um-watched', '');
      const hgt = parseFloat(el.getAttribute('height'));
      if (hgt > 0 && !el.style.minHeight) el.style.minHeight = `${hgt}px`;
      if (io) io.observe(el); else go();
    }
  };
  const mo = MO ? new MO(scan) : null;
  function stop() { io?.disconnect(); mo?.disconnect(); }
  scan();
  if (!loaded) mo?.observe(doc.body || doc.documentElement, { childList: true, subtree: true });
  return stop;
}
