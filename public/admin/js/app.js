/* SOFRA Yönetim - başlatma ve genel dayanıklılık (core.js DOMContentLoaded'da Adm.boot() çağırır) */
(function () {
  'use strict';
  const Adm = window.Adm;

  // Beklenmeyen hataları sessizce yutmayalım; konsola yaz, kullanıcıyı boğma
  window.addEventListener('unhandledrejection', function (ev) {
    if (ev.reason && ev.reason.unauthorized) return;
    console.error('[sofra-admin] yakalanmayan hata:', ev.reason);
  });

  // Bağlantı geri geldiğinde canlı akışı ve durumu tazele
  window.addEventListener('online', function () {
    if (!Adm.token || !Adm.state) return;
    Adm.connect();
    Adm.api('/api/admin/state').then(function (r) { if (r.ok) { Adm.state = r.data; Adm.afterState(); Adm.render(); } }).catch(function () {});
  });

  // Sekmeye geri dönüldüğünde eski verileri tazele (SSE kaçırılmış olabilir)
  document.addEventListener('visibilitychange', function () {
    if (document.hidden || !Adm.token || !Adm.state) return;
    Adm.api('/api/admin/state').then(function (r) {
      if (!r.ok) return;
      Adm.state = r.data; Adm.afterState();
      if (Adm.canAutoRender()) Adm.render();
    }).catch(function () {});
  });

  // "/" tuşu ile odaktaki sayfanın arama kutusuna atla (form alanında değilken)
  document.addEventListener('keydown', function (ev) {
    if (ev.key !== '/' || !Adm.state) return;
    const t = ev.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
    const search = document.querySelector('#view .search-box input');
    if (search) { ev.preventDefault(); search.focus(); search.select(); }
  });
})();
