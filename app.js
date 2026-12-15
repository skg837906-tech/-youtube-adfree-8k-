/* ============================================================
   8KTube — 8K / HDR / minimal-buffer YouTube player
   Built on the official YouTube IFrame Player API.
   ============================================================ */

(function () {
  "use strict";

  const STORAGE_KEY = "yt8k_state_v1";
  const QUALITY_LABELS = {
    tiny: "144p", small: "240p", medium: "360p", large: "480p",
    hd720: "720p", hd1080: "1080p", hd1440: "1440p",
    hd2160: "2160p", hd2880: "2880p", highres: "4320p (8K)"
  };

  // ---- DOM ----
  const $ = (id) => document.getElementById(id);
  const urlInput = $("urlInput");
  const loadForm = $("loadForm");
  const addQueueBtn = $("addQueue");
  const overlay = $("overlay");
  const playBtn = $("playBtn");
  const prevBtn = $("prevBtn");
  const nextBtn = $("nextBtn");
  const muteBtn = $("muteBtn");
  const volume = $("volume");
  const seek = $("seek");
  const curTime = $("curTime");
  const durTime = $("durTime");
  const qualitySel = $("quality");
  const loopBtn = $("loopBtn");
  const autoNextBtn = $("autoNext");
  const fsBtn = $("fsBtn");
  const queueList = $("queueList");
  const queueEmpty = $("queueEmpty");
  const clearQueue = $("clearQueue");
  const badge8k = $("badge8k");
  const badgeHdr = $("badgeHdr");
  const badgeRes = $("badgeRes");
  const badgeBuffer = $("badgeBuffer");
  const stState = $("stState");
  const stQual = $("stQual");
  const stBuf = $("stBuf");
  const stLoaded = $("stLoaded");
  const stQueue = $("stQueue");
  const aboutBtn = $("aboutBtn");
  const aboutModal = $("aboutModal");
  const toast = $("toast");

  // ---- State ----
  let player = null;
  let queue = [];          // [{id, title}]
  let currentIndex = -1;
  let loop = false;
  let autoNext = true;
  let seeking = false;
  let qualityPref = "best"; // auto | best | explicit level
  let ticker = null;

  // ---- Helpers ----
  function toastMsg(msg) {
    toast.textContent = msg;
    toast.hidden = false;
    clearTimeout(toast._t);
    toast._t = setTimeout(() => (toast.hidden = true), 2600);
  }

  function fmtTime(s) {
    s = Math.max(0, Math.floor(s || 0));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = s % 60;
    const mm = h ? String(m).padStart(2, "0") : String(m);
    const ss = String(sec).padStart(2, "0");
    return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
  }

  function parseYouTube(input) {
    if (!input) return null;
    input = input.trim();
    const idRe = /^[a-zA-Z0-9_-]{11}$/;
    if (idRe.test(input)) return { id: input };

    let m;
    // youtu.be/ID
    if ((m = input.match(/youtu\.be\/([a-zA-Z0-9_-]{11})/))) return { id: m[1] };
    // watch?v=ID
    if ((m = input.match(/[?&]v=([a-zA-Z0-9_-]{11})/))) return { id: m[1] };
    // /embed/ID or /shorts/ID
    if ((m = input.match(/\/(embed|shorts)\/([a-zA-Z0-9_-]{11})/))) return { id: m[2] };
    // playlist
    if ((m = input.match(/[?&]list=([a-zA-Z0-9_-]+)/))) return { playlist: m[1] };
    // raw 11-char somewhere
    if ((m = input.match(/([a-zA-Z0-9_-]{11})/))) return { id: m[1] };
    return null;
  }

  async function fetchTitle(id) {
    try {
      const res = await fetch(
        `https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${id}&format=json`
      );
      if (res.ok) {
        const data = await res.json();
        return data.title || id;
      }
    } catch (_) { /* CORS or offline — fall back to id */ }
    return id;
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        queue, currentIndex, loop, autoNext, qualityPref,
        volume: +volume.value, muted: false
      }));
    } catch (_) {}
  }

  function loadState() {
    try {
      const s = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
      if (Array.isArray(s.queue)) queue = s.queue;
      if (typeof s.currentIndex === "number") currentIndex = s.currentIndex;
      loop = !!s.loop;
      autoNext = s.autoNext !== false;
      qualityPref = s.qualityPref || "best";
      if (typeof s.volume === "number") volume.value = s.volume;
      qualitySel.value = qualityPref;
      loopBtn.classList.toggle("on", loop);
      autoNextBtn.classList.toggle("on", autoNext);
    } catch (_) {}
  }

  // ---- Quality handling ----
  function qualityToLabel(q) {
    if (!q) return "—";
    const isHdr = /hdr/i.test(q);
    const base = q.replace(/\s*hdr\s*/i, "").trim();
    const lbl = QUALITY_LABELS[base] || base || "—";
    return isHdr ? `${lbl} HDR` : lbl;
  }

  function applyQualityPreference() {
    if (!player || !player.getAvailableQualityLevels) return;
    const levels = player.getAvailableQualityLevels() || [];
    if (!levels.length) return;

    const has8k = levels.some((l) => /highres/i.test(l));
    const hasHdr = levels.some((l) => /hdr/i.test(l));
    badge8k.hidden = !has8k;
    badgeHdr.hidden = !hasHdr;

    let target = null;
    if (qualityPref === "auto") {
      // leave YouTube's adaptive default; just surface the HDR/8K badges
      return;
    } else if (qualityPref === "best") {
      target = pickHighest(levels);
    } else {
      // explicit level: try exact, else fall back to highest available
      target = levels.includes(qualityPref) ? qualityPref : pickHighest(levels);
    }
    // Guard: only (re)set if it actually differs, to avoid change-event loops
    const current = (player.getPlaybackQuality() || "").replace(/\s*hdr/i, "").trim();
    if (target && target.replace(/\s*hdr/i, "").trim() !== current) {
      try { player.setPlaybackQuality(target); } catch (_) {}
    }
  }

  // YouTube order is roughly ascending; pick the last (highest) non-HDR-equivalent
  function pickHighest(levels) {
    const order = ["tiny","small","medium","large","hd720","hd1080","hd1440","hd2160","hd2880","highres"];
    let best = levels[0];
    for (const l of levels) {
      const a = order.indexOf((l || "").replace(/\s*hdr/i, "").trim());
      const b = order.indexOf((best || "").replace(/\s*hdr/i, "").trim());
      if (a > b) best = l;
    }
    return best;
  }

  // ---- Player lifecycle ----
  function createPlayer() {
    player = new YT.Player("player", {
      host: "https://www.youtube-nocookie.com",
      playerVars: {
        autoplay: 0,
        controls: 1,
        rel: 0,
        modestbranding: 1,
        playsinline: 1,
        enablejsapi: 1,
        origin: (window.location.protocol.indexOf("http") === 0 ? window.location.origin : undefined)
      },
      events: {
        onReady: onReady,
        onStateChange: onStateChange,
        onPlaybackQualityChange: onQualityChange,
        onError: onError
      }
    });
  }

  function onReady(e) {
    try { player.setVolume(+volume.value); } catch (_) {}
    if (queue.length && currentIndex >= 0) {
      loadIndex(currentIndex, true);
    }
  }

  function onStateChange(e) {
    const S = YT.PlayerState;
    const map = {
      [S.PLAYING]: "Playing", [S.PAUSED]: "Paused", [S.BUFFERING]: "Buffering",
      [S.ENDED]: "Ended", [S.CUED]: "Cued", [S.VIDEO_CUED]: "Cued"
    };
    stState.textContent = map[e.data] || "—";
    playBtn.textContent = e.data === S.PLAYING ? "❚❚" : "▶";

    if (e.data === S.ENDED) {
      if (loop) {
        try { player.seekTo(0); player.playVideo(); } catch (_) {}
      } else if (autoNext && currentIndex < queue.length - 1) {
        loadIndex(currentIndex + 1);
      }
    }
    if (e.data === S.PLAYING || e.data === S.BUFFERING) {
      overlay.classList.add("hide");
    }
  }

  function onQualityChange() {
    const q = player.getPlaybackQuality();
    const lbl = qualityToLabel(q);
    badgeRes.textContent = lbl;
    stQual.textContent = lbl;
    applyQualityPreference();
  }

  function onError(e) {
    const codes = {
      2: "Invalid video ID.", 5: "HTML5 player error.", 100: "Video not found / private.",
      101: "Owner blocked embedding.", 150: "Owner blocked embedding."
    };
    toastMsg(codes[e.data] || `Player error (${e.data})`);
  }

  // ---- Loading ----
  function loadVideo(id, autoplay) {
    overlay.classList.remove("hide");
    try {
      if (autoplay) player.loadVideoById(id);
      else player.cueVideoById(id);
    } catch (_) {
      // player not ready yet — cue via API once ready
    }
    stState.textContent = "Loading…";
    applyQualityPreference();
  }

  function loadIndex(i, autoplay) {
    if (i < 0 || i >= queue.length) return;
    currentIndex = i;
    const item = queue[i];
    loadVideo(item.id, autoplay !== false);
    renderQueue();
    saveState();
  }

  async function handleLoad(autoplay) {
    const parsed = parseYouTube(urlInput.value);
    if (!parsed) { toastMsg("Couldn't find a YouTube video ID in that."); return; }
    if (parsed.playlist) {
      toastMsg("Playlist URLs: add individual videos with + Queue, or paste a single video link.");
      return;
    }
    const id = parsed.id;
    // Replace if already in queue, else add
    let idx = queue.findIndex((q) => q.id === id);
    if (idx === -1) {
      const title = await fetchTitle(id);
      queue.push({ id, title });
      idx = queue.length - 1;
    }
    currentIndex = idx;
    loadIndex(idx, autoplay);
    renderQueue();
    saveState();
    urlInput.select();
  }

  async function handleAddQueue() {
    const parsed = parseYouTube(urlInput.value);
    if (!parsed || parsed.playlist) { toastMsg("Paste a single video link to queue it."); return; }
    if (queue.some((q) => q.id === parsed.id)) { toastMsg("Already in queue."); return; }
    const title = await fetchTitle(parsed.id);
    queue.push({ id: parsed.id, title });
    if (currentIndex === -1) currentIndex = 0;
    renderQueue();
    saveState();
    toastMsg("Added to queue.");
    urlInput.select();
  }

  // ---- Queue UI ----
  function renderQueue() {
    queueList.innerHTML = "";
    queueEmpty.hidden = queue.length > 0;
    stQueue.textContent = String(queue.length);
    queue.forEach((item, i) => {
      const li = document.createElement("li");
      if (i === currentIndex) li.classList.add("active");
      li.innerHTML = `
        <span class="idx">${i + 1}</span>
        <span class="title" title="${escapeHtml(item.title)}">${escapeHtml(item.title)}</span>
        <button class="rm" title="Remove" data-i="${i}">×</button>`;
      li.addEventListener("click", (ev) => {
        if (ev.target.classList.contains("rm")) return;
        loadIndex(i);
      });
      li.querySelector(".rm").addEventListener("click", (ev) => {
        ev.stopPropagation();
        removeFromQueue(i);
      });
      queueList.appendChild(li);
    });
  }

  function removeFromQueue(i) {
    queue.splice(i, 1);
    if (currentIndex === i) currentIndex = Math.min(i, queue.length - 1);
    else if (currentIndex > i) currentIndex--;
    if (!queue.length) currentIndex = -1;
    renderQueue();
    saveState();
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  // ---- Live stats ticker ----
  function startTicker() {
    if (ticker) return;
    ticker = setInterval(() => {
      if (!player || !player.getDuration) return;
      const dur = player.getDuration() || 0;
      const cur = player.getCurrentTime() || 0;
      const frac = player.getVideoLoadedFraction() || 0;

      if (!seeking) seek.value = dur ? Math.round((cur / dur) * 1000) : 0;
      curTime.textContent = fmtTime(cur);
      durTime.textContent = fmtTime(dur);

      // buffered seconds ahead of playhead
      const buffered = (frac * dur) - cur;
      badgeBuffer.textContent = `BUF ${Math.max(0, Math.round(buffered))}s`;
      const bufPct = Math.round(frac * 100);
      stBuf.textContent = bufPct + "%";
      stLoaded.textContent = frac.toFixed(1) + "×";

      // color the buffer badge by health
      const healthy = buffered > 8;
      badgeBuffer.style.color = healthy ? "var(--good)" : (buffered > 2 ? "var(--warn)" : "var(--bad)");
      badgeBuffer.style.background = healthy ? "rgba(43,213,118,0.15)" : "rgba(255,77,77,0.15)";
    }, 500);
  }

  // ---- Controls wiring ----
  function bind() {
    loadForm.addEventListener("submit", (e) => { e.preventDefault(); handleLoad(true); });
    addQueueBtn.addEventListener("click", handleAddQueue);

    playBtn.addEventListener("click", () => {
      if (!player) return;
      const S = YT.PlayerState;
      if (player.getPlayerState() === S.PLAYING) player.pauseVideo();
      else player.playVideo();
    });
    prevBtn.addEventListener("click", () => loadIndex(Math.max(0, currentIndex - 1)));
    nextBtn.addEventListener("click", () => loadIndex(Math.min(queue.length - 1, currentIndex + 1)));

    muteBtn.addEventListener("click", () => {
      if (!player) return;
      if (player.isMuted()) { player.unMute(); muteBtn.textContent = "🔊"; }
      else { player.mute(); muteBtn.textContent = "🔇"; }
    });
    volume.addEventListener("input", () => {
      if (!player) return;
      player.setVolume(+volume.value);
      if (+volume.value > 0 && player.isMuted()) { player.unMute(); muteBtn.textContent = "🔊"; }
      saveState();
    });

    seek.addEventListener("input", () => { seeking = true; });
    seek.addEventListener("change", () => {
      seeking = false;
      const dur = player.getDuration() || 0;
      player.seekTo((seek.value / 1000) * dur, true);
    });

    qualitySel.addEventListener("change", () => {
      qualityPref = qualitySel.value;
      applyQualityPreference();
      saveState();
      toastMsg(qualityPref === "auto" ? "Quality: Auto" : `Quality: ${qualitySel.options[qualitySel.selectedIndex].text}`);
    });

    loopBtn.addEventListener("click", () => { loop = !loop; loopBtn.classList.toggle("on", loop); saveState(); });
    autoNextBtn.addEventListener("click", () => { autoNext = !autoNext; autoNextBtn.classList.toggle("on", autoNext); saveState(); });

    fsBtn.addEventListener("click", () => {
      const iframe = player && player.getIframe && player.getIframe();
      const el = iframe || document.querySelector(".player-shell");
      if (!document.fullscreenElement) el.requestFullscreen && el.requestFullscreen();
      else document.exitFullscreen && document.exitFullscreen();
    });

    clearQueue.addEventListener("click", () => {
      queue = []; currentIndex = -1; renderQueue(); saveState();
      toastMsg("Queue cleared.");
    });

    // About modal
    aboutBtn.addEventListener("click", () => (aboutModal.hidden = false));
    $("closeAbout").addEventListener("click", () => (aboutModal.hidden = true));
    $("gotIt").addEventListener("click", () => (aboutModal.hidden = true));
    aboutModal.addEventListener("click", (e) => { if (e.target === aboutModal) aboutModal.hidden = true; });

    // Keyboard shortcuts (ignored while typing)
    document.addEventListener("keydown", (e) => {
      if (e.target.matches("input, select, textarea")) return;
      const S = YT.PlayerState;
      switch (e.key) {
        case " ": case "k":
          e.preventDefault();
          if (player) {
            if (player.getPlayerState() === S.PLAYING) player.pauseVideo(); else player.playVideo();
          }
          break;
        case "ArrowRight":
          if (player) player.seekTo(player.getCurrentTime() + (e.shiftKey ? 10 : 5), true);
          break;
        case "ArrowLeft":
          if (player) player.seekTo(Math.max(0, player.getCurrentTime() - (e.shiftKey ? 10 : 5)), true);
          break;
        case "ArrowUp":
          e.preventDefault();
          volume.value = Math.min(100, +volume.value + 5);
          if (player) player.setVolume(+volume.value);
          break;
        case "ArrowDown":
          e.preventDefault();
          volume.value = Math.max(0, +volume.value - 5);
          if (player) player.setVolume(+volume.value);
          break;
        case "m": if (player) (player.isMuted() ? player.unMute() : player.mute()); break;
        case "f": fsBtn.click(); break;
        case "l": loopBtn.click(); break;
        case "n": nextBtn.click(); break;
        case "p": prevBtn.click(); break;
      }
    });

    // Auto-paste from clipboard on focus (best-effort)
    urlInput.addEventListener("focus", async () => {
      try {
        const text = await navigator.clipboard.readText();
        if (text && parseYouTube(text) && !urlInput.value) urlInput.value = text;
      } catch (_) {}
    });
  }

  // ---- Init ----
  window.onYouTubeIframeAPIReady = function () {
    createPlayer();
    startTicker();
  };

  document.addEventListener("DOMContentLoaded", () => {
    loadState();
    renderQueue();
    bind();
    // If API already loaded (cached), bootstrap now
    if (window.YT && window.YT.Player) window.onYouTubeIframeAPIReady();
  });
})();
