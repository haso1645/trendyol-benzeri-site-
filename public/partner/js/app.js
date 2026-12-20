/* SOFRA İşletme Paneli - uygulama başlatıcı */
(function () {
  'use strict';
  const P = window.P;
  const S = window.Sofra;

  // Tema: kayıtlı tercih yoksa sistem tercihini kullan
  (function initTheme() {
    let t = null;
    try { t = localStorage.getItem('sofra_partner_theme'); } catch (e) {}
    if (!t) { try { t = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'; } catch (e) { t = 'light'; } }
    P.setTheme(t === 'dark' ? 'dark' : 'light');
  })();

  // URL hash değişimi (geri/ileri tuşları, kısayollar)
  window.addEventListener('hashchange', () => {
    if (!P.state) return;
    const v = (location.hash || '').replace('#', '');
    if (v && P.views[v] && v !== P.view) P.nav(v, true);
  });

  // Çevrimdışı / çevrimiçi bilgisi
  window.addEventListener('offline', () => { try { S.toast('İnternet bağlantısı kesildi. Bağlantı gelince canlı akış yeniden başlar.', 'warn', 4000); } catch (e) {} });
  window.addEventListener('online', () => { if (P.state) { S.toast('Bağlantı geri geldi', 'success', 2000); P.refreshState(); } });

  window.addEventListener('error', (e) => { if (window.console) console.error('[partner] beklenmeyen hata:', e.message || e); });
  window.addEventListener('unhandledrejection', (e) => { if (window.console) console.error('[partner] işlenmeyen hata:', e.reason && (e.reason.message || e.reason)); });

  // Açılış: token varsa durumu yükle, yoksa giriş ekranı
  (async function boot() {
    if (!P.token) { P.renderLogin(); return; }
    try {
      const st = await P.api('/api/partner/state');
      P.enterApp(st);
    } catch (e) {
      if (e.code !== 'unauthorized' && P.token) {
        // Geçici ağ hatası olabilir: giriş ekranını göster ama token'ı silme
        P.renderLogin();
        const err = document.getElementById('lgErr');
        if (err) { err.hidden = false; err.innerHTML = S.icon('alert', 16) + '<span>' + S.esc(e.message || 'Sunucuya ulaşılamadı.') + '</span>'; }
      } else {
        P.renderLogin();
      }
    }
  })();
})();
