// Mutala'a (Ver.Kalam) — Phase 5 v2.2.0 Clean Unified Tablet Engine (IndoPak + Root Concordance Directory)
// Adds: Personal Bookmarks, Hard Words Review List, 54-Rule Glossary Tab, Offline Audio Cache Helper
(function () {
  const STORAGE_KEY = "mutalaa_verkalam_prefs_v1_2";
  const BOOKMARKS_KEY = "mutalaa_verkalam_bookmarks_v2";
  const HARDWORDS_KEY = "mutalaa_verkalam_hardwords_v2";
  const CACHE_PREFIX = "mutalaa_api_surah_";

  const DEFAULT_PREFS = {
    lastSurah: 1,
    arabicSize: 36,
    urduSize: 25,
    posColors: true,
    showEnglish: true,
    autoContinue: true,
    mushafView: "verse",
    splitRatio: "study",
    forceStacked: false,
    qariId: "husary",
    speed: 1.0,
    urduRate: 0.95,
    urduVoiceURI: ""
  };

  let prefs = loadJsonStorage(STORAGE_KEY, DEFAULT_PREFS, true);
  let bookmarks = loadJsonStorage(BOOKMARKS_KEY, [], false);
  let hardWords = loadJsonStorage(HARDWORDS_KEY, [], false);

  let currentSurahMeta = null;
  let currentSurahData = null;
  let flatWords = [];
  let selectedFlatIdx = 0;
  let navFilter = "all";
  let activeStudyTab = "bookmarks";
  let glossaryQuery = "";
  let toastTimer = null;
  let rootIndexPromise = null;
  let activeRootKey = "";
  let activeRootDisplay = "";
  let rootPosFilter = "all";
  let rootSearchQuery = "";
  let expandedRootForms = new Set();

  const el = {};

  function loadJsonStorage(key, fallback, mergeObj) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return mergeObj ? { ...fallback } : fallback;
      const parsed = JSON.parse(raw);
      return mergeObj ? { ...fallback, ...parsed } : (Array.isArray(parsed) ? parsed : fallback);
    } catch {
      return mergeObj ? { ...fallback } : fallback;
    }
  }

  function savePrefs() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs)); } catch {}
  }

  function saveBookmarks() {
    try { localStorage.setItem(BOOKMARKS_KEY, JSON.stringify(bookmarks)); } catch {}
    syncStudyCounts();
  }

  function saveHardWords() {
    try { localStorage.setItem(HARDWORDS_KEY, JSON.stringify(hardWords)); } catch {}
    syncStudyCounts();
  }

  function showToast(msg) {
    if (!el.toastBanner) return;
    el.toastBanner.textContent = msg;
    el.toastBanner.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.toastBanner.classList.remove("show"), 2300);
  }

  function toArabicDigits(num) {
    const map = ["٠", "١", "٢", "٣", "٤", "٥", "٦", "٧", "٨", "٩"];
    return String(num).replace(/\d/g, d => map[Number(d)]);
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function applyVisualPrefs() {
    document.documentElement.style.setProperty("--arabic-size", prefs.arabicSize + "px");
    document.documentElement.style.setProperty("--urdu-size", prefs.urduSize + "px");
    document.body.classList.toggle("pos-colors", !!prefs.posColors);
    document.body.classList.toggle("hide-english", !prefs.showEnglish);
    document.body.classList.toggle("force-stacked", !!prefs.forceStacked);

    el.workspace.classList.remove("ratio-study", "ratio-balanced", "ratio-mushaf");
    el.workspace.classList.add("ratio-" + prefs.splitRatio);

    el.arabicSlider.value = prefs.arabicSize;
    el.urduSlider.value = prefs.urduSize;
    el.arabicVal.textContent = prefs.arabicSize + "px";
    el.urduVal.textContent = prefs.urduSize + "px";
    el.togglePosColors.checked = !!prefs.posColors;
    el.toggleEnglish.checked = !!prefs.showEnglish;
    el.toggleAutoContinue.checked = !!prefs.autoContinue;
    el.toggleForceStacked.checked = !!prefs.forceStacked;

    const ratioLabels = {
      study: "وضاحت 60%",
      balanced: "50 / 50",
      mushaf: "قرآن 60%"
    };
    el.btnRatioLabel.textContent = ratioLabels[prefs.splitRatio] || "تقسیم";

    el.urduSpeedVal.textContent = prefs.urduRate + "x";
    el.urduSpeedPills.querySelectorAll(".speed-pill").forEach(btn => {
      btn.classList.toggle("active", Number(btn.dataset.urduRate) === Number(prefs.urduRate));
    });
  }

  function cacheElements() {
    el.workspace = document.getElementById("workspace");
    el.btnSurahPicker = document.getElementById("btnSurahPicker");
    el.pickerSurahAr = document.getElementById("pickerSurahAr");
    el.pickerSurahNum = document.getElementById("pickerSurahNum");
    el.btnStudyHub = document.getElementById("btnStudyHub");
    el.hardWordsBadge = document.getElementById("hardWordsBadge");
    el.btnSplitRatio = document.getElementById("btnSplitRatio");
    el.btnRatioLabel = document.getElementById("btnRatioLabel");
    el.btnSettings = document.getElementById("btnSettings");
    el.toastBanner = document.getElementById("toastBanner");

    el.surahBannerTitle = document.getElementById("surahBannerTitle");
    el.surahMetaCompact = document.getElementById("surahMetaCompact");
    el.btnViewVerse = document.getElementById("btnViewVerse");
    el.btnViewContinuous = document.getElementById("btnViewContinuous");
    el.mushafScroll = document.getElementById("mushafScroll");

    el.btnPrevWord = document.getElementById("btnPrevWord");
    el.btnNextWord = document.getElementById("btnNextWord");
    el.btnUrduMinus = document.getElementById("btnUrduMinus");
    el.btnUrduPlus = document.getElementById("btnUrduPlus");
    el.inspectorScroll = document.getElementById("inspectorScroll");

    // Audio bar
    el.btnAudioPlay = document.getElementById("btnAudioPlay");
    el.btnAudioPrev = document.getElementById("btnAudioPrev");
    el.btnAudioNext = document.getElementById("btnAudioNext");
    el.btnAudioRepeat = document.getElementById("btnAudioRepeat");
    el.btnAudioSpeed = document.getElementById("btnAudioSpeed");
    el.audioStatusLine = document.getElementById("audioStatusLine");
    el.audioQariLine = document.getElementById("audioQariLine");
    el.qariSelect = document.getElementById("qariSelect");

    // Drawers
    el.backdrop = document.getElementById("drawerBackdrop");
    el.navDrawer = document.getElementById("navDrawer");
    el.btnCloseNav = document.getElementById("btnCloseNav");
    el.surahSearch = document.getElementById("surahSearch");
    el.surahList = document.getElementById("surahList");

    // Study Notebook Drawer (Phase 5)
    el.studyDrawer = document.getElementById("studyDrawer");
    el.btnCloseStudy = document.getElementById("btnCloseStudy");
    el.studyTabs = document.getElementById("studyTabs");
    el.studySubControls = document.getElementById("studySubControls");
    el.studyTabBody = document.getElementById("studyTabBody");
    el.tabCountBookmarks = document.getElementById("tabCountBookmarks");
    el.tabCountHardwords = document.getElementById("tabCountHardwords");
    el.tabCountGlossary = document.getElementById("tabCountGlossary");

    // Settings Drawer
    el.settingsDrawer = document.getElementById("settingsDrawer");
    el.btnCloseSettings = document.getElementById("btnCloseSettings");
    el.arabicSlider = document.getElementById("arabicSlider");
    el.urduSlider = document.getElementById("urduSlider");
    el.arabicVal = document.getElementById("arabicVal");
    el.urduVal = document.getElementById("urduVal");
    el.urduSpeedVal = document.getElementById("urduSpeedVal");
    el.urduSpeedPills = document.getElementById("urduSpeedPills");
    el.urduVoiceSelect = document.getElementById("urduVoiceSelect");
    el.urduVoiceDiag = document.getElementById("urduVoiceDiag");
    el.btnTestUrduVoice = document.getElementById("btnTestUrduVoice");

    // Offline Audio Cache Controls (Phase 5)
    el.cachedAudioCount = document.getElementById("cachedAudioCount");
    el.offlineAudioStatus = document.getElementById("offlineAudioStatus");
    el.offlineAudioProgress = document.getElementById("offlineAudioProgress");
    el.offlineAudioProgressFill = document.getElementById("offlineAudioProgressFill");
    el.offlineAudioProgressText = document.getElementById("offlineAudioProgressText");
    el.btnCacheCurrentSurah = document.getElementById("btnCacheCurrentSurah");
    el.btnClearAudioCache = document.getElementById("btnClearAudioCache");

    el.togglePosColors = document.getElementById("togglePosColors");
    el.toggleEnglish = document.getElementById("toggleEnglish");
    el.toggleAutoContinue = document.getElementById("toggleAutoContinue");
    el.toggleForceStacked = document.getElementById("toggleForceStacked");
    el.installedPacksCount = document.getElementById("installedPacksCount");

    // Root Concordance Modal (v2.2.0)
    el.rootModal = document.getElementById("rootModal");
    el.btnCloseRootModal = document.getElementById("btnCloseRootModal");
    el.rootModalLetters = document.getElementById("rootModalLetters");
    el.rootModalSummary = document.getElementById("rootModalSummary");
    el.rootModalSearch = document.getElementById("rootModalSearch");
    el.rootPosFilters = document.getElementById("rootPosFilters");
    el.rootModalBody = document.getElementById("rootModalBody");
  }

  function openDrawer(drawerEl) {
    closeAllDrawers();
    el.backdrop.classList.add("open");
    drawerEl.classList.add("open");
  }

  function closeAllDrawers() {
    el.backdrop.classList.remove("open");
    el.navDrawer.classList.remove("open");
    if (el.studyDrawer) el.studyDrawer.classList.remove("open");
    if (el.rootModal) el.rootModal.classList.remove("open");
    el.settingsDrawer.classList.remove("open");
  }

  function syncStudyCounts() {
    const ruleCount = Object.keys(window.MUTALAA_RULE_CARDS || {}).length;
    if (el.tabCountBookmarks) el.tabCountBookmarks.textContent = String(bookmarks.length);
    if (el.tabCountHardwords) el.tabCountHardwords.textContent = String(hardWords.length);
    if (el.tabCountGlossary) el.tabCountGlossary.textContent = String(ruleCount);

    const totalSaved = hardWords.length;
    if (el.hardWordsBadge) {
      el.hardWordsBadge.textContent = String(totalSaved);
      el.hardWordsBadge.style.display = totalSaved > 0 ? "inline-flex" : "none";
    }
  }

  function refreshVoiceDiagnostics() {
    const reader = window.MUTALAA_URDU_READER;
    if (!reader || !el.urduVoiceDiag) return;
    const d = reader.getVoiceDiagnostics();

    if (el.urduVoiceSelect) {
      const opts = ['<option value="">Auto (Best On-Device Urdu Voice)</option>'];
      d.voices.forEach(v => {
        const tag = v.local ? "Offline" : "Online";
        opts.push(`<option value="${v.uri.replace(/"/g, "&quot;")}">${v.name} (${v.lang} • ${tag})</option>`);
      });
      el.urduVoiceSelect.innerHTML = opts.join("");
      el.urduVoiceSelect.value = prefs.urduVoiceURI || "";
    }

    if (d.pickedLabel) {
      el.urduVoiceDiag.innerHTML =
        `<strong>Active Urdu Voice:</strong> ${d.pickedLabel}<br>` +
        `On-device TTS active (0 MB extra storage).`;
    } else {
      el.urduVoiceDiag.innerHTML =
        `<strong>No Urdu voice found on this browser yet.</strong><br>` +
        `On iPad: <em>Settings → Accessibility → Read & Speak → Voices → Urdu</em>. On Windows: open in <em>Microsoft Edge</em> for built-in neural Urdu voices.`;
    }
  }

  async function refreshOfflineAudioDiagnostics() {
    if (!el.offlineAudioStatus || !window.MUTALAA_AUDIO) return;
    const surahNum = currentSurahMeta ? currentSurahMeta.n : 1;
    const totalAyahs = currentSurahMeta ? currentSurahMeta.ayahs : 7;
    const stats = await window.MUTALAA_AUDIO.getCacheStats(surahNum, totalAyahs);

    if (!stats.supported) {
      el.cachedAudioCount.textContent = "HTTPS Only";
      el.offlineAudioStatus.innerHTML =
        `<strong>Local file mode detected.</strong><br>` +
        `Offline recitation caching activates automatically once hosted on <strong>GitHub Pages (HTTPS)</strong> and added to iPad Home Screen.`;
      el.btnCacheCurrentSurah.disabled = true;
      el.btnClearAudioCache.disabled = true;
      return;
    }

    el.btnCacheCurrentSurah.disabled = false;
    el.btnClearAudioCache.disabled = stats.totalCached === 0;
    el.cachedAudioCount.textContent = `${stats.totalCached} Ayahs`;

    const surahUr = currentSurahMeta ? currentSurahMeta.ur : "";
    const qariEn = window.MUTALAA_AUDIO.getQari().shortEn;
    el.offlineAudioStatus.innerHTML =
      `<strong>PWA Offline Cache Ready (${qariEn}).</strong><br>` +
      `Current Surah (سورۃ ${surahUr}): <strong>${stats.currentSurahCached} / ${stats.currentSurahTotal}</strong> ayahs saved offline. Any ayah you play is also auto-saved.`;
  }

  // ==========================================
  // 114-Surah Searchable Navigator
  // ==========================================
  function renderSurahList() {
    const query = (el.surahSearch.value || "").trim().toLowerCase();
    const installed = window.MUTALAA.getInstalledSurahNumbers();
    const list = window.MUTALAA_SURAH_INDEX || [];

    const filtered = list.filter(s => {
      if (navFilter === "ready" && !installed.includes(s.n)) return false;
      if (navFilter === "juz30" && s.juz !== 30) return false;
      if (!query) return true;
      return (
        String(s.n) === query ||
        String(s.n).includes(query) ||
        s.en.toLowerCase().includes(query) ||
        s.meaning.toLowerCase().includes(query) ||
        s.ar.includes(query) ||
        s.ur.includes(query)
      );
    });

    if (!filtered.length) {
      el.surahList.innerHTML = `<div class="loading-state">کوئی سورت نہیں ملی</div>`;
      return;
    }

    el.surahList.innerHTML = filtered.map(s => {
      const ready = installed.includes(s.n);
      const isCurrent = currentSurahMeta && currentSurahMeta.n === s.n;
      return `
        <button class="surah-item ${isCurrent ? "current" : ""}" data-surah="${s.n}">
          <span class="surah-num-badge">${s.n}</span>
          <div class="surah-item-info">
            <div class="surah-item-en">${s.en}</div>
            <div class="surah-item-sub">${s.meaning} • ${s.ayahs} Ayahs • Juz ${s.juz}</div>
          </div>
          <div class="surah-item-right">
            <div class="surah-item-ar">${s.ar}</div>
            <span class="mini-status ${ready ? "ready" : "online"}">${ready ? "تجزیہ مکمل" : "تلاوت و ترجمہ"}</span>
          </div>
        </button>
      `;
    }).join("");
  }

  // ==========================================
  // Phase 5: Study Notebook Drawer (Bookmarks, Hard Words, Rule Glossary)
  // ==========================================
  function renderStudyDrawer() {
    if (!el.studyTabBody) return;
    syncStudyCounts();

    el.studyTabs.querySelectorAll(".study-tab").forEach(btn => {
      btn.classList.toggle("active", btn.dataset.studyTab === activeStudyTab);
    });

    if (activeStudyTab === "bookmarks") {
      el.studySubControls.style.display = "block";
      el.studySubControls.innerHTML = `
        <button id="btnSaveCurrentBookmark" class="btn btn-primary" style="width:100%;">
          <span>🔖</span>
          <span class="urdu">موجودہ مقام محفوظ کریں (Save Current Position)</span>
        </button>
      `;

      if (!bookmarks.length) {
        el.studyTabBody.innerHTML = `
          <div class="study-empty-state">
            ابھی کوئی نشانی (Bookmark) محفوظ نہیں کی گئی۔<br>
            اوپر والے بٹن پر ٹیپ کر کے موجودہ سورت، آیت اور لفظ محفوظ کریں۔
            <span class="en-helper">Tap the button above to bookmark your current Surah, Ayah & word.</span>
          </div>`;
        return;
      }

      el.studyTabBody.innerHTML = bookmarks.map(bm => `
        <div class="saved-card">
          <div class="saved-card-main" data-jump-surah="${bm.surah}" data-jump-word="${escapeHtml(bm.wordId)}">
            <div class="saved-card-top">
              <span class="saved-word-ar">${escapeHtml(bm.ar)}</span>
              <span class="saved-meaning-ur">${escapeHtml(bm.meaningUr)}</span>
            </div>
            <div class="saved-meta-ur">
              سورۃ ${escapeHtml(bm.surahUr)} • آیت ${toArabicDigits(bm.ayah)}
              <span class="en-helper" style="font-size:12px;color:#5C6660;"> (${bm.surah}:${bm.ayah})</span>
            </div>
          </div>
          <div class="saved-card-actions">
            <button class="btn-mini-circle danger" data-remove-bookmark="${escapeHtml(bm.wordId)}" title="Remove Bookmark">✕</button>
          </div>
        </div>
      `).join("");
      return;
    }

    if (activeStudyTab === "hardwords") {
      el.studySubControls.style.display = "none";
      if (!hardWords.length) {
        el.studyTabBody.innerHTML = `
          <div class="study-empty-state">
            ابھی کوئی مشکل لفظ محفوظ نہیں کیا گیا۔<br>
            کسی بھی لفظ کی وضاحت کے اوپر «★ مشکل لفظ» پر ٹیپ کر کے اسے دہرائی کے لیے محفوظ کریں۔
            <span class="en-helper">Tap "★ مشکل لفظ" on any word in the Inspector to build your personal revision list.</span>
          </div>`;
        return;
      }

      el.studyTabBody.innerHTML = hardWords.map(hw => `
        <div class="saved-card">
          <div class="saved-card-main" data-jump-surah="${hw.surah}" data-jump-word="${escapeHtml(hw.wordId)}">
            <div class="saved-card-top">
              <span class="saved-word-ar">${escapeHtml(hw.ar)}</span>
              <span class="saved-meaning-ur">${escapeHtml(hw.meaningUr)}</span>
            </div>
            <div class="saved-meta-ur">
              سورۃ ${escapeHtml(hw.surahUr)} • آیت ${toArabicDigits(hw.ayah)}
              ${hw.root && hw.root !== "—" ? ` • مادہ: ${escapeHtml(hw.root)}` : ""}
            </div>
          </div>
          <div class="saved-card-actions">
            <button class="btn-mini-circle" data-speak-hardword="${escapeHtml(hw.wordId)}" title="Listen Urdu Explanation">🔊</button>
            <button class="btn-mini-circle danger" data-remove-hardword="${escapeHtml(hw.wordId)}" title="Mark Mastered & Remove">✓</button>
          </div>
        </div>
      `).join("");
      return;
    }

    // Rule Glossary Tab (All 54 Reusable Rule Cards)
    el.studySubControls.style.display = "block";
    if (!document.getElementById("glossarySearchInput")) {
      el.studySubControls.innerHTML = `
        <input id="glossarySearchInput" type="search" class="search-input"
               placeholder="Search rules: idafah, جر, مضاف, لَمْ, امر..." autocomplete="off"
               value="${escapeHtml(glossaryQuery)}" />
      `;
    }

    const allRules = Object.values(window.MUTALAA_RULE_CARDS || {});
    const q = glossaryQuery.trim().toLowerCase();
    const filteredRules = allRules.filter(r => {
      if (!q) return true;
      return (
        (r.titleUr && r.titleUr.includes(q)) ||
        (r.bodyUr && r.bodyUr.includes(q)) ||
        (r.titleEn && r.titleEn.toLowerCase().includes(q)) ||
        (r.example && r.example.includes(q))
      );
    });

    if (!filteredRules.length) {
      el.studyTabBody.innerHTML = `<div class="loading-state">کوئی قاعدہ نہیں ملا</div>`;
      return;
    }

    el.studyTabBody.innerHTML = `
      <div class="rule-cards-list">
        ${filteredRules.map(rule => `
          <div class="rule-card">
            <button class="rule-card-header" data-toggle-rule>
              <div>
                <div class="rule-card-title-ur">📘 ${escapeHtml(rule.titleUr)}</div>
                <div class="en-helper" style="font-size:13px;color:#5C6660;">${escapeHtml(rule.titleEn)}</div>
              </div>
              <span style="font-size:18px;color:#3B604E;">▾</span>
            </button>
            <div class="rule-card-body">
              <p>${escapeHtml(rule.bodyUr)}</p>
              ${rule.example ? `<div class="rule-example">مثال: ${escapeHtml(rule.example)}</div>` : ""}
              <button class="btn-listen-urdu btn-listen-rule" data-speak-rule="${escapeHtml(rule.id)}">
                <span>🔊</span>
                <span>قاعدہ سنیں</span>
              </button>
            </div>
          </div>
        `).join("")}
      </div>
    `;
    updateUrduReaderUI();
  }

  function isBookmarked(wordId) {
    return bookmarks.some(b => b.wordId === wordId);
  }

  function isHardWord(wordId) {
    return hardWords.some(h => h.wordId === wordId);
  }

  function toggleBookmarkCurrent() {
    const item = flatWords[selectedFlatIdx];
    if (!item || !currentSurahMeta) return;
    const wid = item.word.id;
    const idx = bookmarks.findIndex(b => b.wordId === wid);
    if (idx >= 0) {
      bookmarks.splice(idx, 1);
      saveBookmarks();
      showToast("نشانی ہٹا دی گئی");
    } else {
      bookmarks.unshift({
        wordId: wid,
        surah: currentSurahMeta.n,
        surahUr: currentSurahMeta.ur,
        ayah: item.ayahNumber,
        ar: item.word.ar,
        meaningUr: item.word.meaningUr || `آیت ${toArabicDigits(item.ayahNumber)}`,
        savedAt: Date.now()
      });
      saveBookmarks();
      showToast("مقام محفوظ ہو گیا 🔖");
    }
    renderInspector();
    if (el.studyDrawer.classList.contains("open")) renderStudyDrawer();
  }

  function toggleHardWordCurrent() {
    const item = flatWords[selectedFlatIdx];
    if (!item || !currentSurahMeta) return;
    const wid = item.word.id;
    const idx = hardWords.findIndex(h => h.wordId === wid);
    if (idx >= 0) {
      hardWords.splice(idx, 1);
      saveHardWords();
      showToast("مشکل الفاظ کی فہرست سے ہٹا دیا گیا");
    } else {
      hardWords.unshift({
        wordId: wid,
        surah: currentSurahMeta.n,
        surahUr: currentSurahMeta.ur,
        ayah: item.ayahNumber,
        ar: item.word.ar,
        meaningUr: item.word.meaningUr || "—",
        root: item.word.root || "—",
        explanationUr: item.word.explanationUr || "",
        savedAt: Date.now()
      });
      saveHardWords();
      showToast("مشکل الفاظ میں محفوظ ہو گیا ★");
    }
    renderInspector();
    if (el.studyDrawer.classList.contains("open")) renderStudyDrawer();
  }

  // ==========================================
  // Load Surah (Local Pack -> AlQuran Cloud API Fallback)
  // ==========================================
  async function openSurah(surahNumber, defaultWordId = null) {
    const n = Number(surahNumber);
    const meta = (window.MUTALAA_SURAH_INDEX || []).find(s => s.n === n);
    if (!meta) return;

    currentSurahMeta = meta;
    prefs.lastSurah = n;
    savePrefs();

    window.MUTALAA_AUDIO.pause();
    if (window.MUTALAA_URDU_READER) window.MUTALAA_URDU_READER.stop();

    window.MUTALAA_AUDIO.currentSurah = n;
    window.MUTALAA_AUDIO.currentAyah = 1;
    window.MUTALAA_AUDIO.maxAyahs = meta.ayahs;
    updateAudioUI(window.MUTALAA_AUDIO.getState());

    el.pickerSurahNum.textContent = `${n}.`;
    el.pickerSurahAr.textContent = meta.ar;
    el.surahBannerTitle.textContent = `سورۃ ${meta.ur}`;
    el.surahMetaCompact.textContent = `• ${meta.type} • ${toArabicDigits(meta.ayahs)} آیات`;

    el.mushafScroll.innerHTML = `<div class="loading-state">سورۃ ${meta.ur} لوڈ ہو رہی ہے…</div>`;
    el.inspectorScroll.innerHTML = `<div class="loading-state">انتظار فرمائیں…</div>`;

    const localPack = await window.MUTALAA.loadLocalSurahPack(n);
    if (localPack) {
      currentSurahData = localPack;
      buildFlatWordList();
      selectedFlatIdx = 0;
      if (defaultWordId) {
        const found = flatWords.findIndex(item => item.word.id === defaultWordId);
        if (found >= 0) selectedFlatIdx = found;
      }
      renderMushaf();
      renderInspector();
      updateSelectedTokenHighlight();
      renderSurahList();
      return;
    }

    try {
      const apiData = await fetchOnlineSurah(n, meta);
      currentSurahData = apiData;
      buildFlatWordList();
      selectedFlatIdx = 0;
      renderMushaf();
      renderInspector();
      renderSurahList();
    } catch {
      el.mushafScroll.innerHTML = `
        <div class="notice-card">
          <strong>انٹرنیٹ دستیاب نہیں ہے۔</strong><br>
          سورۃ ${meta.ur} کا آف لائن گرامر پیک ابھی شامل نہیں کیا گیا۔ آن لائن ہونے پر یہ سورت عثمانی خط، اردو ترجمے اور تلاوت کے ساتھ کھل جائے گی۔
        </div>`;
      el.inspectorScroll.innerHTML = "";
    }
  }

  async function fetchOnlineSurah(surahNumber, meta) {
    const cacheKey = CACHE_PREFIX + surahNumber;
    try {
      const cached = localStorage.getItem(cacheKey);
      if (cached) return JSON.parse(cached);
    } catch {}

    const url = `https://api.alquran.cloud/v1/surah/${surahNumber}/editions/quran-uthmani,ur.jalandhry`;
    const res = await fetch(url);
    if (!res.ok) throw new Error("API HTTP " + res.status);
    const json = await res.json();
    if (!json || json.code !== 200 || !Array.isArray(json.data) || json.data.length < 2) {
      throw new Error("Invalid API payload");
    }

    const arAyahs = json.data[0].ayahs;
    const urAyahs = json.data[1].ayahs;
    const bismillahPrefix = "بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ ";

    const ayahs = arAyahs.map((a, idx) => {
      let text = (a.text || "").trim();
      if (surahNumber !== 1 && surahNumber !== 9 && a.numberInSurah === 1 && text.startsWith(bismillahPrefix)) {
        text = text.slice(bismillahPrefix.length).trim();
      }
      const tokens = text.split(/\s+/).filter(Boolean);
      return {
        number: a.numberInSurah,
        translationUr: urAyahs[idx] ? urAyahs[idx].text : "",
        translationEn: "",
        words: tokens.map((w, wIdx) => ({
          id: `${surahNumber}:${a.numberInSurah}:${wIdx + 1}`,
          ar: w,
          unannotated: true
        }))
      };
    });

    const formatted = {
      surahNumber,
      nameAr: meta.ar,
      nameUr: `سورۃ ${meta.ur}`,
      nameEn: meta.en,
      translatorUr: "مولانا فتح محمد جالندھری",
      ayahs
    };

    try { localStorage.setItem(cacheKey, JSON.stringify(formatted)); } catch {}
    return formatted;
  }

  function buildFlatWordList() {
    flatWords = [];
    if (!currentSurahData || !currentSurahData.ayahs) return;
    currentSurahData.ayahs.forEach((ayah, aIdx) => {
      ayah.words.forEach((word, wIdx) => {
        flatWords.push({
          flatIdx: flatWords.length,
          ayahIdx: aIdx,
          wordIdx: wIdx,
          ayahNumber: ayah.number,
          ayah,
          word
        });
      });
    });
  }

  // ==========================================
  // Render Mushaf Pane
  // ==========================================
  function renderMushaf() {
    if (!currentSurahData) return;
    const audioState = window.MUTALAA_AUDIO.getState();
    const playingAyah = (audioState.isPlaying && audioState.surah === currentSurahData.surahNumber)
      ? audioState.ayah : null;

    let html = "";
    if (currentSurahMeta && currentSurahMeta.showBismillahHeader) {
      html += `<div class="bismillah-header">بِسْمِ اللّٰهِ الرَّحْمٰنِ الرَّحِیْمِ</div>`;
    }

    if (prefs.mushafView === "continuous") {
      html += `<div class="mushaf-continuous-box">`;
      let flatCursor = 0;
      currentSurahData.ayahs.forEach(ayah => {
        ayah.words.forEach(word => {
          const isSel = flatCursor === selectedFlatIdx;
          const posClass = word.pos ? `pos-${word.pos}` : "";
          html += `<button class="word-token ${posClass} ${isSel ? "selected" : ""}" data-flat-idx="${flatCursor}">${word.ar}</button>`;
          flatCursor++;
        });
        const isPlay = playingAyah === ayah.number;
        html += `<button class="ayah-rosette-btn ${isPlay ? "playing" : ""}" data-play-ayah="${ayah.number}" title="آیت ${ayah.number} سنیں">۝${toArabicDigits(ayah.number)}</button>`;
      });
      html += `</div>`;
    } else {
      let flatCursor = 0;
      currentSurahData.ayahs.forEach(ayah => {
        const isPlay = playingAyah === ayah.number;
        html += `
          <div class="ayah-card ${isPlay ? "ayah-playing" : ""}" id="ayah-card-${ayah.number}">
            <div class="ayah-header-row">
              <button class="ayah-play-btn" data-play-ayah="${ayah.number}">
                <span>${isPlay ? "⏸" : "▶"}</span>
                <span class="urdu">${isPlay ? "تلاوت جاری ہے" : "آیت سنیں"}</span>
              </button>
              <span class="ayah-num-tag">آیت ${toArabicDigits(ayah.number)}</span>
            </div>
            <div class="ayah-words-flow">
        `;
        ayah.words.forEach(word => {
          const isSel = flatCursor === selectedFlatIdx;
          const posClass = word.pos ? `pos-${word.pos}` : "";
          html += `<button class="word-token ${posClass} ${isSel ? "selected" : ""}" data-flat-idx="${flatCursor}">${word.ar}</button>`;
          flatCursor++;
        });
        html += `</div>`;
        if (ayah.translationUr) {
          html += `<div class="ayah-inline-translation">${ayah.translationUr}</div>`;
        }
        html += `</div>`;
      });
    }

    el.mushafScroll.innerHTML = html;
    el.btnViewVerse.classList.toggle("active", prefs.mushafView === "verse");
    el.btnViewContinuous.classList.toggle("active", prefs.mushafView === "continuous");
  }

  function updateSelectedTokenHighlight() {
    el.mushafScroll.querySelectorAll(".word-token.selected").forEach(btn => btn.classList.remove("selected"));
    const activeBtn = el.mushafScroll.querySelector(`.word-token[data-flat-idx="${selectedFlatIdx}"]`);
    if (activeBtn) {
      activeBtn.classList.add("selected");
      activeBtn.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }

  // ==========================================
  // Render Grammar Inspector (Reading-First Hierarchy!)
  // ==========================================
  function renderInspector() {
    const item = flatWords[selectedFlatIdx];
    el.btnPrevWord.disabled = selectedFlatIdx <= 0;
    el.btnNextWord.disabled = selectedFlatIdx >= flatWords.length - 1;

    if (!item) {
      el.inspectorScroll.innerHTML = `<div class="loading-state">تجزیہ دیکھنے کے لیے کسی بھی عربی لفظ پر ٹیپ کریں۔</div>`;
      return;
    }

    const { word, ayah, ayahNumber } = item;
    const glossary = window.MUTALAA_GLOSSARY || { pos: {}, irab: {} };
    const allRules = window.MUTALAA_RULE_CARDS || {};
    const starred = isHardWord(word.id);
    const marked = isBookmarked(word.id);

    if (word.unannotated) {
      el.inspectorScroll.innerHTML = `
        <div class="inspector-inner">
          <div class="word-hero">
            <div class="word-hero-main">
              <div class="word-hero-arabic">${word.ar}</div>
              <div class="word-hero-meaning">
                <div class="meaning-ur">آیت ${toArabicDigits(ayahNumber)} کا لفظ</div>
                <div class="meaning-en en-helper">Surah ${currentSurahData.nameEn} — Ayah ${ayahNumber}</div>
              </div>
            </div>
            <div class="word-hero-actions">
              <button class="btn-listen-ayah-subtle" data-play-ayah="${ayahNumber}">
                <span>▶</span>
                <span>آیت سنیں</span>
              </button>
              <button class="btn-hero-tool ${marked ? "active-bookmark" : ""}" data-toggle-bookmark title="Bookmark Position">
                <span>🔖</span>
              </button>
            </div>
          </div>

          <div class="ayah-context-box" style="margin-bottom:14px;">
            <div class="ayah-context-label">مکمل آیت کا ترجمہ (${currentSurahData.translatorUr || "اردو"})</div>
            <p class="ayah-context-ur">${ayah.translationUr || "ترجمہ دستیاب نہیں۔"}</p>
          </div>

          <div class="notice-card">
            <strong>نحوی و صرفی تجزیہ زیرِ تیاری ہے</strong><br>
            اس سورت کا گرامر پیک ابھی انسٹال نہیں ہوا۔ آپ مکمل سورت عثمانی خط میں پڑھ سکتے ہیں اور کسی بھی آیت کی تلاوت سن سکتے ہیں۔
          </div>
        </div>
      `;
      el.inspectorScroll.scrollTop = 0;
      return;
    }

    const posInfo = glossary.pos[word.pos] || { ur: word.pos, en: word.pos };
    const irabInfo = glossary.irab[word.irab] || { ur: word.irab, en: word.irab };

    const segmentsHtml = (word.segments || []).map(seg => `
      <div class="segment-chip seg-${seg.type || "ism"}">
        <div class="segment-ar">${seg.ar}</div>
        <div class="segment-role-ur">${seg.roleUr}</div>
        <div class="segment-role-en en-helper">${seg.roleEn || ""}</div>
      </div>
    `).join("");

    const rulesHtml = (word.rules || [])
      .map(id => allRules[id])
      .filter(Boolean)
      .map((rule, idx) => `
        <div class="rule-card ${idx === 0 ? "open" : ""}">
          <button class="rule-card-header" data-toggle-rule>
            <div>
              <div class="rule-card-title-ur">📘 ${rule.titleUr}</div>
              <div class="en-helper" style="font-size:13px;color:#5C6660;">${rule.titleEn}</div>
            </div>
            <span style="font-size:18px;color:#3B604E;">▾</span>
          </button>
          <div class="rule-card-body">
            <p>${rule.bodyUr}</p>
            ${rule.example ? `<div class="rule-example">مثال: ${rule.example}</div>` : ""}
            <button class="btn-listen-urdu btn-listen-rule" data-speak-rule="${rule.id}">
              <span>🔊</span>
              <span>قاعدہ سنیں</span>
            </button>
          </div>
        </div>
      `).join("");

    el.inspectorScroll.innerHTML = `
      <div class="inspector-inner">
        <!-- 1. Compact Word Hero + Listen & Study Notebook Controls -->
        <div class="word-hero">
          <div class="word-hero-main">
            <div class="word-hero-arabic">${word.ar}</div>
            <div class="word-hero-meaning">
              <div class="meaning-ur">${word.meaningUr}</div>
              <div class="meaning-en en-helper">${word.translit || ""} — ${word.meaningEn || ""}</div>
            </div>
          </div>
          <div class="word-hero-actions">
            <button class="btn-listen-urdu" id="btnListenExplanation" data-speak-word="${word.id}">
              <span>🔊</span>
              <span>وضاحت سنیں</span>
            </button>
            <button class="btn-listen-ayah-subtle" data-play-ayah="${ayahNumber}">
              <span>▶</span>
              <span>آیت ${toArabicDigits(ayahNumber)}</span>
            </button>
            <button class="btn-hero-tool ${starred ? "active-star" : ""}" data-toggle-hardword title="Save to Hard Words Review List">
              <span>${starred ? "★" : "☆"}</span>
              <span>${starred ? "محفوظ" : "مشکل لفظ"}</span>
            </button>
            <button class="btn-hero-tool ${marked ? "active-bookmark" : ""}" data-toggle-bookmark title="Bookmark Reading Position">
              <span>🔖</span>
            </button>
          </div>
        </div>

        <!-- 2. Main Urdu Explanation -->
        <div class="explanation-card" id="explanationCard">
          <div class="explanation-card-label">
            <span>قاعدہ اور وضاحت</span>
            <span class="en-helper" style="font-size:13px;font-weight:500;color:#5C6660;">Why This Form?</span>
          </div>
          <p class="explanation-text">${word.explanationUr}</p>
          <div id="urduReaderNotice" class="urdu-reader-notice" style="display:none;"></div>
        </div>

        <!-- 3. Morphological Segments & Root -->
        <div class="section-heading">
          <span>ساخت اور اجزاء</span>
          <span class="en-helper" style="font-size:13px;font-weight:500;color:#5C6660;">Morphology & Root</span>
        </div>
        <div class="segments-row">
          ${segmentsHtml}
          ${word.root && word.root !== "—" && word.root !== "-" ? `
            <button type="button" class="root-box root-box-btn" data-open-root="${escapeHtml(word.root)}" title="اس مادے کے تمام قرآنی الفاظ دیکھیں">
              <span class="root-label">مادہ (Root)</span>
              <span class="root-letters">${escapeHtml(word.root)}</span>
              <span class="root-open-hint">قرآنی الفاظ ↗</span>
            </button>
          ` : `
            <div class="root-box">
              <span class="root-label">مادہ (Root)</span>
              <span class="root-letters">—</span>
            </div>
          `}
        </div>

        <!-- 4. Grammar Properties Summary -->
        <div class="section-heading">
          <span>صرفی و نحوی تعارف</span>
          <span class="en-helper" style="font-size:13px;font-weight:500;color:#5C6660;">Grammar Properties</span>
        </div>
        <div class="props-grid">
          <div class="prop-tile">
            <div class="prop-label">قسمِ کلمہ <span class="en-helper">(POS)</span></div>
            <div class="prop-value-ur">${posInfo.ur}</div>
            <div class="prop-value-en en-helper">${posInfo.en}</div>
          </div>
          <div class="prop-tile">
            <div class="prop-label">اعراب / حالت <span class="en-helper">(Case)</span></div>
            <div class="prop-value-ur">${irabInfo.ur}</div>
            <div class="prop-value-en en-helper">${irabInfo.en}</div>
          </div>
          <div class="prop-tile">
            <div class="prop-label">عدد و جنس <span class="en-helper">(Number)</span></div>
            <div class="prop-value-ur">${word.numberGender || "—"}</div>
          </div>
          <div class="prop-tile">
            <div class="prop-label">وزن / حیثیت <span class="en-helper">(Pattern)</span></div>
            <div class="prop-value-ur">${word.pattern || "—"}</div>
          </div>
        </div>

        <!-- 5. Expandable Rule Cards -->
        ${rulesHtml ? `
          <div class="section-heading">
            <span>متعلقہ بنیادی قواعد</span>
            <span class="en-helper" style="font-size:13px;font-weight:500;color:#5C6660;">Reference Rule Cards</span>
          </div>
          <div class="rule-cards-list">${rulesHtml}</div>
        ` : ""}

        <!-- 6. Full Ayah Translation -->
        <div class="ayah-context-box">
          <div class="ayah-context-label">مکمل آیت ${toArabicDigits(ayahNumber)} کا ترجمہ (${currentSurahData.translatorUr || "اردو"})</div>
          <p class="ayah-context-ur">${ayah.translationUr}</p>
          ${ayah.translationEn ? `<div class="en-helper" style="font-size:14px;color:#4D5751;margin-top:6px;">${ayah.translationEn}</div>` : ""}
        </div>
      </div>
    `;
    el.inspectorScroll.scrollTop = 0;
    updateUrduReaderUI();
  }

  // ==========================================
  // On-Device Urdu Reader UI Sync
  // ==========================================
  function updateUrduReaderUI(state) {
    const reader = window.MUTALAA_URDU_READER;
    if (!reader) return;
    const st = state || reader.getState();

    const btnMain = document.getElementById("btnListenExplanation");
    const card = document.getElementById("explanationCard");
    if (btnMain) {
      const wordKey = reader.keyFromWordId(btnMain.dataset.speakWord);
      const active = st.isSpeaking && st.activeKey === wordKey;
      btnMain.classList.toggle("speaking", active);
      btnMain.innerHTML = active
        ? `<span>⏹</span><span>روکیں</span>`
        : `<span>🔊</span><span>وضاحت سنیں</span>`;
      if (card) card.classList.toggle("reading-active", active);
    }

    document.querySelectorAll("[data-speak-rule]").forEach(btn => {
      const ruleKey = reader.keyFromRuleId(btn.dataset.speakRule);
      const active = st.isSpeaking && st.activeKey === ruleKey;
      btn.classList.toggle("speaking", active);
      btn.innerHTML = active
        ? `<span>⏹</span><span>روکیں</span>`
        : `<span>🔊</span><span>قاعدہ سنیں</span>`;
    });

    const notice = document.getElementById("urduReaderNotice");
    if (notice) {
      if (st.lastMessage) {
        notice.textContent = st.lastMessage;
        notice.style.display = "block";
      } else {
        notice.style.display = "none";
      }
    }
  }

  // ==========================================
  // Quran Audio UI Sync
  // ==========================================
  function updateAudioUI(state) {
    if (state.isPlaying && window.MUTALAA_URDU_READER) {
      window.MUTALAA_URDU_READER.stop();
    }

    el.btnAudioPlay.textContent = state.isPlaying ? "⏸" : "▶";
    el.btnAudioRepeat.classList.toggle("active", state.repeatAyah);
    el.btnAudioSpeed.textContent = state.speed + "x";

    const surahName = currentSurahMeta ? currentSurahMeta.ur : "";
    el.audioStatusLine.textContent = `سورۃ ${surahName} — آیت ${toArabicDigits(state.ayah)} از ${toArabicDigits(state.maxAyahs)}`;
    el.audioQariLine.textContent = state.qari.nameUr;

    el.mushafScroll.querySelectorAll(".ayah-card.ayah-playing").forEach(c => c.classList.remove("ayah-playing"));
    el.mushafScroll.querySelectorAll(".ayah-rosette-btn.playing").forEach(b => b.classList.remove("playing"));

    if (currentSurahData && state.surah === currentSurahData.surahNumber) {
      const card = document.getElementById(`ayah-card-${state.ayah}`);
      if (card) {
        if (state.isPlaying) card.classList.add("ayah-playing");
        const playBtn = card.querySelector(".ayah-play-btn");
        if (playBtn) {
          playBtn.innerHTML = `<span>${state.isPlaying ? "⏸" : "▶"}</span><span class="urdu">${state.isPlaying ? "تلاوت جاری ہے" : "آیت سنیں"}</span>`;
        }
        if (state.isPlaying) {
          card.scrollIntoView({ behavior: "smooth", block: "nearest" });
        }
      }
      const rosette = el.mushafScroll.querySelector(`.ayah-rosette-btn[data-play-ayah="${state.ayah}"]`);
      if (rosette && state.isPlaying) rosette.classList.add("playing");
    }
  }

  // ==========================================
  // v2.2.0: Offline Root Concordance Directory (Lazy-Loaded)
  // ==========================================
  function normalizeRootKey(rootStr) {
    return String(rootStr || "")
      .replace(/[\s\-ـ\u064B-\u065F\u0670]/g, "")
      .replace(/[أإآٱء]/g, "ا");
  }

  function loadRootIndex() {
    if (window.MUTALAA_ROOT_INDEX) {
      return Promise.resolve(window.MUTALAA_ROOT_INDEX);
    }
    if (rootIndexPromise) return rootIndexPromise;

    rootIndexPromise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "data/root_index.js";
      script.onload = () => {
        if (window.MUTALAA_ROOT_INDEX) {
          resolve(window.MUTALAA_ROOT_INDEX);
        } else {
          rootIndexPromise = null;
          reject(new Error("Root index loaded without registry."));
        }
      };
      script.onerror = () => {
        rootIndexPromise = null;
        reject(new Error("data/root_index.js not found."));
      };
      document.body.appendChild(script);
    });
    return rootIndexPromise;
  }

  async function openRootDirectory(rootStr) {
    if (!el.rootModal || !rootStr) return;
    activeRootDisplay = rootStr;
    activeRootKey = normalizeRootKey(rootStr);
    rootPosFilter = "all";
    rootSearchQuery = "";
    expandedRootForms = new Set();

    closeAllDrawers();
    el.backdrop.classList.add("open");
    el.rootModal.classList.add("open");

    el.rootModalLetters.textContent = rootStr;
    el.rootModalSummary.textContent = "مادہ کا اشاریہ لوڈ ہو رہا ہے…";
    if (el.rootModalSearch) el.rootModalSearch.value = "";
    if (el.rootPosFilters) {
      el.rootPosFilters.querySelectorAll(".filter-pill").forEach(p => {
        p.classList.toggle("active", p.dataset.rootPos === "all");
      });
    }
    el.rootModalBody.innerHTML = `<div class="loading-state">اس مادے کے قرآنی الفاظ تلاش کیے جا رہے ہیں…</div>`;

    try {
      await loadRootIndex();
      renderRootDirectoryBody();
    } catch {
      el.rootModalSummary.textContent = "اشاریہ فائل (data/root_index.js) موجود نہیں";
      el.rootModalBody.innerHTML = `
        <div class="study-empty-state">
          مادہ اشاریہ ابھی تیار نہیں ہوا۔<br>
          اپنے فولڈر میں <code>python build_root_index.py</code> چلائیں تاکہ پورے قرآن کے مادوں کی آف لائن فہرست بن جائے۔
          <span class="en-helper">Run <strong>python build_root_index.py</strong> inside Mutalaa_VerKalam/ to generate data/root_index.js.</span>
        </div>`;
    }
  }

  function renderRootDirectoryBody() {
    if (!el.rootModalBody || !window.MUTALAA_ROOT_INDEX) return;
    const entry = window.MUTALAA_ROOT_INDEX[activeRootKey];
    if (!entry || !entry.f || !entry.f.length) {
      el.rootModalSummary.textContent = "کوئی اندراج نہیں ملا";
      el.rootModalBody.innerHTML = `<div class="study-empty-state">اس مادے کے لیے کوئی اور لفظ نہیں ملا۔</div>`;
      return;
    }

    el.rootModalLetters.textContent = entry.r || activeRootDisplay;
    el.rootModalSummary.textContent =
      `قرآنِ کریم میں کل ${toArabicDigits(entry.t)} مرتبہ • ${toArabicDigits(entry.f.length)} مختلف شکلیں`;

    const surahMap = {};
    (window.MUTALAA_SURAH_INDEX || []).forEach(s => { surahMap[s.n] = s.ur; });
    const glossaryPos = (window.MUTALAA_GLOSSARY && window.MUTALAA_GLOSSARY.pos) || {};
    const currentWordId = (flatWords[selectedFlatIdx] && flatWords[selectedFlatIdx].word)
      ? flatWords[selectedFlatIdx].word.id : "";

    const q = rootSearchQuery.trim().toLowerCase();
    const forms = entry.f.filter(item => {
      if (rootPosFilter !== "all" && item.p !== rootPosFilter) return false;
      if (!q) return true;
      return (
        (item.ar && item.ar.includes(q)) ||
        (item.u && item.u.includes(q)) ||
        (item.e && item.e.toLowerCase().includes(q))
      );
    });

    if (!forms.length) {
      el.rootModalBody.innerHTML = `<div class="loading-state">اس فلٹر کے تحت کوئی لفظ نہیں ملا</div>`;
      return;
    }

    el.rootModalBody.innerHTML = forms.map((item, idx) => {
      const formKey = `${activeRootKey}_${idx}_${item.ar}`;
      const isExpanded = expandedRootForms.has(formKey);
      const maxInitial = 8;
      const refs = item.l || [];
      const shownRefs = isExpanded ? refs : refs.slice(0, maxInitial);
      const remaining = refs.length - shownRefs.length;
      const posLabel = (glossaryPos[item.p] && glossaryPos[item.p].ur) ? glossaryPos[item.p].ur : (item.p || "");

      const pillsHtml = shownRefs.map(wid => {
        const parts = wid.split(":");
        const sNum = Number(parts[0]);
        const aNum = Number(parts[1]);
        const sName = surahMap[sNum] || String(sNum);
        const isCurrent = wid === currentWordId;
        return `
          <button type="button" class="root-ref-pill ${isCurrent ? "is-current-word" : ""}"
                  data-root-jump-surah="${sNum}" data-root-jump-word="${escapeHtml(wid)}">
            <span>${escapeHtml(sName)}</span>
            <span>${toArabicDigits(sNum)}:${toArabicDigits(aNum)}</span>
            ${isCurrent ? `<span>(موجودہ)</span>` : ""}
          </button>`;
      }).join("");

      const moreHtml = remaining > 0
        ? `<button type="button" class="root-more-btn" data-expand-root-form="${escapeHtml(formKey)}">+${toArabicDigits(remaining)} مزید آیات</button>`
        : "";

      return `
        <div class="root-form-card pos-${escapeHtml(item.p || "ism")}">
          <div class="root-form-top">
            <div class="root-form-main">
              <span class="root-form-ar" lang="ar">${escapeHtml(item.ar)}</span>
              <div class="root-form-meanings">
                <span class="root-form-ur">${escapeHtml(item.u || "—")}</span>
                ${item.e ? `<span class="root-form-en en-helper">${escapeHtml(item.e)}</span>` : ""}
              </div>
            </div>
            <div class="root-form-meta">
              ${posLabel ? `<span class="root-pos-pill">${escapeHtml(posLabel)}</span>` : ""}
              <span class="root-count-pill">${toArabicDigits(item.c)} مرتبہ</span>
            </div>
          </div>
          <div class="root-refs-row">
            ${pillsHtml}
            ${moreHtml}
          </div>
        </div>`;
    }).join("");
  }

  // ==========================================
  // Event Binding
  // ==========================================
  function bindEvents() {
    el.btnSurahPicker.addEventListener("click", () => {
      renderSurahList();
      openDrawer(el.navDrawer);
      setTimeout(() => el.surahSearch.focus(), 160);
    });
    el.btnCloseNav.addEventListener("click", closeAllDrawers);
    el.backdrop.addEventListener("click", closeAllDrawers);

    // v2.2.0: Root Concordance Modal events
    if (el.btnCloseRootModal) {
      el.btnCloseRootModal.addEventListener("click", closeAllDrawers);
    }
    if (el.rootModalSearch) {
      el.rootModalSearch.addEventListener("input", () => {
        rootSearchQuery = el.rootModalSearch.value || "";
        renderRootDirectoryBody();
      });
    }
    if (el.rootPosFilters) {
      el.rootPosFilters.addEventListener("click", e => {
        const pill = e.target.closest("[data-root-pos]");
        if (!pill) return;
        rootPosFilter = pill.dataset.rootPos;
        el.rootPosFilters.querySelectorAll(".filter-pill").forEach(p => {
          p.classList.toggle("active", p === pill);
        });
        renderRootDirectoryBody();
      });
    }
    if (el.rootModalBody) {
      el.rootModalBody.addEventListener("click", e => {
        const expandBtn = e.target.closest("[data-expand-root-form]");
        if (expandBtn) {
          expandedRootForms.add(expandBtn.dataset.expandRootForm);
          renderRootDirectoryBody();
          return;
        }
        const jumpBtn = e.target.closest("[data-root-jump-surah]");
        if (jumpBtn) {
          const sNum = Number(jumpBtn.dataset.rootJumpSurah);
          const wId = jumpBtn.dataset.rootJumpWord;
          closeAllDrawers();
          openSurah(sNum, wId);
        }
      });
    }
    document.addEventListener("keydown", e => {
      if (e.key === "Escape") closeAllDrawers();
    });

    // Phase 5: Study Notebook Drawer
    if (el.btnStudyHub) {
      el.btnStudyHub.addEventListener("click", () => {
        renderStudyDrawer();
        openDrawer(el.studyDrawer);
      });
    }
    if (el.btnCloseStudy) {
      el.btnCloseStudy.addEventListener("click", closeAllDrawers);
    }
    if (el.studyTabs) {
      el.studyTabs.addEventListener("click", e => {
        const tab = e.target.closest(".study-tab");
        if (!tab) return;
        activeStudyTab = tab.dataset.studyTab;
        el.studySubControls.innerHTML = "";
        renderStudyDrawer();
      });
    }
    if (el.studySubControls) {
      el.studySubControls.addEventListener("click", e => {
        if (e.target.closest("#btnSaveCurrentBookmark")) {
          toggleBookmarkCurrent();
        }
      });
      el.studySubControls.addEventListener("input", e => {
        if (e.target && e.target.id === "glossarySearchInput") {
          glossaryQuery = e.target.value || "";
          renderStudyDrawer();
        }
      });
    }
    if (el.studyTabBody) {
      el.studyTabBody.addEventListener("click", e => {
        const removeBm = e.target.closest("[data-remove-bookmark]");
        if (removeBm) {
          bookmarks = bookmarks.filter(b => b.wordId !== removeBm.dataset.removeBookmark);
          saveBookmarks();
          renderStudyDrawer();
          renderInspector();
          return;
        }

        const removeHw = e.target.closest("[data-remove-hardword]");
        if (removeHw) {
          hardWords = hardWords.filter(h => h.wordId !== removeHw.dataset.removeHardword);
          saveHardWords();
          renderStudyDrawer();
          renderInspector();
          showToast("لفظ فہرست سے ہٹا دیا گیا ✓");
          return;
        }

        const speakHw = e.target.closest("[data-speak-hardword]");
        if (speakHw && window.MUTALAA_URDU_READER) {
          const hw = hardWords.find(h => h.wordId === speakHw.dataset.speakHardword);
          if (hw) {
            const key = window.MUTALAA_URDU_READER.keyFromWordId(hw.wordId);
            window.MUTALAA_URDU_READER.toggleSpeak(key, `${hw.meaningUr}۔ ${hw.explanationUr || ""}`);
          }
          return;
        }

        const speakRuleBtn = e.target.closest("[data-speak-rule]");
        if (speakRuleBtn && window.MUTALAA_URDU_READER) {
          const ruleId = speakRuleBtn.dataset.speakRule;
          const rule = (window.MUTALAA_RULE_CARDS || {})[ruleId];
          if (rule) {
            const key = window.MUTALAA_URDU_READER.keyFromRuleId(ruleId);
            window.MUTALAA_URDU_READER.toggleSpeak(key, `${rule.titleUr}۔ ${rule.bodyUr || ""}`);
          }
          return;
        }

        const ruleHeader = e.target.closest("[data-toggle-rule]");
        if (ruleHeader) {
          ruleHeader.closest(".rule-card").classList.toggle("open");
          return;
        }

        const jumpTarget = e.target.closest("[data-jump-surah]");
        if (jumpTarget) {
          const sNum = Number(jumpTarget.dataset.jumpSurah);
          const wId = jumpTarget.dataset.jumpWord;
          closeAllDrawers();
          openSurah(sNum, wId);
        }
      });
    }

    el.surahSearch.addEventListener("input", renderSurahList);
    document.querySelectorAll(".filter-pill").forEach(pill => {
      pill.addEventListener("click", () => {
        document.querySelectorAll(".filter-pill").forEach(p => p.classList.remove("active"));
        pill.classList.add("active");
        navFilter = pill.dataset.filter;
        renderSurahList();
      });
    });

    el.surahList.addEventListener("click", e => {
      const btn = e.target.closest(".surah-item");
      if (!btn) return;
      closeAllDrawers();
      openSurah(Number(btn.dataset.surah));
    });

    el.btnSettings.addEventListener("click", () => {
      refreshVoiceDiagnostics();
      refreshOfflineAudioDiagnostics();
      openDrawer(el.settingsDrawer);
    });
    el.btnCloseSettings.addEventListener("click", closeAllDrawers);

    // Phase 5: Offline Audio Cache Buttons
    if (el.btnCacheCurrentSurah) {
      el.btnCacheCurrentSurah.addEventListener("click", async () => {
        if (!currentSurahMeta || !window.MUTALAA_AUDIO.isCacheSupported()) return;
        el.btnCacheCurrentSurah.disabled = true;
        el.offlineAudioProgress.style.display = "block";
        el.offlineAudioProgressFill.style.width = "0%";
        el.offlineAudioProgressText.textContent = "Downloading…";
        try {
          await window.MUTALAA_AUDIO.cacheSurahAudio(
            currentSurahMeta.n,
            currentSurahMeta.ayahs,
            (done, total) => {
              const pct = Math.round((done / total) * 100);
              el.offlineAudioProgressFill.style.width = pct + "%";
              el.offlineAudioProgressText.textContent = `${done} / ${total} (${pct}%)`;
            }
          );
          showToast(`سورۃ ${currentSurahMeta.ur} کی تلاوت آف لائن محفوظ ہو گئی`);
        } catch {
          showToast("تلاوت محفوظ کرنے میں دشواری پیش آئی");
        } finally {
          el.btnCacheCurrentSurah.disabled = false;
          setTimeout(() => { el.offlineAudioProgress.style.display = "none"; }, 1200);
          refreshOfflineAudioDiagnostics();
        }
      });
    }

    if (el.btnClearAudioCache) {
      el.btnClearAudioCache.addEventListener("click", async () => {
        await window.MUTALAA_AUDIO.clearAudioCache();
        showToast("محفوظ تلاوت صاف کر دی گئی");
        refreshOfflineAudioDiagnostics();
      });
    }

    el.btnSplitRatio.addEventListener("click", () => {
      const order = ["study", "balanced", "mushaf"];
      prefs.splitRatio = order[(order.indexOf(prefs.splitRatio) + 1) % order.length];
      savePrefs();
      applyVisualPrefs();
    });

    el.btnViewVerse.addEventListener("click", () => {
      prefs.mushafView = "verse";
      savePrefs();
      renderMushaf();
    });
    el.btnViewContinuous.addEventListener("click", () => {
      prefs.mushafView = "continuous";
      savePrefs();
      renderMushaf();
    });

    // Mushaf clicks
    el.mushafScroll.addEventListener("click", e => {
      const playTrigger = e.target.closest("[data-play-ayah]");
      if (playTrigger && currentSurahData) {
        if (window.MUTALAA_URDU_READER) window.MUTALAA_URDU_READER.stop();
        window.MUTALAA_AUDIO.togglePlayCurrent(currentSurahData.surahNumber, Number(playTrigger.dataset.playAyah), currentSurahMeta.ayahs);
        return;
      }
      const token = e.target.closest(".word-token");
      if (token) {
        if (window.MUTALAA_URDU_READER) window.MUTALAA_URDU_READER.stop();
        selectedFlatIdx = Number(token.dataset.flatIdx);
        updateSelectedTokenHighlight();
        renderInspector();
      }
    });

    // Inspector clicks
    el.inspectorScroll.addEventListener("click", e => {
      const rootBtn = e.target.closest("[data-open-root]");
      if (rootBtn) {
        openRootDirectory(rootBtn.dataset.openRoot);
        return;
      }
      if (e.target.closest("[data-toggle-hardword]")) {
        toggleHardWordCurrent();
        return;
      }
      if (e.target.closest("[data-toggle-bookmark]")) {
        toggleBookmarkCurrent();
        return;
      }

      const playTrigger = e.target.closest("[data-play-ayah]");
      if (playTrigger && currentSurahData) {
        if (window.MUTALAA_URDU_READER) window.MUTALAA_URDU_READER.stop();
        window.MUTALAA_AUDIO.togglePlayCurrent(currentSurahData.surahNumber, Number(playTrigger.dataset.playAyah), currentSurahMeta.ayahs);
        return;
      }

      const speakWordBtn = e.target.closest("[data-speak-word]");
      if (speakWordBtn && window.MUTALAA_URDU_READER) {
        const item = flatWords[selectedFlatIdx];
        if (item && item.word) {
          const key = window.MUTALAA_URDU_READER.keyFromWordId(item.word.id);
          const speechText = `${item.word.meaningUr}۔ ${item.word.explanationUr || ""}`;
          window.MUTALAA_URDU_READER.toggleSpeak(key, speechText);
        }
        return;
      }

      const speakRuleBtn = e.target.closest("[data-speak-rule]");
      if (speakRuleBtn && window.MUTALAA_URDU_READER) {
        const ruleId = speakRuleBtn.dataset.speakRule;
        const rule = (window.MUTALAA_RULE_CARDS || {})[ruleId];
        if (rule) {
          const key = window.MUTALAA_URDU_READER.keyFromRuleId(ruleId);
          const speechText = `${rule.titleUr}۔ ${rule.bodyUr || ""}`;
          window.MUTALAA_URDU_READER.toggleSpeak(key, speechText);
        }
        return;
      }

      const ruleHeader = e.target.closest("[data-toggle-rule]");
      if (ruleHeader) {
        ruleHeader.closest(".rule-card").classList.toggle("open");
      }
    });

    // Word stepper
    el.btnPrevWord.addEventListener("click", () => {
      if (selectedFlatIdx > 0) {
        if (window.MUTALAA_URDU_READER) window.MUTALAA_URDU_READER.stop();
        selectedFlatIdx--;
        updateSelectedTokenHighlight();
        renderInspector();
      }
    });
    el.btnNextWord.addEventListener("click", () => {
      if (selectedFlatIdx < flatWords.length - 1) {
        if (window.MUTALAA_URDU_READER) window.MUTALAA_URDU_READER.stop();
        selectedFlatIdx++;
        updateSelectedTokenHighlight();
        renderInspector();
      }
    });

    // Quick Urdu font buttons
    el.btnUrduMinus.addEventListener("click", () => {
      prefs.urduSize = Math.max(18, prefs.urduSize - 2);
      savePrefs();
      applyVisualPrefs();
    });
    el.btnUrduPlus.addEventListener("click", () => {
      prefs.urduSize = Math.min(36, prefs.urduSize + 2);
      savePrefs();
      applyVisualPrefs();
    });

    // Settings controls
    el.arabicSlider.addEventListener("input", () => {
      prefs.arabicSize = Number(el.arabicSlider.value);
      savePrefs();
      applyVisualPrefs();
    });
    el.urduSlider.addEventListener("input", () => {
      prefs.urduSize = Number(el.urduSlider.value);
      savePrefs();
      applyVisualPrefs();
    });
    el.togglePosColors.addEventListener("change", () => {
      prefs.posColors = el.togglePosColors.checked;
      savePrefs();
      applyVisualPrefs();
    });
    el.toggleEnglish.addEventListener("change", () => {
      prefs.showEnglish = el.toggleEnglish.checked;
      savePrefs();
      applyVisualPrefs();
    });
    el.toggleAutoContinue.addEventListener("change", () => {
      prefs.autoContinue = el.toggleAutoContinue.checked;
      savePrefs();
      window.MUTALAA_AUDIO.setAutoContinue(prefs.autoContinue);
    });
    el.toggleForceStacked.addEventListener("change", () => {
      prefs.forceStacked = el.toggleForceStacked.checked;
      savePrefs();
      applyVisualPrefs();
    });

    // Urdu Reader controls
    if (window.MUTALAA_URDU_READER) {
      window.MUTALAA_URDU_READER.setRate(prefs.urduRate);
      window.MUTALAA_URDU_READER.setVoiceURI(prefs.urduVoiceURI || "");
      window.MUTALAA_URDU_READER.on("state", updateUrduReaderUI);
      window.MUTALAA_URDU_READER.on("voices", refreshVoiceDiagnostics);
    }
    if (el.urduVoiceSelect) {
      el.urduVoiceSelect.addEventListener("change", () => {
        prefs.urduVoiceURI = el.urduVoiceSelect.value;
        savePrefs();
        if (window.MUTALAA_URDU_READER) {
          window.MUTALAA_URDU_READER.setVoiceURI(prefs.urduVoiceURI);
        }
        refreshVoiceDiagnostics();
      });
    }
    el.urduSpeedPills.addEventListener("click", e => {
      const pill = e.target.closest("[data-urdu-rate]");
      if (!pill) return;
      prefs.urduRate = Number(pill.dataset.urduRate);
      savePrefs();
      if (window.MUTALAA_URDU_READER) window.MUTALAA_URDU_READER.setRate(prefs.urduRate);
      applyVisualPrefs();
    });
    el.btnTestUrduVoice.addEventListener("click", () => {
      if (!window.MUTALAA_URDU_READER) return;
      window.MUTALAA_URDU_READER.toggleSpeak("1_2_1", "تمام تعریف اور شکر اللہ ہی کے لیے ہے۔");
      setTimeout(refreshVoiceDiagnostics, 300);
    });

    // Quran Audio controls
    const qaris = window.MUTALAA_AUDIO.getQaris();
    el.qariSelect.innerHTML = qaris.map(q => `<option value="${q.id}">${q.shortEn}</option>`).join("");
    el.qariSelect.value = prefs.qariId;
    window.MUTALAA_AUDIO.setQari(prefs.qariId);
    window.MUTALAA_AUDIO.setSpeed(prefs.speed);
    window.MUTALAA_AUDIO.setAutoContinue(prefs.autoContinue);

    el.qariSelect.addEventListener("change", () => {
      prefs.qariId = el.qariSelect.value;
      savePrefs();
      window.MUTALAA_AUDIO.setQari(prefs.qariId);
      refreshOfflineAudioDiagnostics();
    });

    el.btnAudioPlay.addEventListener("click", () => {
      if (!currentSurahMeta) return;
      const st = window.MUTALAA_AUDIO.getState();
      const targetAyah = (flatWords[selectedFlatIdx] && !st.isPlaying)
        ? flatWords[selectedFlatIdx].ayahNumber
        : st.ayah;
      window.MUTALAA_AUDIO.togglePlayCurrent(currentSurahMeta.n, targetAyah, currentSurahMeta.ayahs);
    });

    el.btnAudioPrev.addEventListener("click", () => window.MUTALAA_AUDIO.prevAyah());
    el.btnAudioNext.addEventListener("click", () => window.MUTALAA_AUDIO.nextAyah());
    el.btnAudioRepeat.addEventListener("click", () => window.MUTALAA_AUDIO.toggleRepeat());

    el.btnAudioSpeed.addEventListener("click", () => {
      const speeds = [1.0, 0.9, 0.8];
      prefs.speed = speeds[(speeds.indexOf(prefs.speed) + 1) % speeds.length];
      savePrefs();
      window.MUTALAA_AUDIO.setSpeed(prefs.speed);
    });

    window.MUTALAA_AUDIO.on("state", updateAudioUI);
    window.MUTALAA_AUDIO.on("error", msg => {
      el.audioQariLine.textContent = msg;
    });
  }

  function registerServiceWorker() {
    if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1")) {
      navigator.serviceWorker.register("./sw.js").catch(() => {});
    }
  }

  function init() {
    cacheElements();
    applyVisualPrefs();
    bindEvents();
    syncStudyCounts();
    refreshVoiceDiagnostics();
    registerServiceWorker();

    const installed = window.MUTALAA.getInstalledSurahNumbers();
    el.installedPacksCount.textContent = `${installed.length} / 114 Surahs`;

    const startSurah = prefs.lastSurah || 1;
    openSurah(startSurah, startSurah === 1 ? "1:2:1" : null);
  }

  document.addEventListener("DOMContentLoaded", init);
})();
