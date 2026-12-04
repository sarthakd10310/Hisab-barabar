export const STORAGE_KEY = "hisab-barabar-data-v2";
export const THEME_KEY = "hisab-barabar-theme";
export const SUPPORTED_CURRENCIES = Object.freeze(["INR", "USD", "EUR", "GBP", "AED", "SGD", "AUD", "CAD"]);
const LEGACY_KEY = "splitwise-tracker-data";
const BUILTIN_CATEGORY_NAMES = new Set(["Food", "Transport", "Shopping", "Housing", "Bills", "Health", "Entertainment", "Income", "Other"]);
const CURRENCY_SYMBOLS = {
  INR: "₹",
  USD: "US$",
  EUR: "€",
  GBP: "£",
  AED: "AED ",
  SGD: "S$",
  AUD: "A$",
  CAD: "CA$",
};

export function createId() {
  if (globalThis.crypto && typeof globalThis.crypto.randomUUID === "function") return globalThis.crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export function parseRupeesToPaise(value) {
  const text = String(value).trim();
  if (text.length > 40 || !/^\d+(?:\.\d{0,2})?$/.test(text)) return null;
  const [whole, fraction = ""] = text.split(".");
  const wholeDigits = whole.replace(/^0+(?=\d)/, "");
  if (wholeDigits.length > 14) return null;
  const amount = BigInt(wholeDigits) * 100n + BigInt(fraction.padEnd(2, "0"));
  return amount <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(amount) : null;
}

export function formatPaiseInput(paise, fixedFraction = false) {
  if (!Number.isSafeInteger(paise)) throw new Error("Money amounts must be safe integer paise.");
  const absolute = BigInt(Math.abs(paise));
  const whole = (absolute / 100n).toString();
  const fraction = (absolute % 100n).toString().padStart(2, "0");
  const decimal = fixedFraction ? fraction : fraction.replace(/0+$/, "");
  return `${paise < 0 ? "-" : ""}${whole}${decimal ? `.${decimal}` : ""}`;
}

export function initialState() {
  const groupId = createId();
  return {
    version: 8,
    activeTab: "home",
    onboardingComplete: false,
    activeGroupId: groupId,
    groups: [{ id: groupId, name: "General Hangout", currency: "INR", people: [], expenses: [], payments: [] }],
    ca: { monthlyBudget: 0, transactions: [], customCategories: [], quickAddPresets: [], voiceLanguage: "en-IN" },
    grow: {
      monthlyIncome: 0,
      budgetSplit: { needs: 50, wants: 30, savings: 20 },
      sip: { monthly: 500000, stepUp: 10, annualReturn: 12, years: 15, inflationAdjusted: false },
      goals: [],
    },
  };
}

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function validId(value) {
  return typeof value === "string" && value.length > 0 && value.length <= 120;
}

function validName(value, limit = 80) {
  return typeof value === "string" && value.trim().length > 0 && value.trim().length <= limit;
}

function validPaise(value, { allowZero = true } = {}) {
  return Number.isSafeInteger(value) && (allowZero ? value >= 0 : value > 0);
}

function validCalendarDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(year, month - 1, day, 12);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
}

function normalizeGroup(group) {
  if (!isRecord(group) || !validId(group.id) || !validName(group.name, 50) || !Array.isArray(group.people) || !Array.isArray(group.expenses)) {
    throw new Error("A group in this backup has an invalid format.");
  }
  const currency = group.currency === undefined ? "INR" : group.currency;
  if (!SUPPORTED_CURRENCIES.includes(currency)) throw new Error("A trip in this backup has an unsupported currency.");
  const people = group.people.map((person) => {
    if (!isRecord(person) || !validId(person.id) || !validName(person.name, 40)
      || (person.isMe !== undefined && typeof person.isMe !== "boolean")) throw new Error("A group member in this backup is invalid.");
    if (person.upi !== undefined && (typeof person.upi !== "string" || person.upi.length > 100)) throw new Error("A UPI ID in this backup is invalid.");
    return { id: person.id, name: person.name.trim(), upi: (person.upi || "").trim(), archived: person.archived === true, isMe: person.isMe === true };
  });
  if (new Set(people.map(({ id }) => id)).size !== people.length) throw new Error("Group member IDs must be unique.");
  if (people.filter(({ isMe }) => isMe).length > 1) throw new Error("Only one group member can be marked as you.");
  const personIds = new Set(people.map(({ id }) => id));
  const expenses = group.expenses.map((expense) => {
    if (!isRecord(expense) || !validId(expense.id) || !validName(expense.description, 100) || !validPaise(expense.amount, { allowZero: false }) || !personIds.has(expense.paidBy) || !Array.isArray(expense.shares) || !expense.shares.length) {
      throw new Error("A shared expense in this backup is invalid.");
    }
    if (!["equal", "exact", "percentage", "shares"].includes(expense.mode)) throw new Error("A shared expense has an unknown split mode.");
    if (expense.date !== undefined && !validCalendarDate(expense.date)) throw new Error("A shared expense date in this backup is invalid.");
    const shares = expense.shares.map((share) => {
      if (!isRecord(share) || !personIds.has(share.personId) || !validPaise(share.amount)) throw new Error("A split amount in this backup is invalid.");
      return { personId: share.personId, amount: share.amount };
    });
    const shareTotal = shares.reduce((sum, share) => sum + BigInt(share.amount), 0n);
    if (new Set(shares.map(({ personId }) => personId)).size !== shares.length || shareTotal !== BigInt(expense.amount)) {
      throw new Error("The participant shares for a shared expense do not match its total.");
    }
    const createdAt = typeof expense.createdAt === "string" && !Number.isNaN(Date.parse(expense.createdAt))
      ? expense.createdAt
      : new Date().toISOString();
    return {
      id: expense.id,
      description: expense.description.trim(),
      amount: expense.amount,
      paidBy: expense.paidBy,
      mode: expense.mode,
      shares,
      createdAt,
      date: expense.date || toDateInputValue(createdAt),
    };
  });
  if (new Set(expenses.map(({ id }) => id)).size !== expenses.length) throw new Error("Shared expense IDs must be unique.");
  const expenseTotal = expenses.reduce((sum, expense) => sum + expense.amount, 0);
  if (!Number.isSafeInteger(expenseTotal)) throw new Error("The shared expense total exceeds the safe money limit.");
  const paymentsInput = group.payments === undefined ? [] : group.payments;
  if (!Array.isArray(paymentsInput)) throw new Error("A trip's payment history in this backup is invalid.");
  const payments = paymentsInput.map((payment) => {
    if (!isRecord(payment) || !validId(payment.id) || !personIds.has(payment.from) || !personIds.has(payment.to)
      || payment.from === payment.to || !validPaise(payment.amount, { allowZero: false })
      || typeof payment.date !== "string" || Number.isNaN(Date.parse(payment.date))) {
      throw new Error("A payment in this backup is invalid.");
    }
    return { id: payment.id, from: payment.from, to: payment.to, amount: payment.amount, date: payment.date };
  });
  if (new Set(payments.map(({ id }) => id)).size !== payments.length) throw new Error("Payment IDs must be unique.");
  const paymentTotal = payments.reduce((sum, payment) => sum + payment.amount, 0);
  if (!Number.isSafeInteger(expenseTotal + paymentTotal)) throw new Error("The trip's expense and payment totals exceed the safe money limit.");
  return { id: group.id, name: group.name.trim(), currency, people, expenses, payments };
}

export function sanitizeState(raw) {
  if (!isRecord(raw) || !Array.isArray(raw.groups) || !raw.groups.length) throw new Error("The backup does not contain valid Hisab Barabar data.");
  const groups = raw.groups.map(normalizeGroup);
  if (new Set(groups.map(({ id }) => id)).size !== groups.length) throw new Error("Group IDs must be unique.");

  const base = initialState();
  const caInput = isRecord(raw.ca) ? raw.ca : {};
  const categoriesInput = caInput.customCategories === undefined ? [] : caInput.customCategories;
  if (!Array.isArray(categoriesInput) || categoriesInput.length > 100) throw new Error("Custom categories in this backup are invalid.");
  const customCategories = categoriesInput.map((category) => {
    if (!isRecord(category) || !validId(category.id) || !validName(category.name, 32)
      || !["expense", "income"].includes(category.type)
      || (category.emoji !== undefined && (typeof category.emoji !== "string" || category.emoji.length > 16))) {
      throw new Error("A custom category in this backup is invalid.");
    }
    return { id: category.id, name: category.name.trim(), type: category.type, emoji: category.emoji?.trim() || "🏷️" };
  });
  if (new Set(customCategories.map(({ id }) => id)).size !== customCategories.length) throw new Error("Custom category IDs must be unique.");
  const customNames = customCategories.map(({ name }) => name.toLocaleLowerCase());
  if (new Set(customNames).size !== customNames.length
    || customNames.some((name) => [...BUILTIN_CATEGORY_NAMES].some((builtIn) => builtIn.toLocaleLowerCase() === name))) {
    throw new Error("Custom category names must be unique and cannot replace built-in categories.");
  }
  const presetsInput = caInput.quickAddPresets === undefined ? [] : caInput.quickAddPresets;
  if (!Array.isArray(presetsInput) || presetsInput.length > 100) throw new Error("Quick-add presets in this backup are invalid.");
  const quickAddPresets = presetsInput.map((preset) => {
    if (!isRecord(preset) || !validId(preset.id) || !validName(preset.description, 60)
      || !validPaise(preset.amount, { allowZero: false }) || !validName(preset.category, 40)
      || !["expense", "income"].includes(preset.type)) {
      throw new Error("A quick-add preset in this backup is invalid.");
    }
    return { id: preset.id, description: preset.description.trim(), amount: preset.amount, category: preset.category.trim(), type: preset.type };
  });
  if (new Set(quickAddPresets.map(({ id }) => id)).size !== quickAddPresets.length) throw new Error("Quick-add preset IDs must be unique.");
  const voiceLanguage = ["en-IN", "hi-IN", "mr-IN", "en-IN-auto"].includes(caInput.voiceLanguage) ? caInput.voiceLanguage : "en-IN";
  const transactionsInput = Array.isArray(caInput.transactions) ? caInput.transactions : [];
  const transactions = transactionsInput.map((transaction) => {
    if (!isRecord(transaction) || !validId(transaction.id) || !validName(transaction.description, 100) || !validPaise(transaction.amount, { allowZero: false }) || !["income", "expense"].includes(transaction.type) || !validName(transaction.category, 40)) {
      throw new Error("A personal transaction in this backup is invalid.");
    }
    if (transaction.date !== undefined && (typeof transaction.date !== "string" || Number.isNaN(Date.parse(transaction.date))
      || (/^\d{4}-\d{2}-\d{2}$/.test(transaction.date) && !validCalendarDate(transaction.date)))) {
      throw new Error("A transaction date in this backup is invalid.");
    }
    return {
      id: transaction.id,
      description: transaction.description.trim(),
      amount: transaction.amount,
      category: transaction.category.trim(),
      type: transaction.type,
      date: transaction.date || new Date().toISOString(),
    };
  });
  if (new Set(transactions.map(({ id }) => id)).size !== transactions.length) throw new Error("Personal transaction IDs must be unique.");
  if (!Number.isSafeInteger(transactions.reduce((sum, transaction) => sum + transaction.amount, 0))) {
    throw new Error("The personal transaction total exceeds the safe money limit.");
  }
  const monthlyBudget = caInput.monthlyBudget === undefined ? 0 : caInput.monthlyBudget;
  if (!validPaise(monthlyBudget)) throw new Error("The monthly budget in this backup is invalid.");

  const growInput = isRecord(raw.grow) ? raw.grow : {};
  const monthlyIncome = growInput.monthlyIncome === undefined ? 0 : growInput.monthlyIncome;
  if (!validPaise(monthlyIncome)) throw new Error("The monthly income in this backup is invalid.");
  const budgetSplitInput = growInput.budgetSplit === undefined ? base.grow.budgetSplit : growInput.budgetSplit;
  if (!isRecord(budgetSplitInput)) throw new Error("The monthly budget split in this backup is invalid.");
  const budgetSplit = {
    needs: budgetSplitInput.needs,
    wants: budgetSplitInput.wants,
    savings: budgetSplitInput.savings,
  };
  if (!Object.values(budgetSplit).every((percent) => Number.isInteger(percent) && percent >= 0 && percent <= 100)
    || Object.values(budgetSplit).reduce((sum, percent) => sum + percent, 0) !== 100) {
    throw new Error("Monthly budget percentages must be whole numbers totaling 100%.");
  }
  const sipInput = isRecord(growInput.sip) ? growInput.sip : base.grow.sip;
  const oldSip = !Number.isInteger(raw.version) || raw.version < 3;
  const monthlyInput = sipInput.monthly ?? (oldSip ? base.grow.sip.monthly / 100 : base.grow.sip.monthly);
  const sip = {
    monthly: oldSip ? Math.round(monthlyInput * 100) : monthlyInput,
    stepUp: sipInput.stepUp ?? base.grow.sip.stepUp,
    annualReturn: sipInput.annualReturn ?? base.grow.sip.annualReturn,
    years: sipInput.years ?? base.grow.sip.years,
    inflationAdjusted: sipInput.inflationAdjusted === true,
  };
  if (!Number.isSafeInteger(sip.monthly) || sip.monthly < 0 || ![sip.stepUp, sip.annualReturn, sip.years].every(Number.isFinite) || sip.stepUp < 0 || sip.stepUp > 100 || sip.annualReturn < 0 || sip.annualReturn > 100 || !Number.isInteger(sip.years) || sip.years < 1 || sip.years > 50) {
    throw new Error("The SIP calculator settings in this backup are invalid.");
  }

  const goalsInput = Array.isArray(growInput.goals) ? growInput.goals : base.grow.goals;
  const goals = goalsInput.map((goal) => {
    if (!isRecord(goal) || !validId(goal.id) || !validName(goal.name, 40) || !validPaise(goal.target, { allowZero: false }) || !validPaise(goal.saved)) {
      throw new Error("A savings goal in this backup is invalid.");
    }
    return { id: goal.id, name: goal.name.trim(), target: goal.target, saved: goal.saved };
  });
  if (new Set(goals.map(({ id }) => id)).size !== goals.length) throw new Error("Savings goal IDs must be unique.");

  const activeGroupId = groups.some((group) => group.id === raw.activeGroupId) ? raw.activeGroupId : groups[0].id;
  const activeTab = raw.activeTab === "ca" ? "spending"
    : ["home", "split", "spending", "grow"].includes(raw.activeTab) ? raw.activeTab : "home";
  return {
    version: 8,
    activeTab,
    onboardingComplete: typeof raw.onboardingComplete === "boolean" ? raw.onboardingComplete : true,
    activeGroupId,
    groups,
    ca: { monthlyBudget, transactions, customCategories, quickAddPresets, voiceLanguage },
    grow: { monthlyIncome, budgetSplit, sip, goals },
  };
}

function migrateLegacy(raw) {
  if (!isRecord(raw) || !Array.isArray(raw.members) || !Array.isArray(raw.expenses)) throw new Error("The saved data has an unexpected format.");
  const people = raw.members.map((name) => {
    if (!validName(name, 40)) throw new Error("A person in the saved data has a blank or invalid name.");
    return { id: createId(), name: name.trim(), upi: "" };
  });
  if (new Set(people.map(({ name }) => name.toLocaleLowerCase()).values()).size !== people.length) {
    throw new Error("The saved data contains duplicate person names and cannot be migrated safely.");
  }
  const byName = new Map(people.map((person) => [person.name, person.id]));
  const expenses = raw.expenses.map((expense) => {
    if (!isRecord(expense) || !validName(expense.description, 100) || !Number.isFinite(expense.amount) || expense.amount <= 0 || !Array.isArray(expense.splitBetween)) {
      throw new Error("A shared expense in the saved data cannot be migrated safely.");
    }
    const paidBy = byName.get(expense.paidBy);
    const participants = [...new Set(expense.splitBetween.map((name) => {
      const personId = byName.get(name);
      if (!personId) throw new Error("A shared expense references a person missing from the saved data.");
      return personId;
    }))];
    const amount = Math.round(expense.amount * 100);
    if (!paidBy || !participants.length || !Number.isSafeInteger(amount) || amount <= 0) {
      throw new Error("A shared expense references missing people or has an invalid amount.");
    }
    const baseShare = Math.floor(amount / participants.length);
    const remainder = amount % participants.length;
    return {
      id: typeof expense.id === "string" ? expense.id : createId(),
      description: expense.description.trim(),
      amount,
      paidBy,
      mode: "equal",
      shares: participants.map((personId, index) => ({ personId, amount: baseShare + (index < remainder ? 1 : 0) })),
      createdAt: new Date().toISOString(),
    };
  });
  const groupId = createId();
  return sanitizeState({
    version: 8,
    activeGroupId: groupId,
    groups: [{ id: groupId, name: "General Hangout", people, expenses, payments: [] }],
  });
}

export function loadState() {
  let current;
  try {
    current = localStorage.getItem(STORAGE_KEY);
  } catch (error) {
    return { state: initialState(), migrated: false, error: error instanceof Error ? error.message : "Saved data could not be read.", unreadableData: null };
  }
  if (current !== null) {
    try {
      return { state: sanitizeState(JSON.parse(current)), migrated: false, error: null, unreadableData: null };
    } catch (error) {
      return { state: initialState(), migrated: false, error: error instanceof Error ? error.message : "Saved data could not be read.", unreadableData: current };
    }
  }
  let legacy;
  try {
    legacy = localStorage.getItem(LEGACY_KEY);
  } catch (error) {
    return { state: initialState(), migrated: false, error: error instanceof Error ? error.message : "Saved data could not be read.", unreadableData: null };
  }
  if (legacy !== null) {
    try {
      return { state: migrateLegacy(JSON.parse(legacy)), migrated: true, error: null, unreadableData: null };
    } catch (error) {
      return { state: initialState(), migrated: false, error: error instanceof Error ? error.message : "Saved data could not be read.", unreadableData: legacy };
    }
  }
  return { state: initialState(), migrated: false, error: null, unreadableData: null };
}

export function saveState(state) {
  const normalized = sanitizeState(state);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
  } catch (error) {
    throw new Error(error instanceof Error ? `Could not save your data: ${error.message}` : "Could not save your data in this browser.");
  }
}

export function createBackup(state) {
  return JSON.stringify({
    app: "Hisab Barabar",
    version: 7,
    exportedAt: new Date().toISOString(),
    data: sanitizeState(state),
  }, null, 2);
}

export function parseBackup(text) {
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error("That file is not valid JSON.");
  }
  const data = isRecord(parsed) && parsed.app === "Hisab Barabar" ? parsed.data : parsed;
  if (isRecord(data) && Array.isArray(data.members) && Array.isArray(data.expenses)) return migrateLegacy(data);
  return sanitizeState(data);
}

export function formatRupees(paise, maximumFractionDigits = 2) {
  return formatMoney(paise, "INR", maximumFractionDigits);
}

export function formatMoney(minorUnits, currency = "INR", maximumFractionDigits = 2) {
  if (!SUPPORTED_CURRENCIES.includes(currency)) throw new Error("Unsupported currency.");
  if (typeof minorUnits !== "bigint" && !Number.isSafeInteger(minorUnits)) {
    throw new Error("Money amounts must be integer minor units.");
  }
  const digits = Math.max(0, Math.min(2, Math.floor(maximumFractionDigits)));
  const negative = typeof minorUnits === "bigint" ? minorUnits < 0n : minorUnits < 0;
  const absolute = typeof minorUnits === "bigint"
    ? (negative ? -minorUnits : minorUnits)
    : BigInt(Math.abs(minorUnits));
  const scale = 10n ** BigInt(digits);
  const roundedMinorUnits = digits === 0
    ? (absolute + 50n) / 100n
    : digits === 1
      ? (absolute + 5n) / 10n
      : absolute;
  const whole = roundedMinorUnits / scale;
  const fraction = (roundedMinorUnits % scale).toString().padStart(digits, "0").replace(/0+$/, "");
  const sign = negative ? "-" : "";
  const formattedWhole = new Intl.NumberFormat(currency === "INR" ? "en-IN" : "en-US", { maximumFractionDigits: 0 }).format(whole);
  return `${sign}${CURRENCY_SYMBOLS[currency]}${formattedWhole}${fraction ? `.${fraction}` : ""}`;
}

export function toDateInputValue(value) {
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function dateMonth(value) {
  return toDateInputValue(value).slice(0, 7);
}

export function formatDate(value) {
  const inputValue = toDateInputValue(value);
  if (!inputValue) return "Unknown date";
  const [year, month, day] = inputValue.split("-").map(Number);
  return new Date(year, month - 1, day, 12).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

export function createCsv(rows) {
  if (!Array.isArray(rows) || rows.some((row) => !Array.isArray(row))) throw new Error("CSV rows must be an array of cells.");
  return rows.map((row) => row.map((value) => {
    let text = String(value ?? "");
    if (/^[\s\u0000-\u001F\uFEFF]*[=+\-@]/u.test(text)) text = `'${text}`;
    return `"${text.replace(/"/g, '""')}"`;
  }).join(",")).join("\r\n");
}

export function downloadCsv(filename, rows) {
  const blob = new Blob([`\uFEFF${createCsv(rows)}`], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
