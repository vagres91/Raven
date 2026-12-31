// ================= Raven =================
// Reminders on the computer and the iPhone. The reminders live in the Raven API (a small .NET
// server); every call goes through Rust (`raven_call`), which only allows its own routes.
// Turkish or English, from the system language.
(() => {
  const invoke = (cmd, args) => window.__TAURI__.core.invoke(cmd, args);
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* ---------- language ---------- */
  const TR = (localStorage.getItem('raven.lang') || (navigator.languages || [navigator.language || 'en'])[0] || 'en').toLowerCase().startsWith('tr');
  const W = {
    'Today': 'Bugün', 'This week': 'Bu hafta', 'All reminders': 'Tüm hatırlatıcılar', 'Settings': 'Ayarlar',
    'Refresh': 'Yenile', 'Try again': 'Tekrar dene', 'Mark done': 'Yapıldı olarak işaretle', 'Done': 'Yapıldı', 'Delete': 'Sil',
    'Nothing for today': 'Bugün için bir şey yok', 'Add one under All reminders.': 'Tüm hatırlatıcılar\'dan ekleyebilirsin.',
    'No reminders this week': 'Bu hafta hatırlatıcı yok', 'No reminders yet': 'Henüz hatırlatıcı yok', 'today': 'bugün',
    'New reminder, e.g. Khan Academy: Algebra 1': 'Yeni hatırlatıcı, ör. Khan Academy: Algebra 1',
    'Weekly': 'Haftalık', 'Daily': 'Her gün', 'Once': 'Bir kez', 'No subject': 'Konu yok', 'Minutes': 'Dakika', 'Add': 'Ekle',
    'Every day': 'Her gün', 'min': 'dk', 'Loading…': 'Yükleniyor…', 'Added': 'Eklendi', 'Saved': 'Kaydedildi', 'Connected': 'Bağlandı',
    'Delete this reminder and its history?': 'Bu hatırlatıcı ve geçmişi silinsin mi?',
    'Math': 'Matematik', 'Chemistry': 'Kimya', 'Biology': 'Biyoloji', 'Japanese': 'Japonca', 'English': 'İngilizce', 'MEXT': 'MEXT',
    "Can't reach your reminders": 'Hatırlatıcılarına ulaşılamıyor',
    'Connect your iPhone': 'iPhone\'unu bağla',
    'Open Raven on the iPhone, go to Settings and type these two:': 'iPhone\'da Raven\'ı aç, Ayarlar\'a gir ve şu ikisini yaz:',
    'Address': 'Adres', 'Secret': 'Gizli anahtar', 'Show': 'Göster', 'Hide': 'Gizle', 'Copy': 'Kopyala', 'Copied': 'Kopyalandı',
    'Let my iPhone connect over the Wi-Fi': 'iPhone\'um Wi-Fi üzerinden bağlanabilsin',
    'Both have to be on the same Wi-Fi. If the iPhone can\'t connect, allow Raven (RavenApi) in the firewall.': 'İkisi de aynı Wi-Fi\'da olmalı. iPhone bağlanamıyorsa güvenlik duvarında Raven\'a (RavenApi) izin ver.',
    'Turn it on to see the address.': 'Adresi görmek için aç.',
    'The reminders server': 'Hatırlatıcı sunucusu', 'Running': 'Çalışıyor', 'Building (first start, a minute or two)': 'Hazırlanıyor (ilk açılış, bir iki dakika)',
    'Starting': 'Başlıyor', 'Not running': 'Çalışmıyor',
    'Raven runs it on this computer. It comes with Raven, nothing else to install.': 'Raven onu bu bilgisayarda çalıştırır. Raven ile birlikte gelir, başka bir şey kurman gerekmez.',
    'New Secret': 'Yeni anahtar', 'A new Secret signs out the iPhone until you type the new one there.': 'Yeni anahtar, sen orada yenisini yazana kadar iPhone\'un bağlantısını keser.',
    'Advanced': 'Gelişmiş', 'Your own copy of the server (folder, empty: the one that comes with Raven)': 'Sunucunun kendi kopyan (klasör; boş: Raven\'la gelen)',
    'Save': 'Kaydet', 'Language': 'Dil', 'System': 'Sistem',
    'Connect to your computer': 'Bilgisayarına bağlan',
    'Raven on the computer shows these under Settings → Connect your iPhone.': 'Bilgisayardaki Raven bunları Ayarlar → iPhone\'unu bağla altında gösterir.',
    "Computer's address": 'Bilgisayarın adresi', 'Connect': 'Bağlan',
    'e.g. 192.168.1.20:5086': 'ör. 192.168.1.20:5086', '16 letters and digits': '16 harf ve rakam',
    'Your reminders live on your computer. Keep Raven open there.': 'Hatırlatıcıların bilgisayarında durur. Raven orada açık kalsın.',
    'Set up': 'Kur', 'Connect to your computer first.': 'Önce bilgisayarına bağlan.',
    'Raven keeps your reminders on your computer. Connect to it once and they show up here.': 'Raven hatırlatıcılarını bilgisayarında tutar. Bir kez bağlan, burada görünsünler.',
    'Copy the Claude connector address': 'Claude bağlayıcı adresini kopyala',
    'Claude can read and add your reminders with this address (it holds your Secret).': 'Claude bu adresle hatırlatıcılarını okuyup ekleyebilir (içinde gizli anahtarın var).'
  };
  const t = (s) => (TR && W[s]) || s;
  const LOCALE = TR ? 'tr-TR' : 'en-GB';
  const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  const dayWord = (d) => (TR ? new Date(2026, 11, 28 + DAYS.indexOf(d)).toLocaleDateString(LOCALE, { weekday: 'long' }) : d);
  const SUBJECTS = ['Math', 'Chemistry', 'Biology', 'Japanese', 'English', 'MEXT'];

  /* ---------- state ---------- */
  const R = { tab: 'today', today: null, week: null, all: null, error: '', loading: false, at: 0, info: null, showKey: false };
  const call = (method, path, body) => invoke('raven_call', { method, path, body: body ?? null });
  const hm = (x) => String(x || '').slice(0, 5);
  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const dayName = (s) => new Date(s + 'T12:00:00').toLocaleDateString(LOCALE, { weekday: 'long', day: 'numeric', month: 'short' });
  const phone = () => R.info && R.info.platform === 'ios';
  const linked = () => !phone() || (R.info.url && R.info.key);
  const groups = (k) => (k || '').replace(/(.{4})(?=.)/g, '$1 ');

  /* ---------- icons ---------- */
  const P = {
    today: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    week: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/>',
    all: '<path d="M4 6h16M4 12h16M4 18h10"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-1.8-.3 1.6 1.6 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.6 1.6 0 0 0-1-1.5 1.6 1.6 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0 .3-1.8 1.6 1.6 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.6 1.6 0 0 0 1.5-1 1.6 1.6 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 1.8.3H9a1.6 1.6 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.6 1.6 0 0 0 1 1.5 1.6 1.6 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0-.3 1.8V9a1.6 1.6 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.6 1.6 0 0 0-1.5 1z"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
    refresh: '<path d="M20 11a8 8 0 0 0-14.9-3M4 4v4h4M4 13a8 8 0 0 0 14.9 3M20 20v-4h-4"/>',
    copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h8"/>',
    phone: '<rect x="7" y="2" width="10" height="20" rx="2.5"/><path d="M11 18h2"/>',
    wifi: '<path d="M2 9a15 15 0 0 1 20 0M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0"/><circle cx="12" cy="19.5" r="1"/>'
  };
  const ic = (n) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${P[n] || ''}</svg>`;

  /* ---------- toast ---------- */
  let toastTimer = 0;
  function toast(title, text) {
    const el = $('#toast');
    el.innerHTML = `<b>${esc(title)}</b>${text ? `<span>${esc(text)}</span>` : ''}`;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 3200);
  }
  const fail = (e) => toast('Raven', String((e && e.message) || e));

  /* ---------- data ---------- */
  async function load(force) {
    if (!linked()) return;
    if (R.loading || (!force && R.at && Date.now() - R.at < 20000)) return;
    R.loading = true;
    try {
      const [today, week, all] = await Promise.all([call('GET', '/api/today'), call('GET', '/api/week'), call('GET', '/api/reminders')]);
      Object.assign(R, { today, week, all, error: '', at: Date.now() });
    } catch (e) {
      R.error = String((e && e.message) || e);
      R.at = Date.now();
    }
    R.loading = false;
  }
  const doneToday = () => (R.today || []).filter((o) => o.done).length;

  /* ---------- pieces ---------- */
  function head(title, sub, btns = '') {
    return `<div class="head"><div><div class="eyebrow">Raven</div><h1>${esc(title)}</h1>${sub ? `<div class="sub">${sub}</div>` : ''}</div>${btns}</div>`;
  }
  function row(o) {
    const subj = o.subject ? `<span class="subj">${esc(t(o.subject))}</span>` : '';
    return `<div class="row ${o.done ? 'done' : ''}">
      <button class="check" data-a="done" data-id="${o.id}" data-date="${esc(o.date)}" ${o.done ? 'disabled' : ''} title="${t(o.done ? 'Done' : 'Mark done')}">${o.done ? ic('check') : ''}</button>
      <div class="time">${hm(o.time)}</div>
      <div class="body"><b>${esc(o.title)}</b><span>${subj}${o.minutes ? `${o.minutes} ${t('min')}` : ''}${o.note ? ` · ${esc(o.note)}` : ''}</span></div>
    </div>`;
  }
  function empty(title, text, btn = '') {
    return `<div class="empty"><img src="raven.svg" alt=""><h3>${esc(title)}</h3>${text ? `<p>${text}</p>` : ''}${btn}</div>`;
  }
  function problem() {
    return empty(t("Can't reach your reminders"), esc(R.error),
      `<div class="btns"><button class="btn primary" data-a="reload">${ic('refresh')}${t('Try again')}</button><button class="btn" data-a="tab" data-tab="settings">${ic('settings')}${t('Settings')}</button></div>`);
  }

  /* ---------- pages ---------- */
  function today() {
    const list = R.today || [];
    const sub = list.length ? `${doneToday()} / ${list.length} · ${esc(dayName(iso(new Date())))}` : esc(dayName(iso(new Date())));
    return head(t('Today'), sub, `<button class="btn ghost" data-a="reload" title="${t('Refresh')}">${ic('refresh')}</button>`) +
      (list.length ? `<div class="progress"><i style="width:${Math.round((doneToday() / list.length) * 100)}%"></i></div><div class="list">${list.map(row).join('')}</div>`
        : empty(t('Nothing for today'), t('Add one under All reminders.')));
  }
  function week() {
    const list = R.week || [];
    const byDay = new Map();
    for (const o of list) { if (!byDay.has(o.date)) byDay.set(o.date, []); byDay.get(o.date).push(o); }
    const done = list.filter((o) => o.done).length;
    const now = iso(new Date());
    return head(t('This week'), list.length ? `${done} / ${list.length}` : '') +
      ([...byDay].map(([d, rows]) => `<div class="day ${d === now ? 'now' : ''}"><h4>${esc(dayName(d))}${d === now ? ` <em>${t('today')}</em>` : ''}</h4>
        <div class="list">${rows.map(row).join('')}</div></div>`).join('') || empty(t('No reminders this week'), ''));
  }
  function rule(r) {
    const when = r.repeat === 'Daily' ? t('Every day') : r.repeat === 'Weekly' ? esc(dayWord(r.day || '')) : r.date ? esc(dayName(r.date)) : t('Once');
    return `<div class="row rule">
      <div class="time">${hm(r.time)}</div>
      <div class="body"><b>${esc(r.title)}</b><span>${when}${r.subject ? ` · ${esc(t(r.subject))}` : ''}${r.minutes ? ` · ${r.minutes} ${t('min')}` : ''}</span></div>
      <button class="icon del" data-a="delete" data-id="${r.id}" title="${t('Delete')}">${ic('trash')}</button>
    </div>`;
  }
  function all() {
    const list = R.all || [];
    return head(t('All reminders'), String(list.length)) + `
      <form class="add" data-form>
        <input name="title" placeholder="${esc(t('New reminder, e.g. Khan Academy: Algebra 1'))}" required maxlength="120">
        <div class="add-row">
          <select name="repeat"><option value="Weekly">${t('Weekly')}</option><option value="Daily">${t('Daily')}</option><option value="None">${t('Once')}</option></select>
          <select name="day">${DAYS.map((d) => `<option value="${d}">${esc(dayWord(d))}</option>`).join('')}</select>
          <input type="date" name="date" value="${iso(new Date())}" hidden>
          <input type="time" name="time" value="19:00" required>
          <select name="subject"><option value="">${t('No subject')}</option>${SUBJECTS.map((s) => `<option value="${s}">${esc(t(s))}</option>`).join('')}</select>
          <input type="number" name="minutes" value="45" min="0" max="600" title="${t('Minutes')}">
          <button class="btn primary" type="submit">${ic('plus')}${t('Add')}</button>
        </div>
      </form>
      <div class="list">${list.map(rule).join('') || empty(t('No reminders yet'), '')}</div>`;
  }
  function langField() {
    const cur = localStorage.getItem('raven.lang') || 'system';
    return `<div class="field"><label>${t('Language')}</label><select data-lang>${[['system', t('System')], ['en', 'English'], ['tr', 'Türkçe']].map(([k, l]) => `<option value="${k}" ${k === cur ? 'selected' : ''}>${l}</option>`).join('')}</select></div>`;
  }
  function settingsDesktop() {
    const i = R.info || {};
    const st = String(i.server || '');
    const status = st.startsWith('error') ? `${t('Not running')}: ${esc(st.slice(7))}` : st === 'building' ? t('Building (first start, a minute or two)') : st === 'starting' ? t('Starting') : t('Running');
    const mcp = `http://127.0.0.1:${i.port}/mcp/${i.key}`;
    return head(t('Settings'), '') + `
      <section class="card">
        <h3>${ic('phone')}${t('Connect your iPhone')}</h3>
        <label class="switch"><input type="checkbox" data-share ${i.share ? 'checked' : ''}><span></span>${t('Let my iPhone connect over the Wi-Fi')}</label>
        ${i.share ? `<p class="hint">${t('Open Raven on the iPhone, go to Settings and type these two:')}</p>
        <div class="pair">
          <div><label>${t('Address')}</label><code>${esc(i.lan || '…')}</code><button class="icon" data-copy="${esc(i.lan || '')}" title="${t('Copy')}">${ic('copy')}</button></div>
          <div><label>${t('Secret')}</label><code>${R.showKey ? esc(groups(i.key)) : '•••• •••• •••• ••••'}</code><button class="btn ghost small" data-a="showkey">${t(R.showKey ? 'Hide' : 'Show')}</button><button class="icon" data-copy="${esc(i.key)}" title="${t('Copy')}">${ic('copy')}</button></div>
        </div>
        <p class="hint">${t("Both have to be on the same Wi-Fi. If the iPhone can't connect, allow Raven (RavenApi) in the firewall.")}</p>` : `<p class="hint">${t('Turn it on to see the address.')}</p>`}
      </section>
      <section class="card">
        <h3>${ic('wifi')}${t('The reminders server')}</h3>
        <p class="status ${st.startsWith('error') ? 'bad' : ''}">${status}</p>
        <p class="hint">${t('Raven runs it on this computer. It comes with Raven, nothing else to install.')}</p>
        <div class="btns"><button class="btn" data-copy="${esc(mcp)}">${ic('copy')}${t('Copy the Claude connector address')}</button>
          <button class="btn" data-a="newkey">${t('New Secret')}</button></div>
        <p class="hint">${t('Claude can read and add your reminders with this address (it holds your Secret).')} ${t('A new Secret signs out the iPhone until you type the new one there.')}</p>
      </section>
      <section class="card">
        <h3>${t('Advanced')}</h3>
        <div class="field"><label>${t('Your own copy of the server (folder, empty: the one that comes with Raven)')}</label><input data-dir value="${esc(i.dir || '')}" spellcheck="false"></div>
        ${langField()}
        <div class="btns"><button class="btn primary" data-a="saveadv">${ic('check')}${t('Save')}</button></div>
      </section>`;
  }
  function settingsPhone() {
    const i = R.info || {};
    return head(t('Settings'), '') + `
      <section class="card">
        <h3>${ic('wifi')}${t('Connect to your computer')}</h3>
        <p class="hint">${t('Raven on the computer shows these under Settings → Connect your iPhone.')}</p>
        <div class="field"><label>${t("Computer's address")}</label><input data-url value="${esc((i.url || '').replace(/^http:\/\//, ''))}" placeholder="${esc(t('e.g. 192.168.1.20:5086'))}" inputmode="url" autocapitalize="off" autocorrect="off" spellcheck="false"></div>
        <div class="field"><label>${t('Secret')}</label><input data-key value="${esc(groups(i.key))}" placeholder="${esc(t('16 letters and digits'))}" autocapitalize="off" autocorrect="off" spellcheck="false"></div>
        <div class="btns"><button class="btn primary" data-a="connect">${ic('check')}${t('Connect')}</button></div>
        <p class="hint">${t('Your reminders live on your computer. Keep Raven open there.')}</p>
      </section>
      <section class="card">${langField()}</section>`;
  }

  /* ---------- frame ---------- */
  const TABS = [['today', 'Today'], ['week', 'This week'], ['all', 'All reminders'], ['settings', 'Settings']];
  function counts() { return { today: R.today ? R.today.length - doneToday() || '' : '', all: R.all ? R.all.length : '' }; }
  function nav() {
    const c = counts();
    return TABS.map(([k, l]) => `<button class="tab ${R.tab === k ? 'on' : ''}" data-a="tab" data-tab="${k}">${ic(k)}<span>${t(l)}</span>${c[k] ? `<i>${c[k]}</i>` : ''}</button>`).join('');
  }
  function page() {
    if (R.tab === 'settings') return phone() ? settingsPhone() : settingsDesktop();
    if (!linked()) return head(t(TABS.find((x) => x[0] === R.tab)[1]), '') + empty(t('Connect to your computer first.'), t('Raven keeps your reminders on your computer. Connect to it once and they show up here.'),
      `<div class="btns"><button class="btn primary" data-a="tab" data-tab="settings">${ic('settings')}${t('Set up')}</button></div>`);
    if (R.error && !R.today) return head(t(TABS.find((x) => x[0] === R.tab)[1]), '') + problem();
    if (!R.today) return head(t('Loading…'), '');
    return R.tab === 'week' ? week() : R.tab === 'all' ? all() : today();
  }
  function render() {
    $('#nav').innerHTML = nav();
    $('#bottom').innerHTML = nav();
    $('#main').innerHTML = page();
    bind();
  }
  async function go(tab) {
    R.tab = tab;
    render();
    $('#main').scrollTop = 0;
    if (tab === 'settings') { R.info = await invoke('raven_info'); render(); }
    else if (linked()) { await load(); render(); }
  }

  /* ---------- actions ---------- */
  async function act(a, el) {
    if (a === 'tab') return go(el.dataset.tab);
    if (a === 'reload') { await load(true); return render(); }
    if (a === 'showkey') { R.showKey = !R.showKey; return render(); }
    if (a === 'done') {
      el.disabled = true;
      await call('POST', `/api/reminders/${+el.dataset.id}/done?date=${encodeURIComponent(el.dataset.date)}`);
      await load(true); return render();
    }
    if (a === 'delete') {
      if (!confirm(t('Delete this reminder and its history?'))) return;
      await call('DELETE', `/api/reminders/${+el.dataset.id}`);
      await load(true); return render();
    }
    if (a === 'newkey') {
      if (!confirm(t('A new Secret signs out the iPhone until you type the new one there.'))) return;
      const k = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => 'abcdefghijkmnpqrstuvwxyz23456789'[b % 32]).join('');
      R.info = await invoke('raven_save', { patch: { key: k } });
      R.showKey = true; toast(t('Saved'), ''); return render();
    }
    if (a === 'saveadv') {
      const lang = $('[data-lang]').value;
      R.info = await invoke('raven_save', { patch: { dir: $('[data-dir]').value } });
      if (setLang(lang)) return;
      toast(t('Saved'), ''); return render();
    }
    if (a === 'connect') {
      const lang = $('[data-lang]').value;
      R.info = await invoke('raven_save', { patch: { url: $('[data-url]').value, key: $('[data-key]').value } });
      if (setLang(lang)) return;
      R.error = ''; R.today = null; await load(true);
      if (R.error) fail(R.error); else { toast(t('Connected'), `${(R.all || []).length}`); R.tab = 'today'; }
      return render();
    }
  }
  function setLang(lang) {
    const cur = localStorage.getItem('raven.lang') || 'system';
    if (lang === cur) return false;
    if (lang === 'system') localStorage.removeItem('raven.lang'); else localStorage.setItem('raven.lang', lang);
    location.reload();
    return true;
  }
  function bind() {
    document.querySelectorAll('[data-a]').forEach((el) => (el.onclick = async (e) => {
      e.preventDefault();
      try { await act(el.dataset.a, el); } catch (err) { fail(err); render(); }
    }));
    document.querySelectorAll('[data-copy]').forEach((el) => (el.onclick = async () => {
      try { await navigator.clipboard.writeText(el.dataset.copy); toast(t('Copied'), ''); } catch (err) { fail(err); }
    }));
    const share = $('[data-share]');
    if (share) share.onchange = async () => { try { R.info = await invoke('raven_save', { patch: { share: share.checked } }); render(); } catch (err) { fail(err); } };
    const form = $('[data-form]');
    if (form) {
      const f = (n) => form.elements.namedItem(n); // not form.title: that is the form's own title
      const sync = () => { const rep = f('repeat').value; f('day').hidden = rep !== 'Weekly'; f('date').hidden = rep !== 'None'; };
      f('repeat').onchange = sync; sync();
      form.onsubmit = async (e) => {
        e.preventDefault();
        const rep = f('repeat').value;
        const body = {
          title: f('title').value.trim(), subject: f('subject').value || null, note: null, repeat: rep,
          day: rep === 'Weekly' ? f('day').value : null, date: rep === 'None' ? f('date').value : null,
          time: (f('time').value || '19:00').slice(0, 5) + ':00', minutes: Math.max(0, +f('minutes').value || 0)
        };
        if (!body.title) return;
        try { await call('POST', '/api/reminders', body); await load(true); render(); toast(t('Added'), body.title); } catch (err) { fail(err); }
      };
    }
  }

  /* ---------- start ---------- */
  async function start() {
    document.documentElement.lang = TR ? 'tr' : 'en';
    R.info = await invoke('raven_info');
    document.documentElement.dataset.platform = R.info.platform;
    if (!linked()) R.tab = 'settings';
    render();
    await load();
    render();
    // Back to the window or the app: fresh data; the day may have changed.
    const fresh = () => { if (document.visibilityState === 'visible' && R.tab !== 'settings') load(true).then(render); };
    document.addEventListener('visibilitychange', fresh);
    window.addEventListener('focus', fresh);
    setInterval(() => { if (R.tab !== 'settings' && document.visibilityState === 'visible') load(true).then(render); }, 5 * 60 * 1000);
    // The server's state while it builds on the first start.
    if (!phone()) setInterval(async () => { if (R.tab === 'settings') { const i = await invoke('raven_info'); if (i.server !== R.info.server) { R.info = i; render(); } } }, 3000);
  }
  start().catch(fail);
})();
