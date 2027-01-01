# Özellik listesi ve rakip araştırması (1 Ocak 2027)

**Kısaltmalar:** AC Adobe Acrobat · FX Foxit · NI Nitro · XC PDF-XChange · PG PDFgear · SJ Sejda · SP Smallpdf · IL iLovePDF · P24 PDF24 · ST Stirling-PDF · UP UPDF · PE PDFelement · XO Xodo · LO LibreOffice Draw · ÖN macOS Önizleme.

**Okuma notu:** "Hangi rakiplerde" sütunu yalnızca web aramasında kaynağını gördüklerimi sayar; listede olmayan bir programda özellik **olabilir** (doğrulanmadı). Rakip programlar kurulup denenmedi. Okular ve Microsoft Edge'in düzenleme özellikleri doğrulanamadı.

"Tekin PDF" sütunu uygulamada kontrol edildi. "1.4.0" ve "1.5.0" = o sürümde eklendi.

| Özellik | Rakipler (kaynağı görülen) | Tekin PDF | Fayda | Zorluk | Çevrimdışı+ücretsiz | Öncelik | Kaynak |
|---|---|---|---|---|---|---|---|
| Yazı kutusunu genişlet/daralt, yazı yeniden aksın | AC, FX, NI | **var (1.4.0)** | yüksek | orta | evet | 1 | [1] [3] [4] |
| Paragrafın tek kutu olması | AC, FX, NI, XC | **var (1.4.0)** | yüksek | orta | evet | 1 | [1] [3] [4] [5] |
| Kutuları birleştirme | FX | **var (1.4.0)**: Shift + tık, "Alttaki satırı da ekle" | yüksek | orta | evet | 1 | [2] |
| Kutuyu bölme | FX | **var (1.5.0)**: imlecin olduğu yerden | düşük | orta | evet | 3 | [2] |
| Sayfalar arası bağlı yazı akışı | AC (otomatik düzen), FX (bağlama) | kısmen (1.5.0): taşan yazı başka kutuya/sayfaya **bir kez** aktarılır; kalıcı bağ yok | düşük | büyük | evet | 3 | [1] [2] |
| Yazı kutusunu fareyle taşıma | AC | **var (1.4.0)** | yüksek | küçük | evet | 1 | [1] |
| Nesneleri hizalama/dağıtma | XC, UP | **var (1.5.0)**: yazı kutuları (resimler hariç) | düşük | orta | evet | 3 | [16] [11] |
| Bul ve tümünü değiştir | SJ | **var (1.4.0)** | yüksek | orta | evet | 1 | [7] |
| Yazıyı panoya kopyalama | ÖN | **var (1.4.0)**: sayfanın tüm yazısı | yüksek | küçük | evet | 1 | [13] |
| Görüntülerken fareyle yazı seçip kopyalama | ÖN | **var (1.5.0)** | orta | orta | evet | 2 | [13] |
| Resimlerden PDF | P24 (çevrimiçi araç) | **var (1.4.0)** | yüksek | küçük | evet | 1 | [9] |
| Sayfayı resim olarak kaydetme | PG (JPG'ye dönüştürme), P24 | **var (1.4.0)**, PNG | orta | küçük | evet | 2 | [6] [9] |
| Sayfaları döndür/sil/sırala/ayır/birleştir | SJ, IL, SP, P24, ST | var | yüksek | — | evet | — | [8] [9] [10] |
| Sayfa kırpma | SJ, IL, SP, UP | **var (1.5.0)**: gizler, silmez | orta | orta | evet | 2 | [7] [10] [12] |
| Kalıcı karartma (redaksiyon) | IL, SP | **var (1.5.0)** | orta | orta | evet | 2 | [10] |
| Üstünü beyazla kapatma | SJ | **var (1.5.0)**: altındaki içerik silinir | orta | küçük | evet | 3 | [7] |
| Bağlantı ekleme/düzenleme | SJ | **var (1.5.0)**: ekle, sil; uygulama içinde tıklayınca açılmaz | düşük | orta | evet | 3 | [7] |
| PDF → Word/Excel | PG, IL, SP | **var (1.5.0)**, temel: yazı ve tablo düzeni; resim, çizgi ve sayfa görünümü aktarılmaz | orta | büyük | kısmen (kalite sınırlı olur) | 3 | [6] [10] |
| İki PDF'i karşılaştırma | IL | **var (1.5.0)**: yazı farkları; resim farkı yalnızca sayfa düzeyinde | düşük | büyük | evet | 3 | [10] |
| OCR (taranmış sayfa) | PG, AC | var | yüksek | — | evet | — | [6] [15] |
| İmza | SJ, PG | var (görsel imza) | yüksek | — | evet | — | [6] [7] |
| Form doldurma, not, çizim, vurgulama | SJ, ÖN (işaretleme) | var | yüksek | — | evet | — | [7] [13] |
| Sıkıştırma, parola, filigran | PG, ST, SJ | var | orta | — | evet | — | [6] [8] |
| Düzenlenemeyen yerde nedenini söyleme | doğrulanamadı | **var (1.4.0)** | yüksek | küçük | evet | 1 | — |

## Kullanıcıların şikâyetleri (forumlar)
- Yazı kutusu yeniden boyutlandırılamıyor ya da taşınamıyor [14].
- Kaydettikten sonra 4-5 satırlık kutu birkaç kutuya bölünüyor, çoğu zaman cümlenin ortasından [14].
- Düzenlerken yazı kutunun içinde yer değiştiriyor [14].
- Tanınmış (OCR) sayfada tek sözcüğü değiştirmek bütün paragrafı kaydırıyor [15].

Bu başlıkların çoğu eski; güncel sürümlerde sürüp sürmediği doğrulanmadı.

## Önce bunlar yapılmalı (hepsi 1.4.0'da yapıldı)
1. **Yazı kutusunu boyutlandırma** — müşterinin doğrudan istediği şey.
2. **Paragrafı tek kutu yapma ve kutu birleştirme** — "hepsini düzenleyemiyorum" şikâyetinin karşılığı.
3. **Düzenlenemeyen yerde nedeni söyleme** — tıklayınca hiçbir şey olmaması "bozuk" sanılıyor.
4. **Yazıyı sürükleyerek taşıma** — genişletilen yazı çoğu zaman yerinden de oynatılmak istenir.
5. **Bul ve tümünü değiştir** — aynı adı veya tarihi tek tek düzeltmekten kurtarır.
6. **Sayfanın yazısını kopyalama** — başka yere elle yazmaktan kurtarır.
7. **Resimlerden PDF** — telefonla çekilen belgeler tek dosya olur.
8. **Sayfayı resim olarak kaydetme** — mesajla göndermesi kolay.

**1.5.0:** tablodaki kalan maddelerin hepsi eklendi. Tek "kısmen" kalan, sayfalar arasında kalıcı bağlı yazı akışı.

## Müşteriye sorulacak sorular
1. Yazıya tıklayınca yalnızca bir satır mı açılıyordu, yoksa hiç açılmıyor muydu? Ekran görüntüsü atabilir misiniz?
2. Programın hangi sürümünü kullanıyorsunuz? (Yardım → Tekin PDF Hakkında)
3. En çok hangi belgelerde değişiklik yapıyorsunuz: tapu/ÇKS gibi tablolu olanlar mı, düz yazı mı?
4. İstediğiniz diğer şeylerden aklınızda kalan bir örnek var mı: ne yapmaya çalışıyordunuz?
5. Telefonla çektiğiniz fotoğrafları PDF yapmanız gerekiyor mu?

## Kaynaklar
1. https://helpx.adobe.com/acrobat/desktop/edit-documents/edit-text-in-pdfs/adjust-text-boxes.html
2. https://www.foxit.com/blog/how-to-link-and-join-text-objects/
3. https://www.foxit.com/resource-hub/user-guide/foxit-pdf-editor-for-windows/edit-text-objects/
4. https://www.gonitro.com/user-guide/pro/article/add-or-edit-text-in-a-pdf
5. https://help.pdf-xchange.com/pdfxe10/adding-and-editing-document-text_ed.html
6. https://pdfgear.com/
7. https://www.sejda.com/pdf-editor
8. https://github.com/Stirling-Tools/Stirling-PDF
9. https://tools.pdf24.org/en/creator
10. https://www.ilovepdf.com/register ve https://smallpdf.com/kr/pdf-tools
11. https://updf.com/edit-pdf/pdf-alignment-editor/
12. https://www.softwaretestinghelp.com/updf-review-top-pdf-editor/
13. https://www.adobe.com/acrobat/resources/how-to-edit-pdf-on-mac
14. https://community.adobe.com/t5/acrobat-discussions/unable-to-resize-text-boxes/m-p/10241965 ve https://community.adobe.com/t5/acrobat-discussions/how-to-stop-acrobat-from-breaking-up-text-into-two-or-more-bounding-boxes/td-p/11045629
15. https://www.wps.com/office-quick-solution/pdf-troubleshooting/how-to-fix-text-reflow-when-editing-a-single-line-in-adobe-acrobat-pdf/
16. https://help.pdf-xchange.com/pdfxe9c/content-editing-tools_ed.html
