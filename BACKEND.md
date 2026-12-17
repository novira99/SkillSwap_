# SkillSwap sunucu mimarisi ve yayın hazırlığı

Bu belge yerel geliştirme ve ileride yapılacak tek sunuculu bir kurulum için hazırlanmıştır. Herhangi bir barındırma hizmeti kurulmadı. Ayarlar işletim sisteminin ortam değişkenlerinden okunur. Uygulama kendiliğinden bir .env dosyası yüklemez.

## 1. İstek nasıl işleniyor?

1. Node.js 24, backend-config.js içindeki ayarları doğrular. Geçersiz bir yayın ayarında sunucu dinlemeye başlamaz.
2. db.js seçilen SQLite dosyasını açar. Gerekli klasörleri ve eksik tabloları oluşturur. Var olan profil kayıtlarını silmeden eksik revision sütununu ekler.
3. server.js içindeki Express katmanı Host başlığını ve API için gönderilmişse Origin değerini denetler. API yanıtları önbelleğe alınmaz.
4. Sağlık kontrolü oturum istemez. Diğer isteklerde sunucu oturum belirtecinin özetini ve süresini kontrol eder. Yazma isteklerinde JSON nesnesi gerekir.
5. İlgili uç nokta alanları ve kullanıcı yetkisini doğrular. SQL sorgularına değerler parametre olarak bağlanır. Birlikte başarılı olması gereken yazma adımları tek işlem içinde yürütülür.
6. Uygulama bir JSON yanıtı üretir. Üretim modunda aynı Express süreci dist içeriğini sunar. Geliştirme modunda Vite kullanılır.

Mevcut React istemcisi göreli /api yollarını kullanır. En kolay kurulum, ön yüz ve API'yi aynı HTTPS adresinde sunmaktır. Eşleştirme formülü ve ön yüz kodu bu çalışmada değiştirilmedi.

## 2. Yerel çalıştırma

Proje kökünde Node.js 24 ve npm ile çalıştırın.

```sh
npm install
npm run build
npm start
```

Varsayılan adres http://127.0.0.1:5173. Aynı portta başka bir SkillSwap süreci çalışıyorsa önce durdurun veya başka bir PORT seçin. Kurulum normal veritabanına örnek hesap eklemez. Sunum için ayrı bir terminalde `npm run demo` çalıştırılabilir. Bu komut kendi SQLite dosyasını ve çerezini kullanır. Varsayılan demo portu 5174'tür.

## 3. Yayın ayarları

| Değişken | Varsayılan ve işlev |
| --- | --- |
| PORT | Normalde 5173, demoda 5174. 1–65535 sabit port seçer. 0 testlerde boş port atanmasını sağlar. |
| HOST | Varsayılan 127.0.0.1. Üretimde IP veya localhost kabul edilir. Geliştirme ve demo yerel arayüzde kalır. |
| ALLOWED_ORIGINS | Üretim için virgülle ayrılmış tam adresler. Örnek `https://skills.example.test,https://app.example.test`. Yol, son eğik çizgi, joker karakter ve gereksiz varsayılan port kullanmayın. Liste boşsa yerel adres ve dinlenen port kullanılır. |
| SECURE_COOKIES | true veya false. Yerel HTTP için varsayılan false. HTTPS veya dış ağ bağlantısında true zorunludur ve otomatik seçilir. Güvensiz birleşimler başlangıçta reddedilir. |
| TRUSTED_PROXY_IP | Varsayılan boş. Gerekliyse doğrudan bağlanan güvenilir ters vekilin tek IP adresi. Özellikle IP tabanlı giriş sınırının gerçek istemciyi ayırt etmesini sağlar. Genel bir güven ayarı kullanılmaz. |
| SKILLSWAP_DB | Varsayılan data/skills.db. Kalıcı disk üzerinde yazılabilir mutlak dosya yolu önerilir. Üretim modunda :memory: reddedilir. Demo bu ayarı kullanmaz. |

Üretim ayarları `npm start` ile etkinleşir. HOST değerini dış ağdan dinleyecek bir IP'ye ayarladığınızda açıkça HTTPS adresleri vermelisiniz. PORT, sunucunun içeride dinlediği porttur. ALLOWED_ORIGINS tarayıcının gördüğü dış adresleri içerir.

### Örnek yapılandırma

Aşağıdaki komut gelecekteki bir kurulum için örnektir. example.test örnek alan adıdır. Mevcut bir yayın adresi değildir.

```sh
HOST=127.0.0.1 \
PORT=8080 \
ALLOWED_ORIGINS=https://skills.example.test \
SECURE_COOKIES=true \
TRUSTED_PROXY_IP=127.0.0.1 \
SKILLSWAP_DB=/var/lib/skillswap/skills.db \
npm start
```

- Node süreci HTTP konuşur. TLS sertifikası ve HTTPS yönlendirmesi ters vekilde yapılandırılmalıdır. Secure çerezi tek başına bağlantıyı şifrelemez.
- Vekil dış Host başlığını ve varsa standart olmayan dış portu korumalıdır. İstemciden gelen yönlendirme başlıklarını temizleyip güvenilir değerleri kendisi yazmalıdır. Uygulama portunu yalnızca vekile açın. Konteynerde gerekiyorsa HOST=0.0.0.0 seçin ve doğrudan erişimi ağ düzeyinde kapatın.
- İzin listesi hem kabul edilen Host değerlerini hem Origin denetimini belirler. İzin verilen tarayıcı kaynaklarına kimlik bilgili CORS yanıtı verilir. Origin taşımayan sunucu istemcileri için de oturum ve yetki denetimi geçerlidir. SameSite=Strict farklı siteler arasında çerez gönderimini kısıtlar.
- Test ve demo parolaları herkese açıktır. Gerçek kullanıcı verileri olan bir ortamda demo hesaplarını veya örnek veri komutunu kullanmayın.

## 4. Sağlık kontrolü ve hata sözleşmesi

```sh
curl -i http://127.0.0.1:5173/api/health
```

GET /api/health oturum açmadan users tablosunu okumayı dener. Başarılıysa HTTP 200 ve `{"status":"ok"}`, okuma başarısızsa HTTP 503 ve `{"error":"Database unavailable","code":"UNAVAILABLE"}` döner. HEAD isteğinde gövde yoktur. Özel alan adı yapılandırıldığında bile yerel sağlık denetimi dinlenen porttan yapılabilir. Bu denetim yazma yetkisini, disk alanını veya tüm veritabanı bütünlüğünü doğrulamaz.

Hatalarda ön yüzün kullandığı İngilizce error metni korunur. Eklenen code alanı otomasyon için sabittir. Örneğin oturum yoksa `{"error":"Sign in to continue","code":"UNAUTHENTICATED"}` döner.

| HTTP | code | Anlamı |
| --- | --- | --- |
| 400 | INVALID_REQUEST | Hatalı JSON, kimlik veya alan değeri |
| 401 | UNAUTHENTICATED | Oturum eksik, geçersiz veya süresi geçmiş |
| 403 | FORBIDDEN | Host, Origin veya rol uygun değil |
| 404 | NOT_FOUND | Uç nokta veya kullanıcıya açık kayıt bulunamadı |
| 409 | CONFLICT | Çakışan profil sürümü, yetersiz kredi veya geçersiz ders durumu |
| 413 | BODY_TOO_LARGE | 16 KB JSON sınırı aşıldı |
| 415 | UNSUPPORTED_MEDIA_TYPE | Beklenen JSON türü veya kodlaması gelmedi |
| 429 | RATE_LIMITED | Giriş ve kayıt sınırı aşıldı |
| 500 | INTERNAL_ERROR | İstemciye teknik ayrıntı iletilmeyen beklenmeyen hata |
| 503 | UNAVAILABLE | Sağlık sorgusu başarısız veya SQLite kilidi devam ediyor |

Hız sınırında ve SQLite kilitlenmesinde Retry-After saniye cinsinden bekleme süresi verir. Yazma isteğini yeniden göndermeden önce işlemin durumunu kontrol edin. Beklenmeyen API hatalarının sunucu kaydı HTTP yöntemiyle hata sınıfı veya kodunu içerir. İstek gövdesi, parola, çerez ve SQL hata metni kayda eklenmez.

## 5. Kimlik doğrulama ve yetki denetimi

- Parolalar rastgele tuz ve scrypt ile saklanır. Karşılaştırmada timingSafeEqual kullanılır. Yeni kayıtta yalnızca boşluklardan oluşan parola kabul edilmez. Parolanın başı veya sonu girişte değiştirilmez.
- Oturum belirteci 32 rastgele bayttan üretilir. Veritabanına SHA-256 özeti yazılır. Çerez yedi gün geçerlidir. HttpOnly, SameSite=Strict ve Path=/ kullanılır. Çıkışta aynı çerez ayarlarıyla silme yapılır ve ilgili oturum kaydı kaldırılır.
- Kayıt ve giriş birlikte IP başına dakikada 30 deneme ile sınırlıdır. Süresi dolmuş sayaçlar düzenli temizlenir. Sayaçlar süreç belleğindedir ve yeniden başlatmada sıfırlanır.
- Kullanıcı kimliği oturumdan alınır. Özel mesajlarda gönderen istemcinin verdiği bir alanla değiştirilemez. Derslere yalnızca tarafları erişir. Kabul ve ret öğretmene aittir. Ödeme için iki farklı tarafın zamanında onayı gerekir. Tamamlanan derste kişi başına tek değerlendirme yapılabilir.
- Sayısal kimlikler, metin uzunlukları, sıfır karakteri, profil sürümü, beceri kategorisi, ders süresi ve yıldız aralığı sunucuda denetlenir. Derste doğrulanan kırpılmış beceri adı kaydedilir.

## 6. SQLite ve işlem güvenliği

SQLite dosyasını uygulama sürümleri arasında kalan bir diskte tutun. Aynı dizinde WAL ve SHM dosyaları oluşturulabildiği için dizinin de yazılabilir olması gerekir. Eksik üst klasörler oluşturulur. client, dist ve node_modules altındaki veritabanı yolları reddedilir. Tek uygulama örneği ve yerel dosya kilitlerini destekleyen disk kullanın.

Kayıt sırasında parola özeti kilit alınmadan hesaplanır. Kullanıcı oluşturma, eski oturumu geçersiz kılma ve yeni oturum ekleme birlikte onaylanır. Oturum kaydı başarısız olursa kullanıcı kaydı da geri alınır.

Kredi aktarımında BEGIN IMMEDIATE kullanılır. İkinci onay, benzersiz transfer kaydı, öğrenciden düşüm, öğretmene ekleme ve dersin kapanması tek işlemdir. Yazma adımlarından biri başarısız olursa açık işlem geri alınır. Birim 30 dakika, başlangıç bakiyesi dört birimdir. Bir transferin ders kimliği birincil anahtar olduğundan aynı ders iki kez ödenemez.

Yayın öncesinde SQLite çevrimiçi yedekleme aracını kullanın veya uygulamayı düzgün kapattıktan sonra tutarlı yedek alın. Çalışan WAL veritabanında yalnız ana dosyayı kopyalamak güncel işlemleri atlayabilir. Yedeği ayrı bir klasörde geri yükleyip doğrulayın. Kalıcı disk, TLS, ters vekil ve yedekten geri yükleme gerçek bir barındırma ortamında henüz denenmedi.

## 7. Yerel doğrulama ve sunum

```sh
npm run test:backend
npm test
npm run build
npm run test:ui
```

İlk komut yalnızca tests/backend.js dosyasını çalıştırır. İkinci komut aynı testleri ve mevcut API testlerini birlikte çalıştırır. Sayılar toplanmamalıdır. Tarayıcı testi yerel Chrome gerektirir. Testler geçici SQLite dosyaları kullanır.

Sunumda önce sağlık yanıtını gösterin. Ardından oturum açmadan `curl -i http://127.0.0.1:5173/api/me` ile 401 yanıtını karşılaştırın. Son olarak backend testlerinde iki kontrollü arıza örneğini anlatın. Birinde oturum kaydı, diğerinde öğretmene kredi ekleme geçici bir SQLite tetikleyicisiyle durdurulur. Testler yarım kullanıcı, eksik bakiye veya fazladan transfer kalmadığını doğrular. Bu iki senaryoda sunucu günlüğündeki ERR_SQLITE_ERROR satırları beklenir.

### Bu çalışmada alınan sonuçlar

- Ayrı backend paketi 9 test sonucu verdi. Tümü geçti. npm test komutunda bunlarla birlikte toplam 26 sonuç geçti. Başarısız, atlanan ve iptal edilen test sayısı sıfırdır. Node üst testleri de sayar.
- Üretim derlemesi 2.235 modül işledi. Lucide React kaynaklı iki yönerge uyarısı çıktı. Derleme başarıyla tamamlandı.
- Üretim Chrome senaryosu geçti. Yedi sayfada beşer genişlik olmak üzere 35 yatay taşma kontrolü geçti.
- Mevcut veritabanında salt okunur quick_check ve integrity_check sonuçları ok oldu. foreign_key_check ihlal göstermedi. Negatif bakiye, tamamlanma ile transfer durumu arasında fark veya başlangıç bakiyesi ve aktarım kayıtlarıyla uyuşmayan hesap bulunmadı.
- HTTPS alan adı ve güvenli çerez özellikleri yerel HTTP testinde başlıklarla doğrulandı. Gerçek TLS bağlantısı veya canlı sunucu testi yapılmadı.
