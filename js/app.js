/* notimposible — logika aplikasi
   Alur: pilih/ambil topik acak -> riset 10 menit -> rekam 1-2 menit -> simpan ke riwayat lokal. */

"use strict";

/* ---------- konstanta & state ---------- */

const FOCUS_MS = 10 * 60 * 1000;
const MAX_REC_MS = 2 * 60 * 1000;
const RING_C = 2 * Math.PI * 126;

const state = {
  category: null,   // kategori aktif (null = acak dari semua)
  topic: null,
  topicId: null,
  topicIdx: null,
  session: null,    // { paused, remaining, endsAt }
  timerId: null,
  recorder: null,
  chunks: [],
  stream: null,
  recStart: 0,
  recDurationSec: 0,
  recTimerId: null,
  blob: null,
  playbackUrl: null,
  savedSession: null,
};

/* ---------- util ---------- */

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));

function fmtClock(ms) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

function fmtDate(iso) {
  return new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));
}

function slug(s) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 48);
}

function uid() {
  return crypto.randomUUID ? crypto.randomUUID() : `s-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function show(id) {
  $$(".screen").forEach((s) => { s.hidden = s.id !== id; });
  window.scrollTo(0, 0);
}

/* ---------- audio (opsional) ---------- */

let audioCtx = null;
function beep(freq = 880, dur = 0.09, delay = 0) {
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const t = audioCtx.currentTime + delay;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = "sine";
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.exponentialRampToValueAtTime(0.16, t + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain).connect(audioCtx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.03);
  } catch (e) { /* audio boleh gagal diam-diam */ }
}

function soundTimeUp() { [0, 0.2, 0.4].forEach((d, i) => beep(920 + i * 70, 0.13, d)); }
function soundSaved() { beep(660, 0.1, 0); beep(990, 0.14, 0.12); }

function flash(title, sub) {
  const f = $("#flash");
  $("#flash-title").textContent = title;
  $("#flash-sub").textContent = sub;
  f.hidden = false;
  requestAnimationFrame(() => f.classList.add("show"));
  setTimeout(() => {
    f.classList.remove("show");
    setTimeout(() => { f.hidden = true; }, 320);
  }, 1400);
}

/* ---------- topik ---------- */

function pickRandomTopic() {
  const cat = state.category || CATEGORIES[Math.floor(Math.random() * CATEGORIES.length)];
  let idx = Math.floor(Math.random() * cat.topics.length);
  if (cat.topics.length > 1 && state.topicId === `${cat.id}:${idx}`) {
    idx = (idx + 1 + Math.floor(Math.random() * (cat.topics.length - 1))) % cat.topics.length;
  }
  return { cat, topic: cat.topics[idx], idx };
}

function openTopic() {
  const { cat, topic, idx } = pickRandomTopic();
  state.category = cat;
  state.topic = topic;
  state.topicIdx = idx;
  state.topicId = `${cat.id}:${idx}`;
  renderTopic();
  show("screen-topic");
}

function setBadge(el, cat) {
  el.style.setProperty("--badge-c", cat.color);
  el.innerHTML = `<i class="ph ${cat.icon}"></i>${cat.name}`;
}

function researchLinks(topic) {
  const q = encodeURIComponent(topic.t);
  return [
    { label: "Wikipedia", icon: "ph-globe-simple", url: `https://id.wikipedia.org/w/index.php?search=${q}` },
    { label: "Google", icon: "ph-magnifying-glass", url: `https://www.google.com/search?q=${q}` },
    { label: "YouTube", icon: "ph-play-circle", url: `https://www.youtube.com/results?search_query=${q}` },
  ];
}

function renderLinks(el, topic) {
  el.innerHTML = researchLinks(topic)
    .map((l) => `<a class="chip" href="${l.url}" target="_blank" rel="noopener"><i class="ph ${l.icon}"></i>${l.label}</a>`)
    .join("");
}

function renderTopic() {
  setBadge($("#topic-badge"), state.category);
  $("#topic-title").textContent = state.topic.t;
  $("#topic-hint").textContent = state.topic.h;
  renderLinks($("#topic-links"), state.topic);
}

/* ---------- fokus / timer ---------- */

function startFocus() {
  state.session = { paused: false, remaining: FOCUS_MS, endsAt: Date.now() + FOCUS_MS };
  setBadge($("#focus-badge"), state.category);
  renderLinks($("#focus-links"), state.topic);
  $("#focus-notes").value = localStorage.getItem(`note:${state.topicId}`) || "";
  $("#timer-status").textContent = "Riset sekarang: baca, catat, pahami";
  $("#timer-digits").classList.remove("ending");
  updatePauseBtn();
  show("screen-focus");
  clearInterval(state.timerId);
  state.timerId = setInterval(tick, 250);
  tick();
}

function tick() {
  const s = state.session;
  if (!s) return;
  const remaining = s.paused ? s.remaining : Math.max(0, s.endsAt - Date.now());
  s.remaining = remaining;
  $("#timer-digits").textContent = fmtClock(remaining);
  $("#ring-progress").style.strokeDashoffset = String(RING_C * (1 - remaining / FOCUS_MS));
  const status = $("#timer-status");
  const digits = $("#timer-digits");
  if (s.paused) {
    digits.classList.remove("ending");
    status.textContent = "Dijeda. Tarik napas, lanjut kapan saja.";
  } else if (remaining <= 0) {
    timeUp();
  } else if (remaining <= 60000) {
    digits.classList.add("ending");
    status.textContent = "Menit terakhir. Rangkum poin utamamu.";
  } else {
    status.textContent = "Riset sekarang: baca, catat, pahami";
  }
}

function timeUp() {
  clearInterval(state.timerId);
  state.timerId = null;
  state.session = null;
  soundTimeUp();
  flash("Waktu habis!", "Sekarang jelaskan apa yang kamu pahami");
  setTimeout(goRecord, 1400);
}

function updatePauseBtn() {
  const s = state.session;
  if (!s) return;
  $("#btn-pause").innerHTML = s.paused
    ? '<i class="ph ph-play"></i>Lanjut'
    : '<i class="ph ph-pause"></i>Jeda';
}

function endFocus(forced) {
  clearInterval(state.timerId);
  state.timerId = null;
  state.session = null;
  if (forced) goRecord();
}

/* ---------- rekam ---------- */

function goRecord() {
  setBadge($("#record-badge"), state.category);
  $("#record-topic").textContent = state.topic.t;
  resetRecordUI();
  show("screen-record");
  startCamera();
}

function resetRecordUI() {
  state.chunks = [];
  state.blob = null;
  state.recorder = null;
  state.recDurationSec = 0;
  $("#rec-hud").hidden = true;
  $("#rec-progress-fill").style.width = "0%";
  $("#rec-elapsed").textContent = "0:00";
  $("#rec-controls").hidden = false;
  $("#btn-record").hidden = false;
  $("#btn-stop").hidden = true;
  $("#rec-review").hidden = true;
  $("#rec-error").hidden = true;
  $("#rec-note").hidden = false;
  $("#cam-preview").hidden = false;
  if (state.playbackUrl) {
    URL.revokeObjectURL(state.playbackUrl);
    state.playbackUrl = null;
  }
  $("#playback").removeAttribute("src");
}

function showRecError(msg) {
  $("#rec-error-msg").textContent = msg;
  $("#rec-error").hidden = false;
  $("#cam-preview").hidden = true;
  $("#btn-record").disabled = true;
}

function stopCamera() {
  if (state.stream) {
    state.stream.getTracks().forEach((t) => t.stop());
    state.stream = null;
  }
}

async function startCamera() {
  stopCamera();
  $("#btn-record").disabled = false;
  $("#rec-error").hidden = true;
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    showRecError(
      window.isSecureContext
        ? "Browser ini tidak mendukung akses kamera."
        : "Kamera butuh konteks aman. Buka lewat http://localhost atau https, bukan langsung dari file HTML."
    );
    return;
  }
  try {
    state.stream = await navigator.mediaDevices.getUserMedia({
      video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: "user" },
      audio: true,
    });
    $("#cam-preview").srcObject = state.stream;
  } catch (err) {
    const map = {
      NotAllowedError: "Akses kamera atau mikrofon ditolak. Izinkan akses di pengaturan browser, lalu coba lagi.",
      NotFoundError: "Kamera tidak ditemukan di perangkat ini.",
      NotReadableError: "Kamera sedang dipakai aplikasi lain. Tutup aplikasinya, lalu coba lagi.",
    };
    showRecError(map[err.name] || `Gagal membuka kamera: ${err.message}`);
  }
}

function pickMime() {
  const cands = ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm", "video/mp4"];
  return window.MediaRecorder ? cands.find((c) => MediaRecorder.isTypeSupported(c)) || "" : "";
}

function startRecording() {
  if (!state.stream) { startCamera(); return; }
  const mime = pickMime();
  try {
    state.recorder = new MediaRecorder(
      state.stream,
      mime ? { mimeType: mime, videoBitsPerSecond: 2500000, audioBitsPerSecond: 128000 } : undefined
    );
  } catch (e) {
    showRecError(`Perekaman tidak didukung browser ini: ${e.message}`);
    return;
  }
  state.chunks = [];
  state.recorder.ondataavailable = (e) => { if (e.data && e.data.size) state.chunks.push(e.data); };
  state.recorder.onstop = finishRecording;
  state.recorder.start(500);
  state.recStart = Date.now();
  $("#btn-record").hidden = true;
  $("#btn-stop").hidden = false;
  $("#rec-hud").hidden = false;
  clearInterval(state.recTimerId);
  state.recTimerId = setInterval(updateRecElapsed, 250);
  updateRecElapsed();
}

function updateRecElapsed() {
  const ms = Date.now() - state.recStart;
  $("#rec-elapsed").textContent = fmtClock(ms);
  $("#rec-progress-fill").style.width = `${Math.min(100, (ms / MAX_REC_MS) * 100)}%`;
  if (ms >= MAX_REC_MS) stopRecording();
}

function stopRecording() {
  clearInterval(state.recTimerId);
  state.recTimerId = null;
  if (state.recorder && state.recorder.state !== "inactive") state.recorder.stop();
}

function finishRecording() {
  state.blob = new Blob(state.chunks, { type: (state.recorder && state.recorder.mimeType) || "video/webm" });
  state.recDurationSec = Math.round((Date.now() - state.recStart) / 1000);
  stopCamera();
  $("#cam-preview").srcObject = null;
  $("#cam-preview").hidden = true;
  $("#rec-hud").hidden = true;
  $("#rec-progress-fill").style.width = "100%";
  $("#rec-controls").hidden = true;
  $("#rec-note").hidden = true;
  if (state.playbackUrl) URL.revokeObjectURL(state.playbackUrl);
  state.playbackUrl = URL.createObjectURL(state.blob);
  $("#playback").src = state.playbackUrl;
  $("#rec-review").hidden = false;
  beep(700, 0.09);
}

/* ---------- simpan & selesai ---------- */

async function saveSession(withVideo) {
  const s = {
    id: uid(),
    topicId: state.topicId,
    topicTitle: state.topic.t,
    categoryId: state.category.id,
    categoryName: state.category.name,
    categoryIcon: state.category.icon,
    categoryColor: state.category.color,
    createdAt: new Date().toISOString(),
    durationSec: withVideo ? state.recDurationSec : null,
    mime: withVideo ? state.blob.type : null,
    blob: withVideo ? state.blob : null,
  };
  try {
    await dbAdd(s);
  } catch (e) {
    alert(`Gagal menyimpan sesi: ${e}`);
    return;
  }
  state.savedSession = s;
  if (withVideo) soundSaved();
  renderDone();
  refreshCounts();
  show("screen-done");
}

function renderDone() {
  const s = state.savedSession;
  $("#done-meta").textContent = s.blob
    ? `${s.categoryName} · ${s.topicTitle} · rekaman ${fmtClock((s.durationSec || 0) * 1000)}`
    : `${s.categoryName} · ${s.topicTitle} · disimpan tanpa rekaman`;
  $("#btn-download").hidden = !s.blob;
}

function downloadSession(s) {
  if (!s.blob) return;
  const url = URL.createObjectURL(s.blob);
  const a = document.createElement("a");
  const d = new Date(s.createdAt);
  const ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
  a.href = url;
  a.download = `notimposible-${slug(s.topicTitle)}-${ymd}.${s.mime && s.mime.includes("mp4") ? "mp4" : "webm"}`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

/* ---------- riwayat ---------- */

function histCard(s) {
  const card = document.createElement("article");
  card.className = "hist-card";
  card.innerHTML = `
    <div class="hist-meta">
      <span class="badge" style="--badge-c:${s.categoryColor}"><i class="ph ${s.categoryIcon}"></i>${s.categoryName}</span>
      <span class="hist-date">${fmtDate(s.createdAt)}</span>
      <span class="hist-dur">${s.durationSec ? `<i class="ph ph-timer"></i>${fmtClock(s.durationSec * 1000)}` : "tanpa rekaman"}</span>
    </div>
    <h3 class="hist-title">${s.topicTitle}</h3>
    <div class="hist-actions">
      ${s.blob ? '<button class="btn btn-ghost btn-sm hist-play"><i class="ph ph-play"></i>Putar</button>' : ""}
      ${s.blob ? '<button class="btn btn-ghost btn-sm hist-dl"><i class="ph ph-download-simple"></i>Unduh</button>' : ""}
      <button class="btn btn-ghost btn-sm hist-del"><i class="ph ph-trash-simple"></i>Hapus</button>
    </div>
    <div class="hist-video" hidden></div>`;

  const videoBox = $(".hist-video", card);
  if (s.blob) {
    $(".hist-play", card).addEventListener("click", () => {
      if (videoBox.hidden) {
        const url = URL.createObjectURL(s.blob);
        videoBox.innerHTML = `<video controls playsinline src="${url}"></video>`;
        videoBox.hidden = false;
        $(".hist-play", card).innerHTML = '<i class="ph ph-x"></i>Tutup';
      } else {
        const v = $("video", videoBox);
        if (v) URL.revokeObjectURL(v.src);
        videoBox.innerHTML = "";
        videoBox.hidden = true;
        $(".hist-play", card).innerHTML = '<i class="ph ph-play"></i>Putar';
      }
    });
    $(".hist-dl", card).addEventListener("click", () => downloadSession(s));
  }
  $(".hist-del", card).addEventListener("click", async () => {
    if (!confirm(`Hapus sesi "${s.topicTitle}"?`)) return;
    await dbDelete(s.id);
    refreshCounts();
    renderHistory();
  });
  return card;
}

async function renderHistory() {
  const items = (await dbAll()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  $("#hist-count").textContent = items.length ? `${items.length} sesi tersimpan` : "";
  const list = $("#hist-list");
  list.innerHTML = "";
  if (!items.length) {
    const empty = document.createElement("div");
    empty.className = "hist-empty";
    empty.innerHTML = `
      <i class="ph ph-video-camera"></i>
      <p>Belum ada sesi.<br>Selesaikan satu riset, lalu rekam penjelasanmu.</p>
      <button class="btn btn-primary" id="hist-start"><i class="ph ph-shuffle"></i>Ambil Topik Pertama</button>`;
    list.appendChild(empty);
    $("#hist-start").addEventListener("click", () => { state.category = null; openTopic(); });
    return;
  }
  items.forEach((s) => list.appendChild(histCard(s)));
}

/* ---------- hitungan kecil ---------- */

async function refreshCounts() {
  const n = await dbCount();
  const navCount = $("#nav-count");
  const heroStat = $("#hero-stat");
  navCount.hidden = n === 0;
  navCount.textContent = n;
  heroStat.hidden = n === 0;
  heroStat.textContent = `${n} sesi terekam di perangkat ini`;
}

/* ---------- beranda ---------- */

function buildCatGrid() {
  const grid = $("#cat-grid");
  $("#step-desc-topics").textContent = `${TOTAL_TOPICS} topik, 8 kategori`;
  $("#section-note-topics").textContent = `${CATEGORIES.length} kategori · ${TOTAL_TOPICS} topik`;
  CATEGORIES.forEach((cat) => {
    const b = document.createElement("button");
    b.className = "cat-card";
    b.style.setProperty("--cat-c", cat.color);
    b.innerHTML = `
      <span class="cat-icon"><i class="ph ${cat.icon}"></i></span>
      <span class="cat-name">${cat.name}</span>
      <span class="cat-blurb">${cat.blurb}</span>
      <span class="cat-count">${cat.topics.length} topik</span>`;
    b.addEventListener("click", () => { state.category = cat; openTopic(); });
    grid.appendChild(b);
  });
}

/* ---------- event wiring ---------- */

function bind() {
  $$("[data-nav]").forEach((el) =>
    el.addEventListener("click", (e) => {
      e.preventDefault();
      const target = el.getAttribute("data-nav");
      if (target === "home") show("screen-home");
      if (target === "history") { renderHistory(); show("screen-history"); }
    })
  );

  $("#btn-random-all").addEventListener("click", () => { state.category = null; openTopic(); });
  $("#btn-start-timer").addEventListener("click", startFocus);
  $("#btn-reroll").addEventListener("click", openTopic);

  $("#btn-pause").addEventListener("click", () => {
    const s = state.session;
    if (!s) return;
    if (s.paused) {
      s.endsAt = Date.now() + s.remaining;
      s.paused = false;
    } else {
      s.paused = true;
    }
    updatePauseBtn();
    tick();
  });

  $("#btn-cancel-session").addEventListener("click", () => {
    if (confirm("Batalkan sesi riset ini?")) endFocus(false);
    if (!state.session) show("screen-home");
  });

  $("#btn-end-early").addEventListener("click", () => endFocus(true));

  $("#focus-notes").addEventListener("input", (e) => {
    localStorage.setItem(`note:${state.topicId}`, e.target.value);
  });

  $("#btn-record").addEventListener("click", startRecording);
  $("#btn-stop").addEventListener("click", stopRecording);
  $("#btn-cam-retry").addEventListener("click", startCamera);
  $("#btn-save-novideo").addEventListener("click", () => saveSession(false));
  $("#btn-rerecord").addEventListener("click", () => { resetRecordUI(); startCamera(); });
  $("#btn-save").addEventListener("click", () => saveSession(true));

  $("#btn-next-topic").addEventListener("click", openTopic);
  $("#btn-download").addEventListener("click", () => downloadSession(state.savedSession));

  window.addEventListener("beforeunload", (e) => {
    if (state.recorder && state.recorder.state === "recording") {
      e.preventDefault();
      e.returnValue = "";
    }
  });
}

/* ---------- init ---------- */

buildCatGrid();
bind();
refreshCounts();
show("screen-home");
