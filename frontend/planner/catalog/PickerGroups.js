import { HARD_FURNITURE_CATEGORIES } from "./HardFurnitureCatalog.js";

export const kitchenGroups = ["Нижние", "Верхние", "Угловые", "Пеналы", "Острова", "Техника"];

export function pickerGroup({ section, type, variant = "", name = "" }) {
  if (type.startsWith("appliance_")) return "Техника";
  if (section === "kitchen") {
    if (variant.includes("corner")) return "Угловые";
    if (/island|peninsula/.test(variant)) return "Острова";
    if (variant.startsWith("k-wall-")) return "Верхние";
    if (variant.startsWith("k-tall-") || type === "wardrobe") return "Пеналы";
    return "Нижние";
  }
  if (type === "sofa") return "Диваны";
  if (type === "chair" || type === "armchair") return "Кресла";
  if (type === "bed") return "Кровати";
  if (variant === "w-island") return "Острова";
  if (variant === "w-shoe" || name === "Обувница") return "Обувницы";
  if (type === "table" || variant === "b-floating-vanity") return "Столы";
  if (type === "bathroom_mirror") return "Зеркала";
  if (type.startsWith("bathroom_")) return "Сантехника";
  if (type === "shelf" || /стеллаж|полк/iu.test(name)) return "Стеллажи и полки";
  if (type.startsWith("wardrobe") || /шкаф|пенал|антресол/iu.test(name)) return "Шкафы";
  return "Тумбы и комоды";
}

const normalize = text => text.toLocaleLowerCase("ru").replace(/ё/g, "е").trim();

export function initPickerGroups(modal, accordion) {
  const search = modal.querySelector("#objectPickerSearch");
  const count = modal.querySelector("#objectPickerCount");
  const body = modal.querySelector(".modal-body");
  const rooms = new Map([["all", "Все комнаты"], ...HARD_FURNITURE_CATEGORIES]);
  const cards = [...accordion.querySelectorAll("[data-pick-object]")].map(node => {
    const { section, type, name, w, h, d } = node.dataset;
    const group = pickerGroup(node.dataset);
    const text = normalize([name, node.querySelector("strong")?.textContent, rooms.get(section), group, w, h, d, node.dataset.search].join(" "));
    return { node, section, group, name: name || type, width: Number(w), text };
  });
  const filters = document.createElement("div");
  filters.className = "picker-filters";
  filters.innerHTML = `
    <div class="picker-rooms" role="group" aria-label="Комната"></div>
    <div class="picker-types" role="group" aria-label="Тип мебели"></div>`;
  const header = modal.querySelector(".object-library-search");
  header.querySelector("label").classList.add("visually-hidden");
  search.placeholder = "Название, тип или размер";
  const sort = document.createElement("select");
  sort.className = "form-select picker-sort";
  sort.setAttribute("aria-label", "Сортировка предметов");
  sort.add(new Option("По категориям", "group"));
  sort.add(new Option("А — Я", "name"));
  sort.add(new Option("Сначала узкие", "narrow"));
  sort.add(new Option("Сначала широкие", "wide"));
  header.append(sort);
  body.before(header, filters);
  accordion.className = "picker-results";
  const tabs = filters.querySelector(".picker-rooms");
  const types = filters.querySelector(".picker-types");
  let room = "kitchen";
  if (matchMedia("(max-width: 767px)").matches) search.placeholder = "Поиск по каталогу";
  let group = "";
  let beforeSearch;
  const collator = new Intl.Collator("ru", { numeric: true });

  function chip(title, total, active, onClick) {
    const button = document.createElement("button");
    button.type = "button";
    button.setAttribute("aria-pressed", String(active));
    button.textContent = title;
    const counter = document.createElement("span");
    counter.textContent = total;
    button.append(counter);
    button.addEventListener("click", () => {
      const row = button.parentElement;
      onClick();
      render();
      const selected = row.querySelector('[aria-pressed="true"]');
      selected?.focus({ preventScroll: true });
      selected?.scrollIntoView({ block: "nearest", inline: "nearest" });
    });
    return button;
  }

  function render() {
    const words = normalize(search.value).split(/\s+/);
    const matches = cards.filter(card => words.every(word => card.text.includes(word)));
    const byRoom = key => matches.filter(card => key === "all" || card.section === key);
    tabs.replaceChildren(...Array.from(rooms, ([key, title]) =>
      chip(title, byRoom(key).length, room === key, () => { room = key; group = ""; })));
    const current = byRoom(room);
    const categories = [...new Set(current.map(card => card.group))];
    if (room === "kitchen") categories.sort((a, b) => kitchenGroups.indexOf(a) - kitchenGroups.indexOf(b));
    if (!categories.includes(group)) group = "";
    types.hidden = room === "all" || categories.length < 2;
    types.replaceChildren(...["", ...categories].map(key => chip(key || "Все",
      current.filter(card => !key || card.group === key).length, key === group, () => { group = key; })));
    const result = current.filter(card => !group || card.group === group);
    const compareName = (a, b) => collator.compare(a.name, b.name);
    if (sort.value === "name") result.sort(compareName);
    else if (sort.value !== "group") {
      const dir = sort.value === "wide" ? -1 : 1;
      result.sort((a, b) => (a.width - b.width) * dir || compareName(a, b));
    }
    const fragment = document.createDocumentFragment();
    const groups = new Map();
    for (const card of result) {
      const key = sort.value !== "group" || group ? "" : room === "all" ? rooms.get(card.section) : card.group;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(card.node);
    }
    const keys = [...groups.keys()];
    if (room === "kitchen") keys.sort((a, b) => categories.indexOf(a) - categories.indexOf(b));
    for (const key of keys) {
      if (key) {
        const heading = document.createElement("h3");
        heading.textContent = key;
        fragment.append(heading);
      }
      const grid = document.createElement("div");
      grid.className = "list-group";
      grid.append(...groups.get(key));
      fragment.append(grid);
    }
    if (!result.length) {
      const empty = document.createElement("p");
      empty.textContent = "Ничего не найдено. Измените запрос или выберите другую комнату.";
      fragment.append(empty);
    }
    accordion.replaceChildren(fragment);
    body.scrollTop = 0;
    count.textContent = "Моделей: " + result.length;
    header.querySelector("[data-clear-object-search]").hidden = !search.value;
  }

  function updateSearch() {
    if (search.value && !beforeSearch) beforeSearch = { room, group };
    if (search.value) { room = "all"; group = ""; }
    else if (beforeSearch) { ({ room, group } = beforeSearch); beforeSearch = null; }
    render();
    tabs.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }
  search.addEventListener("input", updateSearch);
  sort.addEventListener("change", render);
  header.querySelector("[data-clear-object-search]").addEventListener("click", () => {
    search.value = "";
    updateSearch();
    search.focus();
  });
  render();
}
