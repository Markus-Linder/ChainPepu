// Preview bar shown on every customer draft: marks the page as a draft of the agency
// and links to the order page. Include with:
// <script src="../_shared/vorschau.js" data-slug="demo-dachdeckerei" data-firma="Dachdeckerei Berger" data-paket="website" defer></script>
// data-paket: id from config.json "packages" (website | app | kombi).
(async () => {
  const me = document.currentScript || document.querySelector('script[data-slug]');
  const slug = me.dataset.slug;
  const firma = me.dataset.firma;
  const paket = me.dataset.paket || 'website';
  let cfg = { agencyName: 'Agentur', packages: [] };
  try {
    cfg = await (await fetch(new URL('../../config.json', me.src))).json();
  } catch { /* keep defaults */ }
  const pkg = () => cfg.packages.find((p) => p.id === paket) ?? { setupPrice: 0 };
  const eur = (n) => new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(n);
  const bar = document.createElement('div');
  bar.setAttribute('role', 'region');
  bar.setAttribute('aria-label', 'Entwurf');
  bar.innerHTML = `
    <style>
      .wv-bar{position:fixed;left:50%;bottom:16px;transform:translateX(-50%) translateY(140%);z-index:9999;display:flex;gap:14px;align-items:center;
        background:rgba(17,17,20,.92);backdrop-filter:blur(10px);color:#fff;padding:10px 10px 10px 18px;border-radius:999px;
        font:500 14px/1.3 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;box-shadow:0 12px 40px rgba(0,0,0,.35);
        transition:transform .7s cubic-bezier(.2,.9,.2,1);max-width:calc(100vw - 24px)}
      .wv-bar.in{transform:translateX(-50%) translateY(0)}
      .wv-bar small{opacity:.7;display:block;font-weight:400}
      .wv-bar a{background:#fff;color:#111;text-decoration:none;font-weight:700;padding:10px 18px;border-radius:999px;white-space:nowrap}
      .wv-bar a:hover{background:#ffd84d}
      @media(max-width:560px){.wv-bar{font-size:12px;padding-left:14px;bottom:10px}.wv-bar small{display:none}.wv-bar a{padding:9px 13px}}
    </style>
    <div class="wv-bar"><div>Entwurf für ${firma}<small>von ${cfg.agencyName} · ab ${eur(pkg().setupPrice)}</small></div>
    <a href="${new URL(`../../bestellen/?site=${encodeURIComponent(slug)}&firma=${encodeURIComponent(firma)}&paket=${encodeURIComponent(paket)}`, me.src)}">${paket === 'app' ? 'App' : 'Website'} übernehmen →</a></div>`;
  document.body.appendChild(bar);
  setTimeout(() => bar.querySelector('.wv-bar').classList.add('in'), 1800);
})();
