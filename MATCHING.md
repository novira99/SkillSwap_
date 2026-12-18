# SkillSwap eşleştirme algoritması

## Amaç

Eşleşme puanı, giriş yapan üyenin öğrenme hedeflerinden kaçının aday tarafından öğretilebildiğini gösterir. Adayın giriş yapan üyeden öğrenebilecekleri kartta tamamlayıcı bilgi olarak sunulur; puana ve paydaya katılmaz. Yüzde beceri adı üzerinden hesaplanan profil uyumudur, ders kalitesi ölçüsü değildir.

## Matematiksel formül

Giriş yapan üyenin öğrenmek istediklerini `L_A`, öğretebildiklerini `T_A`; adayın listelerini `L_B` ve `T_B` olarak gösterelim. `normalize(x)`, beceri adını Unicode NFKD biçimine dönüştürür, küçük harfe çevirir, aksan işaretlerini ve Türkçe noktasız `ı` farkını eşdeğer sayar, boşlukları sadeleştirir. Eşleşme tam beceri adına göre yapılır; `Java`, `JavaScript` ile eşleşmez.

Karşılanan hedefler:

```text
C_A = { x ∈ L_A : normalize(x) ∈ normalize(T_B) }
C_B = { x ∈ L_B : normalize(x) ∈ normalize(T_A) }  // tamamlayıcı bilgi
```

Puan yalnızca giriş yapan üyenin hedeflerine göre hesaplanır:

```text
Match(A, B) = round(100 × |C_A| / |L_A|)
```

Giriş yapan üyenin öğrenme listesi boşsa payda sıfırdır ve puan `0` verilir. Adayın öğrenme hedefleri `theyCanLearn` alanında ve kartta gösterilir; puanın payını, paydasını veya yüzdesini değiştirmez.

## Örnek

- A, gitar ve piyano öğrenmek istiyor; Python öğretebiliyor.
- B, gitar öğretebiliyor ve Python ile keman öğrenmek istiyor.
- A'nın gitar hedefi karşılanıyor. B'nin Python hedefi karşılanıyor ve kartta tamamlayıcı bilgi olarak gösteriliyor.

```text
Karşılanan A hedefi = 1
A'nın listelenen hedefi = 2
Puan = round(100 × 1 / 2) = 50%
```

A'nın tek hedefi gitar ve B gitar öğretebiliyorsa, B ayrıca öğrenme hedefleri listelemiş olsa da puan `1 / 1 = 100%` olur.

## API alanları

`GET /api/users` yanıtında `match` yüzde puanıdır. `matchDetails` pay/payda sayılarını ve iki tamamlayıcılık yönünü içerir:

```json
{
  "match": 100,
  "matchDetails": {
    "score": 100,
    "requested": 1,
    "matched": 1,
    "youCanLearn": { "requested": 1, "matched": 1, "skills": ["Guitar"] },
    "theyCanLearn": { "requested": 1, "matched": 1, "skills": ["Python"] }
  }
}
```

`youCanLearn` mevcut kullanıcının öğrenme hedeflerinden karşılananları, `theyCanLearn` ise adayın mevcut kullanıcının öğretebildiklerinden öğrenebileceklerini açıklar.

## Sınırlar

Algoritma eş anlamlıları, beceri seviyesini, zaman uygunluğunu, öğretim tercihini veya ders kalitesini değerlendirmez. Aynı beceri adının farklı kategoride seçilmesi yine eşleşir; kategori beceri kimliğinin parçası değildir.
