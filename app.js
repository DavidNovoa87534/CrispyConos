const denominations = {
  bills: [100000, 50000, 20000, 10000, 5000, 2000],
  coins: [1000, 500, 200, 100, 50]
};
const employees = ["Crispy 1", "Crispy 2", "Crispy 3", "Crispy 4"];
const money = new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 });
const formatMoney = value => money.format(value).replace("COP", "").trim();
const cleanInteger = value => {
  const text = String(value ?? "").trim();
  if (text === "") return 0;
  return /^\d+$/.test(text) ? Number(text) : null;
};

function createCounter(value, type) {
  const row = document.createElement("div");
  row.className = "money-row";
  row.innerHTML = `<div class="denom"><small>Denominación</small>${formatMoney(value)}</div>
    <div class="counter-field"><span>Cantidad</span><div class="number-wrap"><button type="button" data-change="-1" aria-label="Restar una unidad de ${formatMoney(value)}">−</button><input aria-label="Cantidad de ${formatMoney(value)}" inputmode="numeric" pattern="[0-9]*" type="text" data-kind="${type}" data-value="${value}"><button type="button" data-change="1" aria-label="Sumar una unidad de ${formatMoney(value)}">+</button></div></div>
    <output class="subtotal"><small>Subtotal</small><strong>$0</strong></output>`;
  return row;
}

function createEmployeeEntry(name) {
  const id = `deposit-${name.replace(" ", "-").toLowerCase()}`;
  const row = document.createElement("div");
  row.className = "employee-row";
  row.innerHTML = `<label for="${id}">${name}</label><input id="${id}" class="currency-input" inputmode="numeric" pattern="[0-9]*" type="text" data-entry="deposit" aria-label="Consignaciones de ${name}">`;
  return row;
}

denominations.bills.forEach(value => document.querySelector("#bills-list").append(createCounter(value, "bill")));
denominations.coins.forEach(value => document.querySelector("#coins-list").append(createCounter(value, "coin")));
employees.forEach(name => document.querySelector("#deposits-list").append(createEmployeeEntry(name)));

function readValue(input) {
  const value = cleanInteger(input.value);
  input.classList.toggle("input-error", value === null);
  input.setAttribute("aria-invalid", String(value === null));
  return value ?? 0;
}
function sumInputs(selector) { return [...document.querySelectorAll(selector)].reduce((sum, input) => sum + readValue(input), 0); }
function update() {
  let bills = 0, coins = 0;
  document.querySelectorAll("[data-value]").forEach(input => {
    const quantity = readValue(input);
    const subtotal = quantity * Number(input.dataset.value);
    input.closest(".money-row").querySelector("output strong").textContent = formatMoney(subtotal);
    input.dataset.kind === "bill" ? bills += subtotal : coins += subtotal;
  });
  const cash = bills + coins;
  const deposits = sumInputs('[data-entry="deposit"]');
  const values = { "bills-total": bills, "coins-total": coins, "deposits-total": deposits, "summary-bills": bills, "summary-coins": coins, "summary-cash": cash, "summary-deposits": deposits, "grand-total": cash + deposits, "top-grand-total": cash + deposits };
  Object.entries(values).forEach(([id, value]) => document.getElementById(id).textContent = formatMoney(value));
  updatePrintSheet(bills, coins, deposits);
}
function updatePrintList(id, selector, label) {
  const entries = [...document.querySelectorAll(selector)].map(input => {
    const quantity = readValue(input);
    const total = input.dataset.value ? quantity * Number(input.dataset.value) : quantity;
    const name = label(input);
    return quantity > 0 ? `<li><span>${name}</span><strong>${input.dataset.value ? `${quantity} × ${formatMoney(Number(input.dataset.value))}` : formatMoney(total)}</strong><b>${formatMoney(total)}</b></li>` : "";
  }).filter(Boolean);
  document.getElementById(id).innerHTML = entries.length ? entries.join("") : "<li class=\"empty-print\">Sin valores registrados</li>";
}
function updatePrintSheet(bills, coins, deposits) {
  updatePrintList("print-bills-list", '[data-kind="bill"]', input => formatMoney(Number(input.dataset.value)));
  updatePrintList("print-coins-list", '[data-kind="coin"]', input => formatMoney(Number(input.dataset.value)));
  updatePrintList("print-deposits-list", '[data-entry="deposit"]', input => input.closest(".employee-row").querySelector("label").textContent);
  const totals = { "print-bills-total": bills, "print-coins-total": coins, "print-deposits-total": deposits, "print-cash-total": bills + coins, "print-grand-total": bills + coins + deposits };
  Object.entries(totals).forEach(([id, value]) => document.getElementById(id).textContent = formatMoney(value));
}
document.addEventListener("input", event => { if (event.target.matches("input")) update(); });
document.addEventListener("blur", event => { if (event.target.matches("input")) { const checked = cleanInteger(event.target.value); if (checked !== null && event.target.value.trim() !== "") event.target.value = checked; update(); } }, true);
document.addEventListener("click", event => {
  const button = event.target.closest("[data-change]");
  if (!button) return;
  const input = button.parentElement.querySelector("input");
  const current = cleanInteger(input.value) ?? 0;
  input.value = Math.max(0, current + Number(button.dataset.change));
  update();
});
document.getElementById("clear-all").addEventListener("click", () => { document.querySelectorAll("input").forEach(input => { input.value = ""; input.classList.remove("input-error"); }); update(); });
document.getElementById("today").textContent = new Intl.DateTimeFormat("es-CO", { day:"numeric", month:"short", year:"numeric" }).format(new Date());
document.getElementById("print-date").textContent = document.getElementById("today").textContent;
document.getElementById("print-archive").addEventListener("click", () => { document.getElementById("print-sheet").hidden = false; document.getElementById("print-sheet").scrollIntoView({ behavior:"smooth", block:"start" }); });
document.getElementById("close-print").addEventListener("click", () => { document.getElementById("print-sheet").hidden = true; });
document.getElementById("print-now").addEventListener("click", () => window.print());
update();
