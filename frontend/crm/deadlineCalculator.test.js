import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { bindDeadlineCalculator } from "./deadlineCalculator.js";

test("calculator uses the site surface and theme-aware result colors", () => {
  const html = readFileSync(new URL("../admin.html", import.meta.url), "utf8");
  const css = readFileSync(new URL("../styles.css", import.meta.url), "utf8");
  assert.match(html, /class="service-card contract-deadline mb-3" id="contractDeadlineCalculator"/);
  for (const state of ["success", "warning"]) {
    assert.match(css, new RegExp(`\\.contract-deadline \\.alert-${state}\\s*\\{[^}]*--bs-alert-bg:\\s*color-mix\\([^;]*var\\(--color-surface\\)`));
  }
  assert.match(css, /\.contract-deadline\s*\{[^}]*color:\s*var\(--color-text\)/);
});

function fixture(calculate) {
  const elements = Object.fromEntries(["signature", "workdays", "result", "show"].map(key => [key, {
    value: key === "workdays" ? "30" : "", hidden: false, textContent: "", innerHTML: "", listeners: {},
    addEventListener(event, callback) { this.listeners[event] = callback; },
  }]));
  const dates = [];
  const root = { querySelector: selector => elements[selector.match(/data-deadline-(\w+)/)[1]] };
  const refresh = bindDeadlineCalculator(root, { today: "2026-10-01", calculate, onDate: date => dates.push(date) });
  return { elements, dates, refresh };
}

test("defaults to today and 30 workdays, shows occupied date and calendar action", async () => {
  const calls = [];
  const { elements, dates, refresh } = fixture(async (...args) => {
    calls.push(args);
    return { deadline: "2026-11-13", orders: [{ id: 1, title: "Кухня <Иванова>", install_address: "Ленина, 10" }] };
  });
  await refresh();
  assert.deepEqual(calls, [["2026-10-01", 30]]);
  assert.match(elements.result.innerHTML, /13\.11\.2026/);
  assert.match(elements.result.innerHTML, /Кухня &lt;Иванова&gt;/);
  assert.match(elements.result.innerHTML, /Ленина, 10/);
  elements.show.listeners.click();
  assert.deepEqual(dates, ["2026-11-13"]);
});

test("editing the term recalculates and reports a free date", async () => {
  const { elements, refresh } = fixture(async (start, days) => ({ deadline: days === 30 ? "2026-11-13" : "2026-11-16", orders: [] }));
  await refresh();
  elements.workdays.value = "31";
  await elements.workdays.listeners.input();
  assert.match(elements.result.innerHTML, /16\.11\.2026/);
  assert.match(elements.result.innerHTML, /свободна/i);
});

test("editing the signature date uses the new start date", async () => {
  const calls = [];
  const { elements } = fixture(async (...args) => {
    calls.push(args);
    return { deadline: "2026-11-16", orders: [] };
  });
  elements.signature.value = "2026-10-02";
  await elements.signature.listeners.input();
  assert.deepEqual(calls, [["2026-10-02", 30]]);
});

test("invalid input clears the date and never requests calculation", async () => {
  let calls = 0;
  const { elements, refresh } = fixture(async () => { calls++; });
  for (const value of ["", "0", "-1", "1.5", "367"]) {
    elements.workdays.value = value;
    await refresh();
    assert.equal(elements.show.hidden, true);
  }
  assert.equal(calls, 0);
});

test("late responses cannot replace a newer calculation", async () => {
  const pending = [];
  const { elements, refresh } = fixture(() => new Promise(resolve => pending.push(resolve)));
  const first = refresh();
  elements.workdays.value = "31";
  const second = refresh();
  pending[1]({ deadline: "2026-11-16", orders: [] });
  await second;
  pending[0]({ deadline: "2026-11-13", orders: [] });
  await first;
  assert.match(elements.result.innerHTML, /16\.11\.2026/);
});

test("server failure never reports a free date", async () => {
  const { elements, refresh } = fixture(async () => { throw new Error("offline"); });
  await refresh();
  assert.match(elements.result.innerHTML, /Не удалось/);
  assert.equal(elements.show.hidden, true);
});

test("clearing an input discards a pending successful response", async () => {
  let resolve;
  const { elements, refresh } = fixture(() => new Promise(done => { resolve = done; }));
  const pending = refresh();
  elements.signature.value = "";
  await refresh();
  resolve({ deadline: "2026-11-13", orders: [] });
  await pending;
  assert.equal(elements.show.hidden, true);
  assert.match(elements.result.innerHTML, /Укажите дату/);
});
