import assert from "node:assert/strict";
import test from "node:test";
import { distributeByWeights, getPersonalBalance } from "../split.js";
import { allocateBudget, changeGoalBalance } from "../grow.js";
import {
  createCsv,
  formatMoney,
  initialState,
  sanitizeState,
  toDateInputValue,
} from "../storage.js";

test("weighted splits distribute every minor unit deterministically", () => {
  const shares = distributeByWeights(10001, [
    { personId: "a", weight: 1 },
    { personId: "b", weight: 2 },
  ]);
  assert.deepEqual(shares, [
    { personId: "a", amount: 3334 },
    { personId: "b", amount: 6667 },
  ]);
  assert.equal(shares.reduce((sum, share) => sum + share.amount, 0), 10001);
  assert.deepEqual(distributeByWeights(100, [{ personId: "a", weight: 0 }]), []);
});

test("version 4 trip data migrates to INR without changing expenses", () => {
  const old = initialState();
  old.version = 4;
  delete old.grow.budgetSplit;
  const group = old.groups[0];
  delete group.currency;
  group.people = [{ id: "a", name: "Asha" }];
  group.expenses = [{
    id: "meal",
    description: "Dinner",
    amount: 12345,
    paidBy: "a",
    mode: "equal",
    shares: [{ personId: "a", amount: 12345 }],
    createdAt: "2026-03-10T12:00:00.000Z",
  }];
  const normalized = sanitizeState(old);
  assert.equal(normalized.version, 8);
  assert.equal(normalized.groups[0].currency, "INR");
  assert.equal(normalized.groups[0].people[0].isMe, false);
  assert.deepEqual(normalized.grow.budgetSplit, { needs: 50, wants: 30, savings: 20 });
  assert.deepEqual(normalized.grow.goals, []);
  assert.equal(normalized.groups[0].expenses[0].amount, 12345);
  assert.equal(normalized.groups[0].expenses[0].date, toDateInputValue("2026-03-10T12:00:00.000Z"));
});

test("version 5 data keeps user goals and receives a default editable budget split", () => {
  const old = initialState();
  old.version = 5;
  delete old.grow.budgetSplit;
  old.grow.goals = [{ id: "goal-1", name: "Camera", target: 200000, saved: 50000 }];
  const normalized = sanitizeState(old);
  assert.equal(normalized.version, 8);
  assert.deepEqual(normalized.grow.goals, old.grow.goals);
  assert.deepEqual(normalized.grow.budgetSplit, { needs: 50, wants: 30, savings: 20 });
});

test("fresh state starts on Home while older backups keep their existing profile", () => {
  const fresh = initialState();
  assert.equal(fresh.activeTab, "home");
  assert.equal(fresh.onboardingComplete, false);

  const existing = initialState();
  existing.version = 7;
  existing.activeTab = "ca";
  delete existing.onboardingComplete;
  const migrated = sanitizeState(existing);
  assert.equal(migrated.activeTab, "spending");
  assert.equal(migrated.onboardingComplete, true);
});

test("editable budget allocations total exactly to the paise", () => {
  const state = initialState();
  assert.deepEqual(state.grow.budgetSplit, { needs: 50, wants: 30, savings: 20 });
  assert.deepEqual(state.grow.goals, []);
  const amounts = allocateBudget(10001, [50, 30, 20]);
  assert.deepEqual(amounts, [5001, 3000, 2000]);
  assert.equal(amounts.reduce((sum, amount) => sum + amount, 0), 10001);
  assert.deepEqual(allocateBudget(1, [50, 50, 0]), [1, 0, 0]);
  assert.deepEqual(allocateBudget(Number.MAX_SAFE_INTEGER, [33, 33, 34])
    .reduce((sum, amount) => sum + amount, 0), Number.MAX_SAFE_INTEGER);
  assert.equal(allocateBudget(1000, [40, 30, 20]), null);
});

test("goal deposits and withdrawals preserve safe balances", () => {
  assert.equal(changeGoalBalance(10000, 2500, "withdraw"), 7500);
  assert.equal(changeGoalBalance(10000, 11000, "withdraw"), null);
  assert.equal(changeGoalBalance(10000, 2500, "add"), 12500);
  assert.equal(changeGoalBalance(Number.MAX_SAFE_INTEGER, 1, "add"), null);
});

test("the selected group member's net amount is shown as owing or due", () => {
  const group = {
    people: [{ id: "a", isMe: true }, { id: "b" }, { id: "c" }],
    expenses: [{
      amount: 9000,
      paidBy: "a",
      shares: [{ personId: "a", amount: 3000 }, { personId: "b", amount: 3000 }, { personId: "c", amount: 3000 }],
    }],
    payments: [{ from: "b", to: "a", amount: 1000 }],
  };
  assert.deepEqual(getPersonalBalance(group), { personId: "a", owes: 0, gets: 5000 });
  group.expenses[0].paidBy = "b";
  group.payments = [];
  assert.deepEqual(getPersonalBalance(group), { personId: "a", owes: 3000, gets: 0 });
  group.people.forEach((person) => { person.isMe = false; });
  assert.equal(getPersonalBalance(group), null);
});

test("the self designation survives normalization and cannot be duplicated in a group", () => {
  const state = initialState();
  state.groups[0].people = [
    { id: "a", name: "Asha", isMe: true },
    { id: "b", name: "Ravi", isMe: false },
  ];
  assert.deepEqual(sanitizeState(state).groups[0].people.map(({ isMe }) => isMe), [true, false]);
  state.groups[0].people[1].isMe = true;
  assert.throws(() => sanitizeState(state), /Only one group member/);
});

test("trip currencies format integer minor units without floating-point loss", () => {
  const expected = {
    INR: "₹123.45",
    USD: "US$123.45",
    EUR: "€123.45",
    GBP: "£123.45",
    AED: "AED 123.45",
    SGD: "S$123.45",
    AUD: "A$123.45",
    CAD: "CA$123.45",
  };
  Object.entries(expected).forEach(([currency, value]) => assert.equal(formatMoney(12345, currency), value));
  assert.equal(formatMoney(123456789, "USD"), "US$1,234,567.89");
  assert.equal(formatMoney(123456789, "INR"), "₹12,34,567.89");
  assert.equal(formatMoney(Number.MAX_SAFE_INTEGER, "USD").endsWith(".91"), true);
  assert.equal(formatMoney(12345n, "EUR"), "€123.45");
  assert.equal(formatMoney(900719925474099300n, "USD"), "US$9,007,199,254,740,993");
  assert.throws(() => formatMoney(100, "JPY"), /Unsupported currency/);
});

test("CSV export quotes cells and neutralizes spreadsheet formulas", () => {
  assert.equal(createCsv([
    ["Description", "Amount"],
    ["=1+1", "12.50"],
    ['Dinner, "friends"', "50"],
    ["\t@SUM(A1:A2)", "10"],
  ]), '"Description","Amount"\r\n"\'=1+1","12.50"\r\n"Dinner, ""friends""","50"\r\n"\'\t@SUM(A1:A2)","10"');
});
