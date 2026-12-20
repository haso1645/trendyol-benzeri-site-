'use strict';
// Veritabanini sifirlayip yeniden ornek veri ile doldurur:  npm run reseed
const store = require('./store');
const db = store.reset();
console.log('SOFRA veritabani yeniden olusturuldu:', store.DB_FILE);
console.log('  Isletme:', db.merchants.length, '| Urun:', db.items.length, '| Siparis:', db.orders.length, '| Kurye:', db.couriers.length, '| Kupon:', db.coupons.length);
