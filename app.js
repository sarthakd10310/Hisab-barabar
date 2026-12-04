import {
  createBackup,
  createId,
  dateMonth,
  formatDate,
  formatMoney,
  formatPaiseInput,
  formatRupees,
  initialState,
  loadState,
  parseBackup,
  parseRupeesToPaise,
  saveState,
  THEME_KEY,
  toDateInputValue,
} from "./storage.js";
import { getPersonalBalance, initSplit } from "./split.js";
import { initCA } from "./ca.js";
import { initGrow } from "./grow.js";
import { setLanguage } from "./i18n.js";

const loaded = loadState();
const state = loaded.state;
const message = document.querySelector("#app-message");
const undoButton = document.querySelector("#undo-action");
const modules = {};
let lastCommittedState = JSON.stringify(state);
let unreadableDataDownloaded = false;
let undoHandler = null;
let confirmationResolver = null;

function make(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function confirmAction(text, actionLabel = "Continue") {
  const dialog = document.querySelector("#confirm-dialog");
  document.querySelector("#confirm-copy").textContent = text;
  document.querySelector("#confirm-accept").textContent = actionLabel;
  dialog.showModal();
  return new Promise((resolve) => { confirmationResolver = resolve; });
}

document.querySelector("#confirm-cancel").addEventListener("click", () => {
  document.querySelector("#confirm-dialog").close();
  confirmationResolver?.(false);
  confirmationResolver = null;
});
document.querySelector("#confirm-accept").addEventListener("click", () => {
  document.querySelector("#confirm-dialog").close();
  confirmationResolver?.(true);
  confirmationResolver = null;
});
document.querySelector("#confirm-dialog").addEventListener("cancel", () => {
  confirmationResolver?.(false);
  confirmationResolver = null;
});

function renderHome() {
  const balances = new Map();
  const unmarkedGroups = state.groups.filter((group) => (group.expenses.length || group.payments.length)
    && !group.people.some(({ isMe }) => isMe));
  state.groups.forEach((group) => {
    const balance = getPersonalBalance(group);
    if (!balance) return;
    const totals = balances.get(group.currency) || { owes: 0n, gets: 0n };
    totals.owes += BigInt(balance.owes);
    totals.gets += BigInt(balance.gets);
    balances.set(group.currency, totals);
  });
  const renderCurrencyTotals = (selector, property) => {
    const container = document.querySelector(selector);
    const visible = [...balances.entries()].filter(([, values]) => values[property] > 0n);
    container.replaceChildren(...(visible.length
      ? visible.map(([currency, values]) => {
        const row = make("div", "home-currency-row");
        row.append(make("span", "", currency), make("strong", "", formatMoney(values[property], currency)));
        return row;
      })
      : [make("p", "empty-note", unmarkedGroups.length
        ? "Mark yourself in a group to see your balance."
        : "All settled up for now.")]));
  };
  renderCurrencyTotals("#home-owe", "owes");
  renderCurrencyTotals("#home-get", "gets");
  if (balances.size && unmarkedGroups.length) {
    ["#home-owe", "#home-get"].forEach((selector) => {
      document.querySelector(selector).append(make("p", "empty-note", "Mark yourself in other active groups to include them."));
    });
  }

  const currentMonth = dateMonth(new Date());
  const monthExpenses = state.ca.transactions
    .filter((transaction) => transaction.type === "expense" && dateMonth(transaction.date) === currentMonth)
    .reduce((sum, transaction) => sum + transaction.amount, 0);
  const remaining = state.ca.monthlyBudget - monthExpenses;
  const daysLeft = new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0).getDate() - new Date().getDate() + 1;
  document.querySelector("#home-safe-to-spend").textContent = formatRupees(
    state.ca.monthlyBudget ? Math.max(0, Math.floor(remaining / daysLeft)) : 0,
  );
  document.querySelector("#home-safe-caption").textContent = !state.ca.monthlyBudget
    ? "Set a monthly budget in Spending for a daily guide."
    : remaining < 0
      ? `${formatRupees(-remaining)} over your monthly budget.`
      : `${formatRupees(remaining)} remains in this month's budget.`;

  const trips = document.querySelector("#home-trips");
  trips.replaceChildren(...state.groups.map((group) => {
    const button = make("button", "home-list-item home-trip-item");
    button.type = "button";
    const details = make("span", "home-list-copy");
    details.append(make("strong", "", group.name), make("small", "", `${group.expenses.length} shared expenses`));
    button.append(details, make("strong", "home-list-amount", group.currency));
    button.addEventListener("click", () => {
      state.activeGroupId = group.id;
      activateTab("split");
    });
    return button;
  }));

  const recent = [
    ...state.ca.transactions.map((transaction) => ({
      description: transaction.description,
      detail: `${transaction.type === "income" ? "Income" : "Personal"} · ${formatDate(transaction.date)}`,
      amount: transaction.amount,
      currency: "INR",
      timestamp: Date.parse(transaction.date),
      income: transaction.type === "income",
    })),
    ...state.groups.flatMap((group) => group.expenses.map((expense) => ({
      description: expense.description,
      detail: `${group.name} · ${formatDate(expense.date || expense.createdAt)}`,
      amount: expense.amount,
      currency: group.currency,
      timestamp: Date.parse(expense.date || expense.createdAt),
      income: false,
    }))),
  ].sort((a, b) => b.timestamp - a.timestamp).slice(0, 6);
  const recentList = document.querySelector("#home-recent");
  recentList.replaceChildren(...(recent.length
    ? recent.map((activity) => {
      const row = make("div", "home-list-item");
      const details = make("span", "home-list-copy");
      details.append(make("strong", "", activity.description), make("small", "", activity.detail));
      row.append(details, make("strong", `home-list-amount${activity.income ? " income-amount" : ""}`,
        `${activity.income ? "+" : "−"}${formatMoney(activity.amount, activity.currency)}`));
      return row;
    })
    : [make("p", "empty-note", "Your recent expenses and income will appear here.")]));
}

function restoreCommittedState() {
  const previous = JSON.parse(lastCommittedState);
  Object.keys(state).forEach((key) => delete state[key]);
  Object.assign(state, previous);
  new Set(Object.values(modules)).forEach((module) => module?.render());
}

function notify(text, isError = false, onUndo = null) {
  message.textContent = text;
  message.classList.toggle("error", isError);
  undoHandler = !isError && typeof onUndo === "function" ? onUndo : null;
  undoButton.hidden = !undoHandler;
}

undoButton.addEventListener("click", () => {
  const action = undoHandler;
  undoHandler = null;
  undoButton.hidden = true;
  try {
    action?.();
  } catch (error) {
    notify(error instanceof Error ? `Could not undo that change: ${error.message}` : "Could not undo that change.", true);
  }
});

function persist() {
  if (loaded.error && (loaded.unreadableData === null || !unreadableDataDownloaded)) {
    restoreCommittedState();
    notify(loaded.unreadableData !== null
      ? "Saved data is unreadable. Download its recovery copy before making changes."
      : "Saved storage could not be read. This session is read-only to protect your data.", true);
    return false;
  }
  try {
    saveState(state);
    lastCommittedState = JSON.stringify(state);
    return true;
  } catch (error) {
    notify(error instanceof Error ? error.message : "Could not save your data.", true);
    restoreCommittedState();
    return false;
  }
}

function activateTab(tab, shouldSave = true) {
  const selectedTab = ["home", "split", "spending", "grow"].includes(tab) ? tab : "home";
  state.activeTab = selectedTab;
  if (shouldSave && !persist()) return;
  document.querySelectorAll(".nav-item").forEach((button) => {
    const active = button.dataset.tab === selectedTab;
    button.classList.toggle("is-active", active);
    if (active) button.setAttribute("aria-current", "page");
    else button.removeAttribute("aria-current");
  });
  document.querySelectorAll(".tab-panel").forEach((panel) => {
    const active = panel.id === `panel-${selectedTab}`;
    panel.hidden = !active;
    panel.classList.toggle("is-active", active);
  });
  modules[selectedTab]?.render();
}

modules.home = { render: renderHome };
modules.split = initSplit(state, {
  save: persist,
  notify,
  confirm: (text, onConfirm) => {
    void confirmAction(text).then((accepted) => { if (accepted) onConfirm(); });
  },
});
modules.spending = initCA(state, { save: persist, notify });
modules.ca = modules.spending;
modules.grow = initGrow(state, { save: persist, notify });

document.querySelectorAll("[data-tab]").forEach((button) => {
  if (!button.matches(".tab-button, .nav-item")) return;
  button.addEventListener("click", () => activateTab(button.dataset.tab));
});
document.querySelector(".brand").addEventListener("click", (event) => {
  event.preventDefault();
  activateTab("home");
});

const themeSelect = document.querySelector("#theme-mode");
const languageSelect = document.querySelector("#language-mode");
const themeColor = document.querySelector('meta[name="theme-color"]');
const systemTheme = window.matchMedia("(prefers-color-scheme: dark)");
let themePreference = "system";

function applyTheme(preference, rerender = true) {
  themePreference = preference;
  const isDark = preference === "dark" || (preference === "system" && systemTheme.matches);
  document.documentElement.dataset.theme = isDark ? "dark" : "light";
  themeColor.content = isDark ? "#0D1210" : "#F6F8F7";
  themeSelect.value = preference;
  if (rerender) {
    modules.home.render();
    modules.spending.render();
    modules.grow.render();
  }
}

try {
  const storedTheme = localStorage.getItem(THEME_KEY);
  themePreference = ["system", "light", "dark"].includes(storedTheme) ? storedTheme : "system";
} catch (error) {
  notify(error instanceof Error ? `Could not load your appearance setting: ${error.message}` : "Could not load your appearance setting.", true);
}
applyTheme(themePreference, false);
const updateSystemTheme = () => {
  if (themePreference === "system") applyTheme("system");
};
if (typeof systemTheme.addEventListener === "function") systemTheme.addEventListener("change", updateSystemTheme);
else systemTheme.addListener(updateSystemTheme);
themeSelect.addEventListener("change", () => {
  const nextTheme = themeSelect.value;
  applyTheme(nextTheme);
  try {
    localStorage.setItem(THEME_KEY, nextTheme);
    notify(nextTheme === "system" ? "Following your system appearance." : `${nextTheme === "dark" ? "Dark" : "Light"} mode enabled.`);
  } catch (error) {
    notify(error instanceof Error ? `Appearance changed, but could not save the setting: ${error.message}` : "Appearance changed, but could not save the setting.", true);
  }
});

let interfaceLanguage = "en";
try {
  interfaceLanguage = localStorage.getItem("hisab-barabar-language") === "hi" ? "hi" : "en";
} catch (error) {
  notify(error instanceof Error ? `Could not load your language setting: ${error.message}` : "Could not load your language setting.", true);
}
languageSelect.value = interfaceLanguage;
setLanguage(interfaceLanguage);
languageSelect.addEventListener("change", () => {
  const nextLanguage = languageSelect.value === "hi" ? "hi" : "en";
  try {
    localStorage.setItem("hisab-barabar-language", nextLanguage);
  } catch (error) {
    languageSelect.value = interfaceLanguage;
    notify(error instanceof Error ? `Language changed, but could not save the setting: ${error.message}` : "Language changed, but could not save the setting.", true);
    return;
  }
  interfaceLanguage = nextLanguage;
  setLanguage(nextLanguage);
  modules.home.render();
  modules.split.render();
  modules.spending.render();
  modules.grow.render();
  notify(nextLanguage === "hi" ? "इंटरफ़ेस हिंदी में है।" : "Interface language changed to English.");
});

const settingsDialog = document.querySelector("#settings-dialog");
document.querySelector("#settings-open").addEventListener("click", () => settingsDialog.showModal());
const resetDialog = document.querySelector("#reset-dialog");
document.querySelector("#reset-open").addEventListener("click", () => resetDialog.showModal());
document.querySelector("#reset-trip").addEventListener("click", () => {
  const group = state.groups.find(({ id }) => id === state.activeGroupId);
  if (!group) {
    notify("Could not find the current trip to reset.", true);
    return;
  }
  void confirmAction(`Clear all people and expenses in "${group.name}"? Other trips will not be affected.`, "Reset trip")
    .then((accepted) => {
      if (!accepted) return;
      const previousPeople = group.people;
      const previousExpenses = group.expenses;
      const previousPayments = group.payments;
      group.people = [];
      group.expenses = [];
      group.payments = [];
      if (!persist()) {
        group.people = previousPeople;
        group.expenses = previousExpenses;
        group.payments = previousPayments;
        modules.split.render();
        return;
      }
      modules.split.render();
      resetDialog.close();
      settingsDialog.close();
      notify(`${group.name} was cleared. Other trips are unchanged.`);
    });
});
document.querySelector("#reset-all").addEventListener("click", () => {
  if (loaded.error && (loaded.unreadableData === null || !unreadableDataDownloaded)) {
    notify(loaded.unreadableData !== null
      ? "Download the unreadable-data recovery copy before resetting."
      : "Saved storage could not be read. Reset was cancelled to protect your data.", true);
    return;
  }
  void confirmAction("Clear all trips, personal transactions, savings data, and the saved theme from this device? This cannot be undone.", "Reset everything")
    .then((accepted) => {
      if (!accepted) return;
      const replacement = initialState();
      try {
        saveState(replacement);
      } catch (error) {
        notify(error instanceof Error ? error.message : "Could not reset all app data.", true);
        return;
      }
      Object.assign(state, replacement);
      lastCommittedState = JSON.stringify(state);
      let themeError = null;
      try {
        localStorage.removeItem(THEME_KEY);
      } catch (error) {
        themeError = error instanceof Error ? error.message : "Could not reset the saved theme.";
      }
      applyTheme("system");
      modules.split.render();
      modules.spending.render();
      modules.grow.render();
      activateTab(state.activeTab, false);
      resetDialog.close();
      settingsDialog.close();
      onboardingStep = 1;
      showOnboardingStep();
      onboardingDialog.showModal();
      if (themeError) notify(`App data was reset, but the saved theme could not be cleared: ${themeError}`, true);
      else notify("All app data was reset.");
    });
});
document.querySelector("#backup-download").addEventListener("click", () => {
  try {
    const blob = new Blob([createBackup(state)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `hisab-barabar-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    notify("Your data backup has been downloaded.");
  } catch (error) {
    notify(error instanceof Error ? `Could not create a backup: ${error.message}` : "Could not create a backup.", true);
  }
});

const unreadableBackupButton = document.querySelector("#unreadable-backup-download");
if (loaded.unreadableData !== null) unreadableBackupButton.hidden = false;
unreadableBackupButton.addEventListener("click", () => {
  if (typeof loaded.unreadableData !== "string") {
    notify("There is no readable recovery copy available to download.", true);
    return;
  }
  try {
    const blob = new Blob([loaded.unreadableData], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `hisab-barabar-unreadable-recovery-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    unreadableDataDownloaded = true;
    notify("The original unreadable saved data was downloaded. You can now restore a valid backup or continue.");
  } catch (error) {
    notify(error instanceof Error ? `Could not download the recovery copy: ${error.message}` : "Could not download the recovery copy.", true);
  }
});

document.querySelector("#backup-file").addEventListener("change", async (event) => {
  const input = event.currentTarget;
  const [file] = input.files || [];
  if (!file) return;
  try {
    const replacement = parseBackup(await file.text());
    if (loaded.error && (loaded.unreadableData === null || !unreadableDataDownloaded)) {
      notify(loaded.unreadableData
        ? "Download the unreadable-data recovery copy before replacing it."
        : "Saved data could not be read, and no recovery copy is available. Restore was cancelled.", true);
      return;
    }
    if (!await confirmAction("Restore this backup? It will replace all current Hisab Barabar data on this device.", "Restore backup")) {
      input.value = "";
      return;
    }
    saveState(replacement);
    Object.assign(state, replacement);
    lastCommittedState = JSON.stringify(state);
    loaded.error = null;
    loaded.unreadableData = null;
    unreadableBackupButton.hidden = true;
    modules.split.render();
    modules.spending.render();
    modules.grow.render();
    activateTab(state.activeTab, false);
    settingsDialog.close();
    notify("Backup restored successfully.");
  } catch (error) {
    notify(error instanceof Error ? `Could not restore this backup: ${error.message}` : "Could not restore this backup.", true);
  } finally {
    input.value = "";
  }
});

let deferredInstallPrompt = null;
const installButton = document.querySelector("#install-app");
const installHelpDialog = document.querySelector("#install-help-dialog");
window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  deferredInstallPrompt = event;
  installButton.hidden = false;
});
installButton.addEventListener("click", async () => {
  if (!deferredInstallPrompt) {
    installHelpDialog.showModal();
    return;
  }
  const prompt = deferredInstallPrompt;
  deferredInstallPrompt = null;
  try {
    await prompt.prompt();
    const choice = await prompt.userChoice;
    notify(choice.outcome === "accepted" ? "Hisab Barabar is being installed." : "The install prompt was dismissed.");
  } catch (error) {
    notify(error instanceof Error ? `Could not open the install prompt: ${error.message}` : "Could not open the install prompt.", true);
    installHelpDialog.showModal();
  }
});
window.addEventListener("appinstalled", () => {
  deferredInstallPrompt = null;
});

activateTab(state.activeTab, false);
renderHome();
if (loaded.error) {
  const recoveryMessage = loaded.unreadableData !== null
    ? "Your original saved data has not been overwritten. Download its recovery copy or restore a backup."
    : "This session is read-only because no readable saved-data copy is available.";
  notify(`${loaded.error} ${recoveryMessage}`, true);
}
else if (loaded.migrated) {
  if (persist()) notify("Your existing shared expenses were brought into the new Split tab.");
}

const onboardingDialog = document.querySelector("#onboarding-dialog");
let onboardingStep = 1;
function showOnboardingStep() {
  document.querySelectorAll("[data-onboarding-step]").forEach((step) => {
    step.hidden = Number(step.dataset.onboardingStep) !== onboardingStep;
  });
  document.querySelector("#onboarding-title").textContent = onboardingStep === 1 ? "Set up your first group"
    : onboardingStep === 2 ? "Who are you?" : "Add your friends";
}
function finishOnboarding(skip = false) {
  if (skip) {
    state.onboardingComplete = true;
  } else {
    const tripName = document.querySelector("#onboarding-trip").value.trim();
    const yourName = document.querySelector("#onboarding-you").value.trim();
    const friendsText = document.querySelector("#onboarding-friends").value;
    if (!tripName || tripName.length > 50 || !yourName || yourName.length > 40) {
      notify("Enter a trip name and your name before finishing setup.", true);
      onboardingStep = !tripName ? 1 : 2;
      showOnboardingStep();
      return;
    }
    const friendNames = friendsText.split(/[,\n]/).map((name) => name.trim()).filter(Boolean);
    if (friendNames.some((name) => name.length > 40)
      || new Set([yourName, ...friendNames].map((name) => name.toLocaleLowerCase())).size !== friendNames.length + 1) {
      notify("Friend names must be unique and no longer than 40 characters.", true);
      onboardingStep = 3;
      showOnboardingStep();
      return;
    }
    const group = state.groups.find(({ id }) => id === state.activeGroupId) || state.groups[0];
    group.name = tripName;
    group.people = [
      { id: createId(), name: yourName, upi: "", archived: false, isMe: true },
      ...friendNames.map((name) => ({ id: createId(), name, upi: "", archived: false, isMe: false })),
    ];
    state.onboardingComplete = true;
  }
  if (!persist()) return;
  onboardingDialog.close();
  modules.split.render();
  modules.home.render();
  notify(skip ? "Setup skipped. You can create a group whenever you’re ready." : "Your first group is ready.");
}

document.querySelectorAll(".onboarding-next").forEach((button) => {
  button.addEventListener("click", () => {
    if (onboardingStep === 1 && !document.querySelector("#onboarding-trip").value.trim()) {
      notify("Enter a trip name to continue.", true);
      document.querySelector("#onboarding-trip").focus();
      return;
    }
    if (onboardingStep === 2 && !document.querySelector("#onboarding-you").value.trim()) {
      notify("Enter your name to continue.", true);
      document.querySelector("#onboarding-you").focus();
      return;
    }
    onboardingStep = Math.min(3, onboardingStep + 1);
    showOnboardingStep();
    if (onboardingStep === 2) document.querySelector("#onboarding-you").focus();
    if (onboardingStep === 3) document.querySelector("#onboarding-friends").focus();
  });
});
document.querySelectorAll(".onboarding-back").forEach((button) => {
  button.addEventListener("click", () => {
    onboardingStep = Math.max(1, onboardingStep - 1);
    showOnboardingStep();
  });
});
document.querySelector("#onboarding-finish").addEventListener("click", () => finishOnboarding());
document.querySelector("#onboarding-skip").addEventListener("click", () => finishOnboarding(true));
if (!state.onboardingComplete && !loaded.error) {
  showOnboardingStep();
  onboardingDialog.showModal();
}

const quickAddDialog = document.querySelector("#quick-add-dialog");
const quickAddForm = document.querySelector("#quick-add-form");
const quickAddKind = document.querySelector("#quick-add-kind");
const quickAddCurrencyLabel = document.querySelector("#quick-add-currency-label");
const quickAddDate = document.querySelector("#quick-add-date");
const quickAddPayer = document.querySelector("#quick-add-payer");
const quickAddCategory = document.querySelector("#quick-add-category");
const quickSharedOptions = document.querySelector("#quick-shared-options");
const quickPersonalOptions = document.querySelector("#quick-personal-options");

function refreshQuickAddOptions() {
  const personal = quickAddKind.value === "personal";
  quickSharedOptions.hidden = personal;
  quickPersonalOptions.hidden = !personal;
  const group = state.groups.find(({ id }) => id === state.activeGroupId) || state.groups[0];
  quickAddCurrencyLabel.textContent = personal ? "INR" : group.currency;
  quickAddPayer.replaceChildren(...group.people.filter(({ archived }) => !archived).map((person) => {
    const option = make("option", "", person.name);
    option.value = person.id;
    return option;
  }));
  const me = group.people.find(({ isMe, archived }) => isMe && !archived);
  if (me) quickAddPayer.value = me.id;
  quickAddCategory.replaceChildren(...[...document.querySelector("#ca-category").options].map((source) => {
    const option = make("option", "", source.textContent);
    option.value = source.value;
    return option;
  }));
}

document.querySelector("#floating-add").addEventListener("click", () => {
  quickAddForm.reset();
  const activeGroup = state.groups.find(({ id }) => id === state.activeGroupId) || state.groups[0];
  quickAddKind.value = activeGroup.people.some(({ archived }) => !archived) ? "shared" : "personal";
  quickAddDate.value = toDateInputValue(new Date());
  refreshQuickAddOptions();
  quickAddDialog.showModal();
  document.querySelector("#quick-add-description").focus();
});
quickAddKind.addEventListener("change", refreshQuickAddOptions);
quickAddForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const description = document.querySelector("#quick-add-description").value.trim();
  const amount = parseRupeesToPaise(document.querySelector("#quick-add-amount").value);
  const date = quickAddDate.value;
  if (!description || !Number.isSafeInteger(amount) || amount <= 0 || !date) {
    notify("Enter a description, a valid amount, and a date.", true);
    return;
  }
  quickAddDialog.close();
  if (quickAddKind.value === "personal") {
    activateTab("spending");
    document.querySelector("#ca-description").value = description;
    document.querySelector("#ca-amount").value = formatPaiseInput(amount);
    document.querySelector("#ca-type").value = "expense";
    document.querySelector("#ca-date").value = date;
    modules.spending.render();
    document.querySelector("#ca-category").value = quickAddCategory.value;
    document.querySelector("#ca-form").requestSubmit();
    return;
  }
  activateTab("split");
  modules.split.render();
  document.querySelector("#split-description").value = description;
  document.querySelector("#split-amount").value = formatPaiseInput(amount);
  document.querySelector("#split-date").value = date;
  document.querySelector("#split-paid-by").value = quickAddPayer.value;
  document.querySelector('input[name="split-mode"][value="equal"]').checked = true;
  document.querySelectorAll('input[name="split-person"]').forEach((input) => { input.checked = true; });
  document.querySelector("#split-expense-form").requestSubmit();
});

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch((error) => {
      notify(error instanceof Error ? `Offline support could not be enabled: ${error.message}` : "Offline support could not be enabled.", true);
    });
  });
}
