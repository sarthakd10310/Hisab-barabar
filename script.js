"use strict";

const STORAGE_KEY = "splitwise-tracker-data";
const THEME_STORAGE_KEY = "splitwise-tracker-theme";
const state = { members: [], expenses: [] };

const elements = {
  installApp: document.querySelector("#install-app"),
  memberForm: document.querySelector("#member-form"),
  memberName: document.querySelector("#member-name"),
  memberList: document.querySelector("#member-list"),
  memberEmpty: document.querySelector("#member-empty"),
  expenseForm: document.querySelector("#expense-form"),
  description: document.querySelector("#expense-description"),
  amount: document.querySelector("#expense-amount"),
  paidBy: document.querySelector("#paid-by"),
  splitOptions: document.querySelector("#split-options"),
  addExpenseButton: document.querySelector("#add-expense-button"),
  expenseList: document.querySelector("#expense-list"),
  expenseEmpty: document.querySelector("#expense-empty"),
  settlementList: document.querySelector("#settlement-list"),
  settledState: document.querySelector("#settled-state"),
  copySummary: document.querySelector("#copy-summary"),
  clearData: document.querySelector("#clear-data"),
  themeToggle: document.querySelector("#theme-toggle"),
  themeLabel: document.querySelector("#theme-label"),
  spendingChart: document.querySelector("#spending-chart"),
  spendingEmpty: document.querySelector("#spending-empty"),
  message: document.querySelector("#app-message"),
  memberCount: document.querySelector("#member-count"),
  totalSpent: document.querySelector("#total-spent"),
  expenseCount: document.querySelector("#expense-count"),
  historyCount: document.querySelector("#history-count"),
};

let deferredInstallPrompt = null;

window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  deferredInstallPrompt = event;
  elements.installApp.hidden = false;
});

elements.installApp.addEventListener("click", async () => {
  if (!deferredInstallPrompt) {
    return;
  }

  const installPrompt = deferredInstallPrompt;
  deferredInstallPrompt = null;
  elements.installApp.hidden = true;

  try {
    await installPrompt.prompt();
    await installPrompt.userChoice;
  } catch {
    showMessage("Could not open the app installation prompt.", true);
  }
});

window.addEventListener("appinstalled", () => {
  deferredInstallPrompt = null;
  elements.installApp.hidden = true;
});

const currencyFormatter = new Intl.NumberFormat("en-IN", {
  maximumFractionDigits: 2,
  minimumFractionDigits: 0,
});

function formatRupees(paise) {
  return `₹${currencyFormatter.format(paise / 100)}`;
}

function showMessage(message, isError = false) {
  elements.message.textContent = message;
  elements.message.classList.toggle("error", isError);
}

function applyTheme(theme) {
  const isDark = theme === "dark";
  document.documentElement.dataset.theme = isDark ? "dark" : "light";
  elements.themeToggle.setAttribute("aria-pressed", String(isDark));
  elements.themeToggle.setAttribute("aria-label", `Switch to ${isDark ? "light" : "dark"} mode`);
  elements.themeLabel.textContent = isDark ? "Light mode" : "Dark mode";
}

function loadTheme() {
  try {
    applyTheme(localStorage.getItem(THEME_STORAGE_KEY) === "light" ? "light" : "dark");
  } catch {
    applyTheme("dark");
    showMessage("Could not load your saved appearance setting.", true);
  }
}

function renderSpendingChart() {
  const paidTotals = new Map(state.members.map((member) => [member, 0]));
  state.expenses.forEach((expense) => {
    paidTotals.set(
      expense.paidBy,
      (paidTotals.get(expense.paidBy) ?? 0) + Math.round(expense.amount * 100),
    );
  });

  const highestAmount = Math.max(0, ...paidTotals.values());
  elements.spendingEmpty.hidden = state.members.length > 0;
  elements.spendingChart.replaceChildren();

  state.members.forEach((member) => {
    const amount = paidTotals.get(member) ?? 0;
    const percent = highestAmount > 0 ? (amount / highestAmount) * 100 : 0;
    const row = makeElement("div", "spending-row");
    const details = makeElement("div", "spending-details");
    const name = makeElement("span", "spending-name", member);
    name.title = member;
    details.append(name, makeElement("strong", "spending-amount", formatRupees(amount)));

    const track = makeElement("div", "spending-track");
    track.setAttribute("role", "progressbar");
    track.setAttribute("aria-label", `${member} paid ${formatRupees(amount)}`);
    track.setAttribute("aria-valuemin", "0");
    track.setAttribute("aria-valuemax", "100");
    track.setAttribute("aria-valuenow", String(Math.round(percent)));
    const bar = makeElement("span", "spending-bar");
    bar.style.width = `${percent}%`;
    track.append(bar);
    row.append(details, track);
    elements.spendingChart.append(row);
  });
}

function isValidExpense(expense, members) {
  return (
    expense &&
    typeof expense.id === "string" &&
    typeof expense.description === "string" &&
    Number.isFinite(expense.amount) &&
    expense.amount > 0 &&
    Number.isSafeInteger(Math.round(expense.amount * 100)) &&
    typeof expense.paidBy === "string" &&
    members.includes(expense.paidBy) &&
    Array.isArray(expense.splitBetween) &&
    expense.splitBetween.length > 0 &&
    expense.splitBetween.every((person) => members.includes(person))
  );
}

function loadData() {
  let savedData;
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (!stored) return;
    savedData = JSON.parse(stored);
  } catch {
    showMessage("Saved data could not be read. You can continue with a fresh group.", true);
    return;
  }

  if (!savedData || !Array.isArray(savedData.members) || !Array.isArray(savedData.expenses)) {
    showMessage("Saved data has an unexpected format. You can continue with a fresh group.", true);
    return;
  }

  const members = savedData.members.filter(
    (member, index, list) =>
      typeof member === "string" &&
      member.trim().length > 0 &&
      list.findIndex(
        (other) => typeof other === "string" && other.toLocaleLowerCase() === member.toLocaleLowerCase(),
      ) === index,
  );
  state.members = members;
  state.expenses = savedData.expenses.filter((expense) => isValidExpense(expense, members));
}

function saveData() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    showMessage("Could not save your changes in this browser. Check available storage space.", true);
    return false;
  }
}

function makeElement(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function createMemberPill(member) {
  const pill = makeElement("span", "member-pill");
  const avatar = makeElement("span", "member-avatar", member.trim().charAt(0));
  avatar.setAttribute("aria-hidden", "true");
  const name = makeElement("span", "", member);
  const remove = makeElement("button", "remove-member", "×");
  remove.type = "button";
  remove.setAttribute("aria-label", `Remove ${member}`);
  remove.addEventListener("click", () => removeMember(member));
  pill.append(avatar, name, remove);
  return pill;
}

function renderMembers(newMemberToCheck = null) {
  elements.memberList.replaceChildren(...state.members.map(createMemberPill));
  elements.memberEmpty.hidden = state.members.length > 0;
  elements.memberCount.textContent = String(state.members.length);

  const selectedMember = elements.paidBy.value;
  elements.paidBy.replaceChildren();
  if (state.members.length === 0) {
    const option = makeElement("option", "", "Add people first");
    option.value = "";
    elements.paidBy.append(option);
  } else {
    const placeholder = makeElement("option", "", "Select who paid");
    placeholder.value = "";
    elements.paidBy.append(placeholder);
    state.members.forEach((member) => {
      const option = makeElement("option", "", member);
      option.value = member;
      elements.paidBy.append(option);
    });
    elements.paidBy.value = state.members.includes(selectedMember) ? selectedMember : state.members[0];
  }
  elements.paidBy.disabled = state.members.length === 0;

  if (state.members.length === 0) {
    elements.splitOptions.replaceChildren(makeElement("p", "no-people-hint", "Your group members will appear here."));
  } else {
    const checkedMembers = new Set(
      Array.from(elements.splitOptions.querySelectorAll('input[type="checkbox"]:checked'), (input) => input.value),
    );
    const options = state.members.map((member) => {
      const label = makeElement("label", "split-option");
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.name = "splitBetween";
      checkbox.value = member;
      checkbox.checked =
        checkedMembers.size === 0 || checkedMembers.has(member) || member === newMemberToCheck;
      label.append(checkbox, makeElement("span", "", member));
      return label;
    });
    elements.splitOptions.replaceChildren(...options);
  }
  elements.addExpenseButton.disabled = state.members.length === 0;
}

function removeMember(member) {
  const expensesPaidByMember = state.expenses.filter((expense) => expense.paidBy === member);
  const expensesWithNoSplittersLeft = state.expenses.filter(
    (expense) =>
      expense.paidBy !== member &&
      expense.splitBetween.length === 1 &&
      expense.splitBetween.includes(member),
  );
  const affectedExpenseCount = expensesPaidByMember.length + expensesWithNoSplittersLeft.length;
  if (affectedExpenseCount > 0) {
    const confirmed = window.confirm(
      `Removing ${member} will affect ${affectedExpenseCount} ${affectedExpenseCount === 1 ? "expense" : "expenses"}. Expenses they paid for, and expenses with no split participants left, will be deleted. Continue?`,
    );
    if (!confirmed) return;
  }

  state.members = state.members.filter((person) => person !== member);
  state.expenses = state.expenses
    .filter((expense) => expense.paidBy !== member)
    .map((expense) => ({ ...expense, splitBetween: expense.splitBetween.filter((person) => person !== member) }))
    .filter((expense) => expense.splitBetween.length > 0);
  const saved = saveData();
  render();
  if (saved) showMessage(`${member} was removed from the group.`);
}

function renderExpenses() {
  elements.expenseList.replaceChildren();
  elements.expenseEmpty.hidden = state.expenses.length > 0;
  elements.expenseCount.textContent = String(state.expenses.length);
  elements.historyCount.textContent = String(state.expenses.length);

  state.expenses.forEach((expense) => {
    const item = makeElement("article", "expense-item");
    const main = makeElement("div", "expense-main");
    const topline = makeElement("div", "expense-topline");
    const symbol = makeElement("span", "expense-symbol", "↗");
    symbol.setAttribute("aria-hidden", "true");
    const title = makeElement("span", "expense-name", expense.description);
    title.title = expense.description;
    topline.append(symbol, title);

    const meta = makeElement("div", "expense-meta");
    meta.append(
      document.createTextNode(`Paid by ${expense.paidBy}`),
      makeElement("span", "meta-dot", "·"),
      document.createTextNode(`Split with ${expense.splitBetween.join(", ")}`),
    );
    main.append(topline, meta);

    const right = makeElement("div", "expense-right");
    right.append(makeElement("strong", "expense-amount", formatRupees(Math.round(expense.amount * 100))));
    const remove = makeElement("button", "delete-expense", "Delete");
    remove.type = "button";
    remove.setAttribute("aria-label", `Delete ${expense.description}`);
    remove.addEventListener("click", () => {
      state.expenses = state.expenses.filter((entry) => entry.id !== expense.id);
      const saved = saveData();
      render();
      if (saved) showMessage("Expense deleted.");
    });
    right.append(remove);
    item.append(main, right);
    elements.expenseList.append(item);
  });
}

function getNetBalances() {
  const balances = new Map(state.members.map((member) => [member, 0]));

  state.expenses.forEach((expense) => {
    const totalPaise = Math.round(expense.amount * 100);
    const shareCount = expense.splitBetween.length;
    const baseShare = Math.floor(totalPaise / shareCount);
    const remainder = totalPaise % shareCount;
    balances.set(expense.paidBy, (balances.get(expense.paidBy) ?? 0) + totalPaise);

    expense.splitBetween.forEach((member, index) => {
      const share = baseShare + (index < remainder ? 1 : 0);
      balances.set(member, (balances.get(member) ?? 0) - share);
    });
  });
  return balances;
}

function minimumTransfers(balances) {
  const people = Array.from(balances.entries())
    .filter(([, balance]) => balance !== 0)
    .map(([name, balance]) => ({ name, balance }));
  const memo = new Map();

  function keyFor(current) {
    return current.filter((person) => person.balance !== 0).map((person) => person.balance).sort((a, b) => a - b).join(",");
  }

  function minCount(current) {
    const active = current.filter((person) => person.balance !== 0);
    if (active.length === 0) return 0;
    const key = keyFor(active);
    if (memo.has(key)) return memo.get(key);

    const debtorIndex = active.findIndex((person) => person.balance < 0);
    if (debtorIndex === -1) return 0;
    const debtor = active[debtorIndex];
    let best = Number.POSITIVE_INFINITY;
    const triedCreditors = new Set();

    for (let index = 0; index < active.length; index += 1) {
      const creditor = active[index];
      if (creditor.balance <= 0 || triedCreditors.has(creditor.balance)) continue;
      triedCreditors.add(creditor.balance);
      const next = active
        .filter((_, personIndex) => personIndex !== debtorIndex && personIndex !== index)
        .map((person) => ({ ...person }));
      const remainingDebt = debtor.balance + creditor.balance;
      if (remainingDebt < 0) next.push({ name: debtor.name, balance: remainingDebt });
      if (remainingDebt > 0) next.push({ name: creditor.name, balance: remainingDebt });

      const candidate = 1 + minCount(next);
      best = Math.min(best, candidate);
      if (remainingDebt === 0) break;
    }

    memo.set(key, best);
    return best;
  }

  const transferCount = minCount(people);
  const transfers = [];
  let current = people.map((person) => ({ ...person }));

  while (current.some((person) => person.balance !== 0)) {
    const active = current.filter((person) => person.balance !== 0);
    const debtorIndex = active.findIndex((person) => person.balance < 0);
    const debtor = active[debtorIndex];
    const currentMinimum = minCount(active);
    let settled = false;
    const triedCreditors = new Set();

    for (let index = 0; index < active.length; index += 1) {
      const creditor = active[index];
      if (creditor.balance <= 0 || triedCreditors.has(creditor.balance)) continue;
      triedCreditors.add(creditor.balance);
      const next = active
        .filter((_, personIndex) => personIndex !== debtorIndex && personIndex !== index)
        .map((person) => ({ ...person }));
      const remainingDebt = debtor.balance + creditor.balance;
      if (remainingDebt < 0) next.push({ name: debtor.name, balance: remainingDebt });
      if (remainingDebt > 0) next.push({ name: creditor.name, balance: remainingDebt });

      if (1 + minCount(next) === currentMinimum) {
        transfers.push({
          from: debtor.name,
          to: creditor.name,
          amount: Math.min(-debtor.balance, creditor.balance),
        });
        current = next;
        settled = true;
        break;
      }
    }
    if (!settled) break;
  }

  return transfers.length === transferCount ? transfers : [];
}

function renderSettlement() {
  const transfers = minimumTransfers(getNetBalances());
  elements.settlementList.replaceChildren();
  elements.settledState.hidden = transfers.length > 0;
  elements.copySummary.disabled = state.members.length === 0;

  transfers.forEach((transfer) => {
    const row = makeElement("div", "settlement-row");
    const payer = makeElement("div", "settlement-person");
    const initial = makeElement("span", "person-initial", transfer.from.trim().charAt(0));
    initial.setAttribute("aria-hidden", "true");
    payer.append(initial, makeElement("strong", "", transfer.from), makeElement("span", "owes-label", "owes"));
    const receiving = makeElement("div", "settlement-amount");
    receiving.append(makeElement("span", "creditor", transfer.to), document.createTextNode(formatRupees(transfer.amount)));
    row.append(payer, receiving);
    elements.settlementList.append(row);
  });

  elements.totalSpent.textContent = formatRupees(
    state.expenses.reduce((total, expense) => total + Math.round(expense.amount * 100), 0),
  );
}

function render(newMemberToCheck = null) {
  renderMembers(newMemberToCheck);
  renderExpenses();
  renderSettlement();
  renderSpendingChart();
}

function createId() {
  if (globalThis.crypto && typeof globalThis.crypto.randomUUID === "function") return globalThis.crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

elements.memberForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const name = elements.memberName.value.trim();
  if (!name) {
    showMessage("Enter a name before adding someone.", true);
    elements.memberName.focus();
    return;
  }
  if (state.members.some((member) => member.toLocaleLowerCase() === name.toLocaleLowerCase())) {
    showMessage("That person is already in your group.", true);
    elements.memberName.focus();
    return;
  }

  state.members.push(name);
  elements.memberName.value = "";
  const saved = saveData();
  render(name);
  if (saved) showMessage(`${name} was added to the group.`);
  elements.memberName.focus();
});

elements.expenseForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const description = elements.description.value.trim();
  const amount = Number(elements.amount.value);
  const paidBy = elements.paidBy.value;
  const splitBetween = Array.from(
    elements.splitOptions.querySelectorAll('input[name="splitBetween"]:checked'),
    (checkbox) => checkbox.value,
  );

  if (state.members.length === 0) {
    showMessage("Add at least one person before recording an expense.", true);
    return;
  }
  if (!description || !Number.isFinite(amount) || amount <= 0) {
    showMessage("Enter a description and a valid amount greater than ₹0.", true);
    return;
  }
  if (!Number.isSafeInteger(Math.round(amount * 100))) {
    showMessage("That amount is too large to calculate safely.", true);
    return;
  }
  if (!state.members.includes(paidBy)) {
    showMessage("Choose a group member who paid for this expense.", true);
    return;
  }
  if (splitBetween.length === 0) {
    showMessage("Choose at least one person to split this expense with.", true);
    return;
  }

  state.expenses.unshift({
    id: createId(),
    description,
    amount: Math.round(amount * 100) / 100,
    paidBy,
    splitBetween,
  });
  elements.expenseForm.reset();
  const saved = saveData();
  render();
  if (saved) showMessage("Expense added and balances updated.");
});

elements.copySummary.addEventListener("click", async () => {
  const transfers = minimumTransfers(getNetBalances());
  const summary = transfers.length
    ? `Group expense settlement:\n${transfers.map((transfer) => `${transfer.from} owes ${transfer.to} ${formatRupees(transfer.amount)}`).join("\n")}`
    : "All settled up!";

  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      await navigator.clipboard.writeText(summary);
    } else {
      const temporaryInput = document.createElement("textarea");
      temporaryInput.value = summary;
      temporaryInput.setAttribute("readonly", "");
      temporaryInput.style.position = "fixed";
      temporaryInput.style.opacity = "0";
      document.body.append(temporaryInput);
      temporaryInput.select();
      const copied = document.execCommand("copy");
      temporaryInput.remove();
      if (!copied) throw new Error("Clipboard copy was not permitted.");
    }
    showMessage("Settlement summary copied. Ready to share!");
  } catch {
    showMessage("Could not copy the summary. Check your browser clipboard permissions.", true);
  }
});

elements.clearData.addEventListener("click", () => {
  const confirmed = window.confirm("Clear all group members and expenses? This cannot be undone.");
  if (!confirmed) return;
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    showMessage("Could not clear saved data in this browser.", true);
    return;
  }
  state.members = [];
  state.expenses = [];
  elements.memberForm.reset();
  elements.expenseForm.reset();
  render();
  showMessage("All group data has been cleared.");
});

elements.themeToggle.addEventListener("click", () => {
  const nextTheme = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  applyTheme(nextTheme);
  try {
    localStorage.setItem(THEME_STORAGE_KEY, nextTheme);
    showMessage(`${nextTheme === "dark" ? "Dark" : "Light"} mode enabled.`);
  } catch {
    showMessage("Appearance changed, but this browser could not save your preference.", true);
  }
});

loadData();
loadTheme();
render();
