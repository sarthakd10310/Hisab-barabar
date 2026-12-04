import { createId, formatPaiseInput, formatRupees, parseRupeesToPaise } from "./storage.js";
import { createIcon } from "./icons.js";
import { getLanguage, translateText } from "./i18n.js";

const $ = (selector) => document.querySelector(selector);
const ALLOCATIONS = [
  { key: "needs", label: "Needs", color: "var(--green)" },
  { key: "wants", label: "Wants", color: "var(--blue)" },
  { key: "savings", label: "Savings & investing", color: "var(--purple)" },
];

function make(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

export function calculateSIP(settings) {
  const monthlyRate = Math.pow(1 + settings.annualReturn / 100, 1 / 12) - 1;
  let corpus = 0;
  let invested = 0;
  let monthlyContribution = settings.monthly;
  const points = [{ year: 0, invested: 0, corpus: 0 }];
  for (let month = 1; month <= settings.years * 12; month += 1) {
    if (month > 1 && (month - 1) % 12 === 0) monthlyContribution = Math.round(monthlyContribution * (1 + settings.stepUp / 100));
    invested += monthlyContribution;
    corpus = (corpus + monthlyContribution) * (1 + monthlyRate);
    if (month % 12 === 0) points.push({ year: month / 12, invested: Math.round(invested), corpus: Math.round(corpus) });
  }
  return { invested: Math.round(invested), corpus: Math.round(corpus), points };
}

export function adjustSIPAmount(amount, year, inflationAdjusted) {
  return inflationAdjusted ? Math.round(amount / Math.pow(1.06, year)) : amount;
}

export function allocateBudget(income, percentages) {
  if (!Number.isSafeInteger(income) || income < 0 || !Array.isArray(percentages) || percentages.length !== ALLOCATIONS.length
    || percentages.some((percent) => !Number.isInteger(percent) || percent < 0 || percent > 100)
    || percentages.reduce((sum, percent) => sum + percent, 0) !== 100) return null;
  const parts = percentages.map((percent, index) => {
    const numerator = BigInt(income) * BigInt(percent);
    return { index, amount: numerator / 100n, remainder: numerator % 100n };
  });
  const remainder = Number(BigInt(income) - parts.reduce((sum, part) => sum + part.amount, 0n));
  [...parts].sort((a, b) => a.remainder === b.remainder ? a.index - b.index : (a.remainder > b.remainder ? -1 : 1))
    .slice(0, remainder)
    .forEach(({ index }) => { parts[index].amount += 1n; });
  return parts.map(({ amount }) => Number(amount));
}

export function changeGoalBalance(saved, amount, action) {
  if (!Number.isSafeInteger(saved) || saved < 0 || !Number.isSafeInteger(amount) || amount <= 0) return null;
  if (action === "add") {
    const updated = saved + amount;
    return Number.isSafeInteger(updated) ? updated : null;
  }
  if (action === "withdraw" && amount <= saved) return saved - amount;
  return null;
}

export function initGrow(state, { save, notify }) {
  let sipChart = null;
  let goalMoneyTransaction = null;
  const fields = {
    monthly: $("#sip-monthly"),
    stepUp: $("#sip-stepup"),
    annualReturn: $("#sip-return"),
    years: $("#sip-years"),
    inflationAdjusted: $("#sip-inflation"),
  };
  function syncSipFields() {
    fields.monthly.value = formatPaiseInput(state.grow.sip.monthly);
    fields.stepUp.value = String(state.grow.sip.stepUp);
    fields.annualReturn.value = String(state.grow.sip.annualReturn);
    fields.years.value = String(state.grow.sip.years);
    fields.inflationAdjusted.checked = state.grow.sip.inflationAdjusted;
  }

  function commit(message) {
    const saved = save();
    if (saved && message) notify(message);
    return saved;
  }

  function renderAllocation() {
    const incomeInput = $("#allocator-income");
    incomeInput.value = state.grow.monthlyIncome ? formatPaiseInput(state.grow.monthlyIncome) : "";
    $("#allocation-error").hidden = true;
    $("#allocation-error").textContent = "";
    $("#allocation-save").disabled = false;
    ALLOCATIONS.forEach(({ key }) => {
      $(`#allocation-${key}`).value = String(state.grow.budgetSplit[key]);
    });
    const percentages = ALLOCATIONS.map(({ key }) => state.grow.budgetSplit[key]);
    const amounts = allocateBudget(state.grow.monthlyIncome, percentages);
    if (!amounts) throw new Error("Saved monthly budget percentages must total 100%.");
    $("#allocation-results").replaceChildren(...ALLOCATIONS.map((allocation, index) => {
      const card = make("article", "allocation-card");
      const label = make("div", "allocation-label");
      label.append(make("span", "allocation-dot"));
      label.lastChild.style.backgroundColor = allocation.color;
      label.append(make("strong", "", allocation.label));
      label.append(make("small", "", `${percentages[index]}%`));
      card.append(label, make("strong", "allocation-amount", formatRupees(amounts[index])));
      return card;
    }));
  }

  function readBudgetSplit() {
    const values = ALLOCATIONS.map(({ key }) => $(`#allocation-${key}`).value.trim());
    if (values.some((value) => !/^\d{1,3}$/.test(value))) return null;
    const percentages = values.map(Number);
    return percentages.every((percent) => percent <= 100) && percentages.reduce((sum, percent) => sum + percent, 0) === 100
      ? Object.fromEntries(ALLOCATIONS.map(({ key }, index) => [key, percentages[index]]))
      : null;
  }

  function previewBudgetSplit() {
    const draft = readBudgetSplit();
    const error = $("#allocation-error");
    error.hidden = draft !== null;
    error.textContent = draft ? "" : "Use whole percentages that total exactly 100%.";
    $("#allocation-save").disabled = draft === null;
    if (!draft) return;
    const amounts = allocateBudget(state.grow.monthlyIncome, ALLOCATIONS.map(({ key }) => draft[key]));
    $("#allocation-results").replaceChildren(...ALLOCATIONS.map((allocation, index) => {
      const card = make("article", "allocation-card");
      const label = make("div", "allocation-label");
      label.append(make("span", "allocation-dot"));
      label.lastChild.style.backgroundColor = allocation.color;
      label.append(make("strong", "", allocation.label));
      label.append(make("small", "", `${draft[allocation.key]}%`));
      card.append(label, make("strong", "allocation-amount", formatRupees(amounts[index])));
      return card;
    }));
  }

  function readSipSettings() {
    return {
      monthly: parseRupeesToPaise(fields.monthly.value),
      stepUp: Number(fields.stepUp.value),
      annualReturn: Number(fields.annualReturn.value),
      years: Number(fields.years.value),
      inflationAdjusted: fields.inflationAdjusted.checked,
    };
  }

  function validSip(settings) {
    const projectionLimit = settings.monthly * settings.years * 12
      * Math.pow(1 + settings.stepUp / 100, settings.years)
      * Math.pow(1 + settings.annualReturn / 100, settings.years);
    return Number.isSafeInteger(settings.monthly) && settings.monthly >= 0
      && Number.isFinite(settings.stepUp) && settings.stepUp >= 0 && settings.stepUp <= 100
      && Number.isFinite(settings.annualReturn) && settings.annualReturn >= 0 && settings.annualReturn <= 100
      && Number.isInteger(settings.years) && settings.years >= 1 && settings.years <= 50
      && Number.isFinite(projectionLimit) && projectionLimit <= Number.MAX_SAFE_INTEGER;
  }

  function renderSip() {
    const locale = getLanguage() === "hi" ? "hi-IN" : "en-IN";
    const settings = readSipSettings();
    if (!validSip(settings)) {
      $("#sip-total").textContent = "—";
      $("#sip-invested").textContent = "Check your inputs (years: 1–50).";
      sipChart?.destroy();
      sipChart = null;
      return;
    }
    const result = calculateSIP(settings);
    $("#sip-total").textContent = formatRupees(adjustSIPAmount(result.corpus, settings.years, settings.inflationAdjusted), 0);
    $("#sip-invested").textContent = settings.inflationAdjusted
      ? getLanguage() === "hi"
        ? `आज का मूल्य · ${formatRupees(adjustSIPAmount(result.invested, settings.years, true), 0)} निवेश`
        : `Today's value · ${formatRupees(adjustSIPAmount(result.invested, settings.years, true), 0)} invested`
      : `${formatRupees(result.invested, 0)} ${getLanguage() === "hi" ? "निवेश" : "invested"}`;
    if (!window.Chart) return;
    sipChart?.destroy();
    sipChart = new window.Chart($("#sip-chart"), {
      type: "line",
      data: {
        labels: result.points.map(({ year }) => year === 0 ? translateText("Start") : `${translateText("Year")} ${year}`),
        datasets: [
          {
            label: translateText("Estimated value"),
            data: result.points.map(({ corpus, year }) => adjustSIPAmount(corpus, year, settings.inflationAdjusted)),
            borderColor: "#77c994",
            backgroundColor: "rgba(119, 201, 148, .12)",
            fill: true,
            tension: 0.32,
            pointRadius: 0,
          },
          {
            label: translateText("Invested"),
            data: result.points.map(({ invested, year }) => adjustSIPAmount(invested, year, settings.inflationAdjusted)),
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
        locale,
        interaction: { intersect: false, mode: "index" },
        plugins: {
          legend: { display: true, position: "bottom", labels: { usePointStyle: true, boxWidth: 7, color: getComputedStyle(document.documentElement).getPropertyValue("--muted").trim() } },
          tooltip: { callbacks: { label: (context) => `${context.dataset.label}: ${formatRupees(Math.round(context.raw))}` } },
        },
        scales: {
          x: { grid: { display: false }, ticks: { color: getComputedStyle(document.documentElement).getPropertyValue("--muted").trim(), maxTicksLimit: 8 } },
          y: { grid: { color: "rgba(140, 160, 145, .12)" }, ticks: { color: getComputedStyle(document.documentElement).getPropertyValue("--muted").trim(), callback: (value) => `₹${new Intl.NumberFormat(locale, { notation: "compact", maximumFractionDigits: 1 }).format(value / 100)}` } },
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
      details.append(make("small", "", getLanguage() === "hi"
        ? `${formatRupees(goal.target)} में से ${formatRupees(goal.saved)} बचत`
        : `${formatRupees(goal.saved)} of ${formatRupees(goal.target)} saved`));
      const actions = make("div", "goal-actions");
      const add = make("button", "goal-add", "+ Add");
      add.type = "button";
      add.setAttribute("aria-label", `Add savings to ${goal.name}`);
      add.addEventListener("click", () => openGoalMoneyDialog(goal, "add"));
      const withdraw = make("button", "goal-add goal-withdraw", "Withdraw");
      withdraw.type = "button";
      withdraw.disabled = goal.saved === 0;
      withdraw.setAttribute("aria-label", `Withdraw savings from ${goal.name}`);
      withdraw.addEventListener("click", () => openGoalMoneyDialog(goal, "withdraw"));
      const remove = make("button", "goal-remove");
      remove.type = "button";
      remove.setAttribute("aria-label", `Remove ${goal.name} savings goal`);
      remove.append(createIcon("trash"));
      remove.addEventListener("click", () => {
        state.grow.goals = state.grow.goals.filter(({ id }) => id !== goal.id);
        commit(`${goal.name} goal removed.`);
        renderGoals();
      });
      actions.append(add, withdraw, remove);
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

  function openGoalMoneyDialog(goal, action) {
    goalMoneyTransaction = { goalId: goal.id, action };
    const isWithdrawal = action === "withdraw";
    $("#goal-money-title").textContent = isWithdrawal ? "Withdraw from goal" : "Add to goal";
    $("#goal-money-context").textContent = `${goal.name} · ${formatRupees(goal.saved)} saved`;
    $("#goal-money-amount").value = "";
    $("#goal-money-amount").max = isWithdrawal ? formatPaiseInput(goal.saved) : "";
    $("#goal-money-submit").textContent = isWithdrawal ? "Withdraw" : "Add savings";
    $("#goal-money-dialog").showModal();
    $("#goal-money-amount").focus();
  }

  function render() {
    renderAllocation();
    syncSipFields();
    renderSip();
    renderGoals();
  }

  $("#allocator-income").addEventListener("change", (event) => {
    const amount = parseRupeesToPaise(event.currentTarget.value);
    if (amount === null) {
      notify("Enter a valid monthly income.", true);
      renderAllocation();
      return;
    }
    state.grow.monthlyIncome = amount;
    commit("Monthly income updated.");
    renderAllocation();
  });

  document.querySelectorAll(".allocation-percent").forEach((input) => input.addEventListener("input", previewBudgetSplit));
  $("#allocation-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const budgetSplit = readBudgetSplit();
    if (!budgetSplit) {
      previewBudgetSplit();
      notify("Monthly budget percentages must be whole numbers totaling 100%.", true);
      return;
    }
    state.grow.budgetSplit = budgetSplit;
    if (!commit("Monthly budget split updated.")) {
      renderAllocation();
      return;
    }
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
    const target = parseRupeesToPaise($("#goal-target").value);
    if (!name || !Number.isSafeInteger(target) || target <= 0) {
      notify("Enter a goal name and a valid target amount.", true);
      return;
    }
    state.grow.goals.push({ id: createId(), name, target, saved: 0 });
    if (!commit(`${name} savings goal created.`)) {
      renderGoals();
      return;
    }
    event.currentTarget.reset();
    renderGoals();
  });

  $("#goal-money-form").addEventListener("submit", (event) => {
    event.preventDefault();
    if (!goalMoneyTransaction) return;
    const goal = state.grow.goals.find(({ id }) => id === goalMoneyTransaction.goalId);
    if (!goal) {
      notify("That savings goal could not be found.", true);
      $("#goal-money-dialog").close();
      return;
    }
    const amount = parseRupeesToPaise($("#goal-money-amount").value);
    const updatedBalance = changeGoalBalance(goal.saved, amount, goalMoneyTransaction.action);
    if (updatedBalance === null) {
      notify(goalMoneyTransaction.action === "withdraw"
        ? "Enter a withdrawal no greater than the amount saved."
        : "Enter a valid amount that keeps the saved total within the supported limit.", true);
      return;
    }
    goal.saved = updatedBalance;
    const action = goalMoneyTransaction.action;
    if (!commit(action === "withdraw" ? `Withdrew ${formatRupees(amount)} from ${goal.name}.` : `Added ${formatRupees(amount)} to ${goal.name}.`)) {
      renderGoals();
      return;
    }
    goalMoneyTransaction = null;
    $("#goal-money-dialog").close();
    renderGoals();
  });

  render();
  return { render };
}
