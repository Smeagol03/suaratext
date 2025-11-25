const startBtn = document.getElementById("startBtn");
const stopBtn = document.getElementById("stopBtn");
const copyBtn = document.getElementById("copyBtn");
const downloadBtn = document.getElementById("downloadBtn");
const clearBtn = document.getElementById("clearBtn");
const statusEl = document.getElementById("status");
const partialEl = document.getElementById("partial");
const finalEl = document.getElementById("final");
const langSel = document.getElementById("lang");
const continuousChk = document.getElementById("continuous");
const autoRestartChk = document.getElementById("autorestart");

const SpeechRecognition =
  window.SpeechRecognition || window.webkitSpeechRecognition;
let recognition = null;
let running = false;
let finalTranscript = "";
let saveTimer = null;
let restarting = false;
// Mode dapat diubah saat runtime (disimpan di localStorage)
let NO_SPACE_MODE = true; // tanpa spasi
let NO_PUNCTUATION_MODE = true; // tanpa titik akhir

function supportsWebSpeech() {
  return !!SpeechRecognition;
}

function setStatus(text) {
  statusEl.textContent = text;
}

function restoreSaved() {
  const saved = localStorage.getItem("transcript-final");
  if (saved && saved.length) {
    finalTranscript = saved;
    finalEl.textContent = finalTranscript;
    setStatus("Catatan terakhir dipulihkan dari penyimpanan.");
  }
}

function scheduleSave() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    localStorage.setItem("transcript-final", finalTranscript);
    saveTimer = null;
  }, 2500);
}

function punctuate(text) {
  let t = (text || "").trim();
  if (!t) return "";
  t = t.charAt(0).toUpperCase() + t.slice(1);
  if (NO_PUNCTUATION_MODE) return t;
  if (!/[.!?]$/.test(t)) t += ".";
  return t;
}

function formatText(text) {
  let t = (text || "").trim();
  if (!t) return "";
  if (NO_SPACE_MODE) {
    // Hilangkan semua whitespace (spasi, tab, newline)
    t = t.replace(/\s+/g, "");
  }
  return t;
}

function rebuildRecognition() {
  if (!supportsWebSpeech()) {
    setStatus("Browser tidak mendukung Web Speech API. Gunakan Chrome.");
    alert(
      "Browser kamu tidak mendukung Web Speech API. Coba gunakan Google Chrome."
    );
    return;
  }
  const wasRunning = running;
  if (recognition) {
    try {
      recognition.onresult = null;
      recognition.onerror = null;
      recognition.onend = null;
      recognition.stop();
    } catch {}
  }
  recognition = new SpeechRecognition();
  recognition.lang = langSel.value || "id-ID";
  recognition.continuous = !!continuousChk.checked;
  recognition.interimResults = true;
  // Minta beberapa alternatif untuk memilih yang paling meyakinkan
  try {
    recognition.maxAlternatives = 5;
  } catch {}

  recognition.onresult = (event) => {
    let interim = "";
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const res = event.results[i];
      // Ambil alternatif dengan confidence tertinggi; jika tidak tersedia, ambil yang terpanjang
      let bestText = "";
      let bestConf = -1;
      for (let j = 0; j < res.length; j++) {
        const alt = res[j];
        const t = alt?.transcript || "";
        const c = typeof alt?.confidence === "number" ? alt.confidence : -1;
        if (c > bestConf || (c === bestConf && t.length > bestText.length)) {
          bestConf = c;
          bestText = t;
        }
      }

      if (res.isFinal) {
        const sentence = punctuate(formatText(bestText));
        finalTranscript += (finalTranscript ? " \n" : "") + sentence;
        finalEl.textContent = finalTranscript;
        scheduleSave();
      } else {
        const piece = formatText(bestText || res[0]?.transcript || "");
        interim += piece; // tanpa spasi di antara potongan
      }
    }
    partialEl.textContent = (NO_SPACE_MODE ? interim : interim.trim()) || "—";
  };

  recognition.onerror = (event) => {
    const err = event.error || "unknown";
    setStatus(`Kesalahan: ${err}`);
    // Jika overheat/"no-speech", coba restart ringan jika diizinkan
    if (autoRestartChk.checked && running) {
      try {
        recognition.stop();
      } catch {}
      if (!restarting) {
        restarting = true;
        setTimeout(() => {
          restarting = false;
          try {
            recognition.start();
            setStatus("Mencoba restart pengenalan...");
          } catch {}
        }, 600);
      }
    }
  };

  recognition.onend = () => {
    setStatus("Pengenalan berhenti.");
    if (autoRestartChk.checked && running) {
      // Chrome kadang auto-stop setelah jeda; kita nyalakan lagi
      try {
        recognition.start();
        setStatus("Mengaktifkan kembali pengenalan...");
      } catch {}
    }
  };

  if (wasRunning) {
    try {
      recognition.start();
    } catch {}
  }
}

function start() {
  if (!supportsWebSpeech()) return;
  if (!recognition) rebuildRecognition();
  if (running) return setStatus("Sudah berjalan.");
  running = true;
  try {
    recognition.start();
    setStatus("Mendengarkan… bicara jelas, hindari noise.");
  } catch (e) {
    setStatus("Gagal mulai: " + (e?.message || e));
    running = false;
  }
}

function stop() {
  running = false;
  if (recognition) {
    try {
      recognition.stop();
    } catch {}
    setStatus("Dihentikan oleh pengguna.");
  }
}

async function copyToClipboard() {
  try {
    await navigator.clipboard.writeText(finalTranscript || "");
    setStatus("Teks disalin ke clipboard.");
  } catch {
    setStatus("Gagal menyalin. Izinkan akses clipboard.");
  }
}

function downloadTxt() {
  const blob = new Blob([finalTranscript || ""], { type: "text/plain" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `catatan-${new Date()
    .toISOString()
    .slice(0, 19)
    .replace(/[:T]/g, "-")}.txt`;
  document.body.appendChild(a);
  a.click();
  URL.revokeObjectURL(a.href);
  a.remove();
  setStatus("Berhasil mengunduh catatan.");
}

function clearAll() {
  finalTranscript = "";
  finalEl.textContent = "(Kosong)";
  partialEl.textContent = "—";
  localStorage.removeItem("transcript-final");
  setStatus("Catatan dibersihkan.");
}

// Event bindings
startBtn.addEventListener("click", start);
stopBtn.addEventListener("click", stop);
copyBtn.addEventListener("click", copyToClipboard);
downloadBtn.addEventListener("click", downloadTxt);
clearBtn.addEventListener("click", clearAll);
langSel.addEventListener("change", () => {
  setStatus("Bahasa diubah ke " + langSel.value + ".");
  rebuildRecognition();
});
continuousChk.addEventListener("change", rebuildRecognition);
autoRestartChk.addEventListener("change", () =>
  setStatus(
    autoRestartChk.checked ? "Auto-restart aktif." : "Auto-restart nonaktif."
  )
);

// Init
restoreSaved();
// Pulihkan mode dari localStorage
try {
  const ns = localStorage.getItem("mode-no-space");
  if (ns !== null) NO_SPACE_MODE = ns === "1";
  const np = localStorage.getItem("mode-no-punct");
  if (np !== null) NO_PUNCTUATION_MODE = np === "1";
  setStatus(
    `Mode: ${NO_SPACE_MODE ? "tanpa spasi" : "dengan spasi"}, ${
      NO_PUNCTUATION_MODE ? "tanpa titik akhir" : "dengan titik"
    }`
  );
} catch {}
rebuildRecognition();

// Keyboard shortcuts: Ctrl+Shift+R start, Ctrl+Shift+S stop
document.addEventListener("keydown", (e) => {
  if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === "r") start();
  if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === "s") stop();
  if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === "u") {
    NO_SPACE_MODE = !NO_SPACE_MODE;
    try {
      localStorage.setItem("mode-no-space", NO_SPACE_MODE ? "1" : "0");
    } catch {}
    setStatus(
      NO_SPACE_MODE
        ? "Mode tanpa spasi diaktifkan."
        : "Mode dengan spasi diaktifkan."
    );
  }
  if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === "p") {
    NO_PUNCTUATION_MODE = !NO_PUNCTUATION_MODE;
    try {
      localStorage.setItem("mode-no-punct", NO_PUNCTUATION_MODE ? "1" : "0");
    } catch {}
    setStatus(
      NO_PUNCTUATION_MODE
        ? "Mode tanpa titik akhir diaktifkan."
        : "Mode dengan titik akhir diaktifkan."
    );
  }
});
