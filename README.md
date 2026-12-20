# SOFRA — Dulovo ve Çevre Köyler İçin Yemek / Market Sipariş Platformu

> "Sofra: Dulovo'nun sofrası, kapınızda." · "Софра: Софрата на Дулово, пред вашата врата."

Tek bir Node.js sunucusu (sıfır bağımlılık) + beş arayüzden oluşan çalışan bir platform:

| # | Bileşen | Adres | Açıklama |
|---|---------|-------|----------|
| 1 | **Yönetici Sitesi (Admin)** | `/admin/` | Kontrol kulesi: Pano, Canlı Operasyon (kanban + canlı harita), Siparişler, Operatör (telefon siparişi), İşletmeler, Menüler, Kuryeler, Müşteriler (CRM), Bölgeler/Köyler/Turlar, Kampanya/Kuponlar, Bildirim Merkezi, Finans (hakediş + nakit teslimi), Destek, Raporlar, İçerik, Ayarlar, Denetim Kaydı, Roller |
| 2 | **Müşteri Uygulaması (Mobil / PWA)** | `/app/` | Native uygulama hissi: splash, ekran geçiş animasyonları, sekmeler, ürün sheet'leri, sepet, kupon, kapıda nakit/kart, canlı sipariş takibi, puanlama, 3 dil (TR/BG/EN), koyu tema, büyük yazı, profil düzenleme (fotoğraf dahil) |
| 3 | **Kurye Uygulaması (Mobil / PWA)** | `/courier/` | Giriş, çevrimiçi/vardiya, turlar, sipariş alma/teslim (4 haneli kod), stilize harita + rota navigasyonu (konum admin haritasına canlı yansır), nakit teslimi, kazanç, acil durum |
| 4 | **İşletme Paneli (Web Sitesi)** | `/partner/` | Masaüstü öncelikli, mobil uyumlu panel: canlı sipariş ekranı + sipariş zili, menü yönetimi (fotoğraflı ürün ekle/düzenle/sil/tükendi), işletme profili (logo + kapak fotoğrafı), kampanyalar, **nakit teslimi + dijital imza**, değerlendirmeler, raporlar |
| 5 | **İşletme Mobil Uygulaması (Mobil / PWA)** | `/business/` | İşletme sahibi için telefon uygulaması: siparişleri kabul/red/hazırla, menü ve **ürün fotoğrafı** yönetimi, logo/kapak yükleme, nakit teslimini **imzayla onaylama**, kampanya oluşturma, TR/EN/BG |

Hepsi aynı sunucu, aynı veritabanı ve **canlı SSE akışı** ile birbirine bağlıdır: müşteri sipariş verdiği anda işletmenin uygulaması/paneli ve admin operasyon panosu anında sesli uyarı alır; işletme kabul edince müşteri uygulaması canlı güncellenir; kurye yola çıkıp teslim ettiğinde her ekran ve admin haritası anlık değişir.

---

## 1. Hızlı Başlangıç

Gereksinim: **Node.js 18+** (npm paketi gerekmez, harici bağımlılık yoktur).

```powershell
cd D:\claude-web\workspace\sofra
npm start            # veya: node server.js   veya Windows'ta start.bat'a çift tıkla
```

Tarayıcıda aç:

- Yönetici: <http://localhost:3000/admin/>
- Müşteri uygulaması: <http://localhost:3000/app/>
- Kurye uygulaması: <http://localhost:3000/courier/>
- İşletme paneli (web): <http://localhost:3000/partner/>
- İşletme uygulaması (mobil): <http://localhost:3000/business/>

Farklı port: `set PORT=4000 && node server.js` (PowerShell: `$env:PORT=4000; node server.js`).

### Telefondan çalıştırma (aynı Wi-Fi ağı)

Sunucu tüm ağ arayüzlerini (`0.0.0.0`) dinler. Bilgisayarda **`telefondan-baslat.bat`** dosyasına çift tıkla: Windows yönetici onayı sorarsa "Evet" de (3000 portu için güvenlik duvarı izni eklenir) ve sunucu açılır. Açılan siyah pencerede **"Telefondan"** başlığı altında bu bilgisayarın Wi-Fi IP'siyle adresler yazar, örneğin:

```
http://192.168.0.30:3000/app/        → Müşteri uygulaması
http://192.168.0.30:3000/courier/    → Kurye uygulaması
http://192.168.0.30:3000/business/   → İşletme uygulaması
http://192.168.0.30:3000/partner/    → İşletme paneli
http://192.168.0.30:3000/admin/      → Yönetici sitesi
```

Bu adresi telefonun tarayıcısına yaz — aynı bilgisayardaki sunucuya, aynı canlı verilere bağlanır (müşteri telefonundan verdiğin sipariş bilgisayardaki admin/işletme ekranına anında düşer). Telefonda uygulamalar tam ekran ve dokunmatik için optimize açılır.

- **Bağlanamıyorsan:** telefon ile bilgisayar aynı Wi-Fi'de mi? Windows Güvenlik Duvarı'nda Node.js / 3000 portu engellenmiş olabilir (`tools\firewall-allow.bat`'ı yönetici olarak çalıştır). Misafir ağı (guest Wi-Fi) cihazlar arası trafiği engelleyebilir. Windows'ta ağ profili "Özel/Private" olmalı.
- **"Ana ekrana ekle" ile kurulabilir uygulama (PWA) — HTTPS:** Sunucu, `certs/` klasöründe sertifika varsa **HTTP (3000)** ile birlikte **HTTPS (3443)** üzerinden de açılır ve açılışta HTTPS adreslerini yazar (ör. `https://192.168.0.152:3443/app/`). Sertifikalar projeyle birlikte gelir (`node tools/make-cert.js` ile üretildi: yerel bir CA + `localhost`, makine adı ve tüm yerel IP'ler için SAN'lı sunucu sertifikası).
  - **Telefonda sertifika uyarısını kaldırmak için (bir kez):** telefonda `http://IP:3000/shared/sofra-ca.crt` adresini aç → dosyayı indir → **Android:** Ayarlar → Güvenlik → Şifreleme ve kimlik bilgileri → Sertifika yükle → CA sertifikası → indirilen dosyayı seç. **iPhone:** indirdikten sonra Ayarlar → Profil İndirildi → Yükle, ardından Ayarlar → Genel → Hakkında → Sertifika Güven Ayarları → "SOFRA Yerel Sertifika Yetkilisi" için tam güveni aç.
  - **Windows'ta (bu bilgisayarda) uyarıyı kaldırmak için:** `certs\ca.cer` dosyasına çift tıkla → Sertifikayı Yükle → Yerel Bilgisayar → "Tüm sertifikaları aşağıdaki depoya yerleştir" → Güvenilen Kök Sertifika Yetkilileri.
  - Sertifikayı kurduktan sonra telefonda `https://IP:3443/app/` adresini aç: Chrome'da **"Uygulamayı yükle"**, iPhone Safari'de **Paylaş → Ana Ekrana Ekle** çıkar; uygulama çevrimdışı kabuk önbelleğiyle tam ekran açılır.
  - **IP adresin değişirse** (başka Wi-Fi ağı vb.) `node tools/make-cert.js` komutunu tekrar çalıştırıp sunucuyu yeniden başlat — yeni IP sertifikaya otomatik eklenir.
  - Alternatif: ücretsiz bir HTTPS tüneli (`cloudflared tunnel --url http://localhost:3000`) ile de gerçek (CA kurulumu gerektirmeyen) HTTPS adresi elde edilebilir.

### Sunucuyu durdurma
- `start.bat` / `telefondan-baslat.bat` penceresini kapatmak (veya Ctrl+C) sunucuyu durdurur.
- Pencere kaybolduysa veya "port kullanımda / sunucu zaten çalışıyor" mesajı görürsen: **`durdur.bat`** dosyasına çift tıkla — yalnızca SOFRA sunucusunu (PID dosyası + port sahibi + sağlık kontrolü ile) kapatır; başka Node uygulamalarına dokunmaz.
- `start.bat` ve `telefondan-baslat.bat`, açılmadan önce çalışan eski SOFRA sunucusunu otomatik kapatır; artık "port kullanımda" hatası almazsın. Zaten açık bir SOFRA sunucusu varken tekrar başlatılırsa hata vermek yerine "zaten çalışıyor" deyip çıkar.

Demo verisini sıfırlama: `npm run reseed` (sunucu kapalıyken) veya Admin → **Ayarlar → Demo verisini sıfırla** (sunucu açıkken, Süper Admin).

## 2. Demo Hesaplar

| Uygulama | Giriş | Şifre / Kod |
|----------|-------|-------------|
| Yönetici sitesi | `admin@sofra.bg` (Süper Admin), `operator@sofra.bg` (Operatör), `finans@sofra.bg` (Finans), `pazarlama@sofra.bg` (Pazarlama) | `sofra2026` · 2FA kodu: `123456` |
| Müşteri uygulaması | Herhangi bir telefon (`885550101` = Ayşe Demir, `885550102` = Mehmet Ali, `885550103` = Elena Petrova, …) veya ekrandaki demo kısayolları | SMS kodu (demo): `1234` |
| Kurye uygulaması | `+359887770101` Emre Yılmaz · `+359887770102` Dimitar Petrov · `+359887770103` Ayşe Kaya · `+359887770104` Nikolay Ivanov | `sofra123` |
| İşletme paneli / uygulaması | `+359864210105` Fırın Zlaten Klas (imza bekleyen nakit teslimi var) · `+359864210101` Dulovo Kebap & Pide (imzalanmış örnek) · `+359864210103` Bella Pizza · diğerleri: `…106` Market, `…109` Tatlı Diyarı, `…102` Ev Yemekleri, `…104` Burger House, `…107` Manav, `…108` Eczane | `sofra123` |

> Not: Demo gece saatlerinde açılırsa bazı işletmeler çalışma saatleri dışında "Kapalı" görünebilir; sipariş vermek için açık bir işletme seçin (veya işletme panelinden "Açık" durumunu zorlayın).

## 3. Uçtan Uca Demo Senaryosu (hepsi birbirine bağlı)

1. **Müşteri** (`/app/`): Konumu seç → işletmeye gir → ürün + seçenek ekle → sepette kupon dene → telefon doğrulama (`1234`) → Kapıda Nakit seç → siparişi onayla.
2. **İşletme** (`/partner/` veya `/business/`): "Yeni sipariş" zili çalar → 20 dk hazırlık seçip **Kabul Et** → **Hazırlamaya Başla** → **Hazır**.
3. **Admin** (`/admin/` → Canlı Operasyon): sipariş kanbanda ilerler, haritada köy iğnesi görünür → kurye ata.
4. **Kurye** (`/courier/`): **Restorandan Al** → Harita → **Navigasyonu Başlat** (konum admin haritasında canlı hareket eder) → **Teslim Et** (müşteri ekranındaki 4 haneli kod) → nakit tahsilat bakiyeye eklenir.
5. **Müşteri**: takip ekranı "Teslim edildi" kutlaması + puanlama / sorun bildirimi.
6. **İşletmeye ödeme + imza (nakit veya kart)**: Admin → **Finans → İşletmelere ödemeler** → "Ödeme Gönder" → işletme + yöntem seç (Kart hakedişi → uygulama hesabına / Nakit teslimi → elden) → tutarı otomatik bırak veya elle gir → gönder. İşletmenin uygulamasında/panelinde "Onayınız bekleniyor" kartı çıkar (kart hakedişinde tutar ayrıca **Uygulama hesabınız** bakiyesine ve hesap hareketlerine eklenir) → **Teslim Aldım – İmzala** → canvas'a imza + isim → onay. Admin tarafında imza görseli, imzalayan kişi, saat ve hesap bakiyeleri görünür; her adım denetim kaydına yazılır.
7. **Ürün görseli & logo**: İşletme paneli/uygulaması → Menü → ürün ekle/düzenle → **Fotoğraf Ekle** (otomatik sıkıştırılır) → müşteri uygulamasında ürün gerçek fotoğrafla görünür. Profil → **logo** ve **kapak fotoğrafı** yükle → müşteri tarafındaki işletme kartı ve sayfa başlığı gerçek görsellerle güncellenir.

## 4. Bileşenler ve Özellikler

### 4.1 Yönetici Sitesi (`/admin/`)
- E-posta + şifre + 2FA (`123456`), 4 rol için tek tıkla doldurma, rol bazlı menü/buton görünürlüğü (sunucu da yetkiyi doğrular).
- **Pano**: 8 KPI, dönem seçici, saatlik sipariş grafiği (bugün/dün), bölge/gelir, kaynak ve ödeme dağılımı, uyarılar, son siparişler.
- **Canlı Operasyon**: 7 sütunlu kanban (sürükle-bırak), **gerçek harita** (OpenStreetMap; açılır katmanlarla **Standart / Uydu (Esri) / Gece (CARTO) / Isı** görünümleri, tekerlek/çift tık/düğmelerle yakınlaştırma, sürükleyerek gezinme) — kuryeler sahada hareket ettikçe haritada canlı kayar, sipariş iğneleri, köy etiketleri, seçili siparişin işletme→adres rotası, yoldaki kuryelerin rotası; istenirse "Şematik" görünüme geçilebilir. Tur şeridi, sağda sipariş detayı ve hızlı eylemler (kabul, hazırla, hazır, yolda, teslim, iptal, kurye ata, tazminat).
- **Siparişler**: filtreler, sayfalama, detay çekmecesi (zaman çizelgesi), CSV dışa aktarma.
- **Operatör**: telefon/WhatsApp/Viber siparişi girişi (müşteri bulma, menü, seçenekler, sepet, kaynak etiketi).
- **İşletmeler / Menüler**: durum yönetimi, menü yönetimi, ürün **fotoğrafı**, işletme **logo/kapak fotoğrafı**, komisyon vb.
- **Kuryeler**: durum, vardiya, performans, nakit mutabakatı.
- **Müşteriler (CRM)**: 360° görünüm, puan/kupon/engelleme/not.
- **Bölgeler, Köyler, Turlar**: bölge ücret/limit/gün/tur ayarları, köy aç/kapat, tur oluşturma, kurye atama, kesim geri sayımı, gecikme/iptal.
- **Kampanya ve Kuponlar**: kupon oluşturma/düzenleme, şablonlar, canlı müşteri önizlemesi, kullanım/bütçe takibi, duraklat.
- **Bildirim Merkezi**: segmentli duyuru (push/sms/email/app), gönderim geçmişi.
- **Finans**: gelir kırılımı, işletme hakediş tablosu, nakit/kart dağılımı, **İşletmelere Ödemeler — Gönder ve İmza**: "Ödeme Gönder" ile işletmeye ödeme yapılır — **Kart hakedişi** seçilirse net tutar anında işletmenin **uygulama hesabına** aktarılır, **Nakit teslimi** seçilirse elden teslim edilir; tutar otomatik (teslim edilmiş uygun siparişlerden, komisyon düşülerek) veya **elle** girilebilir. İşletme kendi uygulamasında/panelinde görüp **dijital imzayla** onaylar; admin tarafında durum, imzalayan, saat ve imza görseli ("İmzayı gör") ve işletme uygulama hesabı bakiyeleri izlenir.
- **Destek Merkezi**: bilet listesi, sohbet, hazır yanıtlar, canlı yeni bilet.
- **Raporlar**: ciro grafiği, en çok satan ürünler, köy talebi, işletme/kurye performansı.
- **İçerik**: banner'lar, bekleme listesi (hizmet dışı köyler).
- **Ayarlar**: özellik anahtarları, **Kriz Modu** (bölge kapatma + müşteri uygulamasında anlık banner), Joker, demo sıfırlama, ekip listesi.
- **Denetim Kaydı**, **Roller ve Yetkiler**. Açık/koyu tema, TR/EN/BG arayüz.

### 4.2 Müşteri Uygulaması (`/app/`)
- Native his: splash animasyonu, yığın tabanlı ekran geçişleri, alt sekme çubuğu (rozet animasyonu), bottom sheet'ler, mikro animasyonlar, ses efektleri (WebAudio).
- Ana sayfa: adres seçici, tur/kesim bilgisi (geri sayım), kategoriler, kampanya carousel'i, **Joker** geri sayımı, "tekrar sipariş ver", sıralama, açık olanlar filtresi.
- İşletme sayfası: kapak/logo (gerçek görseller varsa), yapışkan menü sekmeleri, kaydırmalı kategori takibi, tükendi/popüler etiketleri, gerçek ürün fotoğrafları.
- Ürün sheet'i: zorunlu/isteğe bağlı seçenek grupları, fiyat farkları, adet, ürün notu.
- Sepet: kalıcı (çevrimdışı), minimum sepet ilerleme çubuğu, "Gel Al" / motorlu teslim noktası (%50), **kupon doğrulama (neden açıkça yazılır)**, en kârlı kupon önerisi, net fiyat dökümü.
- Ödeme: Kapıda Nakit (para üstü chip'leri), Kapıda Kart, Uygulamada Kart (demo), bahşiş, teslimat tercihi (zil/kapı/ara), not.
- Takip: 6 adımlı animasyonlu süreç, **gerçek harita** (işletme → teslimat adresi; "Yolda" durumunda kurye haritada canlı hareket eder ve rota çizilir), teslim kodu, yolda kurye kartı + yol animasyonu, canlı SSE güncellemeleri, iptal, destek, teslim kutlaması (konfeti), puanlama ve sorun bildirimi.
- **Aktif siparişte adres değiştirme:** Sipariş "Yeni / Onaylandı / Hazırlanıyor" durumundayken (kurye yola çıkmadan) takip ekranından "Teslimat adresini değiştir" → kayıtlı adreslerden seç veya yeni adres ekle. Aynı teslimat bölgesindeki adresler arasında değiştirilebilir (ücret değişmez, kupon köy kuralı korunur); değişiklik sipariş zaman çizelgesine yazılır, işletme/kurye/admin ekranlarına anında yansır. Farklı bölgedeki adresler pasif gösterilir.
- Siparişler, Favoriler, Kuponlar (bilet tasarımı), Sofra Puan, Adresler (köy + **ev tarifi** + hizmet dışı köy için "Haber ver" bekleme listesi), Bildirimler, Destek & SSS + bilet sohbeti.
- Profil: **Profili düzenle** (ad, e-posta, **profil fotoğrafı**, dil), çıkış, hesap silme (KVKK/GDPR akışı).
- Ayarlar: koyu tema, **büyük yazı**, dil (TR/BG/EN), bildirim tercihleri, yerel veri temizleme.
- Çevrimdışı: service worker kabuğu + sepet localStorage'da korunur.

### 4.3 Kurye Uygulaması (`/courier/`)
Giriş (telefon + şifre, demo kısayolları), çevrimiçi/çevrimdışı anahtarı, vardiya başlat/bitir, "Turlarım" ve "Turu Başlat", durum sıralı sipariş kartları (nakit/kart rozeti, adres tarifi), **teslim al** ve **4 haneli kodla teslim et** (kod olmadan beyan / müşteriye ulaşılamadı akışları), **gerçek harita** (OpenStreetMap) üzerinde kurye işaretçisi, hedef, rota çizgisi + adım adım yol tarifi + **navigasyon simülasyonu** (kurye haritada ilerler; konum `POST /api/courier/location` ile admin haritasına da canlı yansır), nakit teslimi (madeni para animasyonu), kazanç ekranı + saatlik grafik, profil + basılı-tut acil durum butonu, 1,5 sn'de bir SSE + 25 sn yedek yenileme, TR/EN/BG.

### 4.4 İşletme Paneli (`/partner/`)
Masaüstü öncelikli, mobil uyumluluklu. Giriş (telefon + şifre, 3 demo işletme), canlı sipariş ekranı (Yeni / Hazırlanıyor / Hazır / Tümü; geçen süre sayacı, 3 dk sarı / 5 dk kırmızı, **sipariş zili**, kabul + hazırlık süresi, red nedeni, fiş yazdırma), menü yönetimi (kategori, arama, satışta/tükendi, "yarına kadar tükendi", ekle/düzenle/sil, **ürün fotoğrafı**, seçenek grupları), işletme profili (**logo + kapak fotoğrafı**, saatler, açık/kapalı, canlı müşteri önizlemesi), kampanyalar (kupon oluşturma), **Teslimatlar & Nakit** — hem nakit teslimi hem kart hakedişi kartları (KPI'da **Uygulama hesabınız** bakiyesi, hesap hareketleri, döküm + canvas imza pad'i ile "Teslim Aldım – İmzala", itiraz, imzalı belge görünümü), değerlendirmeler, raporlar (SVG grafikler). Açık/koyu tema.

### 4.5 İşletme Mobil Uygulaması (`/business/`)
Native hisli PWA: splash, telefon çerçevesi (masaüstünde), alt sekmeler (Siparişler, Menü, Teslimat, Profil), yeni sipariş bildirimi + ses + titreşim, kabul/red/hazırlama akışı, ürün ekle/düzenle + **fotoğraf ekleme**, **logo/kapak yükleme**, Teslimat sekmesinde **Uygulama hesabınız** bakiyesi + hesap hareketleri, kart hakedişi ("Kart → hesap" rozeti, "Hesaba aktarıldı • imza bekliyor") ve nakit teslimi kartlarını **imzayla onaylama**, kampanya oluşturma, TR/EN/BG.

## 5. Mimari

```
sofra/
├── server.js              # HTTP sunucusu: REST API + SSE + statik dosyalar (bağımlılık yok)
├── lib/
│   ├── seed.js            # Örnek veri (bölgeler, köyler, işletmeler, 80 ürün, siparişler, turlar, kuponlar, nakit teslimleri…)
│   ├── store.js           # JSON dosya deposu (data/db.json, debounce ile yazma)
│   └── seed-cli.js        # npm run reseed
├── data/db.json           # Çalışma zamanı veritabanı (otomatik oluşur)
├── public/
│   ├── shared/            # ui.js (ikonlar, logo, para, toast, ses, SSE, görsel sıkıştırma, SignaturePad), base.css, icons/
│   ├── admin/             # Yönetici SPA (index.html, admin.css, js/*)
│   ├── app/               # Müşteri PWA (index.html, app.css, i18n.js, js/core|home|orders|account.js, manifest, sw)
│   ├── courier/           # Kurye PWA (index.html, courier.css, courier-i18n.js, courier.js, manifest, sw)
│   ├── partner/           # İşletme web paneli SPA (index.html, partner.css, js/*)
│   └── business/          # İşletme mobil PWA (index.html, business.css, business-i18n.js, business.js, manifest, sw)
└── tools/
    ├── make-icons.js      # PNG/SVG uygulama ikonlarını üretir (SDF rasterizer + zlib PNG)
    ├── cdp-test-app.js    # Müşteri uygulaması uçtan uca headless Chrome testi
    └── cdp-eval.js        # Hızlı CDP değerlendirme aracı
```

- **Gerçek zamanlılık**: `GET /api/stream` (Server-Sent Events). Olaylar: `order:new`, `order:update`, `run:update`, `courier:update`, `merchant:update`, `item:update`, `item:delete`, `zone:update`, `village:update`, `coupon:update`, `user:update`, `ticket:update`, `notify`, `banners:update`, `settings:update`, `waitlist:new`, `audit:new`, `cash:new`, `handover:new`, `handover:update`, `reset`.
- **Fiyat güvenliği**: tüm tutarlar (ürün + seçenekler, minimum sepet, teslimat, kupon, bahşiş, toplam) sipariş oluşturulurken **sunucuda** hesaplanır; menü fiyatı siparişe snapshot olarak dondurulur; kupon sunucuda doğrulanıp siparişle kilitlenir, iptalde geri bırakılır.
- **Görseller**: tarayıcıda `Sofra.pickImage()` (canvas) ile küçültülüp JPEG'e sıkıştırılır, `data:image/...` olarak kaydedilir (`logo`, `cover`, `image`, `avatar`); sunucu `cleanImage()` ile doğrular. Üretimde S3/CDN + WebP önerilir.

## 6. API Özeti

**Genel**: `GET /api/health`, `GET /api/stream`

**Yönetici**: `POST /api/admin/login` · `POST /api/admin/logout` · `GET /api/admin/state` · `POST /api/admin/reset-demo`
`POST /api/admin/merchants` · `POST|DELETE /api/admin/items[/:id]` · `POST /api/admin/orders/:id/status|assign|compensate` · `POST /api/operator/order` · `POST /api/admin/runs[/:id]` · `POST /api/admin/zones/:id` · `POST /api/admin/villages/:id` · `POST|DELETE /api/admin/coupons[/:code]` · `POST /api/admin/couriers[/:id]` · `POST /api/admin/users/:id` · `POST /api/admin/broadcast` · `POST /api/admin/tickets/:id/reply` · `POST /api/admin/banners/:id` · `POST /api/admin/settings` · `POST /api/admin/handovers` · `GET /api/admin/export/orders.csv`

**Müşteri**: `GET /api/app/bootstrap?userId=` · `POST /api/app/otp` · `POST /api/app/auth` · `POST /api/app/profile` · `POST /api/app/address` · `POST /api/app/address/delete` · `POST /api/app/favorite` · `POST /api/coupons/validate` · `POST /api/orders` · `POST /api/orders/:id/cancel|review|issue` · `POST /api/support` · `POST /api/support/:id/message` · `POST /api/waitlist`

**Kurye**: `POST /api/courier/login` · `GET /api/courier/bootstrap?courierId=` · `POST /api/courier/status` · `POST /api/courier/location` · `POST /api/courier/runs/:id/start` · `POST /api/courier/orders/:id/pickup|deliver|unreachable` · `POST /api/courier/cash/settle` · `POST /api/courier/emergency`

**İşletme (Partner)**: `POST /api/partner/login` · `POST /api/partner/logout` · `GET /api/partner/state` · `POST /api/partner/orders/:id/status` · `POST /api/partner/merchant` · `POST|DELETE /api/partner/items[/:id]` · `POST /api/partner/handovers/:id/confirm|dispute` · `POST /api/partner/coupons`

## 7. Mobil Uygulama Olarak Kullanım (PWA → APK/IPA)

- `/app/`, `/courier/`, `/business/` sayfaları `manifest.webmanifest` (standalone, portrait, ikonlar) + service worker ile gelir. Telefonda açıp **"Ana ekrana ekle"** dediğinizde tarayıcı çubuğu olmadan, splash ekranıyla, normal bir uygulama gibi açılır.
- Masaüstünde açıldığında uygulamalar telefon çerçevesi içinde gösterilir (gerçek telefonda tam ekran).
- Mağaza paketi (APK / IPA) için [Capacitor](https://capacitorjs.com) ile sarmalama hazırdır: `npx cap add android` → `server.url` olarak yayındaki HTTPS adresinizi (`https://app.sofra.example`) verin → `npx cap sync` → `npx cap open android`. Kod değişikliği gerekmez (uygulamalar göreli `/api/...` adreslerini kullanır).
- Üretimde: HTTPS zorunlu, alan adları `admin.` / `partner.` / `app.` / `www.` olarak ayrılır; admin portalı `noindex` olmalıdır.

## 8. Test ve Bakım

```powershell
node tools/cdp-test-app.js    # Müşteri uygulaması: 57 adımlı uçtan uca senaryo (headless Chrome, CDP)
node tools/api-test-new.js    # Ödeme gönderme (kart/nakit, elle/otomatik), uygulama hesabı, imza, sipariş adresi değiştirme API testleri (24 adım)
node tools/cdp-ui-check.js    # Admin gerçek harita + ödeme modalı, müşteri takip haritası + adres değiştirme, kurye haritası, işletme hesabı, işletme paneli (34 adım)
node tools/make-cert.js       # HTTPS sertifikalarını (CA + sunucu) yeniden üret
node tools/make-icons.js      # İkonları yeniden üret
npm run reseed                # Demo verisini sıfırla
```

> Harita karoları internetten (OpenStreetMap / Esri / CARTO) yüklenir; internet yoksa harita alanı "karolar yüklenemedi" bilgisiyle gri kalır, uygulamanın geri kalanı çalışmaya devam eder.

Test; ana sayfa, kategori, işletme menüsü, seçenekli ürün sheet'i, sepet, kupon kuralları (geçerli / minimum tutar / yalnızca belirli işletme / olmayan kod), gel-al, misafir→SMS doğrulama (OTP), ödeme, sipariş oluşturma, sunucu-istemci tutar tutarlılığı, SSE ile canlı durum geçişleri, kurye teslimi, puanlama, profil düzenleme, adres ekleme (bölge içi/dışı), kuponlar, puan, destek, tema, büyük yazı, TR/EN/BG dil geçişi ve sipariş iptalini kapsar.

## 9. Varsayımlar ve Üretim Notları

- **Demo amaçlı simülasyonlar**: SMS kodu her zaman `1234`; admin 2FA kodu her zaman `123456`; "Uygulamada Kart" gerçek ödeme sağlayıcısına bağlanmadan `ödendi` işaretlenir; kurye navigasyonu harita servisi olmadan koordinat enterpolasyonuyla simüle edilir.
- **Veri katmanı**: tek süreçli JSON dosyası (`data/db.json`) — MVP/demo için yeterli ve sıfır kurulum. Üretim için `lib/store.js` yerine PostgreSQL (Supabase/Neon) kullanılması önerilir; tablo adları `db.*` anahtarlarıyla birebir örtüşür (`users`, `addresses`, `villages`, `zones`, `runs`, `merchants`, `items`, `orders`, `coupons`, `couriers`, `handovers`, `tickets`, `notifications`, `waitlist`, `audit_logs` …).
- **Güvenlik (üretim öncesi)**: müşteri/kurye uçları demo kolaylığı için oturum belirteci doğrulamıyor; canlıya çıkmadan önce JWT/OTP oturumu, hız sınırı, CSRF/CSP, şifre hash'i, kurye-müşteri numara maskeleme, admin IP izin listesi, gerçek TOTP ve tam denetim kaydı eklenmelidir. Kart verisi hiçbir yerde saklanmaz (PSP token'ları kullanılmalıdır).
- **Yasal**: KVKK/GDPR aydınlatma metinleri, kullanım şartları, iade/iptal politikası, işletme ve kurye sözleşmeleri Bulgaristan'da bir muhasebeci/avukat ile netleştirilmelidir. Uygulamadaki "Hesabımı sil" akışı veri silme hakkının teknik karşılığıdır.
- **Diller**: Müşteri, kurye ve işletme mobil uygulamaları tam TR/EN/BG sözlüğe sahiptir; admin ve işletme web paneli Türkçedir (admin'de menü/başlık düzeyinde TR/EN/BG geçişi vardır).
