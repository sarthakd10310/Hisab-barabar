import { createId, formatRupees } from "./storage.js";

const $ = (selector) => document.querySelector(selector);
const ALLOCATIONS = [
  { label: "Needs", percent: 50, color: "var(--green)" },
  { label: "Wants", percent: 30, color: "var(--blue)" },
  { label: "Savings & investing", percent: 20, color: "var(--purple)" },
];

function make(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function calculateSIP(settings) {
  const monthlyRate = Math.pow(1 + settings.annualReturn / 100, 1 / 12) - 1;
  let corpus = 0;
  let invested = 0;
  let monthlyContribution = settings.monthly;
  const points = [{ year: 0, invested: 0, corpus: 0 }];
  for (let month = 1; month <= settings.years * 12; month += 1) {
    if (month > 1 && (month - 1) % 12 === 0) monthlyContribution *= 1 + settings.stepUp / 100;
    invested += monthlyContribution;
    corpus = (corpus + monthlyContribution) * (1 + monthlyRate);
    if (month % 12 === 0) points.push({ year: month / 12, invested, corpus });
  }
  return { invested, corpus, points };
}

export function initGrow(state, { save, notify }) {
  let sipChart = null;
  const fields = {
    monthly: $("#sip-monthly"),
    stepUp: $("#sip-stepup"),
    annualReturn: $("#sip-return"),
    years: $("#sip-years"),
    inflationAdjusted: $("#sip-inflation"),
  };
  fields.monthly.value = String(state.grow.sip.monthly);
  fields.stepUp.value = String(state.grow.sip.stepUp);
  fields.annualReturn.value = String(state.grow.sip.annualReturn);
  fields.years.value = String(state.grow.sip.years);
  fields.inflationAdjusted.checked = state.grow.sip.inflationAdjusted;

  function commit(message) {
    const saved = save();
    if (saved && message) notify(message);
    return saved;
  }

  function renderAllocation() {
    const incomeInput = $("#allocator-income");
    incomeInput.value = state.grow.monthlyIncome ? String(state.grow.monthlyIncome / 100) : "";
    $("#allocation-results").replaceChildren(...ALLOCATIONS.map((allocation) => {
      const card = make("article", "allocation-card");
      const label = make("div", "allocation-label");
      label.append(make("span", "allocation-dot"));
      label.lastChild.style.backgroundColor = allocation.color;
      label.append(make("strong", "", allocation.label));
      label.append(make("small", "", `${allocation.percent}%`));
      const amount = Math.round(state.grow.monthlyIncome * allocation.percent / 100);
      card.append(label, make("strong", "allocation-amount", formatRupees(amount)));
      return card;
    }));
  }

  function readSipSettings() {
    return {
      monthly: Number(fields.monthly.value),
      stepUp: Number(fields.stepUp.value),
      annualReturn: Number(fields.annualReturn.value),
      years: Number(fields.years.value),
      inflationAdjusted: fields.inflationAdjusted.checked,
    };
  }

  function validSip(settings) {
    return Number.isFinite(settings.monthly) && settings.monthly >= 0
      && Number.isFinite(settings.stepUp) && settings.stepUp >= 0 && settings.stepUp <= 100
      && Number.isFinite(settings.annualReturn) && settings.annualReturn >= 0 && settings.annualReturn <= 100
      && Number.isInteger(settings.years) && settings.years >= 1 && settings.years <= 50;
  }

  function renderSip() {
    const settings = readSipSettings();
    if (!validSip(settings)) {
      $("#sip-total").textContent = "—";
      $("#sip-invested").textContent = "Check your inputs (years: 1–50).";
      sipChart?.destroy();
      sipChart = null;
      return;
    }
    const result = calculateSIP(settings);
    const displayedValue = settings.inflationAdjusted
      ? result.corpus / Math.pow(1.06, settings.years)
      : result.corpus;
    $("#sip-total").textContent = formatRupees(Math.round(displayedValue * 100), 0);
    $("#sip-invested").textContent = settings.inflationAdjusted
      ? `Today's value · ${formatRupees(Math.round(result.invested * 100), 0)} invested`
      : `${formatRupees(Math.round(result.invested * 100), 0)} invested`;
    if (!window.Chart) return;
    sipChart?.destroy();
    sipChart = new window.Chart($("#sip-chart"), {
      type: "line",
      data: {
        labels: result.points.map(({ year }) => year === 0 ? "Start" : `Year ${year}`),
        datasets: [
          {
            label: "Estimated value",
            data: result.points.map(({ corpus }) => Math.round(corpus)),
            borderColor: "#77c994",
            backgroundColor: "rgba(119, 201, 148, .12)",
            fill: true,
            tension: 0.32,
            pointRadius: 0,
          },
          {
            label: "Invested",
            data: result.points.map(({ invested }) => Math.round(invested)),
            borderColor: "#7891b4",
            borderDash: [5, 5],
            backgroundColor: "transparent",
            fill: false,
            tension: 0.25,
            pointRadius: 0,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { intersect: false, mode: "index" },
        plugins: {
          legend: { display: true, position: "bottom", labels: { usePointStyle: true, boxWidth: 7, color: getComputedStyle(document.documentElement).getPropertyValue("--muted").trim() } },
          tooltip: { callbacks: { label: (context) => `${context.dataset.label}: ${formatRupees(Math.round(context.raw * 100))}` } },
        },
        scales: {
          x: { grid: { display: false }, ticks: { color: getComputedStyle(document.documentElement).getPropertyValue("--muted").trim(), maxTicksLimit: 8 } },
          y: { grid: { color: "rgba(140, 160, 145, .12)" }, ticks: { color: getComputedStyle(document.documentElement).getPropertyValue("--muted").trim(), callback: (value) => `₹${new Intl.NumberFormat("en-IN", { notation: "compact", maximumFractionDigits: 1 }).format(value)}` } },
        },
      },
    });
  }

  function renderGoals() {
    const list = $("#goals-list");
    list.replaceChildren(...state.grow.goals.map((goal) => {
      const card = make("article", "goal-card");
      const top = make("div", "goal-topline");
      const details = make("div", "goal-details");
      details.append(make("strong", "", goal.name));
      details.append(make("small", "", `${formatRupees(goal.saved)} of ${formatRupees(goal.target)} saved`));
      const actions = make("div", "goal-actions");
      const add = make("button", "goal-add", "+ Add");
      add.type = "button";
      add.setAttribute("aria-label", `Add savings to ${goal.name}`);
      add.addEventListener("click", () => {
        const amountRupees = window.prompt(`How much are you adding to ${goal.name}? (₹)`);
        if (amountRupees === null) return;
        const amount = Number(amountRupees);
        const paise = Math.round(amount * 100);
        if (!Number.isSafeInteger(paise) || paise <= 0) {
          notify("Enter a valid savings amount greater than ₹0.", true);
          return;
        }
        goal.saved += paise;
        commit(`Added ${formatRupees(paise)} to ${goal.name}.`);
        renderGoals();
      });
      const remove = make("button", "goal-remove", "×");
      remove.type = "button";
      remove.setAttribute("aria-label", `Remove ${goal.name} savings goal`);
      remove.addEventListener("click", () => {
        state.grow.goals = state.grow.goals.filter(({ id }) => id !== goal.id);
        commit(`${goal.name} goal removed.`);
        renderGoals();
      });
      actions.append(add, remove);
      top.append(details, actions);
      const track = make("div", "goal-track");
      track.setAttribute("role", "progressbar");
      track.setAttribute("aria-label", `${goal.name} progress`);
      track.setAttribute("aria-valuemin", "0");
      track.setAttribute("aria-valuemax", "100");
      const percent = Math.min(100, Math.round(goal.saved / goal.target * 100));
      track.setAttribute("aria-valuenow", String(percent));
      const bar = make("span", "goal-progress");
      bar.style.width = `${percent}%`;
      track.append(bar);
      card.append(top, track, make("small", "goal-percent", `${percent}%`));
      return card;
    }));
    $("#goals-empty").hidden = state.grow.goals.length > 0;
  }

  function render() {
    renderAllocation();
    renderSip();
    renderGoals();
  }

  $("#allocator-income").addEventListener("change", (event) => {
    const amount = Number(event.currentTarget.value);
    if (!Number.isFinite(amount) || amount < 0 || !Number.isSafeInteger(Math.round(amount * 100))) {
      notify("Enter a valid monthly income.", true);
      renderAllocation();
      return;
    }
    state.grow.monthlyIncome = Math.round(amount * 100);
    commit("Monthly income updated.");
    renderAllocation();
  });

  Object.values(fields).forEach((input) => input.addEventListener("input", renderSip));
  Object.values(fields).forEach((input) => input.addEventListener("change", () => {
    const settings = readSipSettings();
    if (!validSip(settings)) {
      notify("Check the SIP calculator values. Years must be between 1 and 50.", true);
      return;
    }
    state.grow.sip = settings;
    commit("SIP calculator settings saved.");
  }));
  $("#sip-form").addEventListener("submit", (event) => event.preventDefault());

  $("#goal-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const name = $("#goal-name").value.trim();
    const target = Math.round(Number($("#goal-target").value) * 100);
    if (!name || !Number.isSafeInteger(target) || target <= 0) {
      notify("Enter a goal name and a valid target amount.", true);
      return;
    }
    state.grow.goals.push({ id: createId(), name, target, saved: 0 });
    event.currentTarget.reset();
    commit(`${name} savings goal created.`);
    renderGoals();
  });

  render();
  return { render };
}
