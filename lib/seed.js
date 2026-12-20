'use strict';
/**
 * SOFRA ornek veri tohumu (Dulovo / Silistra ili).
 * Tarihler "simdi"ye gore uretilir; boylece turlar, aktif siparisler ve
 * grafikler her zaman guncel gorunur.
 */

const r2 = (n) => Math.round(n * 100) / 100;

function buildSeed(now = new Date()) {
  const nowMs = now.getTime();
  const iso = (d) => new Date(d).toISOString();
  const minsAgo = (m) => iso(nowMs - m * 60000);
  const daysAgo = (d) => iso(nowMs - d * 86400000);
  const today0 = new Date(now); today0.setHours(0, 0, 0, 0);
  const at = (dayOffset, h, m = 0) => iso(today0.getTime() + dayOffset * 86400000 + h * 3600000 + m * 60000);
  const daysIn = (n) => iso(nowMs + n * 86400000);
  const ymd = (d) => { const x = new Date(d); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };

  /* ------------------------------------------------------------------ */
  /* Bolgeler ve koyler                                                   */
  /* ------------------------------------------------------------------ */
  const zones = [
    {
      id: 'zA', name: { tr: 'Dulovo Merkez', bg: 'Дулово Център', en: 'Dulovo Center' },
      fee: 1.49, minOrder: 5, etaMin: 25, mode: 'continuous', serviceDays: [1, 2, 3, 4, 5, 6, 7],
      color: '#E8590C', active: true, capacity: 60,
      departures: [],
      description: 'Sehir merkezi - talebe gore surekli teslimat'
    },
    {
      id: 'zB', name: { tr: 'Yakın Köyler', bg: 'Близки села', en: 'Nearby Villages' },
      fee: 2.49, minOrder: 8, etaMin: 60, mode: 'runs', serviceDays: [1, 2, 3, 4, 5, 6, 7],
      color: '#2B6B4F', active: true, capacity: 18,
      departures: ['12:00', '18:30'],
      description: 'Tur saatli teslimat - Cerkovna, Vokil, Mejden, Sekulovo, Razdel'
    },
    {
      id: 'zC', name: { tr: 'Uzak Köyler', bg: 'Далечни села', en: 'Far Villages' },
      fee: 3.49, minOrder: 10, etaMin: 90, mode: 'runs', serviceDays: [2, 5],
      color: '#7C5CFC', active: true, capacity: 14,
      departures: ['12:00', '18:30'],
      description: 'Haftada 2 gun (Sali, Cuma) tur - Okors, Dolets, Zlatoklas, Cernolik, Poroyno, Skala'
    }
  ];

  const villages = [
    { id: 'v0', zoneId: 'zA', name: { tr: 'Dulovo Merkez', bg: 'Дулово', en: 'Dulovo Center' }, x: 50, y: 50, active: true, pickupPoint: null },
    { id: 'v1', zoneId: 'zB', name: { tr: 'Çerkovna', bg: 'Черковна', en: 'Cherkovna' }, x: 39, y: 37, active: true, pickupPoint: 'Bakkal İvan' },
    { id: 'v2', zoneId: 'zB', name: { tr: 'Vokil', bg: 'Вокил', en: 'Vokil' }, x: 63, y: 39, active: true, pickupPoint: null },
    { id: 'v3', zoneId: 'zB', name: { tr: 'Mejden', bg: 'Межден', en: 'Mezhden' }, x: 35, y: 61, active: true, pickupPoint: 'Kahvehane "Dostlar"' },
    { id: 'v4', zoneId: 'zB', name: { tr: 'Sekulovo', bg: 'Секулово', en: 'Sekulovo' }, x: 65, y: 62, active: true, pickupPoint: null },
    { id: 'v5', zoneId: 'zB', name: { tr: 'Razdel', bg: 'Раздел', en: 'Razdel' }, x: 51, y: 71, active: true, pickupPoint: null },
    { id: 'v6', zoneId: 'zC', name: { tr: 'Okorş', bg: 'Окорш', en: 'Okorsh' }, x: 21, y: 24, active: true, pickupPoint: 'Muhtarlık yanı bakkal' },
    { id: 'v7', zoneId: 'zC', name: { tr: 'Dolets', bg: 'Долец', en: 'Dolets' }, x: 79, y: 22, active: true, pickupPoint: null },
    { id: 'v8', zoneId: 'zC', name: { tr: 'Zlatoklas', bg: 'Златоклас', en: 'Zlatoklas' }, x: 15, y: 55, active: true, pickupPoint: null },
    { id: 'v9', zoneId: 'zC', name: { tr: 'Çernolik', bg: 'Чернолик', en: 'Chernolik' }, x: 81, y: 73, active: true, pickupPoint: null },
    { id: 'v10', zoneId: 'zC', name: { tr: 'Poroyno', bg: 'Поройно', en: 'Poroyno' }, x: 25, y: 81, active: true, pickupPoint: null },
    { id: 'v11', zoneId: 'zC', name: { tr: 'Skala', bg: 'Скала', en: 'Skala' }, x: 56, y: 16, active: true, pickupPoint: null },
    // Henuz hizmet verilmeyen (bekleme listesi icin ornek) koyler
    { id: 'v12', zoneId: null, name: { tr: 'Kozyak', bg: 'Козяк', en: 'Kozyak' }, x: 69, y: 84, active: false, pickupPoint: null },
    { id: 'v13', zoneId: null, name: { tr: 'Sokol', bg: 'Сокол', en: 'Sokol' }, x: 86, y: 47, active: false, pickupPoint: null }
  ];

  /* ------------------------------------------------------------------ */
  /* Isletmeler                                                           */
  /* ------------------------------------------------------------------ */
  const merchants = [
    {
      id: 'm1', name: 'Dulovo Kebap & Pide', type: 'restaurant', cuisine: 'Kebap & Pide', emoji: '🥙',
      gradient: ['#F97316', '#DC2626'], rating: 4.7, ratingCount: 412, minOrder: 6, prepTime: 25,
      commissionRate: 12, status: 'active', openOverride: null, phone: '+359 86 421 101',
      address: 'ul. Nezavisimost 14, Dulovo', villageId: 'v0', x: 49.2, y: 50.6, featured: true,
      hours: { open: '10:00', close: '23:00' },
      description: 'Odun atesinde Adana kebap, tas firin pide ve lahmacun. Dulovo’nun klasigi.',
      tags: ['Kebap', 'Pide', 'Lahmacun'], todayMenu: ['Adana Kebap', 'Karışık Pide']
    },
    {
      id: 'm2', name: 'Sofra Ev Yemekleri', type: 'restaurant', cuisine: 'Ev Yemekleri', emoji: '🍲',
      gradient: ['#2B6B4F', '#0F766E'], rating: 4.8, ratingCount: 287, minOrder: 5, prepTime: 20,
      commissionRate: 10, status: 'active', openOverride: null, phone: '+359 86 421 102',
      address: 'ul. Vasil Levski 3, Dulovo', villageId: 'v0', x: 50.8, y: 49.4, featured: true,
      hours: { open: '09:00', close: '21:00' },
      description: 'Anne eli değmiş günlük taze ev yemekleri, çorbalar ve Bulgar mutfağı klasikleri.',
      tags: ['Ev Yemekleri', 'Çorba', 'Bulgar Mutfağı'], todayMenu: ['Tavuk Sote', 'Mercimek Çorbası']
    },
    {
      id: 'm3', name: 'Bella Pizza', type: 'restaurant', cuisine: 'Pizza', emoji: '🍕',
      gradient: ['#EF4444', '#991B1B'], rating: 4.5, ratingCount: 198, minOrder: 7, prepTime: 25,
      commissionRate: 12, status: 'active', openOverride: null, phone: '+359 86 421 103',
      address: 'ul. Silistra 27, Dulovo', villageId: 'v0', x: 51.5, y: 51.2, featured: true,
      hours: { open: '11:00', close: '23:30' },
      description: 'İnce hamurlu taş fırın pizza, taze malzemelerle her siparişte hazırlanır.',
      tags: ['Pizza', 'Salata', 'İtalyan'], todayMenu: ['Karışık Pizza']
    },
    {
      id: 'm4', name: 'Burger House', type: 'restaurant', cuisine: 'Burger', emoji: '🍔',
      gradient: ['#F59E0B', '#B45309'], rating: 4.4, ratingCount: 156, minOrder: 6, prepTime: 18,
      commissionRate: 12, status: 'active', openOverride: null, phone: '+359 86 421 104',
      address: 'ul. Hristo Botev 8, Dulovo', villageId: 'v0', x: 48.4, y: 48.8, featured: false,
      hours: { open: '11:00', close: '00:00' },
      description: 'El yapımı köfte, çıtır patates ve menü avantajları.',
      tags: ['Burger', 'Fast Food'], todayMenu: []
    },
    {
      id: 'm5', name: 'Fırın Zlaten Klas', type: 'bakery', cuisine: 'Fırın', emoji: '🥖',
      gradient: ['#D97706', '#92400E'], rating: 4.9, ratingCount: 320, minOrder: 3, prepTime: 10,
      commissionRate: 8, status: 'active', openOverride: null, phone: '+359 86 421 105',
      address: 'ul. Nezavisimost 2, Dulovo', villageId: 'v0', x: 50.2, y: 50.2, featured: true,
      hours: { open: '06:30', close: '20:00' },
      description: 'Her sabah taze sıcak ekmek, simit, pogaça ve kurabiyeler.',
      tags: ['Ekmek', 'Simit', 'Pogaça'], todayMenu: []
    },
    {
      id: 'm6', name: 'Sofra Market', type: 'market', cuisine: 'Market', emoji: '🛒',
      gradient: ['#0EA5E9', '#0369A1'], rating: 4.6, ratingCount: 241, minOrder: 10, prepTime: 15,
      commissionRate: 7, status: 'active', openOverride: null, phone: '+359 86 421 106',
      address: 'ul. Silistra 41, Dulovo', villageId: 'v0', x: 51, y: 49.8, featured: true,
      hours: { open: '08:00', close: '22:00' },
      description: 'Temel gıda, süt ürünleri, temizlik ve kahvaltılık her şey tek turda kapınızda.',
      tags: ['Market', 'Gıda', 'Temizlik'], todayMenu: []
    },
    {
      id: 'm7', name: 'Manav Taze', type: 'greengrocer', cuisine: 'Kasap-Manav', emoji: '🥬',
      gradient: ['#65A30D', '#3F6212'], rating: 4.6, ratingCount: 134, minOrder: 5, prepTime: 12,
      commissionRate: 8, status: 'active', openOverride: null, phone: '+359 86 421 107',
      address: 'Dulovo Belediye Pazarı, Dulovo', villageId: 'v0', x: 49.6, y: 51.4, featured: false,
      hours: { open: '07:00', close: '19:00' },
      description: 'Her gün Dubovo pazarından taze mevsim meyve ve sebzeleri.',
      tags: ['Manav', 'Meyve', 'Sebze'], todayMenu: []
    },
    {
      id: 'm8', name: 'Eczane Vita', type: 'pharmacy', cuisine: 'Eczane Ürünleri', emoji: '💊',
      gradient: ['#10B981', '#047857'], rating: 4.8, ratingCount: 88, minOrder: 4, prepTime: 10,
      commissionRate: 6, status: 'active', openOverride: null, phone: '+359 86 421 108',
      address: 'ul. Vasil Levski 19, Dulovo', villageId: 'v0', x: 50.6, y: 50.9, featured: false,
      hours: { open: '08:00', close: '20:00' },
      description: 'Reçetesiz sağlık ürünleri: vitaminler, ilk yardım ve bakım ürünleri. İlaç dışı ürünler.',
      tags: ['Sağlık', 'Vitamin', 'Bakım'], todayMenu: []
    },
    {
      id: 'm9', name: 'Tatlı Diyarı', type: 'restaurant', cuisine: 'Tatlı', emoji: '🍰',
      gradient: ['#EC4899', '#9D174D'], rating: 4.8, ratingCount: 176, minOrder: 4, prepTime: 15,
      commissionRate: 12, status: 'active', openOverride: null, phone: '+359 86 421 109',
      address: 'ul. Hristo Botev 22, Dulovo', villageId: 'v0', x: 48.9, y: 51.7, featured: true,
      hours: { open: '10:00', close: '22:30' },
      description: 'Ev yapımı baklava, sütlü tatlılar ve cheesecake çeşitleri.',
      tags: ['Tatlı', 'Baklava', 'Kahve'], todayMenu: ['Fıstıklı Baklava']
    },
    {
      id: 'm10', name: 'Nehir Balıkçısı', type: 'restaurant', cuisine: 'Balık', emoji: '🐟',
      gradient: ['#3B82F6', '#1E3A8A'], rating: 4.3, ratingCount: 41, minOrder: 10, prepTime: 30,
      commissionRate: 12, status: 'pending', openOverride: null, phone: '+359 86 421 110',
      address: 'Tuna kıyısı, Dulovo', villageId: 'v0', x: 52, y: 48, featured: false,
      hours: { open: '12:00', close: '22:00' },
      description: 'Tuna nehrinden günlük taze balık. Başvuru onayı bekliyor.',
      tags: ['Balık', 'Izgara'], todayMenu: []
    }
  ];

  // Isletme sahibi giris bilgileri (isletme paneli + isletme mobil uygulamasi)
  const merchantCreds = {
    m1: ['Kadir Öztürk', '+359864210101'], m2: ['Saniye Mehmedova', '+359864210102'], m3: ['Marco Bellini', '+359864210103'],
    m4: ['Tolga Erdem', '+359864210104'], m5: ['Ivanka Dimitrova', '+359864210105'], m6: ['Ahmet Sali', '+359864210106'],
    m7: ['Mustafa Karim', '+359864210107'], m8: ['Elena Vasileva', '+359864210108'], m9: ['Zeynep Kaya', '+359864210109'],
    m10: ['Georgi Stoyanov', '+359864210110']
  };
  merchants.forEach(m => {
    const c = merchantCreds[m.id] || ['İşletme Sahibi', '+359864210199'];
    m.owner = c[0]; m.loginPhone = c[1]; m.password = 'sofra123';
    m.logo = null; m.cover = null;
    m.accountBalance = 0; // uygulama hesabı (kart hakedişleri buraya aktarılır)
  });

  /* ------------------------------------------------------------------ */
  /* Menu urunleri                                                        */
  /* ------------------------------------------------------------------ */
  let itemSeq = 0;
  const items = [];
  function addItem(merchantId, cat, name, desc, price, emoji, extra = {}) {
    itemSeq += 1;
    items.push(Object.assign({
      id: 'i' + (1000 + itemSeq), merchantId, cat, name, desc, price, emoji, image: null,
      available: true, popular: false, allergens: [], options: [], soldOutUntil: null
    }, extra));
  }
  const grp = (name, required, multi, choices) => ({ name, required, multi, choices: choices.map(c => Array.isArray(c) ? { name: c[0], price: c[1] } : { name: c, price: 0 }) });

  // m1 Kebap & Pide
  addItem('m1', 'Kebaplar', 'Adana Kebap', 'Zırhla kıyılmış kuzu eti, közlenmiş biber, pilav ve lavaş ile', 7.9, '🍢', { popular: true, options: [grp('Acılık', true, false, ['Az acı', 'Normal', 'Bol acı']), grp('Ekstralar', false, true, [['Cheddar', 0.8], ['Soğan', 0], ['Turşu', 0.5]])] });
  addItem('m1', 'Kebaplar', 'Tavuk Şiş', 'Marine tavuk göğsü şiş, pilav ve salata ile', 6.9, '🍗', { options: [grp('Acılık', false, false, ['Acısız', 'Acılı'])] });
  addItem('m1', 'Kebaplar', 'Karışık Izgara', 'Adana, tavuk şiş, köfte ve pirzola tabağı', 11.9, '🥩');
  addItem('m1', 'Pideler', 'Karışık Pide', 'Kıyma, kuşbaşı ve sucuk karışımı, kaşarlı', 5.5, '🫓', { popular: true, options: [grp('Boyut', true, false, [['Normal', 0], ['Büyük', 1.5]])] });
  addItem('m1', 'Pideler', 'Kıymalı Pide', 'Taze kıyma, biber, domates, kaşar', 4.9, '🫓', { options: [grp('Boyut', true, false, [['Normal', 0], ['Büyük', 1.5]])] });
  addItem('m1', 'Pideler', 'Kuşbaşılı Kaşarlı Pide', 'Dana kuşbaşı, kaşar peyniri', 6.5, '🫓', { options: [grp('Boyut', true, false, [['Normal', 0], ['Büyük', 1.5]])] });
  addItem('m1', 'Lahmacun', 'Lahmacun', 'İnce hamur, bol maydanoz ve limon ile', 2.5, '🌯', { popular: true, options: [grp('Acılık', true, false, ['Acısız', 'Acılı']), grp('Yanında', false, true, [['Limon', 0], ['Turşu', 0.5], ['Roka', 0]])] });
  addItem('m1', 'İçecekler', 'Ayran', 'Ev yapımı buz gibi ayran 300 ml', 1.2, '🥛');
  addItem('m1', 'İçecekler', 'Şalgam', 'Adana usulü acılı şalgam 300 ml', 1.3, '🧃');
  addItem('m1', 'İçecekler', 'Kola 330 ml', 'Soğuk kutu kola', 1.5, '🥤');
  addItem('m1', 'Tatlılar', 'Künefe', 'Bol peynirli, antep fıstıklı sıcak künefe', 4.2, '🍮', { popular: false, available: false });

  // m2 Ev Yemekleri
  addItem('m2', 'Çorbalar', 'Mercimek Çorbası', 'Tereyağlı, limonlu günlük mercimek çorbası', 2.2, '🍜', { popular: true });
  addItem('m2', 'Çorbalar', 'Günün Çorbası', 'Şefin her gün değişen taze çorbası (işkembe, tarhana, domates)', 2.4, '🥣');
  addItem('m2', 'Ana Yemekler', 'Tavuk Sote', 'Sebzeli tavuk sote, tereyağlı pilav ile', 5.9, '🍛', { popular: true, options: [grp('Yanında', false, false, ['Pilav', 'Bulgur pilavı', 'Makarna'])] });
  addItem('m2', 'Ana Yemekler', 'Karnıyarık', 'Fırında patlıcan, kıymalı iç harç, pilav ile', 6.2, '🍆');
  addItem('m2', 'Ana Yemekler', 'Yaprak Sarma', 'Zeytinyağlı ev sarması, yoğurt ile', 5.5, '🌯');
  addItem('m2', 'Ana Yemekler', 'Kavurma', 'Dana kavurma, patates püresi ile', 7.8, '🥘');
  addItem('m2', 'Yan Ürünler', 'Tereyağlı Pilav', 'Tane tane tereyağlı pilav', 2.0, '🍚');
  addItem('m2', 'Yan Ürünler', 'Cacık', 'Salatalıklı, naneli soğuk cacık', 1.5, '🥗');
  addItem('m2', 'Menüler', 'Günün Menüsü', 'Çorba + ana yemek + pilav + cacık (ekonomik set)', 7.5, '🍱', { popular: true });
  addItem('m2', 'Tatlılar', 'Sütlaç', 'Fırında fındıklı sütlaç', 2.5, '🍮');

  // m3 Bella Pizza
  addItem('m3', 'Pizzalar', 'Margarita', 'Domates sosu, bol mozzarella, fesleğen', 5.9, '🍕', { options: [grp('Boyut', true, true, [['Küçük', -1.0], ['Orta', 0], ['Büyük', 2.0]]), grp('Hamur', true, false, ['İnce', 'Kalın']), grp('Ekstralar', false, true, [['Ekstra mozzarella', 1.0], ['Mantar', 0.7], ['Zeytin', 0.6], ['Mısır', 0.5]])] });
  addItem('m3', 'Pizzalar', 'Pepperoni', 'Bol sindirilmiş pepperoni ve mozzarella', 7.5, '🍕', { popular: true, options: [grp('Boyut', true, false, [['Küçük', -1.0], ['Orta', 0], ['Büyük', 2.0]]), grp('Hamur', true, false, ['İnce', 'Kalın'])] });
  addItem('m3', 'Pizzalar', 'Karışık Pizza', 'Sucuk, sosis, mantar, biber, mısır, zeytin', 8.2, '🍕', { popular: true, options: [grp('Boyut', true, false, [['Küçük', -1.0], ['Orta', 0], ['Büyük', 2.0]]), grp('Hamur', true, false, ['İnce', 'Kalın']), grp('Ekstralar', false, true, [['Ekstra mozzarella', 1.0], ['Mantar', 0.7]])] });
  addItem('m3', 'Pizzalar', 'Ton Balıklı Pizza', 'Ton balığı, kırmızı soğan, mısır, zeytin', 8.5, '🍕', { options: [grp('Boyut', true, false, [['Küçük', -1.0], ['Orta', 0], ['Büyük', 2.0]])] });
  addItem('m3', 'Pizzalar', 'Dört Peynirli', 'Mozzarella, gorgonzola, cheddar, parmesan', 8.9, '🧀', { options: [grp('Boyut', true, false, [['Orta', 0], ['Büyük', 2.0]])] });
  addItem('m3', 'Salatalar', 'Sezar Salata', 'Izgara tavuk, parmesan, kruton, sezar sos', 5.5, '🥗');
  addItem('m3', 'İçecekler', 'Kola 330 ml', 'Soğuk kutu kola', 1.5, '🥤');
  addItem('m3', 'İçecekler', 'Limonata', 'Ev yapımı limonata 400 ml', 2.2, '🍋');

  // m4 Burger House
  addItem('m4', 'Burgerler', 'Klasik Burger', '120g el yapımı köfte, cheddar, turşu, özel sos', 4.5, '🍔', { popular: true, options: [grp('Menü Yap', false, false, [['Sade', 0], ['Menü (patates + içecek)', 2.5]]), grp('Ekstralar', false, true, [['Ekstra cheddar', 0.6], ['Bacon', 1.0], ['Jalapeno', 0.4]])] });
  addItem('m4', 'Burgerler', 'Double Burger', 'Çift köfte, çift cheddar, karamelize soğan', 6.9, '🍔', { popular: true, options: [grp('Menü Yap', false, false, [['Sade', 0], ['Menü (patates + içecek)', 2.5]])] });
  addItem('m4', 'Burgerler', 'Tavuk Burger', 'Çıtır tavuk fileto, coleslaw, ranch sos', 4.9, '🍗', { options: [grp('Menü Yap', false, false, [['Sade', 0], ['Menü (patates + içecek)', 2.5]]), grp('Sos', false, false, ['Ranch', 'Acı', 'Sarımsaklı'])] });
  addItem('m4', 'Burgerler', 'Vejetaryen Burger', 'Nohut köftesi, avokado, cheddar', 4.7, '🥬');
  addItem('m4', 'Yan Ürünler', 'Patates Kızartması', 'Çıtır baharatlı patates', 2.0, '🍟', { options: [grp('Boyut', true, false, [['Orta', 0], ['Büyük', 0.8]])] });
  addItem('m4', 'Yan Ürünler', 'Soğan Halkası', '8 adet çıtır soğan halkası', 2.3, '🧅');
  addItem('m4', 'İçecekler', 'Soğuk Çay', 'Şeftali 330 ml', 1.3, '🧊');

  // m5 Firin
  addItem('m5', 'Ekmekler', 'Beyaz Ekmek', 'Sabah çıkan taze somun ekmek', 0.9, '🍞', { popular: true });
  addItem('m5', 'Ekmekler', 'Tam Buğday Ekmeği', 'Kepekli, katkısız günlük ekmek', 1.3, '🍞');
  addItem('m5', 'Ekmekler', 'Köy Ekmeği', 'Taş fırında pişmiş geleneksel ekmek', 1.6, '🥖');
  addItem('m5', 'Simit & Pogaça', 'Sade Simit', 'Susamlı çıtır simit', 0.6, '🥨', { popular: true });
  addItem('m5', 'Simit & Pogaça', 'Peynirli Pogaça', 'Beyaz peynirli yumuşak pogaça', 1.2, '🥐', { popular: true });
  addItem('m5', 'Simit & Pogaça', 'Zeytinli Pogaça', 'Yeşil zeytinli pogaça', 1.2, '🥐');
  addItem('m5', 'Simit & Pogaça', 'Ayçöreği', 'Tereyağlı ayçöreği', 1.1, '🥮');
  addItem('m5', 'Tatlılar', 'Un Kurabiyesi', 'Ağızda dağılan 200g kurabiye', 1.8, '🍪');

  // m6 Market
  addItem('m6', 'Süt Ürünleri', 'Süt 1 L', 'Tam yağlı UHT süt', 1.3, '🥛', { popular: true });
  addItem('m6', 'Süt Ürünleri', 'Yumurta 10’lu', 'Çiftlik yumurtası', 2.4, '🥚', { popular: true });
  addItem('m6', 'Süt Ürünleri', 'Beyaz Peynir 400 g', 'İnek sütü beyaz peynir', 4.2, '🧀');
  addItem('m6', 'Süt Ürünleri', 'Yoğurt 1 kg', 'Süzme kıvamında yoğurt', 2.6, '🍶');
  addItem('m6', 'Sebze & Meyve', 'Domates 1 kg', 'Taze salatalık domates', 2.1, '🍅');
  addItem('m6', 'Sebze & Meyve', 'Salatalık 1 kg', 'Taze salatalık', 1.4, '🥒');
  addItem('m6', 'Sebze & Meyve', 'Muz 1 kg', 'İthal muz', 1.9, '🍌');
  addItem('m6', 'Temel Gıda', 'Ayçiçek Yağı 1 L', 'Rafine ayçiçek yağı', 2.9, '🛢️');
  addItem('m6', 'Temel Gıda', 'Makarna 500 g', 'Burgu makarna', 0.95, '🍝');
  addItem('m6', 'Temel Gıda', 'Toz Şeker 1 kg', 'Kristal şeker', 1.2, '🧂');
  addItem('m6', 'Temel Gıda', 'Un 1 kg', 'Buğday unu', 0.8, '🌾');
  addItem('m6', 'İçecek', 'Su 5 L', 'İçme suyu bidonu', 1.2, '💧', { popular: true });

  // m7 Manav
  addItem('m7', 'Meyveler', 'Elma 1 kg', 'Golden elma', 1.4, '🍎');
  addItem('m7', 'Meyveler', 'Portakal 1 kg', 'Tatlı portakal', 1.7, '🍊');
  addItem('m7', 'Meyveler', 'Çilek 500 g', 'Mevsim çileği', 2.8, '🍓', { popular: true });
  addItem('m7', 'Meyveler', 'Avokado', 'Olgunlaşmış avokado (adet)', 1.5, '🥑');
  addItem('m7', 'Sebzeler', 'Patates 1 kg', 'Yıkanmış patates', 0.9, '🥔', { popular: true });
  addItem('m7', 'Sebzeler', 'Soğan 1 kg', 'Kuru soğan', 0.8, '🧅');
  addItem('m7', 'Sebzeler', 'Sivri Biber 1 kg', 'Taze biber', 2.5, '🌶️');
  addItem('m7', 'Sebzeler', 'Marul', 'Göbek marul (adet)', 1.1, '🥬', { available: false });

  // m8 Eczane
  addItem('m8', 'Ağrı Kesici', 'Parasetamol 500 mg', '20 tablet - reçetesiz', 2.5, '💊');
  addItem('m8', 'Vitamin', 'Vitamin C 1000 mg', '30 efervesan tablet - portakal', 5.9, '🍊', { popular: true });
  addItem('m8', 'Vitamin', 'D Vitamini 1000 IU', '60 yumuşak kapsül', 6.4, '☀️');
  addItem('m8', 'Boğaz & Soğuk Algınlığı', 'Boğaz Pastili', 'Bal-limonlu 24 adet', 2.2, '🍬');
  addItem('m8', 'Alerji', 'Alerji İlacı 10 tablet', '24 saat etkili', 4.5, '🤧');
  addItem('m8', 'Bakım', 'Güneş Kremi SPF 50', '50 ml - cilt bakımı', 9.9, '🧴');
  addItem('m8', 'İlk Yardım', 'Yara Bandı 20’li', 'Su geçirmez', 1.8, '🩹');
  addItem('m8', 'Hijyen', 'El Dezenfektanı 100 ml', '%70 alkol', 2.4, '🧼');

  // m9 Tatli
  addItem('m9', 'Baklava', 'Fıstıklı Baklava 250 g', 'Antep fıstıklı, günlük taze', 5.9, '🥮', { popular: true, options: [grp('Miktar', true, false, [['250 g', 0], ['500 g', 5.2], ['1 kg', 10.5]])] });
  addItem('m9', 'Baklava', 'Kadayıflı Baklava 250 g', 'Kaymaklı kadayıf sarma', 5.5, '🍯');
  addItem('m9', 'Sütlü Tatlılar', 'Sütlaç', 'Fırında fındıklı sütlaç', 2.8, '🍮', { popular: true });
  addItem('m9', 'Sütlü Tatlılar', 'Kazandibi', 'Karamelli kazandibi', 3.2, '🍮');
  addItem('m9', 'Sütlü Tatlılar', 'Trileçe', 'Üç sütlü, karamel soslu', 3.5, '🍰');
  addItem('m9', 'Özel', 'San Sebastian Cheesecake', 'Dilim - akışkan merkez', 4.5, '🍰', { popular: true });
  addItem('m9', 'Özel', 'Profiterol', 'Bol çikolatalı, 6 adet', 3.9, '🍫');
  addItem('m9', 'İçecekler', 'Türk Kahvesi', 'Orta şekerli, lokum ile', 1.5, '☕');

  /* ------------------------------------------------------------------ */
  /* Kullanicilar                                                         */
  /* ------------------------------------------------------------------ */
  const addr = (id, label, villageId, text, note, isDefault = false) => {
    const v = villages.find(x => x.id === villageId);
    return { id, label, villageId, zoneId: v ? v.zoneId : null, text, note, x: v ? v.x : 50, y: v ? v.y : 50, isDefault };
  };
  const users = [
    {
      id: 'u1', name: 'Ayşe Demir', phone: '+359885550101', email: 'ayse@example.bg', lang: 'tr',
      points: 120, createdAt: daysAgo(40), blocked: false, totalSpent: 186.4,
      addresses: [
        addr('a1', 'Ev', 'v0', 'ul. Nezavisimost 21, kat 2, daire 5', 'Marketin karşısı, yeşil kapı', true),
        addr('a2', 'İş', 'v0', 'ul. Silistra 4, Dulovo Belediyesi yanı', '')
      ],
      favorites: ['m1', 'm9'], coupons: ['SEPET10'], notes: 'Kapı zilini çalmasın, arayın.'
    },
    {
      id: 'u2', name: 'Mehmet Ali', phone: '+359885550102', email: '', lang: 'tr',
      points: 45, createdAt: daysAgo(22), blocked: false, totalSpent: 92.1,
      addresses: [addr('a3', 'Ev', 'v1', 'Çerkovna köyü, merkez cadde 8', 'Camiden sonra ikinci sokak, mavi kapı', true)],
      favorites: ['m2', 'm5'], coupons: [], notes: ''
    },
    {
      id: 'u3', name: 'Elena Petrova', phone: '+359885550103', email: 'elena@example.bg', lang: 'bg',
      points: 230, createdAt: daysAgo(65), blocked: false, totalSpent: 241.7,
      addresses: [addr('a4', 'Ev', 'v0', 'ul. Hristo Botev 12', 'Üçüncü kat, zil çalışmıyor', true)],
      favorites: ['m3', 'm5'], coupons: ['UCRETSIZTESLIM'], notes: ''
    },
    {
      id: 'u4', name: 'Hasan Yılmaz', phone: '+359885550104', email: '', lang: 'tr',
      points: 12, createdAt: daysAgo(12), blocked: false, totalSpent: 37.6,
      addresses: [addr('a5', 'Ev', 'v6', 'Okorş köyü, okul sokak 3', 'Muhtarlığın arkası, kırmızı çatı', true)],
      favorites: ['m1'], coupons: [], notes: 'Teslimatta arayın.'
    },
    {
      id: 'u5', name: 'Fatma Kaya', phone: '+359885550105', email: '', lang: 'tr',
      points: 80, createdAt: daysAgo(30), blocked: false, totalSpent: 112.3,
      addresses: [addr('a6', 'Ev', 'v2', 'Vokil köyü, 15 numara', 'Bakkalın yanındaki ev', true)],
      favorites: ['m6', 'm2'], coupons: ['SEPET10'], notes: ''
    },
    {
      id: 'u6', name: 'İbrahim Çelik', phone: '+359885550106', email: '', lang: 'tr',
      points: 0, createdAt: daysAgo(1), blocked: false, totalSpent: 0,
      addresses: [addr('a7', 'Ev', 'v4', 'Sekulovo köyü, çeşme mevkii 2', 'Köy çeşmesinden sağa dönün', true)],
      favorites: [], coupons: ['HOSGELDIN'], notes: ''
    }
  ];
  // Son sipariş tarihleri (CRM "son sipariş" alanı icin)
  users[0].lastOrderAt = minsAgo(2);
  users[1].lastOrderAt = daysAgo(0.12);
  users[2].lastOrderAt = daysAgo(0.3);
  users[3].lastOrderAt = daysAgo(0.2);
  users[4].lastOrderAt = daysAgo(0.25);
  users[5].lastOrderAt = null;

  /* ------------------------------------------------------------------ */
  /* Kuryeler                                                             */
  /* ------------------------------------------------------------------ */
  const couriers = [
    { id: 'c1', name: 'Emre Yılmaz', phone: '+359887770101', password: 'sofra123', vehicle: 'Motosiklet', status: 'online', shift: true, rating: 4.9, deliveries: 342, cashBalance: 11.4, earningsToday: 31.5, x: 21.5, y: 25.5, hue: 22, zoneIds: ['zA', 'zB', 'zC'], contract: 'Tam zamanlı', docsOk: true, onTimeRate: 97, avgMinutes: 24, note: '' },
    { id: 'c2', name: 'Dimitar Petrov', phone: '+359887770102', password: 'sofra123', vehicle: 'Otomobil', status: 'online', shift: true, rating: 4.8, deliveries: 268, cashBalance: 36.4, earningsToday: 22.0, x: 47, y: 45, hue: 200, zoneIds: ['zA', 'zB', 'zC'], contract: 'Tam zamanlı', docsOk: true, onTimeRate: 95, avgMinutes: 27, note: '' },
    { id: 'c3', name: 'Ayşe Kaya', phone: '+359887770103', password: 'sofra123', vehicle: 'Motosiklet', status: 'busy', shift: true, rating: 4.7, deliveries: 190, cashBalance: 18.9, earningsToday: 19.5, x: 58.5, y: 52.5, hue: 330, zoneIds: ['zA', 'zB'], contract: 'Yarı zamanlı', docsOk: true, onTimeRate: 93, avgMinutes: 29, note: '' },
    { id: 'c4', name: 'Nikolay Ivanov', phone: '+359887770104', password: 'sofra123', vehicle: 'Otomobil', status: 'offline', shift: false, rating: 4.6, deliveries: 120, cashBalance: 0, earningsToday: 0, x: 50, y: 50, hue: 260, zoneIds: ['zA', 'zB', 'zC'], contract: 'Serbest çalışan', docsOk: false, onTimeRate: 91, avgMinutes: 31, note: 'Ehliyet belgesi yenileniyor.' }
  ];

  /* ------------------------------------------------------------------ */
  /* Kuponlar                                                             */
  /* ------------------------------------------------------------------ */
  const coupons = [
    {
      code: 'HOSGELDIN', type: 'percent', value: 20, maxDiscount: 4, minOrder: 8,
      title: { tr: 'İlk siparişine %20 indirim', bg: '20% отстъпка за първата ти поръчка', en: '20% off your first order' },
      desc: { tr: 'En fazla 4 € indirim - Min. sepet 8 € - Yeni müşterilere özel', bg: 'До 4 € отстъпка - Мин. 8 € - Само за нови клиенти', en: 'Up to €4 off - Min. order €8 - New customers only' },
      badge: { tr: 'Yeni müşteri', bg: 'Нов клиент', en: 'New customer' },
      newOnly: true, active: true, expiresAt: daysIn(30), usageLimit: 500, used: 34, perUser: 1, funding: 'platform',
      zoneIds: null, merchantIds: null, createdAt: daysAgo(45)
    },
    {
      code: 'SEPET10', type: 'fixed', value: 2, maxDiscount: null, minOrder: 20,
      title: { tr: '20 € üzeri siparişe 2 € indirim', bg: '2 € отстъпка при поръчка над 20 €', en: '€2 off orders over €20' },
      desc: { tr: 'Min. sepet 20 € - Tüm işletmelerde geçerli', bg: 'Мин. 20 € - Валидна за всички обекти', en: 'Min. order €20 - Valid at all stores' },
      badge: { tr: 'Popüler', bg: 'Популярна', en: 'Popular' },
      newOnly: false, active: true, expiresAt: daysIn(45), usageLimit: 1000, used: 212, perUser: 3, funding: 'platform',
      zoneIds: null, merchantIds: null, createdAt: daysAgo(30)
    },
    {
      code: 'SEPET25', type: 'fixed', value: 5, maxDiscount: null, minOrder: 35,
      title: { tr: '35 € üzeri siparişe 5 € indirim', bg: '5 € отстъпка при поръчка над 35 €', en: '€5 off orders over €35' },
      desc: { tr: 'Min. sepet 35 € - Tüm işletmelerde geçerli', bg: 'Мин. 35 € - Валидна за всички обекти', en: 'Min. order €35 - Valid at all stores' },
      badge: { tr: 'Kademeli', bg: 'Степени', en: 'Tiered' },
      newOnly: false, active: true, expiresAt: daysIn(45), usageLimit: 500, used: 58, perUser: 2, funding: 'platform',
      zoneIds: null, merchantIds: null, createdAt: daysAgo(30)
    },
    {
      code: 'UCRETSIZTESLIM', type: 'freeDelivery', value: 0, maxDiscount: null, minOrder: 15,
      title: { tr: '15 € üzeri ücretsiz teslimat', bg: 'Безплатна доставка над 15 €', en: 'Free delivery over €15' },
      desc: { tr: 'Min. sepet 15 € - Tüm bölgelerde', bg: 'Мин. 15 € - За всички зони', en: 'Min. order €15 - All zones' },
      badge: { tr: 'Ücretsiz teslimat', bg: 'Безплатна доставка', en: 'Free delivery' },
      newOnly: false, active: true, expiresAt: daysIn(20), usageLimit: 1000, used: 91, perUser: 4, funding: 'platform',
      zoneIds: null, merchantIds: null, createdAt: daysAgo(15)
    },
    {
      code: 'KOYGUNU', type: 'freeDelivery', value: 0, maxDiscount: null, minOrder: 8,
      title: { tr: 'Salı Çerkovna Günü - ücretsiz teslimat', bg: 'Вторник Черковна - безплатна доставка', en: 'Cherkovna Tuesday - free delivery' },
      desc: { tr: 'Sadece Salı günleri Çerkovna köyüne - Min. sepet 8 €', bg: 'Само вторник за Черковна - Мин. 8 €', en: 'Tuesdays only to Cherkovna - Min. €8' },
      badge: { tr: 'Köy Günü', bg: 'Ден на селото', en: 'Village Day' },
      newOnly: false, active: true, expiresAt: daysIn(60), usageLimit: 300, used: 23, perUser: 10, funding: 'platform',
      zoneIds: ['zB'], villageIds: ['v1'], days: [2], merchantIds: null, createdAt: daysAgo(10)
    },
    {
      code: 'JOKER15', type: 'percent', value: 15, maxDiscount: 3, minOrder: 10,
      title: { tr: 'Joker: Bella Pizza’da %15', bg: 'Джокер: 15% в Bella Pizza', en: 'Joker: 15% off at Bella Pizza' },
      desc: { tr: 'Sadece bugün - Min. sepet 10 € - En fazla 3 € indirim', bg: 'Само днес - Мин. 10 € - До 3 € отстъпка', en: 'Today only - Min. €10 - Up to €3 off' },
      badge: { tr: 'Joker', bg: 'Джокер', en: 'Joker' },
      newOnly: false, active: true, expiresAt: iso(nowMs + 3 * 3600000), usageLimit: 100, used: 12, perUser: 1, funding: 'merchant',
      zoneIds: null, merchantIds: ['m3'], createdAt: daysAgo(0)
    }
  ];
  const joker = {
    active: true, code: 'JOKER15', merchantId: 'm3', percent: 15, maxDiscount: 3, minOrder: 10,
    minRemaining: 8, endsAt: iso(nowMs + 3 * 3600000), title: { tr: 'Joker: Bella Pizza’da %15', bg: 'Джокер: 15% в Bella Pizza', en: 'Joker: 15% off at Bella Pizza' }
  };

  /* ------------------------------------------------------------------ */
  /* Turlar (bugun + yarin)                                               */
  /* ------------------------------------------------------------------ */
  const todayDow = ((now.getDay() + 6) % 7) + 1; // 1=Pazartesi ... 7=Pazar
  const runs = [];
  let runSeq = 1;
  function dayDate(dayOffset, hhmm) {
    const [h, m] = hhmm.split(':').map(Number);
    return new Date(today0.getTime() + dayOffset * 86400000 + h * 3600000 + m * 60000);
  }
  const addMinutes = (d, m) => iso(d.getTime() + m * 60000);
  function ensureRunDay(dayOffset) {
    const dateObj = new Date(today0.getTime() + dayOffset * 86400000);
    const dow = ((dateObj.getDay() + 6) % 7) + 1;
    const dateStr = ymd(dateObj);
    zones.filter(z => z.mode === 'runs').forEach(z => {
      if (!z.active || !z.serviceDays.includes(dow)) return;
      z.departures.forEach(dep => {
        const exists = runs.find(r => r.date === dateStr && r.zoneId === z.id && r.departTime === dep);
        if (exists) return;
        const depart = dayDate(dayOffset, dep);
        const cutoff = new Date(depart.getTime() - 90 * 60000);
        const r = {
          id: 'r' + (runSeq++), date: dateStr, zoneId: z.id, departTime: dep,
          cutoffTime: cutoff.toTimeString().slice(0, 5),
          status: 'planned', courierId: null, orderIds: [], capacity: z.capacity, note: ''
        };
        runs.push(r);
      });
    });
  }
  ensureRunDay(-1); ensureRunDay(0); ensureRunDay(1); ensureRunDay(2);

  // Bugunun 12:00 turlari tamamlandi, 18:30 turlari aktif (demo canli kalsin diye)
  runs.forEach(r => {
    if (r.date !== ymd(today0)) return;
    if (r.departTime === '12:00') { r.status = 'done'; r.courierId = r.zoneId === 'zB' ? 'c1' : 'c2'; }
    else { r.status = 'active'; r.courierId = r.zoneId === 'zB' ? 'c2' : 'c1'; }
  });
  const todaysRuns = runs.filter(r => r.date === ymd(today0));
  const runBy = (zoneId, departTime) => todaysRuns.find(r => r.zoneId === zoneId && r.departTime === departTime);

  /* ------------------------------------------------------------------ */
  /* Siparisler                                                           */
  /* ------------------------------------------------------------------ */
  const orders = [];
  let orderSeq = 1040;

  function priceItems(merchantId, specs) {
    // specs: [{itemId, qty, choices:[string], note}]
    const res = [];
    for (const s of specs) {
      const it = items.find(i => i.merchantId === merchantId && (s.name ? i.name === s.name : i.id === s.itemId));
      if (!it) { console.warn('[seed] urun bulunamadi:', merchantId, s.name || s.itemId); continue; }
      let unit = it.price;
      const opts = [];
      (s.choices || []).forEach(ch => {
        for (const g of it.options) for (const c of g.choices) if (c.name === ch) { unit += c.price; opts.push({ group: g.name, name: c.name, price: c.price }); }
      });
      res.push({ itemId: it.id, name: it.name, emoji: it.emoji, qty: s.qty || 1, unitPrice: r2(unit), price: r2(unit * (s.qty || 1)), options: opts, note: s.note || '' });
    }
    return res;
  }

  function makeOrder(o) {
    orderSeq += 1;
    const merchant = merchants.find(m => m.id === o.merchantId);
    const user = o.userId ? users.find(u => u.id === o.userId) : null;
    const address = o.address || (user ? user.addresses[0] : null);
    const village = villages.find(v => v.id === (address ? address.villageId : 'v0')) || villages[0];
    const zone = zones.find(z => z.id === (village.zoneId || 'zA')) || zones[0];
    const lines = o.lines; // hazir satirlar
    const subtotal = r2(lines.reduce((s, l) => s + l.price, 0));
    let deliveryFee = zone.fee;
    if (o.deliveryMode === 'pickup') deliveryFee = 0;
    let discount = 0, deliveryDiscount = 0;
    if (o.couponCode) {
      const c = coupons.find(x => x.code === o.couponCode);
      if (c) {
        if (c.type === 'percent') discount = Math.min(r2(subtotal * c.value / 100), c.maxDiscount || 999);
        else if (c.type === 'fixed') discount = Math.min(c.value, subtotal);
        else if (c.type === 'freeDelivery') deliveryDiscount = deliveryFee;
        c.used += 1;
      }
    }
    if (subtotal >= 50 && deliveryDiscount < deliveryFee) deliveryDiscount = deliveryFee;
    const tip = o.tip || 0;
    const total = r2(Math.max(0, subtotal - discount) + Math.max(0, deliveryFee - deliveryDiscount) + tip);
    const id = 'o' + orderSeq;
    const created = o.createdAt || iso(nowMs);
    const run = (zone.mode === 'runs' && o.runId !== null) ? (o.runId ? runs.find(r => r.id === o.runId) : null) : null;
    const order = {
      id, no: 'SF-' + orderSeq, userId: user ? user.id : null,
      userName: user ? user.name : (o.customerName || 'Misafir'),
      userPhone: user ? user.phone : (o.customerPhone || ''),
      merchantId: merchant.id, merchantName: merchant.name, merchantEmoji: merchant.emoji,
      items: lines,
      subtotal, deliveryFee, deliveryDiscount, discount, tip, total,
      couponCode: o.couponCode || null, paymentMethod: o.paymentMethod || 'cash', paymentStatus: 'pending',
      changeFor: o.changeFor || '', status: o.status || 'new',
      villageId: village.id, zoneId: zone.id,
      address: { villageId: village.id, text: address ? address.text : (o.addressText || ''), note: address ? address.note : '', x: address && address.x != null ? address.x : village.x, y: address && address.y != null ? address.y : village.y, label: address ? address.label : 'Adres' },
      note: o.note || '', deliveryPref: o.deliveryPref || 'ring', deliveryMode: o.deliveryMode || 'home',
      source: o.source || 'app', runId: run ? run.id : null, departTime: run ? run.departTime : null,
      courierId: o.courierId || null, deliveryCode: String(1000 + Math.floor((orderSeq * 7919) % 9000)),
      etaMin: o.etaMin || zone.etaMin, createdAt: created, updatedAt: created,
      timeline: o.timeline || [{ status: 'new', at: created, by: o.source === 'app' ? 'Müşteri' : 'Operatör' }],
      rating: null, review: null, courierRating: null, issue: null,
      cancelReason: o.cancelReason || null, compensation: 0
    };
    if (order.status === 'delivered') {
      order.paymentStatus = 'paid';
      const dl = (order.timeline || []).filter(t => t.status === 'delivered').pop();
      order.deliveredAt = dl ? dl.at : new Date(new Date(created).getTime() + 50 * 60000).toISOString();
      order.paymentStatus = 'paid';
    }
    if (order.status === 'onway') { const ow = (order.timeline || []).filter(t => t.status === 'onway').pop(); order.onwayAt = ow ? ow.at : created; }
    orders.push(order);
    if (run && order.status !== 'cancelled' && order.status !== 'delivered') run.orderIds.push(order.id);
    if (run && order.status === 'delivered') run.orderIds.push(order.id);
    return order;
  }

  const L = (merchantId, specs) => priceItems(merchantId, specs);
  const st = (status, t) => ({ status, at: t, by: 'Sistem' });

  // --- Bugun aktif siparisler ---
  makeOrder({
    userId: 'u1', merchantId: 'm1', lines: L('m1', [{ name: 'Adana Kebap', qty: 1, choices: ['Normal', 'Cheddar'] }, { name: 'Lahmacun', qty: 2, choices: ['Acılı'] }, { name: 'Ayran', qty: 1 }]),
    paymentMethod: 'cash', status: 'new', createdAt: minsAgo(2), note: 'Lahmacunlar bol maydanozlu olsun.', changeFor: '20'
  });
  makeOrder({
    userId: 'u2', merchantId: 'm2', lines: L('m2', [{ name: 'Mercimek Çorbası', qty: 1 }, { name: 'Tavuk Sote', qty: 1, choices: ['Pilav'] }]),
    paymentMethod: 'cash', status: 'preparing', createdAt: minsAgo(38), runId: runBy('zB', '18:30') ? runBy('zB', '18:30').id : null,
    timeline: [st('new', minsAgo(38)), st('accepted', minsAgo(35)), st('preparing', minsAgo(28))]
  });
  makeOrder({
    userId: 'u3', merchantId: 'm3', lines: L('m3', [{ name: 'Karışık Pizza', qty: 1, choices: ['Büyük', 'Kalın', 'Ekstra mozzarella'] }, { name: 'Sezar Salata', qty: 1 }]),
    paymentMethod: 'card', status: 'ready', createdAt: minsAgo(44), couponCode: 'JOKER15',
    timeline: [st('new', minsAgo(44)), st('accepted', minsAgo(42)), st('preparing', minsAgo(36)), st('ready', minsAgo(4))]
  });
  makeOrder({
    userId: 'u4', merchantId: 'm1', lines: L('m1', [{ name: 'Tavuk Şiş', qty: 1, choices: ['Acılı'] }, { name: 'Karışık Pide', qty: 1, choices: ['Büyük', 'Cheddar'] }, { name: 'Ayran', qty: 2 }]),
    paymentMethod: 'cash', status: 'onway', createdAt: minsAgo(95), courierId: 'c1', runId: runBy('zC', '12:00') ? runBy('zC', '12:00').id : null,
    timeline: [st('new', minsAgo(95)), st('accepted', minsAgo(93)), st('preparing', minsAgo(88)), st('ready', minsAgo(60)), { status: 'onway', at: minsAgo(52), by: 'Emre Yılmaz' }]
  });
  makeOrder({
    userId: 'u5', merchantId: 'm6', lines: L('m6', [{ name: 'Süt 1 L', qty: 1 }, { name: 'Yumurta 10’lu', qty: 1 }, { name: 'Beyaz Peynir 400 g', qty: 2 }, { name: 'Domates 1 kg', qty: 1 }, { name: 'Su 5 L', qty: 1 }]),
    paymentMethod: 'cash', status: 'accepted', createdAt: minsAgo(12), runId: runBy('zB', '18:30') ? runBy('zB', '18:30').id : null, source: 'whatsapp',
    timeline: [st('new', minsAgo(12)), st('accepted', minsAgo(9))]
  });
  makeOrder({
    userId: 'u6', merchantId: 'm4', lines: L('m4', [{ name: 'Klasik Burger', qty: 1, choices: ['Menü (patates + içecek)'] }, { name: 'Tavuk Burger', qty: 1, choices: ['Sade', 'Acı'] }]),
    paymentMethod: 'cash', status: 'new', createdAt: minsAgo(6), source: 'phone',
    note: 'Telefonla sipariş - operatör: Selin', runId: runBy('zB', '18:30') ? runBy('zB', '18:30').id : null
  });
  makeOrder({
    userId: 'u2', merchantId: 'm5', lines: L('m5', [{ name: 'Beyaz Ekmek', qty: 2 }, { name: 'Sade Simit', qty: 4 }, { name: 'Peynirli Pogaça', qty: 2 }]),
    paymentMethod: 'cash', status: 'onway', createdAt: minsAgo(110), courierId: 'c1', runId: runBy('zB', '12:00') ? runBy('zB', '12:00').id : null,
    timeline: [st('new', minsAgo(110)), st('accepted', minsAgo(109)), st('preparing', minsAgo(105)), st('ready', minsAgo(85)), { status: 'onway', at: minsAgo(75), by: 'Emre Yılmaz' }]
  });

  // --- Bugun teslim edilmis siparisler (saatlik grafik icin) ---
  const deliveredToday = [
    { h: 10, m: 5, userId: 'u3', merchantId: 'm5', specs: [{ name: 'Tam Buğday Ekmeği', qty: 2 }, { name: 'Beyaz Ekmek', qty: 1 }], pay: 'cash', courierId: 'c1', rating: 5, review: 'Ekmekler sıcacıktı, çok hızlı geldi.' },
    { h: 10, m: 40, userId: 'u1', merchantId: 'm2', specs: [{ name: 'Günün Menüsü', qty: 1 }, { name: 'Mercimek Çorbası', qty: 1 }], pay: 'cash', courierId: 'c1', rating: 5, review: 'Günün menüsü harika.' },
    { h: 11, m: 20, userId: 'u5', merchantId: 'm6', specs: [{ name: 'Süt 1 L', qty: 2 }, { name: 'Yoğurt 1 kg', qty: 1 }, { name: 'Yumurta 10’lu', qty: 1 }, { name: 'Domates 1 kg', qty: 1 }, { name: 'Su 5 L', qty: 1 }], pay: 'cash', courierId: 'c1' },
    { h: 12, m: 15, userId: 'u2', merchantId: 'm1', specs: [{ name: 'Adana Kebap', qty: 1, choices: ['Bol acı'] }, { name: 'Ayran', qty: 1 }], pay: 'cash', courierId: 'c1', rating: 4, review: 'Kebap güzeldi, ayran biraz ılıktı.' },
    { h: 12, m: 50, userId: 'u4', merchantId: 'm5', specs: [{ name: 'Sade Simit', qty: 3 }, { name: 'Beyaz Ekmek', qty: 2 }], pay: 'cash', courierId: 'c1' },
    { h: 13, m: 30, userId: 'u3', merchantId: 'm9', specs: [{ name: 'Fıstıklı Baklava 250 g', qty: 1 }, { name: 'Sütlaç', qty: 1 }], pay: 'card', courierId: 'c3', rating: 5, review: 'Baklava taze ve çıtırdı.' },
    { h: 14, m: 10, userId: 'u1', merchantId: 'm3', specs: [{ name: 'Pepperoni', qty: 1, choices: ['Büyük', 'İnce'] }, { name: 'Kola 330 ml', qty: 1 }], pay: 'card', courierId: 'c3', coupon: 'SEPET10' },
    { h: 15, m: 0, userId: 'u5', merchantId: 'm2', specs: [{ name: 'Tavuk Sote', qty: 1, choices: ['Bulgur pilavı'] }, { name: 'Karnıyarık', qty: 1 }], pay: 'cash', courierId: 'c2' },
    { h: 15, m: 45, userId: 'u6', merchantId: 'm4', specs: [{ name: 'Double Burger', qty: 1, choices: ['Menü (patates + içecek)'] }], pay: 'cash', courierId: 'c2', cancelled: true },
    { h: 16, m: 20, userId: 'u3', merchantId: 'm8', specs: [{ name: 'Vitamin C 1000 mg', qty: 1 }, { name: 'D Vitamini 1000 IU', qty: 1 }], pay: 'card', courierId: 'c2', rating: 5 }
  ];
  deliveredToday.forEach(d => {
    const t0 = at(0, d.h, d.m);
    const zone = zones.find(z => z.id === villages.find(v => v.id === users.find(u => u.id === d.userId).addresses[0].villageId).zoneId);
    const run = zone.mode === 'runs' ? todaysRuns.find(r => r.zoneId === zone.id && r.departTime === '12:00') : null;
    const ord = makeOrder({
      userId: d.userId, merchantId: d.merchantId, lines: L(d.merchantId, d.specs),
      paymentMethod: d.pay, createdAt: t0, status: d.cancelled ? 'cancelled' : 'delivered', courierId: d.cancelled ? null : d.courierId,
      runId: run ? run.id : null, couponCode: d.coupon || null,
      timeline: d.cancelled
        ? [st('new', t0), st('accepted', addMinutes(new Date(t0), 2)), { status: 'cancelled', at: addMinutes(new Date(t0), 6), by: 'Müşteri' }]
        : [st('new', t0), st('accepted', addMinutes(new Date(t0), 2)), st('preparing', addMinutes(new Date(t0), 5)), st('ready', addMinutes(new Date(t0), 20)), { status: 'onway', at: addMinutes(new Date(t0), 25), by: 'Kurye' }, { status: 'delivered', at: addMinutes(new Date(t0), 48), by: 'Kurye' }],
      cancelReason: d.cancelled ? 'Müşteri vazgeçti' : null,
      etaMin: zone.etaMin
    });
    if (d.rating) { ord.rating = d.rating; ord.review = d.review || ''; ord.courierRating = 5; }
  });

  // --- Gecmis 6 gunun siparisleri ---
  const hist = [
    { d: 1, h: 12, u: 'u1', m: 'm1', s: [{ name: 'Karışık Izgara', qty: 1 }], pay: 'cash', c: 'c1', r: 5, rev: 'Karışık ızgara çok lezzetliydi.' },
    { d: 1, h: 13, u: 'u2', m: 'm2', s: [{ name: 'Mercimek Çorbası', qty: 1 }, { name: 'Günün Çorbası', qty: 1 }, { name: 'Tereyağlı Pilav', qty: 1 }], pay: 'cash', c: 'c1', r: 5, rev: 'Sıcak sıcak geldi, teşekkürler.' },
    { d: 1, h: 18, u: 'u3', m: 'm9', s: [{ name: 'Kadayıflı Baklava 250 g', qty: 1 }, { name: 'Kazandibi', qty: 1 }], pay: 'card', c: 'c2', r: 4, rev: 'Tatlılar güzeldi.' },
    { d: 1, h: 19, u: 'u4', m: 'm1', s: [{ name: 'Karışık Pide', qty: 2, choices: ['Büyük'] }, { name: 'Şalgam', qty: 1 }], pay: 'cash', c: 'c2' },
    { d: 1, h: 19, u: 'u5', m: 'm6', s: [{ name: 'Süt 1 L', qty: 1 }, { name: 'Ayçiçek Yağı 1 L', qty: 1 }, { name: 'Beyaz Peynir 400 g', qty: 1 }, { name: 'Su 5 L', qty: 1 }, { name: 'Yumurta 10’lu', qty: 1 }], pay: 'cash', c: 'c2', r: 5 },
    { d: 2, h: 12, u: 'u2', m: 'm5', s: [{ name: 'Sade Simit', qty: 2 }, { name: 'Zeytinli Pogaça', qty: 2 }], pay: 'cash', c: 'c1', r: 5 },
    { d: 2, h: 13, u: 'u6', m: 'm4', s: [{ name: 'Klasik Burger', qty: 2, choices: ['Menü (patates + içecek)'] }], pay: 'cash', coupon: 'HOSGELDIN', c: 'c1', r: 4, rev: 'Menü doyurucuydu.' },
    { d: 2, h: 18, u: 'u1', m: 'm3', s: [{ name: 'Dört Peynirli', qty: 1, choices: ['Orta'] }, { name: 'Kola 330 ml', qty: 1 }], pay: 'card', c: 'c3', r: 4 },
    { d: 2, h: 19, u: 'u3', m: 'm2', s: [{ name: 'Sütlaç', qty: 1 }, { name: 'Karnıyarık', qty: 1 }], pay: 'card', c: 'c3', r: 5, rev: 'Karnıyarık enfes.' },
    { d: 2, h: 20, u: 'u5', m: 'm1', s: [{ name: 'Adana Kebap', qty: 1, choices: ['Normal'] }, { name: 'Lahmacun', qty: 2 }], pay: 'cash', c: 'c1', r: 5 },
    { d: 2, h: 20, u: 'u4', m: 'm6', s: [{ name: 'Yoğurt 1 kg', qty: 1 }, { name: 'Domates 1 kg', qty: 1 }, { name: 'Su 5 L', qty: 1 }, { name: 'Yumurta 10’lu', qty: 1 }, { name: 'Süt 1 L', qty: 1 }, { name: 'Makarna 500 g', qty: 1 }], pay: 'cash', c: 'c2', r: 4 },
    { d: 3, h: 12, u: 'u1', m: 'm5', s: [{ name: 'Sade Simit', qty: 3 }, { name: 'Ayçöreği', qty: 2 }], pay: 'cash', c: 'c1', r: 5 },
    { d: 3, h: 13, u: 'u3', m: 'm1', s: [{ name: 'Tavuk Şiş', qty: 1, choices: ['Acılı'] }, { name: 'Kıymalı Pide', qty: 1, choices: ['Normal'] }], pay: 'card', c: 'c1', r: 5 },
    { d: 3, h: 18, u: 'u2', m: 'm2', s: [{ name: 'Günün Menüsü', qty: 2 }], pay: 'cash', c: 'c2', r: 5, rev: 'Fiyat/performans çok iyi.' },
    { d: 3, h: 19, u: 'u5', m: 'm9', s: [{ name: 'Fıstıklı Baklava 250 g', qty: 1, choices: ['500 g'] }, { name: 'Kadayıflı Baklava 250 g', qty: 1 }], pay: 'cash', c: 'c2', r: 5 },
    { d: 3, h: 20, u: 'u6', m: 'm6', s: [{ name: 'Yumurta 10’lu', qty: 1 }, { name: 'Süt 1 L', qty: 2 }, { name: 'Muz 1 kg', qty: 1 }, { name: 'Ayçiçek Yağı 1 L', qty: 1 }, { name: 'Domates 1 kg', qty: 1 }], pay: 'cash', c: 'c3', r: 4 },
    { d: 4, h: 12, u: 'u4', m: 'm2', s: [{ name: 'Yaprak Sarma', qty: 1 }, { name: 'Günün Çorbası', qty: 1 }], pay: 'cash', c: 'c1', r: 4 },
    { d: 4, h: 13, u: 'u1', m: 'm8', s: [{ name: 'Vitamin C 1000 mg', qty: 2 }, { name: 'Parasetamol 500 mg', qty: 1 }], pay: 'card', c: 'c1', r: 5 },
    { d: 4, h: 18, u: 'u3', m: 'm4', s: [{ name: 'Klasik Burger', qty: 1, choices: ['Menü (patates + içecek)'] }, { name: 'Soğuk Çay', qty: 1 }], pay: 'card', c: 'c3', r: 4 },
    { d: 4, h: 19, u: 'u5', m: 'm7', s: [{ name: 'Elma 1 kg', qty: 2 }, { name: 'Portakal 1 kg', qty: 1 }, { name: 'Çilek 500 g', qty: 2 }], pay: 'cash', c: 'c2', r: 5 },
    { d: 4, h: 20, u: 'u2', m: 'm1', s: [{ name: 'Adana Kebap', qty: 1, choices: ['Bol acı'] }, { name: 'Ayran', qty: 1 }], pay: 'cash', c: 'c1', r: 5 },
    { d: 5, h: 12, u: 'u6', m: 'm3', s: [{ name: 'Karışık Pizza', qty: 1, choices: ['Orta', 'Kalın'] }, { name: 'Sezar Salata', qty: 1 }], pay: 'card', coupon: 'SEPET10', c: 'c3', r: 4, rev: 'Pizza kenarları biraz kuru.' },
    { d: 5, h: 13, u: 'u2', m: 'm5', s: [{ name: 'Beyaz Ekmek', qty: 1 }, { name: 'Sade Simit', qty: 2 }, { name: 'Un Kurabiyesi', qty: 1 }], pay: 'cash', c: 'c1', r: 5 },
    { d: 5, h: 18, u: 'u1', m: 'm2', s: [{ name: 'Günün Menüsü', qty: 1 }, { name: 'Kavurma', qty: 1 }], pay: 'cash', c: 'c2', r: 5 },
    { d: 5, h: 19, u: 'u4', m: 'm6', s: [{ name: 'Süt 1 L', qty: 1 }, { name: 'Yumurta 10’lu', qty: 1 }, { name: 'Domates 1 kg', qty: 2 }, { name: 'Salatalık 1 kg', qty: 1 }, { name: 'Makarna 500 g', qty: 1 }], pay: 'cash', c: 'c1', r: 4 },
    { d: 5, h: 20, u: 'u3', m: 'm9', s: [{ name: 'Profiterol', qty: 2 }, { name: 'Türk Kahvesi', qty: 1 }], pay: 'card', c: 'c3', r: 5 },
    { d: 6, h: 12, u: 'u5', m: 'm2', s: [{ name: 'Mercimek Çorbası', qty: 1 }, { name: 'Tavuk Sote', qty: 1, choices: ['Pilav'] }], pay: 'cash', c: 'c1', r: 5 },
    { d: 6, h: 13, u: 'u3', m: 'm1', s: [{ name: 'Karışık Izgara', qty: 1 }, { name: 'Ayran', qty: 1 }], pay: 'card', c: 'c1', r: 5 },
    { d: 6, h: 18, u: 'u6', m: 'm4', s: [{ name: 'Tavuk Burger', qty: 1, choices: ['Sade'] }, { name: 'Soğuk Çay', qty: 1 }], pay: 'cash', coupon: 'HOSGELDIN', c: 'c2', r: 4 },
    { d: 6, h: 19, u: 'u1', m: 'm6', s: [{ name: 'Süt 1 L', qty: 2 }, { name: 'Yumurta 10’lu', qty: 1 }, { name: 'Beyaz Peynir 400 g', qty: 1 }, { name: 'Su 5 L', qty: 1 }, { name: 'Domates 1 kg', qty: 1 }], pay: 'cash', c: 'c2', r: 5 },
    { d: 6, h: 20, u: 'u4', m: 'm9', s: [{ name: 'Fıstıklı Baklava 250 g', qty: 1 }, { name: 'Sütlaç', qty: 2 }], pay: 'cash', c: 'c1', r: 5 },
    { d: 6, h: 20, u: 'u2', m: 'm8', s: [{ name: 'Vitamin C 1000 mg', qty: 1 }, { name: 'Boğaz Pastili', qty: 1 }], pay: 'cash', c: 'c3', r: 5 }
  ];
  hist.forEach(x => {
    const t0 = at(-x.d, x.h, 10);
    const u = users.find(y => y.id === x.u);
    const zone = zones.find(z => z.id === villages.find(v => v.id === u.addresses[0].villageId).zoneId);
    const dep = x.h < 15 ? '12:00' : '18:30';
    const dateStr = ymd(t0);
    let run = runs.find(r => r.date === dateStr && r.zoneId === zone.id && r.departTime === dep);
    if (zone.mode === 'runs' && !run) {
      // gecmis gunlerde servis gunu olmayan koyler icin yakin tura bagla (rapor tutarliligi)
      run = runs.find(r => r.date === dateStr && r.zoneId === 'zB' && r.departTime === dep);
    }
    const ord = makeOrder({
      userId: x.u, merchantId: x.m, lines: L(x.m, x.s), paymentMethod: x.pay, createdAt: t0, status: 'delivered',
      courierId: x.c, runId: run ? run.id : null, couponCode: x.coupon || null,
      timeline: [st('new', t0), st('accepted', addMinutes(new Date(t0), 2)), st('preparing', addMinutes(new Date(t0), 6)), st('ready', addMinutes(new Date(t0), 22)), { status: 'onway', at: addMinutes(new Date(t0), 28), by: 'Kurye' }, { status: 'delivered', at: addMinutes(new Date(t0), 55), by: 'Kurye' }]
    });
    if (x.r) { ord.rating = x.r; ord.review = x.rev || ''; ord.courierRating = 5; }
  });

  // Aktif siparislerin tur baglantilarini guncelle
  todaysRuns.forEach(r => { r.orderIds = orders.filter(o => o.runId === r.id && o.status !== 'cancelled').map(o => o.id); });

  /* ------------------------------------------------------------------ */
  /* Nakit teslimleri (isletmeye nakit hakedis + dijital imza)            */
  /* ------------------------------------------------------------------ */
  const sigSvg = "data:image/svg+xml;utf8," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="320" height="120" viewBox="0 0 320 120"><path d="M18 84 C 36 22, 58 104, 86 62 S 128 18, 156 70 S 204 96, 232 44 S 276 30, 304 58" fill="none" stroke="#1F1B16" stroke-width="3.2" stroke-linecap="round"/><path d="M40 98 C 110 86, 200 104, 286 88" fill="none" stroke="#1F1B16" stroke-width="2" stroke-linecap="round" opacity=".7"/></svg>');
  let handoverSeq = 1000;
  function buildHandover(merchantId, orderIds, status, extra = {}) {
    handoverSeq += 1;
    const m = merchants.find(x => x.id === merchantId);
    const ords = orderIds.map(id => orders.find(o => o.id === id)).filter(Boolean);
    const cashCollected = r2(ords.reduce((s, o) => s + o.total, 0));
    const sales = r2(ords.reduce((s, o) => s + (o.subtotal - (o.discount || 0)), 0));
    const commission = r2(sales * (m.commissionRate || 0) / 100);
    const amount = r2(sales - commission);
    const created = extra.createdAt || iso(nowMs - 3600000);
    return Object.assign({
      id: 'h' + handoverSeq, no: 'NT-' + handoverSeq, merchantId, merchantName: m.name, merchantEmoji: m.emoji,
      orderIds: ords.map(o => o.id), ordersCount: ords.length,
      cashCollected, sales, commissionRate: m.commissionRate, commission, amount,
      status, createdAt: created, offeredAt: created, confirmedAt: null, disputedAt: null,
      method: 'cash', custom: false,
      signerName: null, signature: null, note: '', disputeNote: '', createdBy: 'Selin Aydın'
    }, extra);
  }
  const handovers = [];
  const accountTx = [];
  let txSeq = 0;
  function creditAccount(h) {
    if (h.method !== 'card') return;
    const m = merchants.find(x => x.id === h.merchantId);
    if (!m) return;
    m.accountBalance = r2((m.accountBalance || 0) + h.amount);
    txSeq += 1;
    accountTx.unshift({ id: 'tx' + txSeq, merchantId: m.id, merchantName: m.name, amount: h.amount, type: 'card_payout', handoverId: h.id, handoverNo: h.no, at: h.offeredAt || h.createdAt, note: h.note || 'Kart hakedişi uygulama hesabına aktarıldı' });
  }
  // m5 (Firin Zlaten Klas): bugun teslim edilmis nakit siparisler -> kurye/admin nakdi teslim etti, isletme onayi bekliyor
  {
    const ids = orders.filter(o => o.merchantId === 'm5' && o.status === 'delivered' && o.paymentMethod === 'cash').map(o => o.id);
    if (ids.length) handovers.push(buildHandover('m5', ids, 'offered', { createdAt: minsAgo(25), offeredAt: minsAgo(25) }));
  }
  // m1 (Dulovo Kebap): dunku nakit siparisler -> teslim alindi ve imzalandi
  {
    const ids = orders.filter(o => o.merchantId === 'm1' && o.status === 'delivered' && o.paymentMethod === 'cash' && new Date(o.createdAt) < today0).slice(0, 4).map(o => o.id);
    if (ids.length) handovers.push(buildHandover('m1', ids, 'confirmed', {
      createdAt: daysAgo(1), offeredAt: daysAgo(1), confirmedAt: daysAgo(0.9),
      signerName: 'Kadir Öztürk', signature: sigSvg, note: 'Elden teslim alındı, teşekkürler.'
    }));
  }
  // Kart (uygulamada odenen) hakedisleri: tutar isletmenin uygulama hesabina aktarilir, isletme imzayla onaylar
  {
    const ids = orders.filter(o => o.merchantId === 'm3' && o.status === 'delivered' && o.paymentMethod === 'card').map(o => o.id);
    if (ids.length) {
      const h = buildHandover('m3', ids, 'offered', { method: 'card', createdAt: minsAgo(70), offeredAt: minsAgo(70), note: 'Kart harcamaları uygulama hesabınıza aktarıldı. Onayınız bekleniyor.' });
      handovers.push(h); creditAccount(h);
    }
  }
  {
    const ids = orders.filter(o => o.merchantId === 'm9' && o.status === 'delivered' && o.paymentMethod === 'card').map(o => o.id);
    if (ids.length) {
      const h = buildHandover('m9', ids, 'confirmed', { method: 'card', createdAt: daysAgo(1), offeredAt: daysAgo(1), confirmedAt: daysAgo(0.92), signerName: 'Zeynep Kaya', signature: sigSvg, note: 'Hesabıma aktarıldı, onaylıyorum.' });
      handovers.push(h); creditAccount(h);
    }
  }

  const totalSeq = orders.length ? Math.max(...orders.map(o => Number(o.id.slice(1)) || 0)) : 1100;
  const maxRunSeq = runs.length ? Math.max(...runs.map(r => Number(r.id.slice(1)) || 0)) : 100;
  const maxHandoverSeq = handovers.length ? Math.max(...handovers.map(h => Number(h.id.slice(1)) || 0)) : 1000;

  /* ------------------------------------------------------------------ */
  /* Destek biletleri, bildirimler, bekleme listesi, banner, ayarlar      */
  /* ------------------------------------------------------------------ */
  const tickets = [
    {
      id: 't1', orderId: orders.find(o => o.status === 'delivered' && o.rating === 4) ? orders.filter(o => o.status === 'delivered' && o.rating === 4).slice(-1)[0].id : null,
      userId: 'u3', userName: 'Elena Petrova', subject: 'Pizza kenarları kuru geldi', category: 'Yemek kalitesi', priority: 'normal', status: 'open',
      createdAt: minsAgo(50), updatedAt: minsAgo(20),
      messages: [
        { from: 'customer', text: 'Merhaba, siparişimdeki pizzanın kenarları biraz kuru ve soğuktu. Kontrol edebilir misiniz?', at: minsAgo(50) },
        { from: 'support', text: 'Merhaba Elena Hanım, yaşadığınız durum için çok üzgünüz. İşletmeyle görüşüyoruz, kısa süre içinde dönüş yapacağız.', at: minsAgo(20) }
      ]
    },
    {
      id: 't2', orderId: null, userId: 'u2', userName: 'Mehmet Ali', subject: 'Çerkovna teslimat saati', category: 'Teslimat', priority: 'low', status: 'closed',
      createdAt: daysAgo(1), updatedAt: daysAgo(1),
      messages: [
        { from: 'customer', text: 'Akşam turu kaçta Çerkovna’ya ulaşıyor?', at: daysAgo(1) },
        { from: 'support', text: '18:30 turu köylere yaklaşık 19:00-19:15 arasında ulaşıyor. İyi günler dileriz!', at: daysAgo(1) }
      ]
    },
    {
      id: 't3', orderId: orders.find(o => o.no === 'SF-1045') ? 'o1045' : null, userId: 'u1', userName: 'Ayşe Demir', subject: 'Eksik ürün: Ayran gelmedi', category: 'Eksik ürün', priority: 'high', status: 'open',
      createdAt: minsAgo(15), updatedAt: minsAgo(15),
      messages: [{ from: 'customer', text: 'Siparişimde ayran yoktu, sepette görünüyordu.', at: minsAgo(15) }]
    }
  ];

  const notifications = [
    { id: 'n1', title: { tr: '🎉 Hoş geldin! İlk siparişine %20 indirim', bg: '🎉 Добре дошъл! 20% отстъпка за първата поръчка', en: '🎉 Welcome! 20% off your first order' }, body: { tr: 'HOSGELDIN kuponu hesabına tanımlandı. Min. sepet 8 €.', bg: 'Купонът HOSGELDIN е добавен в профила ти. Мин. 8 €.', en: 'HOSGELDIN coupon added to your account. Min. €8.' }, audience: 'all', channel: 'app', type: 'promo', at: daysAgo(3), sent: 1284, opened: 712, clicked: 318 },
    { id: 'n2', title: { tr: '❄️ Kış modu hazır: Olumsuz havada turlar gecikebilir', bg: '❄️ Зимен режим: При лошо време туровете може да закъснеят', en: '❄️ Winter mode: Runs may be delayed in bad weather' }, body: { tr: 'Kar yağışı durumunda uygulamadan anlık bilgilendirme yapılacaktır.', bg: 'При снеговалеж ще получите информация в приложението.', en: 'You will be notified in the app during snowfall.' }, audience: 'all', channel: 'push', type: 'info', at: daysAgo(1), sent: 1284, opened: 590, clicked: 96 },
    { id: 'n3', title: { tr: '🍕 Joker fırsatı başladı!', bg: '🍕 Джокер офертата започна!', en: '🍕 Joker deal is live!' }, body: { tr: 'Bella Pizza’da %15 indirim, sadece 3 saat.', bg: '15% отстъпка в Bella Pizza, само 3 часа.', en: '15% off at Bella Pizza for 3 hours only.' }, audience: 'all', channel: 'push', type: 'promo', at: minsAgo(25), sent: 940, opened: 401, clicked: 152 }
  ];

  const waitlist = [
    { id: 'w1', villageName: 'Kozyak', name: 'Ali Osman', phone: '+359885550201', note: 'Haftada 2 kez sipariş vermek istiyoruz', at: daysAgo(4) },
    { id: 'w2', villageName: 'Kozyak', name: 'Zeynep M.', phone: '+359885550202', note: '', at: daysAgo(3) },
    { id: 'w3', villageName: 'Sokol', name: 'Georgi D.', phone: '+359885550203', note: 'Market siparişi için', at: daysAgo(1) }
  ];

  const banners = [
    { id: 'b1', title: { tr: 'İlk siparişe %20 indirim', bg: '20% отстъпка за първата поръчка', en: '20% off your first order' }, subtitle: { tr: 'HOSGELDIN kodu ile - en fazla 4 €', bg: 'С код HOSGELDIN - до 4 €', en: 'With code HOSGELDIN - up to €4' }, emoji: '🎁', color: ['#E8590C', '#F59E0B'], active: true, code: 'HOSGELDIN' },
    { id: 'b2', title: { tr: 'Salı günleri Çerkovna’ya teslimat ücretsiz', bg: 'Вторник: безплатна доставка до Черковна', en: 'Tuesdays: free delivery to Cherkovna' }, subtitle: { tr: 'KOYGUNU kodu - min. sepet 8 €', bg: 'Код KOYGUNU - мин. 8 €', en: 'Code KOYGUNU - min. €8' }, emoji: '🚚', color: ['#2B6B4F', '#10B981'], active: true, code: 'KOYGUNU' },
    { id: 'b3', title: { tr: '50 € üzeri siparişlerde teslimat bedava', bg: 'Безплатна доставка при поръчка над 50 €', en: 'Free delivery on orders over €50' }, subtitle: { tr: 'Ekstra kod gerekmez, otomatik uygulanır', bg: 'Без код - автоматично', en: 'No code needed - applied automatically' }, emoji: '🛍️', color: ['#7C5CFC', '#EC4899'], active: true, code: null }
  ];

  const adminUsers = [
    { id: 'ad1', name: 'Selin Aydın', email: 'admin@sofra.bg', password: 'sofra2026', role: 'superadmin', title: 'Süper Admin', twoFA: true, lastLogin: minsAgo(120) },
    { id: 'ad2', name: 'Merve Koç', email: 'operator@sofra.bg', password: 'sofra2026', role: 'operator', title: 'Operatör', twoFA: false, lastLogin: minsAgo(300) },
    { id: 'ad3', name: 'Deniz Arslan', email: 'finans@sofra.bg', password: 'sofra2026', role: 'finance', title: 'Finans', twoFA: true, lastLogin: daysAgo(1) },
    { id: 'ad4', name: 'Burak Şen', email: 'pazarlama@sofra.bg', password: 'sofra2026', role: 'marketing', title: 'Pazarlama', twoFA: false, lastLogin: daysAgo(2) }
  ];

  const roleDefs = {
    superadmin: { label: 'Süper Admin', perms: ['*'] },
    operator: { label: 'Operatör', perms: ['dashboard', 'dispatch', 'orders', 'operator', 'customers', 'support', 'couriers.view', 'merchants.view'] },
    finance: { label: 'Finans', perms: ['dashboard', 'finance', 'reports', 'orders.view', 'merchants.view', 'coupons.view'] },
    marketing: { label: 'Pazarlama', perms: ['dashboard', 'campaigns', 'content', 'notifications', 'reports', 'customers.view'] }
  };

  const auditLog = [
    { id: 'au1', at: minsAgo(40), user: 'Selin Aydın', role: 'Süper Admin', action: 'Joker kampanyası yayınlandı', entity: 'JOKER15', detail: 'Bella Pizza - %15, min. 10 €, 3 saat geçerli', ip: '88.214.10.4' },
    { id: 'au2', at: minsAgo(90), user: 'Merve Koç', role: 'Operatör', action: 'Telefon siparişi oluşturuldu', entity: orders.filter(o => o.source === 'phone')[0] ? orders.filter(o => o.source === 'phone')[0].no : 'SF-1046', detail: 'Kaynak: Telefon - İbrahim Çelik', ip: '88.214.10.9' },
    { id: 'au3', at: daysAgo(1), user: 'Deniz Arslan', role: 'Finans', action: 'Hakediş ödemesi onaylandı', entity: 'Dönem 08-14 Aralık', detail: '8 işletme - toplam 1.842,60 €', ip: '88.214.10.12' },
    { id: 'au4', at: daysAgo(1), user: 'Selin Aydın', role: 'Süper Admin', action: 'İşletme askıya alındı', entity: 'Nehir Balıkçısı', detail: 'Başvuru belgeleri eksik', ip: '88.214.10.4' }
  ];

  const settings = {
    company: 'Sofra Delivery EOOD',
    currency: 'EUR',
    serviceFee: 0,
    freeDeliveryThreshold: 50,
    pointsPerEuro: 2,
    supportPhone: '+359 86 421 000',
    supportHours: '09:00 - 22:00',
    crisis: { active: false, zoneIds: [], message: '' },
    features: { loyalty: true, joker: true, cardPayment: true, mixedCart: false, tip: true, review: true, waitlist: true },
    joker,
    prepayDiscount: 0
  };

  const sessions = {};

  return {
    meta: { seedAt: iso(nowMs), version: 3, runSeq: maxRunSeq + 1, orderSeq: totalSeq + 1, handoverSeq: maxHandoverSeq + 1, txSeq: txSeq + 100, ticketSeq: 10, auditSeq: 100, notifSeq: 100, waitSeq: 10, bannerSeq: 10, couponSeq: 10, userSeq: 100, courierSeq: 100, itemSeq: 2000, merchantSeq: 100, zoneSeq: 100, villageSeq: 100 },
    zones, villages, merchants, items, users, couriers, coupons, runs, orders, handovers, accountTx,
    tickets, notifications, waitlist, banners, adminUsers, roleDefs, auditLog, settings, sessions, partnerSessions: {},
    jokerDefs: []
  };
}

module.exports = { buildSeed };
