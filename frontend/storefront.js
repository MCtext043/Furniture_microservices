// Keep the planner in the DOM so switching sections preserves the user's scene.
const hero = document.getElementById("top");
const how = document.getElementById("howItWorks");
const planner = document.getElementById("planner");
const catalog = document.getElementById("catalog");
const cta = document.querySelector(".final-cta");
const menu = document.getElementById("nav");
const links = menu.querySelectorAll(".nav-link");
const homeTitle = document.title;
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

let activeSection;
function highlight(id) {
  if (activeSection === id) return;
  activeSection = id;
  for (const link of links) {
    if (link.hash === "#" + id) link.setAttribute("aria-current", "location");
    else link.removeAttribute("aria-current");
  }
}

function updateHeader() {
  const overPhoto = !hero.hidden && scrollY < 40;
  document.body.classList.toggle("over-photo", overPhoto);
  if (!hero.hidden) highlight(how.getBoundingClientRect().top < innerHeight * 0.5 ? how.id : hero.id);
}

function route() {
  const id = location.hash.slice(1);
  const target = document.getElementById(id);
  const page = planner.contains(target) ? planner : catalog.contains(target) ? catalog : hero;
  return { target, page };
}

function showSection(initial = false) {
  const { target, page } = route();
  const changed = page.hidden;
  if (page !== planner && !planner.hidden) planner.dispatchEvent(new Event("planner:hide"));
  hero.hidden = how.hidden = page !== hero;
  planner.hidden = page !== planner;
  catalog.hidden = cta.hidden = page !== catalog;
  document.title = page === hero ? homeTitle : (page === planner ? "3D-планировщик" : "Каталог мебели") + " — Петров мебель";
  highlight(page.id);
  if (changed) {
    window.scrollTo({ top: 0, behavior: "instant" });
    if (page === planner) planner.dispatchEvent(new Event("planner:show"));
  }
  if (target === how || (changed && page.contains(target) && page !== target)) {
    target.scrollIntoView({ behavior: initial || changed || reducedMotion.matches ? "instant" : "smooth" });
  }
  if (!initial && changed) {
    const heading = (target === how ? how : page).querySelector("h1, h2");
    heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
  }
  updateHeader();
}

document.querySelector(".navbar").addEventListener("click", event => {
  if (event.target.closest("a, [data-bs-target='#cartCanvas'], #accountBtn")) {
    window.bootstrap?.Collapse.getInstance(menu)?.hide();
  }
});
window.addEventListener("hashchange", () => {
  if (route().page.hidden && document.startViewTransition && !reducedMotion.matches) {
    document.startViewTransition(() => showSection());
  } else {
    showSection();
  }
});
window.addEventListener("scroll", updateHeader, { passive: true });
showSection(true);

const slides = [...hero.querySelectorAll(".interiors img")];
const controls = hero.querySelector(".gallery-controls");
controls.style.setProperty("--slides", slides.length);
controls.querySelector(".gallery-total").textContent = String(slides.length).padStart(2, "0");
let current = 0;
function switchInterior(direction) {
  slides[current].classList.remove("is-current");
  current = (current + direction + slides.length) % slides.length;
  slides[current].classList.add("is-current");
  controls.querySelector(".gallery-index").textContent = String(current + 1).padStart(2, "0");
  controls.querySelector(".gallery-title").textContent = slides[current].dataset.room;
  controls.style.setProperty("--slide", current);
}
controls.addEventListener("click", event => {
  const button = event.target.closest("[data-direction]");
  if (button) switchInterior(Number(button.dataset.direction));
});
controls.addEventListener("keydown", event => {
  if (event.key === "ArrowLeft") switchInterior(-1);
  if (event.key === "ArrowRight") switchInterior(1);
});
let touchStart;
hero.addEventListener("touchstart", event => {
  touchStart = event.touches.length === 1 ? event.touches[0] : null;
}, { passive: true });
hero.addEventListener("touchend", event => {
  if (!touchStart) return;
  const end = event.changedTouches[0];
  const dx = end.clientX - touchStart.clientX;
  if (Math.abs(dx) > 55 && Math.abs(dx) > 2 * Math.abs(end.clientY - touchStart.clientY)) {
    switchInterior(dx < 0 ? 1 : -1);
  }
  touchStart = null;
});
