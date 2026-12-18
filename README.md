# 📦 Kargo Simülatör

Tarayıcıda çalışan, rütbe sistemli 3D kargo dağıtım oyunu (Three.js, kurulum gerektirmez).

**Oyna:** https://alperen36erda.github.io/kargosimulator/

## Oynanış
1. Depodaki tezgahtan **vardiya al**.
2. Paketleri tek tek tezgahtan al, minibüsün **bagajına** yürüyüp yükle.
3. Minibüse bin, şehirde işaretli **rastgele evlere** sür.
4. Bagajdan doğru paketi al, kapıya götür, **teslim et**.

Her vardiyada farklı evler (son teslim edilen evler tekrar seçilmez), farklı hava (güneşli / bulutlu / yağmurlu / sisli), farklı yol çalışmaları, gece-gündüz döngüsü, trafik ve rastgele olaylar (müşteri adres değiştirir) vardır.

### Paket türleri
📦 Standart · 🍷 Kırılgan (çarpışmada hasar alır) · 🏋️ Ağır (yavaş yürürsün) · ⚡ Ekspres (süreli) · 🧊 Soğuk zincir (zamanla bozulur) · 💎 Değerli

### Rütbeler
🥉 Çaylak Kurye → 🥈 Kurye → 🥇 Kıdemli Kurye → 🎖️ Usta Kurye → 🏅 Bölge Sorumlusu → ⭐ Lojistik Şefi → 👑 Kargo Efsanesi

Rütbe atladıkça minibüs kapasitesi, teslimat bölgesi, paket türleri ve kazanç artar. Depodaki **Garaj Terminali**'nden motor, süspansiyon ve bagaj rafı geliştirmesi alınır. İlerleme tarayıcıya (localStorage) kaydedilir.

## Kontroller
| | |
|---|---|
| W A S D / ok tuşları | Yürü / sür |
| Shift | Koş |
| Space | El freni |
| E | Etkileşim (al, yükle, teslim et, bin/in) |
| H | Korna |
| Fare sürükle / tekerlek | Kamera |
| P / Esc | Duraklat |
| M | Ses aç/kapat |

Dokunmatik cihazlarda ekran joystick'i ve butonlar çıkar.

## Yerelde çalıştırma
ES modülleri kullandığı için dosyayı doğrudan açmak yerine bir sunucu ile aç:
```bash
python3 -m http.server 8000
```
Ardından `http://localhost:8000`.

`lib/three.module.min.js` — Three.js r170 (MIT, bkz. `lib/THREE_LICENSE`).
