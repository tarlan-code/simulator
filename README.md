# Rabitə Şəbəkə Simulyatoru — Web Versiya

Magistr dissertasiya işi üçün hazırlanmış interaktiv şəbəkə simulyatorunun web versiyası. Bütün simulyasiya birbaşa brauzerdə JavaScript ilə işləyir — **server lazım deyil**.

**Mövzu:** Rabitə sistemlərində istismar olunan dalğaötürücülərin şəbəkə modelinin hazırlanması
**Universitet:** Azərbaycan Texniki Universiteti — Bakı 2026

## Tətbiq olunan 11 modul

- Dijkstra, Bellman-Ford, Q-Learning (RL) marşrutlaşdırma alqoritmləri
- WFQ (Çəkili Ədalətli Növbə)
- CIR/PIR Token Bucket trafik formalaşdırması
- SDN Kontroller
- Failure Recovery (avtomatik yenidən-marşrutlaşdırma)
- Multicast trafiki
- QKD (BB84 kvant açar paylaşımı)
- Real dalğaötürücü fiziki parametrləri (R, L, C, G, Z₀, α)
- İnteraktiv vizuallaşdırma (Chart.js + Canvas)

## Fayl strukturu

```
web-simulyator/
├── index.html              # Əsas səhifə
├── style.css               # Stillər
├── simulator.js            # Simulyasiya mühərriki
├── app.js                  # UI məntiqi
├── README.md               # Bu fayl
└── .github/
    └── workflows/
        └── deploy.yml      # GitHub Actions deploy
```

## Yerli (local) işə salma

Sadəcə `index.html` faylını brauzerdə açın. Heç bir quraşdırma lazım deyil.

Və ya sadə HTTP server ilə:

```bash
# Python ilə
python3 -m http.server 8000
# sonra brauzerdə aç: http://localhost:8000

# Və ya Node.js ilə
npx serve
```

## GitHub Pages-ə Deploy (addım-addım)

### 1. GitHub-da yeni repository yaradın

GitHub-a daxil olun → **New repository** → ad verin (məsələn `sebeke-simulyator`) → **Create**.

### 2. Faylları repository-yə yükləyin

Terminalda bu qovluqda:

```bash
git init
git add .
git commit -m "İlk versiya: web simulyator"
git branch -M main
git remote add origin https://github.com/İSTİFADƏÇİ-ADI/sebeke-simulyator.git
git push -u origin main
```

> `İSTİFADƏÇİ-ADI` və `sebeke-simulyator` hissələrini öz məlumatlarınızla əvəz edin.

### 3. GitHub Pages-i aktivləşdirin

1. Repository səhifəsində **Settings** (Tənzimləmələr) bölməsinə keçin
2. Sol menyuda **Pages** seçin
3. **Build and deployment** → **Source** → **GitHub Actions** seçin

### 4. Deploy avtomatik başlayır

`main` branch-ə hər push olunduqda GitHub Actions avtomatik deploy edir.

- **Actions** tabında prosesi izləyə bilərsiniz
- Deploy bitdikdən sonra saytınız bu ünvanda olacaq:
  ```
  https://İSTİFADƏÇİ-ADI.github.io/sebeke-simulyator/
  ```

### 5. Yeniləmələr

Sonradan dəyişiklik etmək üçün:

```bash
git add .
git commit -m "Yeniləmə təsviri"
git push
```

Hər push avtomatik yeni deploy işə salır.

## İstifadə

1. Sol paneldə parametrləri seçin (paket sayı, alqoritmlər, tezlik və s.)
2. Və ya hazır ssenari düyməsinə basın (5G, 6G, Video, VoIP, Stress)
3. **BAŞLAT** düyməsinə basın
4. Nəticələri tablar üzərində görün: Xülasə, Şəbəkə, Qrafiklər, Detallı Çıxış

## Texniki məlumat

- **Heç bir backend yoxdur** — tam statik sayt, bütün hesablama brauzerdə
- **Chart.js** (CDN) — qrafiklər üçün
- **Canvas API** — şəbəkə topologiyası vizuallaşdırması
- **Reproducibility** — seed əsaslı təsadüfi ədəd generatoru
- Bütün müasir brauzerlərdə işləyir (Chrome, Firefox, Safari, Edge)

## Komanda

Magistrantlar: Heydərov Tərlan, Nuriyeva Əfsanə, Musayev Rəsul, Əhmədova Xanım
Elmi rəhbər: t.e.d., prof. İsmibəyli Elşad Qulam oğlu
