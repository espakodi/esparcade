"use strict";

const $ = selector => document.querySelector(selector);
const nav = [...document.querySelectorAll(".nav-link")];
const sections = nav.map(link => $(link.hash));
const back = $(".back");

const addonLink = $('.downloads a[href^="plugin.program.esparcade/"]');
addonLink.textContent = addonLink.pathname.split("/").pop();

async function updateAddon() {
  if (location.protocol === "file:") return;
  try {
    const response = await fetch("addons.xml", { cache: "no-cache" });
    if (!response.ok) return;
    const xml = new DOMParser().parseFromString(await response.text(), "application/xml");
    const version = xml.querySelector('addon[id="plugin.program.esparcade"]')?.getAttribute("version");
    if (!version || !/^\d+(?:\.\d+){2}$/.test(version)) return;
    const file = `plugin.program.esparcade-${version}.zip`;
    addonLink.href = `plugin.program.esparcade/${file}`;
    addonLink.textContent = file;
    $(".eyebrow span").textContent = `v${version}`;
  } catch {}
}
updateAddon();

function updateNav() {
  const offset = $("header").offsetHeight + 50;
  const bottom = window.scrollY > 0 &&
    window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2;
  let active = 0;
  sections.forEach((section, index) => {
    if (bottom || section.getBoundingClientRect().top <= offset) active = index;
  });
  back.toggleAttribute("hidden", window.scrollY < 240 && !bottom);
  if (nav[active].hasAttribute("aria-current")) return;
  nav.forEach(link => link.removeAttribute("aria-current"));
  nav[active].setAttribute("aria-current", "location");
}

window.addEventListener("scroll", updateNav, { passive: true });
window.addEventListener("resize", updateNav);
updateNav();

const feedback = $("#feedback");
let copyTimer;
document.querySelectorAll(".copy").forEach(button => {
  button.hidden = false;
  button.addEventListener("click", async () => {
    const code = button.parentElement.querySelector("code");
    let copied = false;
    try {
      await navigator.clipboard.writeText(code.textContent);
      copied = true;
    } catch {
      const selection = window.getSelection();
      selection.selectAllChildren(code);
      try {
        copied = document.execCommand("copy");
        if (copied) selection.removeAllRanges();
      } catch {}
    }
    clearTimeout(copyTimer);
    feedback.textContent = copied ? "¡Fuente copiada!" : "Dirección seleccionada. Usa la opción Copiar.";
    sounds?.playUI(copied ? "copied" : "select");
    button.classList.toggle("copied", copied);
    copyTimer = setTimeout(() => {
      feedback.textContent = "";
      document.querySelectorAll(".copy").forEach(b => b.classList.remove("copied"));
    }, 2400);
  });
});

const shelf = $(".shelf");
const games = [...shelf.children];
const dialog = $("dialog");
const slider = $(".scrollbar input");
const range = $(".scrollbar .position");
const formatIndex = n => String(n).padStart(2, "0");
let columns, stride;
let current = 0;

shelf.classList.add("scroll");
$("#juegos .controls").hidden = false;
$(".scrollbar").hidden = false;

function firstVisible() {
  return Math.max(0, Math.min(games.length - columns, Math.round(shelf.scrollLeft / stride)));
}

function updateScrollbar() {
  const first = firstVisible() + 1;
  const end = first + columns - 1;
  const label = `Juegos ${first} a ${end} de ${games.length}`;
  if (slider.getAttribute("aria-valuetext") === label) return;
  slider.value = first;
  slider.setAttribute("aria-valuetext", label);
  range.innerHTML = `<b>${formatIndex(first)}–${formatIndex(end)}</b> / ${games.length}`;
}

function measureShelf() {
  columns = Number(getComputedStyle(shelf).getPropertyValue("--columns"));
  const last = games.length - columns;
  stride = (shelf.scrollWidth - shelf.clientWidth) / last;
  slider.max = last + 1;
  slider.style.setProperty("--thumb", `${100 * columns / games.length}%`);
  updateScrollbar();
}

measureShelf();
if (window.ResizeObserver) new ResizeObserver(measureShelf).observe(shelf);
else window.addEventListener("resize", measureShelf);
shelf.addEventListener("scroll", updateScrollbar, { passive: true });
slider.addEventListener("input", () => {
  shelf.scrollTo({ left: (slider.valueAsNumber - 1) * stride, behavior: "instant" });
});

function moveShelf(direction) {
  const start = firstVisible();
  const last = games.length - columns;
  const next = direction > 0
    ? (start >= last ? 0 : Math.min(last, (Math.floor(start / columns) + 1) * columns))
    : (start <= 0 ? last : (Math.ceil(start / columns) - 1) * columns);
  shelf.scrollTo({ left: next * stride });
  sounds?.playUI(direction > 0 ? "next" : "prev");
}

function showGame(index) {
  current = (index + games.length) % games.length;
  const game = games[current];
  dialog.classList.toggle("set2", game.classList.contains("set2"));
  dialog.style.cssText = game.style.cssText;
  $("dialog .position").innerHTML = `<b>${formatIndex(current + 1)}</b> / ${games.length}`;
  $("#game-title").textContent = game.textContent.trim();
  $("#description").textContent = game.dataset.info;
  $(".tip span").textContent = game.dataset.tip;
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
  sounds?.playGame(game.dataset.game);
}

games.forEach((game, index) => {
  if (!dialog.showModal) return;
  game.disabled = false;
  game.setAttribute("aria-haspopup", "dialog");
  game.addEventListener("click", () => showGame(index));
});
$("#juegos .prev").onclick = () => moveShelf(-1);
$("#juegos .next").onclick = () => moveShelf(1);
$("dialog .prev").onclick = () => showGame(current - 1);
$("dialog .next").onclick = () => showGame(current + 1);

function dismissGame() {
  dialog.close();
  sounds?.playUI("close");
  games[current].focus({ preventScroll: true });
  const first = firstVisible();
  if (current < first || current >= first + columns) {
    const page = Math.floor(current / columns);
    shelf.scrollTo({ left: page * columns * stride, behavior: "instant" });
  }
}
$(".close").onclick = dismissGame;
dialog.addEventListener("cancel", event => {
  event.preventDefault();
  dismissGame();
});
dialog.addEventListener("click", event => {
  if (event.target !== dialog) return;
  const { left, right, top, bottom } = dialog.getBoundingClientRect();
  if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) {
    dismissGame();
  }
});

function arrows(event, move) {
  if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
    event.preventDefault();
    move(event.key === "ArrowRight" ? 1 : -1);
  }
}
dialog.addEventListener("keydown", event => arrows(event, step => showGame(current + step)));
shelf.addEventListener("keydown", event => arrows(event, step => {
  const index = games.indexOf(document.activeElement);
  games[(index + step + games.length) % games.length].focus();
  sounds?.playUI(step > 0 ? "next" : "prev");
}));

const soundButton = $("#sound");
const sounds = window.createArcadeAudio?.(() => { soundButton.hidden = true; });

if (sounds) {
  function updateSoundButton() {
    soundButton.setAttribute("aria-pressed", String(sounds.enabled));
    soundButton.title = sounds.enabled ? "Silenciar" : "Activar sonido";
  }
  updateSoundButton();
  soundButton.hidden = false;
  soundButton.onclick = () => {
    sounds.toggle();
    updateSoundButton();
    sounds.playUI("coin");
  };

  document.querySelectorAll("a").forEach(link => {
    link.addEventListener("click", () => {
      if (link.hash) sounds.playUI(link.hash.slice(1));
      else if (link.classList.contains("video")) sounds.playUI("video");
      else if (link.hasAttribute("download")) sounds.playUI(link === addonLink ? "addon" : "repository");
    });
  });
  document.querySelectorAll('input[name="metodo"]').forEach(input => {
    input.addEventListener("change", () => sounds.playUI(input.id === "via-url" ? "url" : "zip"));
  });
  document.querySelectorAll("summary").forEach(summary => {
    summary.addEventListener("click", () => sounds.playUI(summary.parentElement.open ? "collapse" : "expand"));
  });
}
