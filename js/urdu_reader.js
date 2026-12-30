// Mutala'a (Ver.Kalam) — On-Device Neural Urdu TTS Reader (v1.3)
// Zero external MP3 files. Uses the device's built-in OS Neural TTS engine
// (iPadOS 26/27 Apple Urdu Voices, Windows Edge Online/Neural Urdu Voices).
// Strips Quranic harakat & tatweels before speaking so Urdu TTS reads smoothly.
(function () {
  function cleanUrduForSpeech(text) {
    if (!text) return "";
    return text
      // Remove Quranic Arabic diacritics (harakat, tanwin, shadda, sukun, small alif) & tatweel
      // Urdu TTS engines choke or stutter when fed heavily vowelized Arabic strings
      .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, "")
      // Normalize Arabic Alif Wasla / Alif Maqsura forms for smoother Urdu pronunciation
      .replace(/\u0671/g, "\u0627")
      // Remove quotes and guillemets
      .replace(/[«»"\u201C\u201D]/g, " ")
      // Remove parenthetical English glosses like (Subject), (Passive), (Form IV)
      .replace(/\([A-Za-z0-9\s\-_/'.,:+–—]+\)/g, " ")
      // Replace slash between Urdu options ("نام کے ساتھ / نام سے") with "یا"
      .replace(/\s*\/\s*/g, " یا ")
      .replace(/←/g, "، یعنی ")
      .replace(/\|/g, "، اور ")
      .replace(/—/g, "، ")
      .replace(/:/g, "، ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function splitIntoSentences(text) {
    const cleaned = cleanUrduForSpeech(text);
    if (!cleaned) return [];
    const rawParts = cleaned.split(/(?<=[۔؟!.])\s+/);
    const chunks = [];
    for (const part of rawParts) {
      const p = part.trim();
      if (!p) continue;
      if (p.length <= 160) {
        chunks.push(p);
      } else {
        const sub = p.split(/(?<=،)\s+/);
        let buf = "";
        for (const s of sub) {
          if ((buf + " " + s).trim().length > 160 && buf) {
            chunks.push(buf.trim());
            buf = s;
          } else {
            buf = (buf + " " + s).trim();
          }
        }
        if (buf) chunks.push(buf);
      }
    }
    return chunks.length ? chunks : [cleaned];
  }

  class DeviceUrduReader {
    constructor() {
      this.rate = 0.95;
      this.preferredVoiceURI = ""; // User-selected voice URI (optional)
      this.isSpeaking = false;
      this.activeKey = null;
      this.lastMessage = "";
      this.listeners = {};
      this.cachedVoices = [];
      this._speechSessionId = 0;

      if ("speechSynthesis" in window) {
        this._refreshVoices();
        window.speechSynthesis.onvoiceschanged = () => {
          this._refreshVoices();
          this.emit("voices", this.getVoiceDiagnostics());
        };
      }
    }

    _refreshVoices() {
      try {
        const v = window.speechSynthesis.getVoices();
        if (v && v.length) this.cachedVoices = v;
      } catch {}
    }

    on(event, fn) {
      if (!this.listeners[event]) this.listeners[event] = [];
      this.listeners[event].push(fn);
    }

    emit(event, payload) {
      (this.listeners[event] || []).forEach(fn => fn(payload));
    }

    setRate(rate) {
      const r = Number(rate) || 0.95;
      this.rate = Math.min(1.25, Math.max(0.75, r));
      this.emit("state", this.getState());
    }

    setVoiceURI(uri) {
      this.preferredVoiceURI = uri || "";
      this.emit("voices", this.getVoiceDiagnostics());
    }

    keyFromWordId(wordId) { return String(wordId || "").replace(/:/g, "_"); }
    keyFromRuleId(ruleId) { return "rule_" + String(ruleId || ""); }

    getUrduVoices() {
      if (!("speechSynthesis" in window)) return [];
      this._refreshVoices();
      const voices = this.cachedVoices || [];
      return voices.filter(v => {
        const lang = (v.lang || "").toLowerCase();
        const name = (v.name || "").toLowerCase();
        return lang.startsWith("ur") || name.includes("urdu");
      });
    }

    _pickBestVoice() {
      const urduVoices = this.getUrduVoices();
      if (!urduVoices.length) return null;

      // 1. Respect explicit user selection from Settings if still available
      if (this.preferredVoiceURI) {
        const chosen = urduVoices.find(v => v.voiceURI === this.preferredVoiceURI);
        if (chosen) return chosen;
      }

      // 2. Score voices: prefer Enhanced/Premium/Natural/Neural + male voices
      const maleHints = ["salman", "asad", "male", "tariq", "ahmed", "ali", "farhan"];
      const femaleHints = ["gul", "uzma", "female", "aisha", "fatima"];
      const qualityHints = ["premium", "enhanced", "natural", "neural", "siri"];

      const scored = urduVoices.map(v => {
        const n = (v.name || "").toLowerCase();
        let score = 0;
        if (qualityHints.some(h => n.includes(h))) score += 20;
        if (maleHints.some(h => n.includes(h))) score += 15;
        if (femaleHints.some(h => n.includes(h))) score -= 5;
        if ((v.lang || "").toLowerCase() === "ur-in") score += 2;
        return { v, score };
      });
      scored.sort((a, b) => b.score - a.score);
      return scored[0].v;
    }

    getVoiceDiagnostics() {
      const urduVoices = this.getUrduVoices();
      const picked = this._pickBestVoice();
      return {
        supported: "speechSynthesis" in window,
        voices: urduVoices.map(v => ({
          uri: v.voiceURI,
          name: v.name,
          lang: v.lang,
          local: !!v.localService
        })),
        pickedURI: picked ? picked.voiceURI : "",
        pickedLabel: picked ? `${picked.name} (${picked.lang})` : null
      };
    }

    _clearState() {
      this.isSpeaking = false;
      this.activeKey = null;
      this.emit("state", this.getState());
    }

    stop() {
      this._speechSessionId++;
      if ("speechSynthesis" in window) {
        try {
          if (window.speechSynthesis.speaking || window.speechSynthesis.pending) {
            window.speechSynthesis.cancel();
          }
        } catch {}
      }
      if (this.isSpeaking || this.activeKey) {
        this._clearState();
      }
    }

    toggleSpeak(key, rawUrduText) {
      if (this.isSpeaking && this.activeKey === key) {
        this.stop();
        return;
      }

      // Pause Sheikh Al-Husary so voices never overlap
      if (window.MUTALAA_AUDIO && typeof window.MUTALAA_AUDIO.pause === "function") {
        window.MUTALAA_AUDIO.pause();
      }

      const wasSynthActive = ("speechSynthesis" in window) &&
        (window.speechSynthesis.speaking || window.speechSynthesis.pending);

      this.stop();
      this.lastMessage = "";

      if (wasSynthActive) {
        setTimeout(() => this._speak(key, rawUrduText), 60);
      } else {
        this._speak(key, rawUrduText);
      }
    }

    _speak(key, rawUrduText) {
      if (!("speechSynthesis" in window)) {
        this.lastMessage = "اس براؤزر میں آن ڈیوائس آواز (TTS) دستیاب نہیں ہے۔";
        this._clearState();
        return;
      }

      const chunks = splitIntoSentences(rawUrduText);
      if (!chunks.length) {
        this._clearState();
        return;
      }

      const voice = this._pickBestVoice();
      const allVoices = this.cachedVoices || [];

      if (!voice && allVoices.length > 0) {
        this.lastMessage = "اس ڈیوائس پر اردو آواز ڈاؤن لوڈ نہیں ہے۔ iPad میں Settings > Accessibility > Read & Speak > Voices > Urdu کھول کر اردو آواز ڈاؤن لوڈ کریں (یا Windows پر Microsoft Edge استعمال کریں)۔";
        this._clearState();
        return;
      }

      const sessionId = ++this._speechSessionId;
      this.activeKey = key;
      this.isSpeaking = true;
      this.emit("state", this.getState());

      const speakNext = (idx) => {
        if (sessionId !== this._speechSessionId) return;
        if (idx >= chunks.length) {
          this._clearState();
          return;
        }

        const utter = new SpeechSynthesisUtterance(chunks[idx]);
        if (voice) {
          utter.voice = voice;
          utter.lang = voice.lang || "ur-IN";
        } else {
          utter.lang = "ur-IN";
        }
        utter.rate = this.rate;
        utter.pitch = 0.98;

        let started = false;
        const startGuard = setTimeout(() => {
          if (!started && sessionId === this._speechSessionId && !window.speechSynthesis.speaking) {
            this.lastMessage = "اس ڈیوائس پر اردو آواز دستیاب نہیں۔ iPad Settings > Accessibility > Read & Speak > Voices میں Urdu ڈاؤن لوڈ کریں۔";
            this.stop();
          }
        }, 1800);

        utter.onstart = () => {
          started = true;
          clearTimeout(startGuard);
        };
        utter.onend = () => {
          clearTimeout(startGuard);
          if (sessionId === this._speechSessionId) {
            speakNext(idx + 1);
          }
        };
        utter.onerror = (ev) => {
          clearTimeout(startGuard);
          if (sessionId === this._speechSessionId) {
            if (ev && ev.error !== "interrupted" && ev.error !== "canceled") {
              this.lastMessage = "اردو آواز چلانے میں رکاوٹ پیش آئی۔";
            }
            this._clearState();
          }
        };

        try {
          if (window.speechSynthesis.paused) window.speechSynthesis.resume();
          window.speechSynthesis.speak(utter);
        } catch {
          clearTimeout(startGuard);
          this.lastMessage = "آواز شروع نہیں ہو سکی۔";
          this._clearState();
        }
      };

      speakNext(0);
    }

    getState() {
      return {
        isSpeaking: this.isSpeaking,
        activeKey: this.activeKey,
        rate: this.rate,
        lastMessage: this.lastMessage
      };
    }
  }

  window.MUTALAA_URDU_READER = new DeviceUrduReader();
})();
