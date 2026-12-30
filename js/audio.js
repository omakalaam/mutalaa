// Mutala'a (Ver.Kalam) — Male Qari Ayah-by-Ayah Audio Engine + Offline Cache Helper (v2.0.0)
(function () {
  const AUDIO_CACHE_NAME = "mutalaa-audio-v1";

  const QARIS = {
    husary: {
      id: "husary",
      shortEn: "Al-Husary",
      nameEn: "Sheikh Al-Husary (Learning)",
      nameUr: "شیخ محمود خلیل الحصری",
      baseUrl: "https://everyayah.com/data/Husary_128kbps/"
    },
    alafasy: {
      id: "alafasy",
      shortEn: "Alafasy",
      nameEn: "Sheikh Mishary Alafasy",
      nameUr: "شیخ مشاری راشد العفاسی",
      baseUrl: "https://everyayah.com/data/Alafasy_128kbps/"
    },
    abdulbasit: {
      id: "abdulbasit",
      shortEn: "Abdul Basit",
      nameEn: "Sheikh Abdul Basit (Murattal)",
      nameUr: "شیخ عبدالباسط عبدالصمد",
      baseUrl: "https://everyayah.com/data/Abdul_Basit_Murattal_192kbps/"
    },
    minshawi: {
      id: "minshawi",
      shortEn: "Al-Minshawi",
      nameEn: "Sheikh Al-Minshawi (Murattal)",
      nameUr: "شیخ محمد صدیق المنشاوی",
      baseUrl: "https://everyayah.com/data/Minshawy_Murattal_128kbps/"
    }
  };

  class QuranAudioPlayer {
    constructor() {
      this.audio = new Audio();
      this.audio.preload = "auto";
      this.qariId = "husary";
      this.speed = 1.0;
      this.repeatAyah = false;
      this.autoContinue = true;
      this.currentSurah = 1;
      this.currentAyah = 1;
      this.maxAyahs = 7;
      this.isPlaying = false;
      this.isCaching = false;
      this.listeners = {};

      this.audio.addEventListener("play", () => {
        this.isPlaying = true;
        this.emit("state", this.getState());
      });

      this.audio.addEventListener("pause", () => {
        this.isPlaying = false;
        this.emit("state", this.getState());
      });

      this.audio.addEventListener("ended", () => {
        if (this.repeatAyah) {
          this.audio.currentTime = 0;
          this.audio.play().catch(() => {});
          return;
        }
        if (this.autoContinue && this.currentAyah < this.maxAyahs) {
          this.playAyah(this.currentSurah, this.currentAyah + 1, this.maxAyahs);
          return;
        }
        this.isPlaying = false;
        this.emit("state", this.getState());
      });

      this.audio.addEventListener("error", () => {
        this.isPlaying = false;
        this.emit("error", "تلاوت کے لیے انٹرنیٹ یا محفوظ آڈیو درکار ہے");
        this.emit("state", this.getState());
      });
    }

    on(event, fn) {
      if (!this.listeners[event]) this.listeners[event] = [];
      this.listeners[event].push(fn);
    }

    emit(event, payload) {
      (this.listeners[event] || []).forEach(fn => fn(payload));
    }

    getQaris() { return Object.values(QARIS); }
    getQari() { return QARIS[this.qariId] || QARIS.husary; }

    setQari(qariId) {
      if (!QARIS[qariId]) return;
      const wasPlaying = this.isPlaying;
      this.qariId = qariId;
      this.emit("state", this.getState());
      if (wasPlaying) {
        this.playAyah(this.currentSurah, this.currentAyah, this.maxAyahs);
      }
    }

    setSpeed(rate) {
      this.speed = Number(rate) || 1.0;
      this.audio.playbackRate = this.speed;
      this.emit("state", this.getState());
    }

    setAutoContinue(val) {
      this.autoContinue = !!val;
      this.emit("state", this.getState());
    }

    toggleRepeat() {
      this.repeatAyah = !this.repeatAyah;
      this.emit("state", this.getState());
      return this.repeatAyah;
    }

    buildUrl(surahNumber, ayahNumber) {
      const qari = this.getQari();
      const s = String(surahNumber).padStart(3, "0");
      const a = String(ayahNumber).padStart(3, "0");
      return `${qari.baseUrl}${s}${a}.mp3`;
    }

    playAyah(surahNumber, ayahNumber, maxAyahs) {
      this.currentSurah = Number(surahNumber);
      this.currentAyah = Number(ayahNumber);
      if (maxAyahs) this.maxAyahs = Number(maxAyahs);

      const url = this.buildUrl(this.currentSurah, this.currentAyah);
      if (this.audio.src !== url) {
        this.audio.src = url;
      }
      this.audio.playbackRate = this.speed;
      this.audio.play().catch(() => {
        this.emit("error", "آڈیو شروع کرنے کے لیے دوبارہ ٹیپ کریں");
      });
      // Silently cache played ayah in background when running over HTTPS/localhost
      this.cacheSingleUrlSilently(url);
      this.emit("state", this.getState());
    }

    togglePlayCurrent(surahNumber, ayahNumber, maxAyahs) {
      if (this.isPlaying && this.currentSurah === surahNumber && this.currentAyah === ayahNumber) {
        this.audio.pause();
      } else {
        this.playAyah(surahNumber, ayahNumber, maxAyahs);
      }
    }

    pause() { this.audio.pause(); }

    nextAyah() {
      if (this.currentAyah < this.maxAyahs) {
        this.playAyah(this.currentSurah, this.currentAyah + 1, this.maxAyahs);
      }
    }

    prevAyah() {
      if (this.currentAyah > 1) {
        this.playAyah(this.currentSurah, this.currentAyah - 1, this.maxAyahs);
      }
    }

    // ==========================================
    // Phase 5: Offline Audio Cache Helper (HTTPS PWA)
    // ==========================================
    isCacheSupported() {
      return (
        typeof window !== "undefined" &&
        "caches" in window &&
        (location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1")
      );
    }

    async cacheSingleUrlSilently(url) {
      if (!this.isCacheSupported()) return;
      try {
        const cache = await caches.open(AUDIO_CACHE_NAME);
        const existing = await cache.match(url);
        if (!existing) {
          const resp = await fetch(url, { mode: "no-cors" });
          await cache.put(url, resp);
        }
      } catch {}
    }

    async cacheSurahAudio(surahNumber, totalAyahs, onProgress) {
      if (!this.isCacheSupported()) {
        throw new Error("Offline audio cache requires HTTPS (GitHub Pages / PWA).");
      }
      if (this.isCaching) return { cached: 0, total: totalAyahs };
      this.isCaching = true;

      try {
        const cache = await caches.open(AUDIO_CACHE_NAME);
        const urls = [];
        for (let a = 1; a <= totalAyahs; a++) {
          urls.push(this.buildUrl(surahNumber, a));
        }

        let done = 0;
        const batchSize = 4;
        for (let i = 0; i < urls.length; i += batchSize) {
          const slice = urls.slice(i, i + batchSize);
          await Promise.all(
            slice.map(async url => {
              try {
                const hit = await cache.match(url);
                if (!hit) {
                  const resp = await fetch(url, { mode: "no-cors" });
                  await cache.put(url, resp);
                }
              } catch {}
              done++;
              if (onProgress) onProgress(done, urls.length);
            })
          );
        }
        return { cached: done, total: urls.length };
      } finally {
        this.isCaching = false;
      }
    }

    async getCacheStats(surahNumber, totalAyahs) {
      if (!this.isCacheSupported()) {
        return { supported: false, totalCached: 0, currentSurahCached: 0, currentSurahTotal: totalAyahs || 0 };
      }
      try {
        const cache = await caches.open(AUDIO_CACHE_NAME);
        const keys = await cache.keys();
        let currentCount = 0;
        if (surahNumber && totalAyahs) {
          const qari = this.getQari();
          const prefix = `${qari.baseUrl}${String(surahNumber).padStart(3, "0")}`;
          currentCount = keys.filter(req => req.url.startsWith(prefix)).length;
        }
        return {
          supported: true,
          totalCached: keys.length,
          currentSurahCached: currentCount,
          currentSurahTotal: totalAyahs || 0
        };
      } catch {
        return { supported: false, totalCached: 0, currentSurahCached: 0, currentSurahTotal: totalAyahs || 0 };
      }
    }

    async clearAudioCache() {
      if (!this.isCacheSupported()) return false;
      try {
        return await caches.delete(AUDIO_CACHE_NAME);
      } catch {
        return false;
      }
    }

    getState() {
      return {
        isPlaying: this.isPlaying,
        surah: this.currentSurah,
        ayah: this.currentAyah,
        maxAyahs: this.maxAyahs,
        qari: this.getQari(),
        speed: this.speed,
        repeatAyah: this.repeatAyah,
        autoContinue: this.autoContinue
      };
    }
  }

  window.MUTALAA_AUDIO = new QuranAudioPlayer();
})();
