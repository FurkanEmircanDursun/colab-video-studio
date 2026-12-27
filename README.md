# Colab Video Studio

**Canlı Web Stüdyosu:** https://colab-video-studio-fd.web.app  
**Tek Tıkla Colab'da Aç:** https://colab.research.google.com/github/FurkanEmircanDursun/colab-video-studio/blob/main/colab/Colab_Video_Studio.ipynb

**Google Colab Pro/Pro+ (A100 / H100 80GB)** üzerinde çalışan **Wan 2.2 (I2V & S2V / InfiniteTalk)** + **Faster-Whisper** + **FFmpeg** motorunu, 7/24 açık modern bir **Next.js Web Stüdyosu** (Firebase Hosting) üzerinden yöneten hibrit AI video üretim platformu.

---

## Mimari

```text
[Next.js Web Stüdyosu] ──(HTTPS + Bearer Token / WebSocket)──▶ [Cloudflare Quick Tunnel]
  (Vercel / CF Pages)                                                     │
   • Storyboard editörü                                                   ▼
   • Sinematik I2V & Lip-Sync                                [Google Colab (A100 / H100)]
   • Ses, müzik & auto-ducking                                 • FastAPI Orchestrator
   • Whisper altyazı ayarları                                  • ComfyUI Headless (Wan 2.2)
   • Canlı takip & Galeri                                      • Faster-Whisper (large-v3-turbo)
                                                               • FFmpeg Montaj & Miksaj
                                                                          │
                                                    ┌─────────────────────┴─────────────────────┐
                                                    ▼                                           ▼
                                            [Colab NVMe Disk]                            [Google Drive]
                                      (hf_transfer ile hızlı model                (Üretilen videolar, sahne
                                       indirme — kota harcamaz)                   yedekleri ve proje JSON)
```

---

## Dizin Yapısı

- `web/` — Next.js (App Router, TypeScript, Tailwind CSS) karanlık tema stüdyo arayüzü
- `worker/` — FastAPI backend, ComfyUI API istemcisi, workflow şablonları (`wan_i2v.json`, `wan_s2v_infinitetalk.json`), Faster-Whisper `.ass` altyazı üreticisi ve FFmpeg montaj/auto-ducking motoru
- `colab/Colab_Video_Studio.ipynb` — Tek tıkla A100/H100 GPU ortamını ve Cloudflare Quick Tunnel'ı başlatan Colab notebook

---

## 1) Google Colab GPU Worker Kurulumu

1. Bu repoyu GitHub'a yükleyin **veya** yerel `worker/` klasörünü Google Drive'ınızdaki `MyDrive/ColabVideoStudio/worker` dizinine kopyalayın.
2. `colab/Colab_Video_Studio.ipynb` dosyasını Google Colab'a yükleyin.
3. Üst menüden **Çalışma zamanı → Çalışma zamanı türünü değiştir → A100 GPU (veya H100)** seçin.
4. Hücreleri sırayla çalıştırın (`Ctrl+F9`):
   - **1. hücre:** GPU kontrolü ve Google Drive bağlantısı.
   - **2. hücre:** ComfyUI, gerekli custom node'lar (`VideoHelperSuite`, `WanVideoWrapper`, `KJNodes`), SageAttention, FFmpeg ve `cloudflared` kurulumu.
   - **3. hücre:** Seçtiğiniz Wan 2.2 I2V 14B, Wan 2.2 S2V / InfiniteTalk ve hızlandırıcı LoRA ağırlıklarının `hf_transfer` ile Colab NVMe diskine hızlı indirilmesi.
   - **4. hücre:** `REPO_URL` alanına GitHub repo linkinizi girin (veya Drive'dan otomatik yüklenmesini bırakın). Çalıştığında ekrana şu iki bilgi yazdırılır:
     - **Worker URL:** `https://xxxx.trycloudflare.com`
     - **API Token:** otomatik üretilen güvenlik anahtarı

---

## 2) Next.js Web Stüdyosunu Yayınlama (Vercel / Cloudflare Pages)

- **Vercel:** Repoyu bağlayın, **Root Directory** olarak `web` seçin ve yayınlayın (sıfır ortam değişkeni gerekir).
- **Yerel Kullanım:**
  ```powershell
  cd web
  npm install
  npm run dev
  ```
  Tarayıcıda `http://localhost:3000` adresini açın, sağ üstteki **Bağlantı Ayarları** paneline Colab'ın verdiği **Worker URL** ve **API Token** değerlerini yapıştırın.

---

## 3) GPU Olmadan Yerel Test (Mock Mode)

Sistemi kendi bilgisayarınızda GPU olmadan uçtan uca test etmek için:

```powershell
# 1. Terminal — Worker (Mock Mode)
cd worker
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
$env:MOCK_MODE="1"
$env:API_TOKEN="dev-token"
cd ..
python -m uvicorn worker.main:app --host 127.0.0.1 --port 8000

# 2. Terminal — Web Stüdyosu
cd web
npm install
npm run dev
```

Ardından arayüzde **Bağlantı Ayarları** kısmına:
- **Worker URL:** `http://localhost:8000`
- **API Token:** `dev-token`

girerek tüm görsel yükleme, sahne sıralama, canlı ilerleme ve galeri akışını test edebilirsiniz.
