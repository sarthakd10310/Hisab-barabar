export const STORAGE_KEY = "hisab-barabar-data-v2";
export const THEME_KEY = "hisab-barabar-theme";
const LEGACY_KEY = "splitwise-tracker-data";
const CATEGORIES = new Set(["Food", "Transport", "Shopping", "Housing", "Bills", "Health", "Entertainment", "Income", "Other"]);

export function createId() {
  if (globalThis.crypto && typeof globalThis.crypto.randomUUID === "function") return globalThis.crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export function initialState() {
  const groupId = createId();
  return {
    version: 2,
    activeTab: "split",
    activeGroupId: groupId,
    groups: [{ id: groupId, name: "General Hangout", people: [], expenses: [] }],
    ca: { monthlyBudget: 0, transactions: [] },
    grow: {
      monthlyIncome: 0,
      sip: { monthly: 5000, stepUp: 10, annualReturn: 12, years: 15, inflationAdjusted: false },
      goals: [
        { id: createId(), name: "Emergency Fund", target: 5000000, saved: 0 },
        { id: createId(), name: "New Phone", target: 8000000, saved: 0 },
        { id: createId(), name: "Trip", target: 3000000, saved: 0 },
      ],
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

function normalizeGroup(group) {
  if (!isRecord(group) || !validId(group.id) || !validName(group.name, 50) || !Array.isArray(group.people) || !Array.isArray(group.expenses)) {
    throw new Error("A group in this backup has an invalid format.");
  }
  const people = group.people.map((person) => {
    if (!isRecord(person) || !validId(person.id) || !validName(person.name, 40)) throw new Error("A group member in this backup is invalid.");
    if (person.upi !== undefined && (typeof person.upi !== "string" || person.upi.length > 100)) throw new Error("A UPI ID in this backup is invalid.");
    return { id: person.id, name: person.name.trim(), upi: (person.upi || "").trim() };
  });
  if (new Set(people.map(({ id }) => id)).size !== people.length) throw new Error("Group member IDs must be unique.");
  const personIds = new Set(people.map(({ id }) => id));
  const expenses = group.expenses.map((expense) => {
    if (!isRecord(expense) || !validId(expense.id) || !validName(expense.description, 100) || !validPaise(expense.amount, { allowZero: false }) || !personIds.has(expense.paidBy) || !Array.isArray(expense.shares) || !expense.shares.length) {
      throw new Error("A shared expense in this backup is invalid.");
    }
    if (expense.mode !== "equal" && expense.mode !== "exact") throw new Error("A shared expense has an unknown split mode.");
    const shares = expense.shares.map((share) => {
      if (!isRecord(share) || !personIds.has(share.personId) || !validPaise(share.amount)) throw new Error("A split amount in this backup is invalid.");
      return { personId: share.personId, amount: share.amount };
    });
    if (new Set(shares.map(({ personId }) => personId)).size !== shares.length || shares.reduce((sum, share) => sum + share.amount, 0) !== expense.amount) {
      throw new Error("The participant shares for a shared expense do not match its total.");
    }
    return {
      id: expense.id,
      description: expense.description.trim(),
      amount: expense.amount,
      paidBy: expense.paidBy,
      mode: expense.mode,
      shares,
      createdAt: typeof expense.createdAt === "string" ? expense.createdAt : new Date().toISOString(),
    };
  });
  if (new Set(expenses.map(({ id }) => id)).size !== expenses.length) throw new Error("Shared expense IDs must be unique.");
  return { id: group.id, name: group.name.trim(), people, expenses };
}

export function sanitizeState(raw) {
  if (!isRecord(raw) || !Array.isArray(raw.groups) || !raw.groups.length) throw new Error("The backup does not contain valid Hisab Barabar data.");
  const groups = raw.groups.map(normalizeGroup);
  if (new Set(groups.map(({ id }) => id)).size !== groups.length) throw new Error("Group IDs must be unique.");

  const base = initialState();
  const caInput = isRecord(raw.ca) ? raw.ca : {};
  const transactionsInput = Array.isArray(caInput.transactions) ? caInput.transactions : [];
  const transactions = transactionsInput.map((transaction) => {
    if (!isRecord(transaction) || !validId(transaction.id) || !validName(transaction.description, 100) || !validPaise(transaction.amount, { allowZero: false }) || !["income", "expense"].includes(transaction.type) || !validName(transaction.category, 30)) {
      throw new Error("A personal transaction in this backup is invalid.");
    }
    if (transaction.date !== undefined && (typeof transaction.date !== "string" || Number.isNaN(Date.parse(transaction.date)))) throw new Error("A transaction date in this backup is invalid.");
    return {
      id: transaction.id,
      description: transaction.description.trim(),
      amount: transaction.amount,
      category: CATEGORIES.has(transaction.category) ? transaction.category : "Other",
      type: transaction.type,
      date: transaction.date || new Date().toISOString(),
    };
  });
  if (new Set(transactions.map(({ id }) => id)).size !== transactions.length) throw new Error("Personal transaction IDs must be unique.");
  const monthlyBudget = caInput.monthlyBudget === undefined ? 0 : caInput.monthlyBudget;
  if (!validPaise(monthlyBudget)) throw new Error("The monthly budget in this backup is invalid.");

  const growInput = isRecord(raw.grow) ? raw.grow : {};
  const monthlyIncome = growInput.monthlyIncome === undefined ? 0 : growInput.monthlyIncome;
  if (!validPaise(monthlyIncome)) throw new Error("The monthly income in this backup is invalid.");
  const sipInput = isRecord(growInput.sip) ? growInput.sip : base.grow.sip;
  const sip = {
    monthly: sipInput.monthly ?? base.grow.sip.monthly,
    stepUp: sipInput.stepUp ?? base.grow.sip.stepUp,
    annualReturn: sipInput.annualReturn ?? base.grow.sip.annualReturn,
    years: sipInput.years ?? base.grow.sip.years,
    inflationAdjusted: sipInput.inflationAdjusted === true,
  };
  if (![sip.monthly, sip.stepUp, sip.annualReturn, sip.years].every(Number.isFinite) || sip.monthly < 0 || sip.stepUp < 0 || sip.stepUp > 100 || sip.annualReturn < 0 || sip.annualReturn > 100 || !Number.isInteger(sip.years) || sip.years < 1 || sip.years > 50) {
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
  const activeTab = ["split", "ca", "grow"].includes(raw.activeTab) ? raw.activeTab : "split";
  return {
    version: 2,
    activeTab,
    activeGroupId,
    groups,
    ca: { monthlyBudget, transactions },
    grow: { monthlyIncome, sip, goals },
  };
}

function migrateLegacy(raw) {
  if (!isRecord(raw) || !Array.isArray(raw.members) || !Array.isArray(raw.expenses)) throw new Error("The saved data has an unexpected format.");
  const people = raw.members
    .filter((name) => typeof name === "string" && name.trim())
    .map((name) => ({ id: createId(), name: name.trim(), upi: "" }));
  const byName = new Map(people.map((person) => [person.name, person.id]));
  const expenses = raw.expenses.flatMap((expense) => {
    if (!isRecord(expense) || typeof expense.description !== "string" || !Number.isFinite(expense.amount) || expense.amount <= 0 || !Array.isArray(expense.splitBetween)) return [];
    const paidBy = byName.get(expense.paidBy);
    const participants = [...new Set(expense.splitBetween.map((name) => byName.get(name)).filter(Boolean))];
    const amount = Math.round(expense.amount * 100);
    if (!paidBy || !participants.length || !Number.isSafeInteger(amount) || amount <= 0) return [];
    const baseShare = Math.floor(amount / participants.length);
    const remainder = amount % participants.length;
    return [{
      id: typeof expense.id === "string" ? expense.id : createId(),
      description: expense.description.trim().slice(0, 100) || "Expense",
      amount,
      paidBy,
      mode: "equal",
      shares: participants.map((personId, index) => ({ personId, amount: baseShare + (index < remainder ? 1 : 0) })),
      createdAt: new Date().toISOString(),
    }];
  });
  const groupId = createId();
  return sanitizeState({
    version: 2,
    activeGroupId: groupId,
    groups: [{ id: groupId, name: "General Hangout", people, expenses }],
  });
}

export function loadState() {
  let saved;
  try {
    const current = localStorage.getItem(STORAGE_KEY);
    if (current) return { state: sanitizeState(JSON.parse(current)), migrated: false, error: null };
    const legacy = localStorage.getItem(LEGACY_KEY);
    if (legacy) return { state: migrateLegacy(JSON.parse(legacy)), migrated: true, error: null };
    return { state: initialState(), migrated: false, error: null };
  } catch (error) {
    return { state: initialState(), migrated: false, error: error instanceof Error ? error.message : "Saved data could not be read." };
  }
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
    version: 2,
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
  return sanitizeState(data);
}

export function formatRupees(paise, maximumFractionDigits = 2) {
  return `₹${new Intl.NumberFormat("en-IN", {
    minimumFractionDigits: 0,
    maximumFractionDigits,
  }).format(paise / 100)}`;
}
