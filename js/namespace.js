// Mutala'a (Ver.Kalam) — Core Modular Namespace & Dynamic Surah Pack Loader
(function () {
  const registeredSurahs = {};
  const pendingLoads = {};

  window.MUTALAA = {
    version: "1.0.0",

    registerSurah(surahNumber, data) {
      registeredSurahs[surahNumber] = data;
      if (pendingLoads[surahNumber]) {
        pendingLoads[surahNumber].resolve(data);
        delete pendingLoads[surahNumber];
      }
    },

    getInstalledSurahNumbers() {
      if (window.MUTALAA_MANIFEST && Array.isArray(window.MUTALAA_MANIFEST.installedSurahs)) {
        return window.MUTALAA_MANIFEST.installedSurahs;
      }
      return [1];
    },

    isGrammarPackInstalled(surahNumber) {
      return this.getInstalledSurahNumbers().includes(Number(surahNumber));
    },

    loadLocalSurahPack(surahNumber) {
      const n = Number(surahNumber);
      if (registeredSurahs[n]) {
        return Promise.resolve(registeredSurahs[n]);
      }
      if (!this.isGrammarPackInstalled(n)) {
        return Promise.resolve(null);
      }
      if (pendingLoads[n]) {
        return pendingLoads[n].promise;
      }

      let resolveFn, rejectFn;
      const promise = new Promise((resolve, reject) => {
        resolveFn = resolve;
        rejectFn = reject;
      });
      pendingLoads[n] = { promise, resolve: resolveFn, reject: rejectFn };

      const padded = String(n).padStart(3, "0");
      const script = document.createElement("script");
      script.src = `data/surahs/surah_${padded}.js`;
      script.async = true;
      script.onerror = () => {
        delete pendingLoads[n];
        resolveFn(null);
      };
      document.head.appendChild(script);
      return promise;
    }
  };
})();
