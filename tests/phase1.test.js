import assert from "node:assert/strict";
import test from "node:test";
import { parseSmsTransaction } from "../ca.js";
import { adjustSIPAmount, calculateSIP } from "../grow.js";
import { distribute, getTransfers } from "../split.js";
import {
  initialState,
  loadState,
  parseBackup,
  parseRupeesToPaise,
  formatPaiseInput,
  formatRupees,
  sanitizeState,
  saveState,
  STORAGE_KEY,
} from "../storage.js";

test("splits a paise remainder without changing the total", () => {
  const shares = distribute(100, ["a", "b", "c"]);
  assert.deepEqual(shares.map(({ amount }) => amount), [34, 33, 33]);
  assert.equal(shares.reduce((sum, share) => sum + share.amount, 0), 100);
});

test("balances include partial payments and preserve outstanding settlement", () => {
  const group = {
    people: [{ id: "a" }, { id: "b" }],
    expenses: [{ amount: 10000, paidBy: "a", shares: [{ personId: "a", amount: 5000 }, { personId: "b", amount: 5000 }] }],
    payments: [{ from: "b", to: "a", amount: 2500 }],
  };
  assert.deepEqual(getTransfers(group), [{ from: "b", to: "a", amount: 2500 }]);
});

test("parses bank SMS amounts and directions without mistaking balances or failures", () => {
  const cases = [
    ["A/c XX1234 debited by Rs.250.00; SWIGGY credited", 25000, "expense"],
    ["Rs 499 spent on your HDFC Bank Credit Card at AMAZON", 49900, "expense"],
    ["Avl Bal Rs 18,500.00. Rs 200 debited from A/c XX12", 20000, "expense"],
    ["INR 45,000 credited. Salary", 4500000, "income"],
  ];
  for (const [message, amount, type] of cases) {
    assert.equal(parseSmsTransaction(message)?.amount, amount);
    assert.equal(parseSmsTransaction(message)?.type, type);
  }
  assert.equal(parseSmsTransaction("Avl Bal: Rs 18,500.00. Rs 200 debited")?.amount, 20000);
  assert.equal(parseSmsTransaction("Payment of Rs 500 failed"), null);
  assert.equal(parseSmsTransaction("Rs 12.345 debited"), null);
});

test("SIP projections stay in paise and inflation adjusts every plotted value", () => {
  const result = calculateSIP({ monthly: 10000, stepUp: 10, annualReturn: 0, years: 2 });
  assert.equal(result.invested, 252000);
  assert.equal(result.corpus, result.invested);
  assert.equal(result.points[1].corpus, 120000);
  assert.equal(adjustSIPAmount(result.corpus, 2, true), Math.round(result.corpus / 1.06 ** 2));
  assert.equal(adjustSIPAmount(result.points[1].invested, 1, true), Math.round(120000 / 1.06));
});

test("migrates version 2 SIP rupees into version 3 paise", () => {
  const current = initialState();
  const old = {
    ...current,
    version: 2,
    groups: [{ ...current.groups[0], payments: undefined }],
    grow: { ...current.grow, sip: { ...current.grow.sip, monthly: 5000 } },
  };
  const migrated = sanitizeState(old);
  assert.equal(migrated.version, 3);
  assert.equal(migrated.grow.sip.monthly, 500000);
  assert.deepEqual(migrated.groups[0].payments, []);
});

test("accepts legacy backups and preserves all legacy expenses", () => {
  const migrated = parseBackup(JSON.stringify({
    members: ["Asha", "Ravi"],
    expenses: [{ id: "old-expense", description: "Dinner", amount: 12.34, paidBy: "Asha", splitBetween: ["Asha", "Ravi"] }],
  }));
  assert.equal(migrated.groups[0].expenses.length, 1);
  assert.equal(migrated.groups[0].expenses[0].amount, 1234);
});

test("does not overwrite unreadable saved data and returns its recovery copy", () => {
  const raw = "{ not valid saved data";
  globalThis.localStorage = {
    getItem: (key) => key === STORAGE_KEY ? raw : null,
  };
  const loaded = loadState();
  assert.equal(loaded.unreadableData, raw);
  assert.ok(loaded.error);
  assert.equal(globalThis.localStorage.getItem(STORAGE_KEY), raw);
});

test("treats an empty saved value as unreadable and blocks unsafe legacy migration", () => {
  globalThis.localStorage = { getItem: (key) => key === STORAGE_KEY ? "" : null };
  const empty = loadState();
  assert.equal(empty.unreadableData, "");
  assert.ok(empty.error);

  const legacy = JSON.stringify({
    members: ["Asha"],
    expenses: [{ description: "Dinner", amount: 10, paidBy: "Asha", splitBetween: ["Missing person"] }],
  });
  globalThis.localStorage = { getItem: (key) => key === STORAGE_KEY ? null : legacy };
  const unsafeMigration = loadState();
  assert.equal(unsafeMigration.unreadableData, legacy);
  assert.ok(unsafeMigration.error);
});

test("a failed storage write leaves the previous saved value intact", () => {
  const previous = "previous value";
  globalThis.localStorage = {
    getItem: () => previous,
    setItem: () => { throw new Error("quota exceeded"); },
  };
  assert.throws(() => saveState(initialState()), /Could not save your data/);
  assert.equal(globalThis.localStorage.getItem(STORAGE_KEY), previous);
});

test("rupee inputs convert to exact safe integer paise", () => {
  assert.equal(parseRupeesToPaise("18,500"), null);
  assert.equal(parseRupeesToPaise("18500.09"), 1850009);
  assert.equal(parseRupeesToPaise("1.005"), null);
  assert.equal(parseRupeesToPaise(" "), null);
});

test("formats large paise values without floating-point cent loss", () => {
  assert.equal(formatPaiseInput(Number.MAX_SAFE_INTEGER), "90071992547409.91");
  assert.equal(formatPaiseInput(100), "1");
  assert.equal(formatRupees(120), "₹1.2");
  assert.equal(formatRupees(150, 0), "₹2");
  assert.ok(formatRupees(Number.MAX_SAFE_INTEGER).endsWith(".91"));
});
