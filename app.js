import { decryptLocked, normalizeInput, WrongPasswordError } from "./fernet.js";

// ---------- Puzzle list ----------
// text:      show puzzles/<id>/puzzle.txt on the page
// downloads: download links (files are served byte-for-byte)
// audio:     audio player in the page
// image:     show the image in the page
// page:      link to a separate page
const PUZZLES = [
  { id: "1", text: true },
  { id: "2", text: true },
  { id: "3", text: true, downloads: ["img1.bmp", "img2.bmp"] },
  { id: "4", audio: "puzzle.mp3" },
  { id: "5", page: "puzzle5.html", pageLabel: "Open puzzle 5 (needs a webcam)" },
  { id: "6", text: true },
  { id: "7", text: true },
  { id: "8", image: "puzzle.png" },
  { id: "9", text: true },
  { id: "FINALE", text: true },
];

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

async function renderPuzzles() {
  const container = document.getElementById("puzzles");
  for (const p of PUZZLES) {
    const dir = `puzzles/${p.id}`;
    const card = el("section", { className: "card puzzle" },
      el("h2", { textContent: p.id === "FINALE" ? "Finale" : `Puzzle ${p.id}` }));
    container.append(card);

    if (p.text) {
      const pre = el("pre", { textContent: "Loading..." });
      card.append(pre);
      fetch(`${dir}/puzzle.txt`)
        .then((r) => (r.ok ? r.text() : Promise.reject(new Error(r.status))))
        .then((t) => { pre.textContent = t; })
        .catch(() => { pre.textContent = "(Could not load this puzzle.)"; });
    }
    if (p.image) {
      card.append(el("img", { src: `${dir}/${p.image}`, alt: `Puzzle ${p.id}` }));
    }
    if (p.audio) {
      card.append(el("audio", { src: `${dir}/${p.audio}`, controls: true, preload: "none" }));
    }
    if (p.downloads) {
      const list = el("ul");
      for (const f of p.downloads) {
        list.append(el("li", {}, el("a", { href: `${dir}/${f}`, download: f, textContent: `Download ${f}` })));
      }
      card.append(list);
    }
    if (p.page) {
      card.append(el("p", {}, el("a", { href: p.page, textContent: p.pageLabel })));
    }
  }
}

// ---------- Unlocker ----------
// Same rules as unlocker.py: puzzle 1-9 or FINALE.
function lockedFileFor(rawId) {
  const id = normalizeInput(rawId);
  if (id === "FINALE") return { locked: "locked/finale.locked", unlocked: "congratulations.mp4" };
  if (/^\d+$/.test(id)) {
    const n = parseInt(id, 10);
    if (n >= 1 && n <= 9) return { locked: `locked/${n}.STL.locked`, unlocked: `${n}.STL` };
  }
  return null;
}

function saveFile(bytes, filename) {
  const url = URL.createObjectURL(new Blob([bytes], { type: "application/octet-stream" }));
  const a = el("a", { href: url, download: filename });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

function setupUnlocker() {
  const form = document.getElementById("unlock-form");
  const status = document.getElementById("unlock-status");
  const button = document.getElementById("unlock-button");
  const show = (msg, kind = "") => { status.textContent = msg; status.className = kind; };

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const files = lockedFileFor(form["puzzle-id"].value);
    if (!files) { show("Invalid puzzle ID!", "error"); return; }

    button.disabled = true;
    show("Decrypting...");
    try {
      const response = await fetch(files.locked);
      if (!response.ok) throw new Error(`Couldn't load ${files.locked} (HTTP ${response.status}).`);
      const token = await response.text();
      const plain = await decryptLocked(token, normalizeInput(form.password.value));
      saveFile(plain, files.unlocked);
      show(`Password correct! ${files.unlocked} is now in your Downloads folder.`, "success");
    } catch (err) {
      if (err instanceof WrongPasswordError) show("Wrong password!", "error");
      else show(`Error: ${err.message}`, "error");
    } finally {
      button.disabled = false;
    }
  });
}

renderPuzzles();
setupUnlocker();
