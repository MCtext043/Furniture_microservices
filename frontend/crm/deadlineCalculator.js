const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]));

export function bindDeadlineCalculator(root, { today, calculate, onDate }) {
  const signature = root.querySelector("[data-deadline-signature]");
  const workdays = root.querySelector("[data-deadline-workdays]");
  const result = root.querySelector("[data-deadline-result]");
  const show = root.querySelector("[data-deadline-show]");
  if (!signature.value) signature.value = today;
  let version = 0;
  let selectedDate = null;
  show.hidden = true;
  show.addEventListener("click", () => { if (selectedDate) onDate(selectedDate); });

  async function refresh() {
    const request = ++version;
    selectedDate = null;
    show.hidden = true;
    const days = Number(workdays.value);
    if (!signature.value || !Number.isInteger(days) || days < 1 || days > 366) {
      result.innerHTML = "Укажите дату подписания и целое число рабочих дней от 1 до 366.";
      return;
    }
    result.innerHTML = "Рассчитываем дату и проверяем занятость…";
    try {
      const { deadline, orders } = await calculate(signature.value, days);
      if (request !== version) return;
      selectedDate = deadline;
      const label = deadline.split("-").reverse().join(".");
      const occupied = orders.length > 0;
      result.innerHTML = `<div class="alert ${occupied ? "alert-warning" : "alert-success"} mb-0">
        <strong>Дата исполнения: ${escapeHtml(label)}</strong>
        <div>${occupied ? "На эту дату уже запланирована сдача/монтаж. Увеличьте срок, чтобы выбрать свободный день." : "Дата свободна: сдача/монтаж не запланированы."}</div>
        ${occupied ? `<ul class="mb-0 mt-2">${orders.map(order => `<li>№${escapeHtml(order.id)} · ${escapeHtml(order.title)}${order.install_address ? ` · ${escapeHtml(order.install_address)}` : ""}</li>`).join("")}</ul>` : ""}
      </div>`;
      show.hidden = false;
    } catch {
      if (request !== version) return;
      result.innerHTML = '<div class="text-danger">Не удалось рассчитать срок и проверить занятость. Повторите расчёт.</div>';
    }
  }
  signature.addEventListener("input", refresh);
  workdays.addEventListener("input", refresh);
  root.querySelector("[data-deadline-retry]")?.addEventListener("click", refresh);
  return refresh;
}
