// Native anchors keep all sections scrollable and preserve browser history.
const hero = document.getElementById("top");
const menu = document.getElementById("nav");
const links = [...menu.querySelectorAll(".nav-link")];
const sections = links.map(link => document.querySelector(link.hash));
const windows = document.querySelectorAll(".interior-window");
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const clamp = value => Math.max(0, Math.min(1, value));
let activeSection;
let frame;

function updateScroll() {
  frame = null;
  const height = innerHeight;
  const marker = Math.min(height * .4, 300);
  const current = sections.filter(section => section.getBoundingClientRect().top <= marker).pop() || hero;
  if (current !== activeSection) {
    activeSection = current;
    for (const link of links) {
      if (link.hash === "#" + current.id) link.setAttribute("aria-current", "location");
      else link.removeAttribute("aria-current");
    }
  }
  document.body.classList.toggle("over-photo", scrollY < 40);
  if (reducedMotion.matches) return;
  const progress = scrollY / Math.max(1, document.documentElement.scrollHeight - height);
  document.body.style.setProperty("--reading", clamp(progress));
  if (scrollY <= hero.offsetHeight + 100) {
    hero.style.setProperty("--hero-shift", Math.max(0, scrollY * .22) + "px");
  }
  for (const photo of windows) {
    const rect = photo.getBoundingClientRect();
    if (rect.bottom < -100 || rect.top > height + 100) continue;
    const reveal = clamp((height - rect.top) / Math.min(height * .55, rect.height));
    photo.style.setProperty("--inset", (1 - reveal) * 23 + "%");
    photo.style.setProperty("--drift", (clamp((height - rect.top) / (height + rect.height)) - .5) * 15 + "%");
  }
}

function scheduleScroll() {
  if (!frame) frame = requestAnimationFrame(updateScroll);
}
window.addEventListener("scroll", scheduleScroll, { passive: true });
window.addEventListener("resize", scheduleScroll);
window.addEventListener("load", scheduleScroll);
reducedMotion.addEventListener("change", scheduleScroll);
if (window.ResizeObserver) new ResizeObserver(scheduleScroll).observe(document.body);
updateScroll();

if (window.IntersectionObserver) {
  const reveal = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add("entered");
      reveal.unobserve(entry.target);
    }
  }, { rootMargin: "0px 0px -8% 0px" });
  document.querySelectorAll(".how-section, .planner-workspace, .planner-estimate, .catalog-heading").forEach(el => reveal.observe(el));
}

document.querySelector(".navbar").addEventListener("click", event => {
  if (event.target.closest("a, [data-bs-target='#cartCanvas'], #accountBtn")) {
    window.bootstrap?.Collapse.getInstance(menu)?.hide();
  }
});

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
