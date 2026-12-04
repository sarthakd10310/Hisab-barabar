import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { initialState } from "../storage.js";

async function expectNoHorizontalOverflow(page) {
  const layout = await page.evaluate(() => ({
    clientWidth: document.documentElement.clientWidth,
    documentWidth: document.documentElement.scrollWidth,
    bodyWidth: document.body.scrollWidth,
    smallText: [...document.querySelectorAll("body *")]
      .filter((element) => element.getClientRects().length
        && !element.closest(".sr-only")
        && parseFloat(getComputedStyle(element).fontSize) < 12)
      .map((element) => element.textContent.trim().slice(0, 30)),
    smallTargets: [...document.querySelectorAll("button, a.button, select, input:not([type=checkbox]):not([type=radio]):not([type=file]), summary, .person-choice, .toggle-field, .restore-button")]
      .filter((element) => element.getClientRects().length)
      .filter((element) => {
        const { width, height } = element.getBoundingClientRect();
        return width < 43.5 || height < 43.5;
      })
      .map((element) => element.outerHTML.slice(0, 80)),
  }));
  expect(layout.documentWidth).toBeLessThanOrEqual(layout.clientWidth);
  expect(layout.bodyWidth).toBeLessThanOrEqual(layout.clientWidth);
  expect(layout.smallText).toEqual([]);
  expect(layout.smallTargets).toEqual([]);
}

async function openFreshApp(page) {
  await page.goto("/");
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(page.locator("#onboarding-dialog")).toBeVisible();
  await expectNoHorizontalOverflow(page);
}

async function skipOnboarding(page) {
  await page.locator("#onboarding-skip").click();
  await expect(page.locator("#onboarding-dialog")).not.toBeVisible();
}

async function completeOnboarding(page, trip = "Browser trip") {
  await openFreshApp(page);
  await page.locator("#onboarding-trip").fill(trip);
  await page.locator(".onboarding-step:not([hidden]) .onboarding-next").click();
  await page.locator("#onboarding-you").fill("You");
  await page.locator(".onboarding-step:not([hidden]) .onboarding-next").click();
  await page.locator("#onboarding-friends").fill("Alex");
  await page.locator("#onboarding-finish").click();
  await expect(page.locator("#onboarding-dialog")).not.toBeVisible();
}

async function addPersonalTransaction(page, description, amount) {
  await page.locator("#floating-add").click();
  await page.locator("#quick-add-description").fill(description);
  await page.locator("#quick-add-amount").fill(amount);
  await page.locator("#quick-add-form button[type=submit]").click();
  await expect(page.locator("#ca-transactions .transaction-row")).toContainText(description);
}

test("first launch offers the three-step group setup and can finish", async ({ page }) => {
  await completeOnboarding(page);
  await expect(page.locator("#group-select")).toContainText("Browser trip");
  await expect(page.locator("#split-people")).toContainText("You");
  await expect(page.locator("#split-people")).toContainText("Alex");
  await expectNoHorizontalOverflow(page);
});

test("quick add, edit, delete, and undo preserve the personal transaction", async ({ page }) => {
  await openFreshApp(page);
  await skipOnboarding(page);
  await addPersonalTransaction(page, "Browser-test tea", "42.50");
  await expectNoHorizontalOverflow(page);

  await page.getByRole("button", { name: "Edit Browser-test tea" }).click();
  await page.locator("#ca-description").fill("Edited tea");
  await page.locator("#ca-amount").fill("43.21");
  await page.locator("#ca-submit").click();
  await expect(page.locator("#ca-transactions .transaction-row")).toContainText("Edited tea");
  await expect(page.locator("#ca-transactions .transaction-row")).toContainText("₹43.21");

  await page.getByRole("button", { name: "Delete Edited tea" }).click();
  await expect(page.locator("#ca-transactions .transaction-row")).toHaveCount(0);
  await page.locator("#undo-action").click();
  await expect(page.locator("#ca-transactions .transaction-row")).toContainText("Edited tea");
  await expectNoHorizontalOverflow(page);
});

test("settlement records a partial payment and updates the remaining balance", async ({ page }) => {
  await completeOnboarding(page, "Settlement test");
  await page.locator("#nav-groups").click();
  await page.locator("#split-description").fill("Shared dinner");
  await page.locator("#split-amount").fill("100");
  await page.locator("#split-paid-by").selectOption({ label: "You" });
  await page.locator("#split-submit").click();
  await expect(page.locator("#settlement-list .settlement-row")).toContainText("Alex");
  await expectNoHorizontalOverflow(page);

  await page.getByRole("button", { name: "Mark as paid" }).click();
  await page.locator("#payment-amount").fill("20");
  await page.locator("#payment-form button[type=submit]").click();
  await expect(page.locator("#payment-history .payment-history-row")).toHaveCount(1);
  await expect(page.locator("#settlement-list .settlement-amount")).toContainText("30");
  await expectNoHorizontalOverflow(page);
});

test("backup export and restore recover the saved personal transaction", async ({ page }) => {
  await openFreshApp(page);
  await skipOnboarding(page);
  await addPersonalTransaction(page, "Backup test coffee", "18.25");
  await page.locator("#settings-open").click();

  const downloadPromise = page.waitForEvent("download");
  await page.locator("#backup-download").click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/^hisab-barabar-backup-.*\.json$/);
  const backup = await readFile(await download.path());
  expect(backup.toString()).toContain("Backup test coffee");

  await page.evaluate(() => {
    const key = "hisab-barabar-data-v2";
    const saved = JSON.parse(localStorage.getItem(key));
    saved.ca.transactions = [];
    localStorage.setItem(key, JSON.stringify(saved));
  });
  await page.reload();
  await page.locator("#settings-open").click();
  await page.locator("#backup-file").setInputFiles({
    name: "hisab-barabar-backup.json",
    mimeType: "application/json",
    buffer: backup,
  });
  await expect(page.locator("#confirm-dialog")).toBeVisible();
  await page.locator("#confirm-accept").click();
  await expect(page.locator("#app-message")).toContainText("Backup restored successfully.");
  await expect(page.locator("#settings-dialog")).not.toBeVisible();
  await expect(page.locator("#ca-transactions .transaction-row")).toContainText("Backup test coffee");
  await expectNoHorizontalOverflow(page);
});

test("Hindi interface changes do not translate user-entered records or alter finance data", async ({ page }) => {
  await openFreshApp(page);
  await skipOnboarding(page);
  await addPersonalTransaction(page, "Home", "5");
  const originalData = await page.evaluate(() => localStorage.getItem("hisab-barabar-data-v2"));
  await page.locator("#settings-open").click();
  await page.locator("#language-mode").selectOption("hi");

  await expect(page.locator("html")).toHaveAttribute("lang", "hi");
  await expect(page.locator("#nav-home small")).toHaveText("होम");
  await expect(page.locator("#nav-spending small")).toHaveText("खर्च");
  await expect(page.locator("#panel-home .home-lists h2").nth(0)).toHaveText("यात्राएँ और समूह");
  await expect(page.locator("#panel-home .home-lists h2").nth(1)).toHaveText("हाल की गतिविधि");
  await expect(page.locator("#ca-transactions .transaction-copy strong")).toHaveText("Home");
  expect(await page.evaluate(() => localStorage.getItem("hisab-barabar-data-v2"))).toBe(originalData);
  expect(await page.evaluate(() => localStorage.getItem("hisab-barabar-language"))).toBe("hi");
  await expectNoHorizontalOverflow(page);
});

test("service-worker upgrade keeps existing data and loads the app offline", async ({ page }) => {
  const state = initialState();
  state.onboardingComplete = true;
  state.ca.transactions.push({
    id: "preserved-transaction",
    description: "Kept offline",
    amount: 98765,
    type: "expense",
    category: "Food",
    date: new Date().toISOString().slice(0, 10),
  });
  const serializedState = JSON.stringify(state);

  await page.goto("/browser-tests/seed.html");
  await page.evaluate(async ({ key, value }) => {
    localStorage.setItem(key, value);
    const oldCache = await caches.open("hisab-barabar-shell-v20");
    await oldCache.put(new URL("./index.html", location.href), new Response("<!doctype html>stale shell"));
  }, { key: "hisab-barabar-data-v2", value: serializedState });
  await page.goto("/");
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
  await page.waitForFunction(async () => !(await caches.keys()).includes("hisab-barabar-shell-v20"));
  await expect(page.locator("#home-recent").getByText("Kept offline", { exact: true })).toBeVisible();
  await expectNoHorizontalOverflow(page);

  const upgraded = await page.evaluate(async () => {
    const names = await caches.keys();
    const cache = await caches.open("hisab-barabar-shell-v21");
    const paths = [
      "./index.html",
      "./privacy.html",
      "./vendor/chart.umd.js",
      "./assets/fonts/dm-sans-latin-wght-normal.woff2",
      "./assets/fonts/manrope-latin-wght-normal.woff2",
      "./assets/fonts/noto-sans-devanagari-wght-normal.woff2",
      "./icon-maskable.svg",
    ];
    const cachedAssets = await Promise.all(paths.map((path) => cache.match(new URL(path, location.href))));
    return {
      names,
      savedData: localStorage.getItem("hisab-barabar-data-v2"),
      assetsAvailable: cachedAssets.every(Boolean),
      chartAvailable: typeof window.Chart === "function",
    };
  });
  expect(upgraded.names).toContain("hisab-barabar-shell-v21");
  expect(upgraded.names).not.toContain("hisab-barabar-shell-v20");
  expect(upgraded.savedData).toBe(serializedState);
  expect(upgraded.assetsAvailable).toBe(true);
  expect(upgraded.chartAvailable).toBe(true);

  await page.context().setOffline(true);
  try {
    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(page.locator("#home-recent").getByText("Kept offline", { exact: true })).toBeVisible();
    await expectNoHorizontalOverflow(page);
  } finally {
    await page.context().setOffline(false);
  }
});
