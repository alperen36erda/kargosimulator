# Nişantepe Kargo Simülatörü

Tarayıcıda çalışan, tek dosyalık 3B kargo dağıtım oyunu. Harita Çekmeköy Nişantepe Mahallesi'nin gerçek yol ağı, bina tabanları ve arazi yüksekliğidir.

**Açmak için:** `index.html` dosyasını indirip çift tıkla. Kurulum ve internet gerekmez. WebGL2 (güncel Chrome, Edge, Firefox, Safari) gerekir.

GitHub Pages: Settings → Pages → Deploy from a branch → bu dal, `/ (root)`.

## Oynanış

1. Şubedeki panodan vardiya al, banttaki kargoların barkodunu okut.
2. Kargoyu araca taşı, bagajı aç, yerleştir.
3. GPS'i takip et, adrese yakın park et, bagajdan doğru koliyi al.
4. Zili çal. Teslim kodu, kapıda ödeme ve para üstü, evde olmayan müşteri, komşuya bırakma, yanlış adres gibi durumlar çıkar.
5. Hepsi bitince şubeye dön, vardiyayı kapat.

7 rütbe var: Çaylak Kurye → Kargo Efsanesi. Rütbe; kapasiteyi, bölgeyi ve araç şeridini değiştirir.

| Tuş | İş |
|---|---|
| W A S D | Yürü / sür |
| Shift | Koş |
| E | Etkileşim |
| F | Araca bin / in |
| Boşluk | El freni |
| G | Bagajı kapat |
| I, L, Q/X, H, R | Kontak, far, sinyal, korna, radyo |
| V | Kamera (araç içi dahil) |
| Tab, M | El terminali, harita |

Gamepad ve dokunmatik ekran da desteklenir. Kayıt tarayıcıda (`localStorage`) tutulur.

## Geliştirme

```bash
npm install
npm run build
```

`src/` oyun kodu, `data/` üretilmiş harita, model ve ses verisi, `tools/` bu verileri üreten betiklerdir:

- `fetch_overture.py`, `build_map.py`, `build_map2.py`: harita
- `build_models.py`: araç, insan, kedi ve köpek modelleri (işaretli uzaklık alanlarından)
- `build_audio.py`: 73 sesin sentezi. Hazır ses kaydı kullanılmadı.

## Kaynaklar

- Harita verisi © OpenStreetMap katkıcıları, Overture Maps Foundation ([ODbL](https://opendatacommons.org/licenses/odbl/)).
- Yükseklik: AWS Terrain Tiles.
- [three.js](https://threejs.org) (MIT).

Kişiler, dükkânlar, kapı numaraları ve "Niş Kargo" kurgudur. Bina katları, ağaçlar ve park etmiş araçlar kısmen tahminle yerleştirildi.
