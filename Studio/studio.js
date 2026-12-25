"use strict";
const $ = (s) => document.querySelector(s);
const all = (s) => [...document.querySelectorAll(s)];
const popup = $("#popup");
const storageKey = "howard-skit-studio-v1";
const statusNames = {
  draft: "Script only",
  review: "Needs review",
  retake: "Retake",
  ready: "Ready",
  posted: "Posted",
};
const colors = {
  draft: "#a8a7bc",
  review: "#f8bc59",
  retake: "#ff7682",
  ready: "#80dca4",
  posted: "#8db6ff",
};
const sections = {
  all: "All skits",
  favorite: "Favorites",
  multi: "Multiple takes",
  board: "Review board",
  archive: "Archived",
  ...statusNames,
};
const features = [
  ["s6", "“Okay. Walk me through what happens next.”", "7%"],
  ["s92", "“What are you going to do with yours?”", "25%"],
  ["s81", "“Are you sure Greg can’t hear us?”", "30%"],
  ["s76", "“What’d they get this time?”", "66%"],
  ["s74", "“Was it Greg?”", "10%"],
  ["s69", "“Did anybody ask where I was?”", "8%"],
  ["s64", "“And what did you say?”", "7%"],
  ["s55", "“I want your honest opinion.”", "16%"],
  ["s46", "“I’ve already walked four miles today.”", "12%"],
  ["s40", "“Sarah, how old is he now?”", "12%"],
  ["s41", "“Howard, can you keep a secret?”", "23%"],
  ["s3", "“I did once.”", "40%"],
  ["s9", "“I didn’t say that.”", "35%"],
];
const order = [
  92, 97, 96, 95, 94, 93, 91, 90, 89, 88, 87, 86, 85, 84, 83, 82, 81, 80, 79, 78, 77, 76, 75, 74, 73, 72, 71, 70, 69, 68, 67, 66, 65, 64, 63, 62, 50, 61, 60, 59, 58, 57, 56, 55, 54, 53, 52, 51, 46, 45, 47, 48, 49, 40, 41, 42, 43, 44, 1, 8, 19, 9, 15, 4, 3, 27, 18, 24, 2, 37, 5, 6, 7, 10, 20, 25, 38, 13, 26, 17, 16, 14, 21, 23, 22, 31, 35,
  32, 39, 11, 12, 28, 29, 30, 33, 34, 36,
].map((n) => "s" + n);
const reduced = matchMedia("(prefers-reduced-motion:reduce)");
const initialFavorites = new Set(["s6", "s3", "s2", "s8", "s27", "s40", "s41"]);
const withFavorites = (s) => ({ ...s, favorite: s.favorite ?? initialFavorites.has(s.id) });
let current = location.hash === "#favorites" ? "favorite" : "all",
  layout = "grid",
  query = "",
  filterStatus = "",
  filterSection = "",
  onlyVideo = false;
// Keep the complete source catalog available for older backups.
const retiredSkits = new Set([7,11,12,14,15,28,29,30,31,32,33,34,35,36,38,39].map(n => "s" + n));
const retiredTakes = new Set(["12", "32", "33"]);
function dashboardItems(rows) {
  return rows.filter(s => !retiredSkits.has(s.id)).map(s => {
    if (!s.takes.some(t => retiredTakes.has(t.id))) return s;
    const takes = s.takes.filter(t => !retiredTakes.has(t.id));
    return {...s, takes, pick: retiredTakes.has(s.pick) ? takes[0]?.id : s.pick};
  });
}
let items = dashboardItems(catalog).map(withFavorites),
  featured = 0,
  paused = reduced.matches,
  db,
  preview,
  previewTimer,
  toastTimer;
let activeId = "",
  activeTake = "",
  mode = "",
  dragging = "",
  busy = false;
const urls = new Map();
const item = (id) => items.find((s) => s.id === id);
const primary = (s) => s.takes.find((t) => t.id === s.pick) || s.takes[0];
const escapeHTML = (t) =>
  String(t ?? "").replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
  );
const esc = escapeHTML;
const icon = (name, cls = "") =>
  `<svg viewBox="0 0 24 24" aria-hidden="true" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" fill="none" class="${cls}">${iconData[
    name
  ]
    .map(
      ([shape, props]) =>
        `<${shape} ${Object.entries(props)
          .map(([k, v]) => `${k}="${v}"`)
          .join(" ")}/>`,
    )
    .join("")}</svg>`;
const mark = (name, act, label, style = "") =>
  `<button type="button" class="icon ${style}" data-action="${act}" aria-label="${esc(label)}" title="${esc(label)}">${icon(name)}</button>`;
const dot = (key) => `<i class="dot" style="--dot:${colors[key]}"></i>`;
const option = (value, label, selected) =>
  `<option value="${esc(value)}"${value === selected ? " selected" : ""}>${esc(label)}</option>`;
const statuses = (selected) =>
  Object.entries(statusNames)
    .map(([k, v]) => option(k, v, selected))
    .join("");
const heart = (s) =>
  mark(
    "Heart",
    "like",
    s.favorite ? "Remove favorite" : "Add to favorites",
    (s.favorite ? "liked " : "") + "heart glass",
  );
const frame = (t) => t.blob ? t.poster : `Studio/frames/${t.id}.jpg` + (t.id === "7" ? "?v=bullets2" : "");
document.addEventListener("error", ({target: img}) => {
  if (!(img instanceof HTMLImageElement) || !img.closest(".cover, #hero") || img.dataset.retried || !img.src.includes("/Studio/frames/")) return;
  img.dataset.retried = "true";
  const url = new URL(img.src);
  url.searchParams.set("retry", Date.now());
  img.src = url.href;
}, true);
const videoUrl = (t) => {
  if (!t.blob) return "Videos/" + encodeURIComponent(t.name);
  if (!urls.has(t.id)) urls.set(t.id, URL.createObjectURL(t.blob));
  return urls.get(t.id);
};
const duration = (t) =>
  `${Math.floor(Math.round(t.duration) / 60)}:${String(Math.round(t.duration) % 60).padStart(2, "0")}`;
const lastDate = (s) => Math.max(s.created || 0, ...s.takes.map((t) => t.date || 0));
function notice(msg) {
  const zone = popup.open ? $("#notice") : $("#toast");
  if (!zone) return;
  zone.textContent = msg;
  zone.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    zone.classList.remove("show");
    zone.textContent = "";
  }, 3600);
}
function fail(err) {
  const message =
    err.name === "QuotaExceededError"
      ? "Storage is full. Back up your library before adding more clips."
      : err.message || "Could not save changes.";
  notice(message);
}
function initStore() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(storageKey, 1);
    req.onupgradeneeded = () => req.result.createObjectStore("skits", { keyPath: "id" });
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      db = req.result;
      const tx = db.transaction("skits");
      const read = tx.objectStore("skits").getAll();
      read.onsuccess = () => resolve(read.result);
      read.onerror = () => reject(read.error);
    };
  });
}
function applyUpdates(changes) {
  const map = new Map(items.map((s) => [s.id, s]));
  dashboardItems(changes).forEach((s) => map.set(s.id, s));
  items = [...map.values()];
}
async function save(changes) {
  if (!db) throw Error("Local saving is unavailable. Open this file in Chrome or Edge.");
  await new Promise((resolve, reject) => {
    const tx = db.transaction("skits", "readwrite");
    tx.oncomplete = resolve;
    tx.onabort = () => reject(tx.error || Error("Save interrupted."));
    const store = tx.objectStore("skits");
    for (const s of changes) store.put(s);
  });
  applyUpdates(changes);
  refresh();
}
const patch = (id, values) => save([{ ...item(id), ...values }]);
function matchesPage(s, page) {
  if (page === "archive") return !!s.archived;
  if (s.archived) return false;
  if (page === "favorite") return !!s.favorite;
  if (page === "multi") return s.takes.length > 1;
  return page === "all" || page === "board" || page === s.status;
}
function sidebar() {
  const active = items.filter((s) => !s.archived);
  const videos = active.flatMap((s) => s.takes);
  const seconds = Math.round(videos.reduce((sum, t) => sum + t.duration, 0));
  $("#summary").innerHTML = [
    active.length + " skits",
    videos.length + " videos",
    Math.floor(seconds / 60) + "m " + String(seconds % 60).padStart(2, "0") + "s total",
  ].join("<span></span>");
  function nav(k, symbol) {
    const count = items.filter((s) => matchesPage(s, k)).length;
    return `<button class="nav ${current === k ? "selected" : ""}" data-page="${k}">${symbol ? icon(symbol) : dot(k)}${sections[k]}${k === "board" ? "" : `<span class="count">${count}</span>`}</button>`;
  }
  $("#navigation").innerHTML =
    `<div class="label">Workspace</div>${nav("all", "LayoutGrid")}${nav("favorite", "Heart")}${nav("multi", "Layers")}${nav("board", "Columns3")}<div class="label">Production</div>${Object.keys(
      statusNames,
    )
      .map((k) => nav(k))
      .join("")}${items.some((s) => s.archived) ? nav("archive", "Archive") : ""}`;
}
function setPage(k) {
  if (location.protocol !== "file:" && (k === "favorite" || location.hash === "#favorites")) {
    const url = new URL(location.href);
    url.hash = k === "favorite" ? "favorites" : "";
    history.replaceState(null, "", url.href);
  }
  current = k;
  query = "";
  filterStatus = "";
  filterSection = "";
  onlyVideo = false;
  $("#search").value = "";
  $("#filters").hidden = true;
  document.body.classList.remove("menu-open");
  refresh();
  window.scrollTo(0, 0);
}
function spotlight() {
  const hero = $("#hero");
  const picks = features.filter(([id]) => !item(id)?.archived);
  const visible =
    current === "all" && !query && !filterStatus && !filterSection && !onlyVideo && picks.length > 0;
  hero.hidden = !visible;
  if (!visible) {
    hero.innerHTML = "";
    delete hero.dataset.clip;
    return;
  }
  featured = (featured + picks.length) % picks.length;
  const [id, line, focus] = picks[featured],
    s = item(id),
    t = primary(s);
  if (hero.dataset.clip === id + t.id) return;
  hero.dataset.clip = id + t.id;
  hero.innerHTML = `<div class="scene" data-id="${id}" style="--focus:${focus}">
 <img class="poster" alt="" src="${frame(t)}">
 <video muted playsinline preload="none" src="${videoUrl(t)}" aria-hidden="true"></video>
 <div class="hero-text"><div class="eyebrow"><i class="equalizer"><b></b><b></b><b></b><b></b></i>Spotlight</div>
 <h2 class="hero-title ${s.title.length > 15 ? "long" : ""}">${esc(s.title)}</h2>
 <p class="quote">${s.customTitle ? "" : line}</p>
 <div class="hero-actions"><button class="btn primary" data-action="play">${icon("Play", "filled")}Play skit</button><button class="btn" data-action="open">${icon("FileText")}View script</button></div></div></div>
 <div class="hero-controls"><div class="hero-dots">${picks.map(([pid], i) => `<button data-slide="${i}" class="${i === featured ? "active" : ""}" aria-label="Feature ${esc(item(pid).title)}"><b></b></button>`).join("")}</div>
 ${mark("ChevronLeft", "back", "Previous featured skit")}${mark("ChevronRight", "next", "Next featured skit")}</div>${mark("Pause", "motion", "Pause preview", "motion glass")}`;
  const v = hero.querySelector("video");
  v.onplaying = () => v.classList.add("playing");
  v.onended = () => {
    if (!hero.contains(v)) return;
    featured++;
    delete hero.dataset.clip;
    spotlight();
  };
  v.onerror = () => {
    if (!hero.contains(v)) return;
    v.remove();
    hero.querySelector(".motion")?.remove();
  };
  syncHero();
}
let heroVisible = true;
function syncHero() {
  const v = $("#hero video");
  if (!v) return;
  const button = $(".motion"),
    title = paused ? "Play preview" : "Pause preview";
  button.innerHTML = icon(paused ? "Play" : "Pause", "filled");
  button.title = title;
  button.setAttribute("aria-label", title);
  const stop = paused || popup.open || !heroVisible || document.hidden || !!preview;
  $("#hero").classList.toggle("paused", stop);
  if (stop) v.pause();
  else
    v.play().catch((err) => {
      if (err.name === "NotAllowedError" && v.isConnected) {
        paused = true;
        syncHero();
      }
    });
}
new IntersectionObserver(([entry]) => {
  heroVisible = entry.isIntersecting;
  syncHero();
}).observe($("#hero"));
document.addEventListener("visibilitychange", syncHero);
function card(s, i, take) {
  const t = take || primary(s);
  const count = s.takes.length;
  const caption =
    take && count > 1 ? take.label :
    count > 1 ? `${count} takes` : s.section === "Five original short drafts" ? "Short draft" : "";
  return `<article class="card" data-id="${s.id}" data-clip="${esc(t?.id || "")}" style="--delay:${Math.min(i, 9) * 24}ms" ${current === "board" ? 'draggable="true"' : ""}>
 <div class="card-media"><button class="cover" data-action="${t ? "play" : "open"}" aria-label="${t ? "Play" : "Read"} ${esc(s.title)}${count > 1 ? " / " + esc(caption) : ""}">
 ${t ? `<img alt="" loading="lazy" draggable="false" src="${frame(t)}"><span class="play">${icon("Play", "filled")}</span><span class="duration">${duration(t)}</span>` : `<span class="script-art">${icon("FileText")}</span>`}
 ${caption ? `<span class="takes">${icon(count > 1 ? "Layers" : "FileText")}${esc(caption)}</span>` : ""}</button>
 </div>${heart(s)}
 <div class="card-body"><button class="card-name" data-action="open" title="${esc(s.title)}">${esc(s.title)}</button>
 <button class="status" data-action="more">${dot(s.status)}${statusNames[s.status]}</button>${mark("Ellipsis", "more", "Options for " + s.title, "more")}</div>
 </article>`;
}
function results() {
  const list = items.filter(
    (s) =>
      matchesPage(s, current) &&
      (!filterStatus || s.status === filterStatus) &&
      (!filterSection || s.section === filterSection) &&
      (!onlyVideo || s.takes.length) &&
      (!query ||
        [s.title, s.id === "s50" ? "lizard" : "", s.script, s.section, s.notes, ...s.takes.flatMap((t) => [t.name, t.label])]
          .join(" ")
          .toLowerCase()
          .replace(/[’‘]/g, "'")
          .includes(query)),
  );
  const rank = (s) => (s.created ? -s.created : order.indexOf(s.id));
  const modes = {
    studio: (a, b) => rank(a) - rank(b),
    newest: (a, b) => lastDate(b) - lastDate(a),
    name: (a, b) => a.title.localeCompare(b.title),
    length: (a, b) => (primary(b)?.duration || 0) - (primary(a)?.duration || 0),
    takes: (a, b) => b.takes.length - a.takes.length,
    catalog: (a, b) => items.indexOf(a) - items.indexOf(b),
  };
  return list.sort(modes[$("#sort").value]);
}
function showFilters() {
  const choices = [...new Set(items.map((s) => s.section))];
  $("#filters").innerHTML =
    `<select id="chooseGroup" class="control" aria-label="Catalog section"><option value="">All sections</option>${choices.map((k) => option(k, k, filterSection)).join("")}</select>
 ${statusNames[current] || current === "board" ? "" : `<select id="chooseStatus" class="control" aria-label="Production status"><option value="">All statuses</option>${statuses(filterStatus)}</select>`}
 <label><input type="checkbox" id="videoOnly" ${onlyVideo ? "checked" : ""}> Has video</label><button class="btn thin" data-action="clear">Reset</button>`;
}
function refresh() {
  const positions = new Map(all(".column").map((c) => [c.dataset.column, c.scrollTop]));
  closeMenu();
  stopPreview();
  sidebar();
  spotlight();
  showFilters();
  const list = results(),
    board = current === "board";
  $("#filterButton").classList.toggle(
    "active",
    !!(filterSection || filterStatus || onlyVideo || !$("#filters").hidden),
  );
  $("#views").hidden = board;
  all("#views button").forEach((b) => b.classList.toggle("selected", b.dataset.action === layout));
  $("#sectionTitle").innerHTML = `${sections[current]} <span class="total">${list.length}</span>`;
  const view = $("#library");
  view.className = board ? "board" : layout;
  if (!list.length) {
    const filtered = query || filterStatus || filterSection || onlyVideo;
    view.innerHTML = `<div class="empty">${icon(current === "favorite" ? "Heart" : "Search")}<h3>${filtered ? "No matching skits" : current === "favorite" ? "Tap a heart to save a favorite" : "No skits here yet"}</h3><button class="btn" data-action="${filtered ? "clear" : "home"}">${filtered ? "Clear search and filters" : "Browse all skits"}</button></div>`;
  } else if (board) {
    view.innerHTML = Object.entries(statusNames)
      .map(([key, title]) => {
        const rows = list.filter((s) => s.status === key);
        return `<section class="column" data-column="${key}"><h3>${dot(key)}${title}<span class="push total">${rows.length}</span></h3>${rows.map((s, i) => card(s, i)).join("") || '<div class="empty">Drop a skit here</div>'}</section>`;
      })
      .join("");
  } else if (current === "all") {
    // Keep one stored skit for notes and favorites, but expose every take in the library.
    const entries = list.flatMap(s => {
      const first = primary(s);
      return [first, ...s.takes.filter(t => t !== first)].map(t => ({s, t}));
    });
    const sort = $("#sort").value;
    if (sort === "newest") entries.sort((a,b) => (b.t?.date || b.s.created || 0) - (a.t?.date || a.s.created || 0));
    if (sort === "length") entries.sort((a,b) => (b.t?.duration || 0) - (a.t?.duration || 0));
    const videos = entries.filter(e => e.t).length;
    $("#sectionTitle .total").textContent = list.length + " · " + videos + (videos === 1 ? " video" : " videos");
    view.innerHTML = entries.map(({s,t}, i) => card(s, i, t)).join("");
  } else view.innerHTML = list.map((s, i) => card(s, i)).join("");
  if (board) all(".column").forEach((c) => (c.scrollTop = positions.get(c.dataset.column) || 0));
}
let previewsMuted = false;
function updatePreviewSound(button, video, blocked = false) {
  button.innerHTML = icon(video.muted ? "VolumeX" : "Volume2");
  button.classList.toggle("enable-sound", blocked);
  if (blocked) button.insertAdjacentHTML("beforeend", "<span>Enable sound</span>");
  button.title = blocked ? "Enable sound and restart preview" : video.muted ? "Unmute previews" : "Mute previews";
  button.setAttribute("aria-label", button.title);
}
// Expand around the preview without pushing adjacent grid cells or clipping edge cards.
function positionPreview(card) {
  if (!library.classList.contains("grid")) return;
  const box = card.getBoundingClientRect();
  const left = document.querySelector("main").getBoundingClientRect().left + 10;
  const right = document.documentElement.clientWidth - 10;
  const growth = Math.min(.28, (right - left) / box.width - 1, (innerHeight - 20) / box.height - 1);
  if (growth <= 0) return;
  const anchor = (start, end, extra, min, max) =>
    Math.max(0, Math.min(1, (start - min) / extra, Math.max(.5, 1 - (max - end) / extra))) * 100;
  const x = anchor(box.left, box.right, box.width * growth, left, right);
  const y = anchor(box.top, box.bottom, box.height * growth, 10, innerHeight - 10);
  card.style.setProperty("--preview-origin", `${x}% ${y}%`);
  card.style.setProperty("--preview-scale", 1 + growth);
}
function stopPreview() {
  clearTimeout(previewTimer);
  if (preview) {
    const v = preview;
    preview = null;
    const media = v.closest(".card-media");
    media?.classList.remove("previewing");
    media?.style.removeProperty("--played");
    media?.querySelector(".preview-sound")?.remove();
    v.onplaying = v.onerror = v.ontimeupdate = null;
    v.pause();
    v.removeAttribute("src");
    v.load();
    v.remove();
    syncHero();
  }
}
const library = $("#library");
library.addEventListener("pointerover", (e) => {
  const card = e.target.closest(".card");
  if (
    !card ||
    card.contains(e.relatedTarget) ||
    e.pointerType !== "mouse" ||
    reduced.matches ||
    dragging
  )
    return;
  const cover = card.querySelector(".cover");
  const media = cover.parentElement;
  const t = item(card.dataset.id).takes.find(take => take.id === card.dataset.clip);
  if (!t) return;
  stopPreview();
  previewTimer = setTimeout(() => {
    if (!card.isConnected || !card.matches(":hover") || popup.open || document.hidden || dragging) return;
    const v = document.createElement("video");
    preview = v;
    v.muted = previewsMuted;
    v.loop = true;
    v.playsInline = true;
    v.src = videoUrl(t);
    v.setAttribute("aria-hidden", "true");
    v.onplaying = () => {
      if (preview !== v) return;
      if (!v.classList.contains("loaded")) positionPreview(card);
      v.classList.add("loaded");
      media.classList.add("previewing");
    };
    v.ontimeupdate = () => {
      if (v.duration) media.style.setProperty("--played", v.currentTime / v.duration);
    };
    const cancel = () => { if (preview === v) stopPreview(); };
    v.onerror = cancel;
    cover.querySelector("img").after(v);
    media.insertAdjacentHTML("beforeend", mark("VolumeX", "preview-sound", "Unmute preview", "preview-sound glass"));
    const sound = media.querySelector(".preview-sound");
    updatePreviewSound(sound, v);
    syncHero();
    v.play().catch((err) => {
      if (preview !== v) return;
      if (err.name !== "NotAllowedError" || v.muted) return cancel();
      // A blocked first hover is not a user preference. Retry sound on the next card.
      v.muted = true;
      updatePreviewSound(sound, v, true);
      v.play().catch(cancel);
    });
  }, 250);
});
library.addEventListener("pointerout", (e) => {
  const el = e.target.closest(".card");
  if (el && !el.contains(e.relatedTarget)) stopPreview();
});
document.addEventListener("visibilitychange", () => { if (document.hidden) stopPreview(); });
library.addEventListener("pointercancel", stopPreview);
library.addEventListener("dragstart", (e) => {
  const card = e.target.closest(".card");
  if (current !== "board" || !card) return;
  dragging = card.dataset.id;
  e.dataTransfer.setData("text/plain", dragging);
  e.dataTransfer.effectAllowed = "move";
  stopPreview();
});
function dragEnd() {
  dragging = "";
  all(".over").forEach((el) => el.classList.remove("over"));
}
library.addEventListener("dragend", dragEnd);
library.addEventListener("dragover", (e) => {
  const col = e.target.closest(".column");
  if (col && dragging) {
    e.preventDefault();
    all(".column").forEach((c) => c.classList.toggle("over", c === col));
  }
});
library.addEventListener("drop", (e) => {
  const col = e.target.closest(".column");
  if (!col || !dragging) return;
  e.preventDefault();
  const id = dragging;
  dragEnd();
  patch(id, { status: col.dataset.column }).catch(fail);
});
function closeMenu() {
  $("#actions")?.remove();
}
function menu(id, button) {
  const s = item(id);
  closeMenu();
  const box = document.createElement("div");
  box.id = "actions";
  box.dataset.id = id;
  box.innerHTML = `<button data-action="open">${icon("FileText")}View details</button><button data-action="edit">${icon("Pencil")}Edit skit</button><hr>${Object.entries(
    statusNames,
  )
    .map(
      ([key, name]) =>
        `<button data-status="${key}">${dot(key)}${name}${key === s.status ? icon("Check") : ""}</button>`,
    )
    .join(
      "",
    )}<hr><button data-action="archive">${icon(s.archived ? "ArchiveRestore" : "Archive")}${s.archived ? "Restore" : "Archive"}</button>`;
  document.body.append(box);
  const rect = button.getBoundingClientRect();
  box.style.left =
    Math.max(8, Math.min(innerWidth - box.offsetWidth - 10, rect.right - box.offsetWidth)) + "px";
  box.style.top = Math.max(8, Math.min(innerHeight - box.offsetHeight - 10, rect.bottom + 4)) + "px";
}
window.addEventListener("scroll", closeMenu, true);
window.addEventListener("resize", closeMenu);

function openDialog(body, compact = false) {
  stopPreview();
  closeMenu();
  popup.classList.toggle("compact", compact);
  popup.innerHTML = body;
  if (!popup.open) popup.showModal();
  popup.scrollTop = 0;
  syncHero();
}
function topLine(title, actions = "") {
  return `<div class="dialog-bar"><h2>${esc(title)}</h2>${actions}${mark("X", "close", "Close")}</div>`;
}
function closePopup() {
  if (busy) return;
  popup.close();
  popup.innerHTML = "";
  activeId = "";
  activeTake = "";
  mode = "";
  syncHero();
}
function scriptView(s) {
  return (
    s.script
      .split("\n")
      .filter(Boolean)
      .map((line) => {
        const m = line.match(/^([^:\n]{1,26}?)(?: {2,}|:\s+)(.*)$/);
        return m ? `<p><b>${esc(m[1])}</b>${esc(m[2])}</p>` : `<p class="direction">${esc(line)}</p>`;
      })
      .join("") || '<p class="direction">Use Edit to add your script.</p>'
  );
}
function playTake(id, play) {
  const s = item(activeId),
    t = s.takes.find((t) => t.id === id);
  if (!t) return;
  activeTake = id;
  $("#player").innerHTML =
    `<video controls playsinline preload="metadata" poster="${frame(t)}" src="${videoUrl(t)}"></video>
 ${s.takes.length > 1 ? `<div class="takebar">${s.takes.map((take, i) => `<button data-take="${take.id}" title="${esc(take.name)}" class="${take.id === id ? "on" : ""}">${take.id === primary(s).id ? "★ " : ""}${esc(take.label === "Original" ? "Original" : take.label || "Take " + (i + 1))} · ${duration(take)}</button>`).join("")}</div>` : ""}
 <div class="row"><span class="smalltext">${esc(t.name)}</span>${s.takes.length > 1 && primary(s).id !== id ? '<button class="btn thin" data-action="prefer">Make preferred</button>' : ""}</div>`;
  const video = $("#player video");
  video.onerror = () => notice("The video could not load. Check that the clip is in the Videos folder.");
  if (play) video.play().catch(() => {});
}
function detail(id, play = false, takeId = "") {
  const s = item(id);
  mode = "details";
  activeId = id;
  openDialog(`${topLine(s.title, mark("Heart", "like", "Favorite", s.favorite ? "liked" : "") + `<button class="btn thin" data-action="edit">${icon("Pencil")}Edit</button>`)}
 <div class="detail"><section class="watch">
 <div id="player">${!s.takes.length ? '<p class="smalltext">Script only. Add the first take when it’s ready.</p>' : ""}</div>
 <div class="row"><select class="control" id="progress" aria-label="Status">${statuses(s.status)}</select>
 <button data-action="attach" class="btn thin">${icon("Plus")}Add take</button>
 <input type="file" id="takefile" hidden accept="video/mp4,video/webm,video/quicktime"></div>
 <label>Review notes<textarea class="control" id="notes" rows="3" placeholder="Timing, eye contact, alternate endings...">${esc(s.notes)}</textarea></label>
 <div class="row"><button class="btn primary" data-action="saveNotes">Save notes</button><span class="message" id="notice" role="status"></span></div>
 </section><section class="transcript"><div class="row"><h3>Script</h3>${mark("Copy", "copy", "Copy script")}</div>${scriptView(s)}</section></div>`);
  if (s.takes.length) playTake(takeId || primary(s).id, play);
}
function editor(id) {
  mode = "edit";
  activeId = id;
  const s = item(id) || { title: "", script: "", section: "New ideas", status: "draft" };
  const groups = [...new Set(["New ideas", ...items.map((x) => x.section)])];
  openDialog(
    `<form id="editor">${topLine(id ? "Edit skit" : "New skit")}
 <div class="form">
 <label>Title<input class="control" name="title" required autofocus maxlength="110" value="${esc(s.title)}" placeholder="Skit title"></label>
 <label>Section<input class="control" name="section" list="topics" value="${esc(s.section)}" maxlength="90"></label><datalist id="topics">${groups.map((g) => option(g, g)).join("")}</datalist>
 <label>Script<textarea class="control" name="script" rows="7" placeholder="Howard: Any plans for the weekend?&#10;Sarah: Howard, it’s Monday.">${esc(s.script)}</textarea></label>
 <label>Production status<select class="control" name="status">${statuses(s.status)}</select></label>
 ${id ? "" : '<label>Video (optional)<input class="control" id="newFile" type="file" accept="video/mp4,video/webm,video/quicktime"></label><p>New clips are saved in this browser. Keep your source file.</p>'}
 <div id="notice" class="message" role="status"></div></div>
 <div class="dialog-actions"><button type="button" class="btn" data-action="cancelEdit">Cancel</button><button class="btn primary" type="submit">${id ? "Save changes" : "Add skit"}</button></div></form>`,
    true,
  );
  $("#editor").addEventListener("submit", (event) => {
    event.preventDefault();
    guard(saveEditor);
  });
  if (!id)
    $("#newFile").onchange = (e) => {
      $("#editor").elements.status.value = e.target.files.length ? "review" : "draft";
    };
}
function makeTake(file, label) {
  return new Promise((resolve, reject) => {
    const v = document.createElement("video"),
      url = URL.createObjectURL(file);
    const fail = () => {
      clean();
      reject(Error("Use a playable MP4 or WebM clip."));
    };
    const timer = setTimeout(fail, 25000);
    function clean() {
      clearTimeout(timer);
      v.onerror = null;
      v.onseeked = null;
      v.onloadedmetadata = null;
      URL.revokeObjectURL(url);
    }
    v.onerror = fail;
    v.onloadedmetadata = () => {
      if (!Number.isFinite(v.duration) || !v.videoWidth) return fail();
      v.currentTime = Math.min(2.25, v.duration * 0.3);
    };
    v.onseeked = () => {
      const canvas = document.createElement("canvas");
      canvas.width = 720;
      canvas.height = Math.round((720 * v.videoHeight) / v.videoWidth);
      canvas.getContext("2d").drawImage(v, 0, 0, canvas.width, canvas.height);
      resolve({
        id: crypto.randomUUID(),
        label,
        name: file.name,
        duration: v.duration,
        date: Date.now(),
        poster: canvas.toDataURL("image/jpeg", 0.84),
        blob: file,
      });
      clean();
    };
    v.preload = "auto";
    v.muted = true;
    v.src = url;
  });
}
async function guard(fn) {
  if (busy) return;
  busy = true;
  popup.querySelectorAll("button,input,select").forEach((el) => (el.disabled = true));
  try {
    await fn();
  } catch (e) {
    fail(e);
  } finally {
    busy = false;
    popup.querySelectorAll("button,input,select").forEach((el) => (el.disabled = false));
  }
}
async function saveEditor() {
  const form = $("#editor").elements;
  const title = form.title.value.trim();
  if (!title) throw Error("Enter a title.");
  const script = form.script.value.trim();
  const file = $("#newFile")?.files[0];
  const old = item(activeId);
  const s = old || { id: crypto.randomUUID(), takes: [], created: Date.now() };
  if (file) {
    notice("Preparing clip...");
    s.takes = [await makeTake(file, "Original")];
  }
  await save([
    {
      ...s,
      title,
      customTitle: old?.customTitle || title !== old?.title,
      section: form.section.value.trim() || "New ideas",
      script,
      status: form.status.value,
    },
  ]);
  if (!old) {
    $("#sort").value = "studio";
    setPage("all");
  }
  detail(s.id);
  notice("Saved locally");
}
async function saveNotes() {
  if (mode === "details" && item(activeId) && $("#notes").value !== (item(activeId).notes || ""))
    await patch(activeId, { notes: $("#notes").value });
}
function backup() {
  mode = "backup";
  openDialog(
    `${topLine("Backup & restore")}<div class="form">
 <p>Your changes live in this browser on this computer. Keep the dashboard, Studio and Videos folders together.</p>
 <h3>Save a backup</h3><p>Save your scripts, favorites, status, notes and added clips in a JSON file. The original videos stay in the Videos folder.</p>
 <button class="btn primary" data-action="export">${icon("Download")}Download backup</button>
 <h3>Restore a backup</h3><p>Import a Skit Studio backup. Matching entries will use the saved version. Newer skits missing from the backup stay in your library.</p>
 <input id="restoreFile" class="control" type="file" accept=".json">
 <div class="row"><button class="btn" data-action="restore">${icon("Upload")}Restore library</button></div>
 <div class="message" id="notice" role="status"></div></div>`,
    true,
  );
}
function asBase64(blob) {
  return new Promise((resolve, reject) => {
    const f = new FileReader();
    f.onload = () => resolve(f.result.split(",")[1]);
    f.onerror = () => reject(f.error);
    f.readAsDataURL(blob);
  });
}
async function exportData() {
  notice("Preparing backup...");
  const saved = [];
  for (const s of items) {
    const takes = [];
    for (const t of s.takes) {
      if (!t.blob) {
        takes.push(t);
        continue;
      }
      const { blob, ...rest } = t;
      takes.push({ ...rest, mime: blob.type, body: await asBase64(blob) });
    }
    saved.push({ ...s, takes });
  }
  const link = document.createElement("a");
  link.download = "Howard-Studio-" + new Date().toISOString().slice(0, 10) + ".json";
  const file = new Blob([JSON.stringify({ app: storageKey, items: saved })], { type: "application/json" });
  link.href = URL.createObjectURL(file);
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 15000);
  notice("Backup prepared.");
}
async function restore() {
  const file = $("#restoreFile").files[0];
  if (!file) throw Error("Choose a backup first.");
  const invalid = () => {
    throw Error("Choose a valid Skit Studio backup.");
  };
  let data;
  try {
    data = JSON.parse(await file.text());
  } catch {
    invalid();
  }
  if (data?.app !== storageKey || !Array.isArray(data.items) || !data.items.length) invalid();
  const originals = new Map(catalog.map((s) => [s.id, s]));
  const seen = new Set();
  const isUUID = (x) => typeof x === "string" && /^[a-f0-9-]{36}$/i.test(x);
  const validated = data.items.map((s) => {
    const base = originals.get(s.id);
    if (
      (!base && !isUUID(s.id)) ||
      typeof s.title !== "string" ||
      typeof s.section !== "string" ||
      typeof s.script !== "string" ||
      !Object.hasOwn(statusNames, s.status) ||
      !Array.isArray(s.takes) ||
      seen.has(s.id)
    )
      invalid();
    seen.add(s.id);
    const takes = s.takes.map((t) => {
      const standard = base?.takes.find((v) => v.id === t.id);
      if (standard) return standard;
      if (
        !isUUID(t.id) ||
        seen.has(t.id) ||
        typeof t.name !== "string" ||
        !/^data:image\/jpeg;base64,[a-zA-Z0-9+/=]+$/.test(t.poster) ||
        !/^video\/(mp4|webm|quicktime)$/.test(t.mime) ||
        !Number.isFinite(t.duration)
      )
        invalid();
      seen.add(t.id);
      const bytes = Uint8Array.from(atob(t.body), (v) => v.charCodeAt(0));
      return {
        id: t.id,
        name: t.name,
        label: String(t.label),
        poster: t.poster,
        duration: t.duration,
        date: Number(t.date),
        blob: new Blob([bytes], { type: t.mime }),
      };
    });
    if (base?.takes.some((t) => !takes.some((v) => v.id === t.id))) invalid();
    return { ...s, takes };
  });
  if (
    !confirm(
      "Restore " + validated.length + " entries from this backup? Matching entries will be replaced.",
    )
  )
    return;
  for (const url of urls.values()) URL.revokeObjectURL(url);
  urls.clear();
  delete $("#hero").dataset.clip;
  await save(validated);
  setPage("all");
  notice("Backup restored.");
}
async function dismiss() {
  if (busy) return;
  if (mode === "edit" && !confirm("Close without saving these edits?")) return;
  await saveNotes();
  closePopup();
}
popup.addEventListener("cancel", (e) => {
  e.preventDefault();
  dismiss().catch(fail);
});
popup.addEventListener("click", (e) => {
  if (e.target === popup) {
    const b = popup.getBoundingClientRect();
    if (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom)
      dismiss().catch(fail);
  }
});
document.addEventListener("change", (e) => {
  const el = e.target;
  if (el.id === "sort") refresh();
  if (el.id === "chooseGroup") {
    filterSection = el.value;
    refresh();
  }
  if (el.id === "chooseStatus") {
    filterStatus = el.value;
    refresh();
  }
  if (el.id === "videoOnly") {
    onlyVideo = el.checked;
    refresh();
  }
  if (el.id === "progress") {
    const saved = item(activeId).status;
    patch(activeId, { status: el.value })
      .then(() => notice("Status saved"))
      .catch((error) => {
        el.value = saved;
        fail(error);
      });
  }
  if (el.id === "takefile" && el.files.length)
    guard(async () => {
      const file = el.files[0];
      await saveNotes();
      const s = item(activeId);
      notice("Preparing clip...");
      const t = await makeTake(file, s.takes.length ? "Take " + (s.takes.length + 1) : "Original");
      await patch(activeId, { takes: [...s.takes, t], status: "review" });
      detail(s.id, false, t.id);
      notice("Take added.");
    });
});
$("#search").oninput = (e) => {
  query = e.target.value.toLowerCase().trim().replace(/[’‘]/g, "'");
  refresh();
};
document.addEventListener("keydown", (e) => {
  if (popup.open) return;
  if (e.key === "Escape") {
    closeMenu();
    document.body.classList.remove("menu-open");
  }
  if (
    (e.key === "/" && !e.target.matches("input,textarea,select")) ||
    ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k")
  ) {
    e.preventDefault();
    $("#search").focus();
  }
});
async function click(e) {
  const b = e.target.closest("[data-action],[data-page],[data-take],[data-status],[data-slide]");
  if (!e.target.closest("#actions")) closeMenu();
  if (!b || busy) return;
  const d = b.dataset,
    act = d.action;
  const id = b.closest("[data-id]")?.dataset.id || activeId,
    s = item(id);
  if (d.page) return setPage(d.page);
  if (d.slide != null) {
    featured = Number(d.slide);
    return spotlight();
  }
  if (d.take) return playTake(d.take, false);
  if (d.status) {
    closeMenu();
    await patch(id, { status: d.status });
    notice("Moved to " + statusNames[d.status]);
    return;
  }
  if (act !== "more") closeMenu();
  switch (act) {
    case "menu":
      document.body.classList.toggle("menu-open");
      break;
    case "home":
      setPage("all");
      break;
    case "new":
      editor("");
      break;
    case "backup":
      document.body.classList.remove("menu-open");
      backup();
      break;
    case "export":
      await guard(exportData);
      break;
    case "restore":
      await guard(restore);
      break;
    case "preview-sound":
      if (preview && b.closest(".card-media").contains(preview)) {
        previewsMuted = !preview.muted;
        if (b.classList.contains("enable-sound")) preview.currentTime = 0;
        preview.muted = previewsMuted;
        updatePreviewSound(b, preview);
        if (!preview.muted) preview.play().catch(() => {});
      }
      break;
    case "show-details":
      popup.querySelector(".detail").classList.remove("cinema");
      b.remove();
      break;
    case "play":
    case "open":
      detail(id, act === "play", b.closest(".card")?.dataset.clip || "");
      if (act === "play" && b.classList.contains("cover")) {
        popup.querySelector(".detail").classList.add("cinema");
        popup.querySelector('[data-action="edit"]').insertAdjacentHTML("beforebegin",
          mark("FileText", "show-details", "Show script and notes"));
      }
      break;
    case "edit":
      await saveNotes();
      editor(id);
      break;
    case "close":
    case "cancelEdit":
      await dismiss();
      break;
    case "copy":
      await navigator.clipboard.writeText(s.script);
      notice("Script copied.");
      break;
    case "saveNotes":
      await saveNotes();
      notice("Notes saved.");
      break;
    case "attach":
      $("#takefile").click();
      break;
    case "prefer":
      await patch(id, { pick: activeTake });
      playTake(activeTake, false);
      notice("Preferred take saved.");
      break;
    case "more":
      menu(id, b);
      break;
    case "archive":
      await patch(id, { archived: !s.archived });
      notice(s.archived ? "Restored to library" : "Moved to Archived");
      break;
    case "like":
      await patch(id, { favorite: !s.favorite });
      if (popup.open) b.classList.toggle("liked", !s.favorite);
      notice(s.favorite ? "Removed from favorites" : "Added to favorites");
      break;
    case "clear":
      setPage(current);
      break;
    case "filters":
      $("#filters").hidden = !$("#filters").hidden;
      refresh();
      break;
    case "grid":
    case "list":
      layout = act;
      refresh();
      break;
    case "back":
    case "next":
      featured += act === "back" ? -1 : 1;
      spotlight();
      break;
    case "motion":
      paused = !paused;
      syncHero();
      break;
  }
}
window.addEventListener("hashchange", () => setPage(location.hash === "#favorites" ? "favorite" : "all"));
document.addEventListener("click", (e) => click(e).catch(fail));
all("[data-icon]").forEach((el) => (el.innerHTML = icon(el.dataset.icon)));
initStore()
  .then((saved) => {
    applyUpdates(saved.map(withFavorites));
    refresh();
  })
  .catch(() => {
    $("#storage").textContent = "Read-only session";
    refresh();
    notice("Browser storage unavailable. Open in Chrome or Edge.");
  });
