import { createBackup, initialState, loadState, parseBackup, saveState, THEME_KEY } from "./storage.js";
import { initSplit } from "./split.js";
import { initCA } from "./ca.js";
import { initGrow } from "./grow.js";

const loaded = loadState();
const state = loaded.state;
const message = document.querySelector("#app-message");
const modules = {};

function notify(text, isError = false) {
  message.textContent = text;
  message.classList.toggle("error", isError);
}

function persist() {
  try {
    saveState(state);
    return true;
  } catch (error) {
    notify(error instanceof Error ? error.message : "Could not save your data.", true);
    return false;
  }
}

function activateTab(tab, shouldSave = true) {
  const selectedTab = ["split", "ca", "grow"].includes(tab) ? tab : "split";
  state.activeTab = selectedTab;
  document.querySelectorAll(".tab-button, .nav-item").forEach((button) => {
    const active = button.dataset.tab === selectedTab;
    button.classList.toggle("is-active", active);
    if (button.matches('[role="tab"]')) button.setAttribute("aria-selected", String(active));
    if (button.classList.contains("nav-item")) {
      if (active) button.setAttribute("aria-current", "page");
      else button.removeAttribute("aria-current");
    }
  });
  document.querySelectorAll(".tab-panel").forEach((panel) => {
    const active = panel.id === `panel-${selectedTab}`;
    panel.hidden = !active;
    panel.classList.toggle("is-active", active);
  });
  if (shouldSave && !persist()) return;
  modules[selectedTab]?.render();
}

modules.split = initSplit(state, { save: persist, notify });
modules.ca = initCA(state, { save: persist, notify });
modules.grow = initGrow(state, { save: persist, notify });

document.querySelectorAll("[data-tab]").forEach((button) => {
  if (!button.matches(".tab-button, .nav-item")) return;
  button.addEventListener("click", () => activateTab(button.dataset.tab));
});

function applyTheme(theme) {
  const isDark = theme === "dark";
  document.documentElement.dataset.theme = isDark ? "dark" : "light";
  const toggle = document.querySelector("#theme-toggle");
  toggle.setAttribute("aria-pressed", String(isDark));
  toggle.setAttribute("aria-label", `Switch to ${isDark ? "light" : "dark"} mode`);
  modules.ca.render();
  modules.grow.render();
}

let theme = "dark";
try {
  theme = localStorage.getItem(THEME_KEY) === "light" ? "light" : "dark";
} catch (error) {
  notify(error instanceof Error ? `Could not load your appearance setting: ${error.message}` : "Could not load your appearance setting.", true);
}
applyTheme(theme);

document.querySelector("#theme-toggle").addEventListener("click", () => {
  const nextTheme = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  applyTheme(nextTheme);
  try {
    localStorage.setItem(THEME_KEY, nextTheme);
    notify(`${nextTheme === "dark" ? "Dark" : "Light"} mode enabled.`);
  } catch (error) {
    notify(error instanceof Error ? `Theme changed, but could not save the setting: ${error.message}` : "Theme changed, but could not save the setting.", true);
  }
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
  if (!window.confirm(`Clear all people and expenses in "${group.name}"? Other trips will not be affected.`)) return;
  const previousPeople = group.people;
  const previousExpenses = group.expenses;
  group.people = [];
  group.expenses = [];
  if (!persist()) {
    group.people = previousPeople;
    group.expenses = previousExpenses;
    modules.split.render();
    return;
  }
  modules.split.render();
  resetDialog.close();
  notify(`${group.name} was cleared. Other trips are unchanged.`);
});
document.querySelector("#reset-all").addEventListener("click", () => {
  if (!window.confirm("Clear all trips, personal transactions, savings data, and the saved theme from this device? This cannot be undone.")) return;
  const replacement = initialState();
  try {
    saveState(replacement);
  } catch (error) {
    notify(error instanceof Error ? error.message : "Could not reset all app data.", true);
    return;
  }
  Object.assign(state, replacement);
  let themeError = null;
  try {
    localStorage.removeItem(THEME_KEY);
  } catch (error) {
    themeError = error instanceof Error ? error.message : "Could not reset the saved theme.";
  }
  applyTheme("dark");
  modules.split.render();
  modules.ca.render();
  modules.grow.render();
  activateTab(state.activeTab, false);
  resetDialog.close();
  if (themeError) notify(`App data was reset, but the saved theme could not be cleared: ${themeError}`, true);
  else notify("All app data was reset.");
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
    URL.revokeObjectURL(url);
    notify("Your data backup has been downloaded.");
  } catch (error) {
    notify(error instanceof Error ? `Could not create a backup: ${error.message}` : "Could not create a backup.", true);
  }
});

document.querySelector("#backup-file").addEventListener("change", async (event) => {
  const input = event.currentTarget;
  const [file] = input.files || [];
  if (!file) return;
  try {
    const replacement = parseBackup(await file.text());
    if (!window.confirm("Restore this backup? It will replace all current Hisab Barabar data on this device.")) {
      input.value = "";
      return;
    }
    saveState(replacement);
    Object.assign(state, replacement);
    modules.split.render();
    modules.ca.render();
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
if (loaded.error) notify(`${loaded.error} A fresh workspace is ready; try restoring a backup if you have one.`, true);
else if (loaded.migrated) {
  if (persist()) notify("Your existing shared expenses were brought into the new Split tab.");
}

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch((error) => {
      notify(error instanceof Error ? `Offline support could not be enabled: ${error.message}` : "Offline support could not be enabled.", true);
    });
  });
}
