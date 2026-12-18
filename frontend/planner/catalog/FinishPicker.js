// The original select remains the single source of truth for saved projects and form events.
const samples = {
  leather_espresso: "leather", fabric_petrol: "fabric_gray", mdf_olive: "mdf_matte", mdf_clay: "mdf_matte",
  wall_default: "sage",
  mdf_film_matte: "mdf_matte", mdf_film_gloss: "mdf_matte", mdf_enamel: "mdf_matte",
  mdf_plastic: "laminate_grey", countertop_skif: "countertop", countertop_quartz: "countertop",
  countertop_kedr: "wood_oak", countertop_compact: "laminate_grey", stone_marble: "countertop",
};
const tiles = new Set(["leather", "boucle", "walnut", "ash", "parquet", "travertine", "sage", "wood_oak", "wood_dark_oak",
  "mdf_matte", "countertop", "board_black", "board_white", "laminate_grey", "fabric_gray", "metal_graphite"]);
const tints = new Set(Object.keys(samples));

export function initFinishPickers(presets) {
  const finishes = [];
  let active;
  function swatch(select, value) {
    const key = select.id !== "objCountertopType" ? value : value === "matching"
      ? document.getElementById("objTexture").value : value === "travertine" ? value : "countertop_" + value;
    const tile = samples[key] || key;
    const chip = document.createElement("span");
    chip.className = "finish-chip";
    chip.style.backgroundColor = key === "custom" ? select.dataset.color : presets[key]?.color || "#e6e1d8";
    if (tiles.has(tile)) chip.style.backgroundImage = 'url("/frontend-assets/textures/samples/' + tile + '.webp")';
    if (tints.has(key)) chip.style.backgroundBlendMode = "soft-light";

    if (/gloss|chrome|glass/.test(key)) chip.classList.add("polished");
    return chip;
  }

  for (const id of ["roomFloorTexture", "roomWallTexture", "objTexture", "objCountertopType", "sceneFinish"]) {
    const select = document.getElementById(id);
    if (!select) continue;
    const label = select.labels[0];
    const trigger = document.createElement("button");
    trigger.className = "finish-trigger";
    trigger.type = "button";
    trigger.id = id + "Button";
    trigger.setAttribute("aria-haspopup", "listbox");
    trigger.setAttribute("aria-expanded", "false");
    label.htmlFor = trigger.id;
    select.hidden = true;
    select.after(trigger);
    const list = document.createElement("div");
    list.className = "finish-options";
    list.id = id + "List";
    list.setAttribute("role", "listbox");
    list.setAttribute("aria-label", label.textContent);
    list.hidden = true;
    trigger.setAttribute("aria-controls", list.id);
    document.body.append(list);

    function refresh() {
      const current = select.selectedOptions[0];
      list.setAttribute("aria-label", label.textContent);
      trigger.disabled = select.disabled || !current;
      trigger.replaceChildren(swatch(select, select.value), current?.text || "Выберите материал");
      trigger.setAttribute("aria-label", label.textContent + ", " + trigger.textContent);
    }
    function close(focus = false) {
      list.hidden = true;
      trigger.setAttribute("aria-expanded", "false");
      active = null;
      if (focus) trigger.focus({ preventScroll: true });
    }
    function position() {
      const box = trigger.getBoundingClientRect();
      if (box.bottom < 0 || box.top > innerHeight || !box.width) return close();
      const above = box.top > innerHeight - box.bottom && innerHeight - box.bottom < 280;
      const available = above ? box.top : innerHeight - box.bottom;
      const width = Math.min(innerWidth - 24, Math.max(290, box.width));
      Object.assign(list.style, {
        left: Math.max(12, Math.min(box.left, innerWidth - width - 12)) + "px",
        width: width + "px", maxHeight: Math.min(344, available - 18) + "px",
        top: above ? "auto" : (box.bottom + 6) + "px",
        bottom: above ? (innerHeight - box.top + 6) + "px" : "auto",
      });
    }
    function open() {
      active?.close();
      active = { trigger, list, close, position };
      position();
      const entries = Array.from(select.options, option => {
        const row = document.createElement("button");
        row.type = "button";
        row.setAttribute("role", "option");
        row.setAttribute("aria-selected", String(option.selected));
        row.tabIndex = -1;
        row.append(swatch(select, option.value), option.text);
        row.addEventListener("click", () => {
          close(true);
          if (option.value === select.value) return;
          select.value = option.value;
          select.dispatchEvent(new Event("change", { bubbles: true }));
        });
        return row;
      });
      list.replaceChildren(...entries);
      list.hidden = false;
      trigger.setAttribute("aria-expanded", "true");
      const current = entries[select.selectedIndex];
      current.focus({ preventScroll: true });
      list.scrollTop = current.offsetTop - (list.clientHeight - current.offsetHeight) / 2;
    }
    trigger.addEventListener("click", () => list.hidden ? open() : close(true));
    trigger.addEventListener("keydown", event => {
      if (["ArrowDown", "ArrowUp"].includes(event.key)) { event.preventDefault(); open(); }
    });
    list.addEventListener("keydown", event => {
      if (event.key === "Escape" || event.key === "Tab") {
        if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); }
        close(true);
        return;
      }
      const rows = [...list.children];
      const index = rows.indexOf(event.target);
      const next = { ArrowDown: index + 1, ArrowUp: index - 1, Home: 0, End: rows.length - 1 }[event.key];
      if (next == null) return;
      event.preventDefault();
      const row = rows[(next + rows.length) % rows.length];
      row.focus({ preventScroll: true });
      if (row.offsetTop < list.scrollTop) list.scrollTop = row.offsetTop;
      else if (row.offsetTop + row.offsetHeight > list.scrollTop + list.clientHeight)
        list.scrollTop = row.offsetTop + row.offsetHeight - list.clientHeight;
    });
    finishes.push(refresh);
  }
  document.addEventListener("pointerdown", event => {
    if (active && !active.list.contains(event.target) && !active.trigger.contains(event.target)) active.close();
  });
  document.addEventListener("scroll", event => {
    if (!active || event.target === active.list) return;
    if (event.target === document || event.target.contains(active.trigger)) active.position();
  }, true);
  window.addEventListener("resize", () => active?.close());
  const update = () => finishes.forEach(refresh => refresh());
  update();
  return update;
}
