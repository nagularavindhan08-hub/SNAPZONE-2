"use strict";

/* ---------- Settings ---------- */
const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/gif", "image/webp"];
const MAX_SIZE = 5 * 1024 * 1024; // 5 MB

/* ---------- Elements ---------- */
const $ = (id) => document.getElementById(id);
const input = $("fileInput"), dropzone = $("dropzone"), gallery = $("gallery");
const empty = $("empty"), sortSel = $("sortSel"), lightbox = $("lightbox");
const bar = document.querySelector(".bar"), barFill = $("barFill");

/* ---------- State ---------- */
let photos = [];          // { id, name, size, type, src, w, h, added }
let rejected = 0;
let current = -1;         // index in the sorted list shown in the lightbox
let nextId = 1;

/* ---------- Helpers ---------- */
function formatSize(bytes) {
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
  return (bytes / 1024 / 1024).toFixed(2) + " MB";
}

function toast(message, type = "info") {
  const el = document.createElement("div");
  el.className = "toast " + type;
  el.textContent = message;
  $("toasts").appendChild(el);
  setTimeout(() => el.remove(), 4200);
}

/* ---------- Validation (type + size) ---------- */
function validate(file) {
  if (!ALLOWED_TYPES.includes(file.type)) {
    return `“${file.name}” isn’t supported. Use JPG, PNG, GIF or WEBP.`;
  }
  if (file.size > MAX_SIZE) {
    return `“${file.name}” is ${formatSize(file.size)}. The limit is 5 MB.`;
  }
  if (photos.some((p) => p.name === file.name && p.size === file.size)) {
    return `“${file.name}” is already in your gallery.`;
  }
  return null;
}

/* ---------- Read + preview with FileReader ---------- */
function readFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onprogress = (e) => {
      if (e.lengthComputable) barFill.style.width = (e.loaded / e.total) * 100 + "%";
    };
    reader.onload = () => {
      const img = new Image();
      img.onload = () => resolve({
        id: nextId++, name: file.name, size: file.size, type: file.type,
        src: reader.result, w: img.naturalWidth, h: img.naturalHeight, added: Date.now()
      });
      img.onerror = () => reject(new Error(`“${file.name}” looks corrupted.`));
      img.src = reader.result;
    };
    reader.onerror = () => reject(new Error(`Couldn’t read “${file.name}”.`));
    reader.readAsDataURL(file);
  });
}

async function handleFiles(fileList) {
  const files = Array.from(fileList);
  if (!files.length) return;
  bar.classList.add("on");
  let added = 0;

  for (const file of files) {
    const problem = validate(file);
    if (problem) { rejected++; toast(problem, "error"); continue; }
    try {
      barFill.style.width = "0";
      photos.push(await readFile(file));
      added++;
    } catch (err) {
      rejected++; toast(err.message, "error");
    }
  }

  setTimeout(() => { bar.classList.remove("on"); barFill.style.width = "0"; }, 400);
  if (added) toast(`${added} photo${added > 1 ? "s" : ""} added.`);
  input.value = ""; // allows re-selecting the same file
  render();
}

/* ---------- Rendering ---------- */
function sorted() {
  const list = [...photos];
  const by = sortSel.value;
  if (by === "new") list.sort((a, b) => b.added - a.added || b.id - a.id);
  if (by === "old") list.sort((a, b) => a.added - b.added || a.id - b.id);
  if (by === "name") list.sort((a, b) => a.name.localeCompare(b.name));
  if (by === "size") list.sort((a, b) => b.size - a.size);
  return list;
}

function render() {
  const list = sorted();
  gallery.replaceChildren();

  list.forEach((p, i) => {
    const card = document.createElement("button");
    card.type = "button";
    card.className = "card";
    card.setAttribute("aria-label", "Open " + p.name);

    const img = document.createElement("img");
    img.src = p.src; img.alt = p.name; img.loading = "lazy";

    const cap = document.createElement("span");
    cap.className = "cap";
    const title = document.createElement("b");
    title.textContent = p.name;
    cap.append(title, `${p.w} × ${p.h} · ${formatSize(p.size)}`);

    card.append(img, cap);
    card.addEventListener("click", () => openLightbox(i));
    gallery.appendChild(card);
  });

  empty.classList.toggle("hide", photos.length > 0);
  $("statCount").textContent = photos.length;
  $("statSize").textContent = formatSize(photos.reduce((s, p) => s + p.size, 0));
  $("statRejected").textContent = rejected;
}

/* ---------- Lightbox ---------- */
function openLightbox(index) {
  const list = sorted();
  if (!list.length) return lightbox.close();
  current = (index + list.length) % list.length;
  const p = list[current];
  $("lbImg").src = p.src;
  $("lbImg").alt = p.name;
  $("lbName").textContent = p.name;
  $("lbMeta").textContent = `${p.w} × ${p.h} · ${formatSize(p.size)} · ${current + 1} of ${list.length}`;
  $("lbDownload").href = p.src;
  $("lbDownload").download = p.name;
  if (!lightbox.open) lightbox.showModal();
}

$("lbPrev").addEventListener("click", () => openLightbox(current - 1));
$("lbNext").addEventListener("click", () => openLightbox(current + 1));
$("lbClose").addEventListener("click", () => lightbox.close());
lightbox.addEventListener("click", (e) => { if (e.target === lightbox) lightbox.close(); });
document.addEventListener("keydown", (e) => {
  if (!lightbox.open) return;
  if (e.key === "ArrowLeft") openLightbox(current - 1);
  if (e.key === "ArrowRight") openLightbox(current + 1);
});

$("lbDelete").addEventListener("click", () => {
  const p = sorted()[current];
  photos = photos.filter((x) => x.id !== p.id);
  render();
  toast(`“${p.name}” deleted.`);
  photos.length ? openLightbox(Math.min(current, photos.length - 1)) : lightbox.close();
});

/* ---------- Upload events ---------- */
input.addEventListener("change", () => handleFiles(input.files));

["dragenter", "dragover"].forEach((evt) =>
  dropzone.addEventListener(evt, (e) => { e.preventDefault(); dropzone.classList.add("over"); })
);
["dragleave", "drop"].forEach((evt) =>
  dropzone.addEventListener(evt, (e) => { e.preventDefault(); dropzone.classList.remove("over"); })
);
dropzone.addEventListener("drop", (e) => handleFiles(e.dataTransfer.files));

// Stop the browser from opening a photo dropped outside the zone
window.addEventListener("dragover", (e) => e.preventDefault());
window.addEventListener("drop", (e) => e.preventDefault());

/* ---------- Toolbar ---------- */
sortSel.addEventListener("change", render);
$("clearBtn").addEventListener("click", () => {
  if (!photos.length) return toast("Your gallery is already empty.");
  photos = []; rejected = 0; render(); toast("Gallery cleared.");
});

/* ---------- Theme ---------- */
function setTheme(mode) {
  document.documentElement.dataset.theme = mode;
  $("themeBtn").textContent = mode === "dark" ? "Light mode" : "Dark mode";
  try { localStorage.setItem("snapzone-theme", mode); } catch (e) { /* storage unavailable */ }
}
$("themeBtn").addEventListener("click", () =>
  setTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark")
);
try {
  const saved = localStorage.getItem("snapzone-theme");
  if (saved) setTheme(saved);
  else if (matchMedia("(prefers-color-scheme: dark)").matches) setTheme("dark");
} catch (e) { /* ignore */ }

render();