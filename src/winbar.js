// DotBase-style window bar (same as DotBase and Surf): Raven draws its own thin title bar instead of the desktop's.
// Yellow minimises, blue toggles full screen, red closes. In full screen the bar goes
// away and the three buttons slide in when the mouse reaches the top-right corner.
(() => {
  const T = window.__TAURI__;
  if (!T || !T.window || document.documentElement.dataset.platform === 'ios') return;
  const win = T.window.getCurrentWindow();
  const g = (d) => `<span><svg width="8" height="8" viewBox="0 0 8 8" fill="none" stroke="#1a1200" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="${d}"/></svg></span>`;
  const buttons = () => `<div class="wbs">
    <button class="wb" data-wb="min" aria-label="Minimise" title="Minimise" style="--w:#f5b32a">${g('M1.5 4h5')}</button>
    <button class="wb" data-wb="full" aria-label="Full screen" title="Full screen" style="--w:#12a9bd">${g('M4.5 1.5h2v2M3.5 6.5h-2v-2')}</button>
    <button class="wb" data-wb="close" aria-label="Close window" title="Close window" style="--w:#ee5350">${g('m2 2 4 4M6 2 2 6')}</button></div>`;

  async function setFull(on) {
    await win.setFullscreen(on);
    document.documentElement.classList.toggle('win-full', on);
    document.querySelectorAll('[data-wb="full"]').forEach((b) => { b.title = b.ariaLabel = on ? 'Leave full screen' : 'Full screen'; });
  }
  const run = (a) => {
    if (a === 'min') win.minimize();
    if (a === 'close') win.close();
    if (a === 'full') win.isFullscreen().then((on) => setFull(!on));
  };


  function mount() {
    const toolbar = document.querySelector('[data-winbar="inline"]');
    let host;
    if (toolbar) {                                   // Link mini browser: the buttons go at the end of its toolbar
      toolbar.insertAdjacentHTML('beforeend', buttons());
      toolbar.setAttribute('data-tauri-drag-region', '');
      host = toolbar;
    } else {                                         // DotBase: a thin bar above everything
      host = document.createElement('div');
      host.className = 'hm';
      host.setAttribute('data-tauri-drag-region', '');
      host.innerHTML = `<span class="wt" data-tauri-drag-region></span>${buttons()}`;
      document.body.prepend(host);
      document.documentElement.classList.add('has-winbar');
      const wt = host.querySelector('.wt');
      win.title().then((t) => { wt.textContent = t || 'Raven'; }).catch(() => { wt.textContent = 'Raven'; });
    }
    host.addEventListener('click', (e) => { const b = e.target.closest('[data-wb]'); if (b) run(b.dataset.wb); });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'F11') { e.preventDefault(); run('full'); }
    });
    win.isFullscreen().then((on) => on && setFull(true)).catch(() => {});
  }
  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', mount) : mount();
})();
