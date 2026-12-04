import { createId, formatPaiseInput, formatRupees, parseRupeesToPaise } from "./storage.js";

const $ = (selector) => document.querySelector(selector);
const CATEGORY_RULES = [
  ["Food", /\b(chai|tea|nashta|breakfast|lunch|dinner|food|khana|snack|coffee|restaurant)\b/i],
  ["Transport", /\b(auto|rickshaw|cab|taxi|petrol|fuel|metro|bus|train|ola|uber)\b/i],
  ["Shopping", /\b(kirana|grocery|groceries|shopping|market|vegetables?)\b/i],
  ["Housing", /\b(rent|maintenance)\b/i],
  ["Bills", /\b(recharge|electricity|water bill|internet|mobile bill|bill)\b/i],
  ["Health", /\b(medicine|medical|doctor|hospital|health|pharmacy)\b/i],
  ["Entertainment", /\b(movie|cinema|game|concert|entertainment)\b/i],
];
const INCOME_WORDS = /\b(salary|income|received|credited|credit|earned|refund|cashback|got paid|payment received)\b/i;
const CATEGORY_COLORS = ["#77c994", "#79a9e8", "#e7b46b", "#bb95e8", "#6cc8c2", "#e28e92", "#93a5b1", "#caab80", "#99bb8a"];

function make(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function getCategory(text) {
  return CATEGORY_RULES.find(([, pattern]) => pattern.test(text))?.[0] || "Other";
}

function findAmount(text) {
  const currencyAmount = text.match(/(?:\u20B9|INR\b|Rs\.?\s*)\s*([\d,]+(?:\.\d{1,2})?)/i);
  const amountMatch = currencyAmount || text.match(/(?:\b(?:debited|credited|paid|spent|received|of|for)\b\s*(?:by|with|amount)?\s*)([\d,]+(?:\.\d{1,2})?)/i) || text.match(/\b([\d,]+(?:\.\d{1,2})?)\b/);
  if (!amountMatch) return null;
  return parseRupeesToPaise(amountMatch[1].replace(/,/g, ""));
}

function amountToPaise(value) {
  const amount = parseRupeesToPaise(value.replace(/,/g, ""));
  return amount > 0 ? amount : null;
}

export function parseSmsTransaction(text) {
  if (typeof text !== "string" || /\b(?:failed|declined|cancelled|canceled|reversed)\b/i.test(text)) return null;
  const amountPattern = /(?:₹|INR\b|Rs\.?\s*)\s*((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?)(?![\d,]|\.\d)/gi;
  const directionPattern = /\b(?:debited|debit|spent|paid|purchase|withdrawn|withdrawal|sent|transferred|credited|credit|received|salary|refund|cashback|deposited)\b/gi;
  const directions = [...text.matchAll(directionPattern)];
  let best = null;
  for (const match of text.matchAll(amountPattern)) {
    const rawAmount = match[1];
    const start = match.index;
    const end = start + match[0].length;
    const before = text.slice(Math.max(0, start - 25), start);
    if (/\b(?:avl|available|closing|ledger)\.?\s+(?:account\s+)?bal(?:ance)?\s*[:=]?\s*$/i.test(before)) continue;
    const nearest = directions
      .map((direction) => ({
        word: direction[0].toLowerCase(),
        distance: direction.index > end ? direction.index - end : direction.index + direction[0].length < start ? start - direction.index - direction[0].length : 0,
      }))
      .filter(({ distance }) => distance <= 55)
      .sort((a, b) => a.distance - b.distance)[0];
    if (!nearest) continue;
    if (!best || nearest.distance < best.distance) {
      best = { amount: amountToPaise(rawAmount), direction: nearest.word, distance: nearest.distance };
    }
  }
  if (!best?.amount) return null;
  const type = /^(?:credited|credit|received|salary|refund|cashback|deposited)$/.test(best.direction) ? "income" : "expense";
  return {
    description: "Bank transaction",
    amount: best.amount,
    category: type === "income" ? "Income" : getCategory(text),
    type,
  };
}

function monthTransactions(transactions) {
  const now = new Date();
  return transactions.filter((transaction) => {
    const date = new Date(transaction.date);
    return date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth();
  });
}

export function initCA(state, { save, notify }) {
  let categoryChart = null;
  const chartColors = CATEGORY_COLORS;

  function commit(message) {
    const saved = save();
    if (saved && message) notify(message);
    return saved;
  }

  function addTransaction({ description, amount, category, type }) {
    const cleanDescription = typeof description === "string" ? description.trim() : "";
    if (!cleanDescription || !Number.isSafeInteger(amount) || amount <= 0) {
      notify("Enter a description and a valid amount greater than ₹0.", true);
      return false;
    }
    state.ca.transactions.unshift({
      id: createId(),
      description: cleanDescription.slice(0, 100),
      amount,
      category,
      type,
      date: new Date().toISOString(),
    });
    const saved = commit(`${type === "income" ? "Income" : "Expense"} saved.`);
    render();
    return saved;
  }

  function renderBudget() {
    $("#monthly-budget").value = state.ca.monthlyBudget ? formatPaiseInput(state.ca.monthlyBudget) : "";
    const transactions = monthTransactions(state.ca.transactions);
    const spent = transactions.filter(({ type }) => type === "expense").reduce((sum, transaction) => sum + transaction.amount, 0);
    const remaining = state.ca.monthlyBudget - spent;
    const now = new Date();
    const daysLeft = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate() - now.getDate() + 1;
    const daily = Math.max(0, Math.floor(remaining / daysLeft));
    $("#safe-to-spend").textContent = formatRupees(daily);
    if (!state.ca.monthlyBudget) {
      $("#safe-caption").textContent = `You've spent ${formatRupees(spent)} this month. Add a budget for a daily guide.`;
    } else if (remaining < 0) {
      $("#safe-caption").textContent = `Monthly budget exceeded by ${formatRupees(-remaining)}.`;
    } else {
      $("#safe-caption").textContent = `${formatRupees(remaining)} left this month · ${formatRupees(daily)} per day`;
    }
  }

  function renderChart(transactions) {
    const expenses = transactions.filter(({ type }) => type === "expense");
    const totals = new Map();
    expenses.forEach(({ category, amount }) => totals.set(category, (totals.get(category) || 0) + amount));
    const entries = [...totals.entries()].sort((a, b) => b[1] - a[1]);
    $("#category-chart-empty").hidden = entries.length > 0;
    $("#category-chart").hidden = entries.length === 0;
    $("#category-legend").replaceChildren(...entries.map(([category, amount], index) => {
      const row = make("div", "legend-row");
      const label = make("span", "legend-label");
      const dot = make("span", "legend-dot");
      dot.style.backgroundColor = chartColors[index % chartColors.length];
      label.append(dot, make("span", "", category));
      row.append(label, make("strong", "", formatRupees(amount)));
      return row;
    }));
    if (!window.Chart || !entries.length) {
      categoryChart?.destroy();
      categoryChart = null;
      return;
    }
    categoryChart?.destroy();
    categoryChart = new window.Chart($("#category-chart"), {
      type: "doughnut",
      data: {
        labels: entries.map(([category]) => category),
        datasets: [{
          data: entries.map(([, amount]) => amount),
          backgroundColor: entries.map((_, index) => chartColors[index % chartColors.length]),
          borderWidth: 0,
          hoverOffset: 5,
        }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: "72%",
        plugins: {
          legend: { display: false },
          tooltip: { callbacks: { label: (context) => `${context.label}: ${formatRupees(Math.round(context.raw))}` } },
        },
      },
    });
  }

  function renderTransactions() {
    const allThisMonth = monthTransactions(state.ca.transactions);
    const list = $("#ca-transactions");
    list.replaceChildren();
    $("#ca-empty").hidden = allThisMonth.length > 0;
    $("#ca-count").textContent = String(allThisMonth.length);
    [...allThisMonth].sort((a, b) => Date.parse(b.date) - Date.parse(a.date)).forEach((transaction) => {
      const row = make("article", "transaction-row");
      const copy = make("div", "transaction-copy");
      copy.append(make("strong", "", transaction.description));
      const date = new Date(transaction.date);
      copy.append(make("small", "", `${transaction.category} · ${date.toLocaleDateString("en-IN", { day: "numeric", month: "short" })}`));
      const trailing = make("div", "transaction-trailing");
      const amount = make("strong", transaction.type === "income" ? "income-amount" : "", `${transaction.type === "income" ? "+" : "−"}${formatRupees(transaction.amount)}`);
      trailing.append(amount);
      const remove = make("button", "delete-button", "Delete");
      remove.type = "button";
      remove.setAttribute("aria-label", `Delete ${transaction.description}`);
      remove.addEventListener("click", () => {
        state.ca.transactions = state.ca.transactions.filter(({ id }) => id !== transaction.id);
        commit("Transaction deleted.");
        render();
      });
      trailing.append(remove);
      row.append(copy, trailing);
      list.append(row);
    });
  }

  function render() {
    renderBudget();
    const transactions = monthTransactions(state.ca.transactions);
    renderTransactions();
    renderChart(transactions);
  }

  $("#ca-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const amount = parseRupeesToPaise($("#ca-amount").value);
    const type = $("#ca-type").value;
    const category = type === "income" ? "Income" : $("#ca-category").value;
    if (addTransaction({
      description: $("#ca-description").value.trim(),
      amount,
      category,
      type,
    })) event.currentTarget.reset();
  });

  $("#monthly-budget").addEventListener("change", (event) => {
    const amount = parseRupeesToPaise(event.currentTarget.value);
    if (amount === null) {
      notify("Enter a valid monthly budget.", true);
      renderBudget();
      return;
    }
    state.ca.monthlyBudget = amount;
    commit("Monthly budget updated.");
    renderBudget();
  });

  document.querySelectorAll("[data-quick]").forEach((button) => {
    button.addEventListener("click", () => {
      addTransaction({
        description: button.dataset.quick,
        amount: parseRupeesToPaise(button.dataset.amount),
        category: button.dataset.category,
        type: "expense",
      });
    });
  });

  const recognitionConstructor = window.SpeechRecognition || window.webkitSpeechRecognition;
  const voiceButton = $("#voice-button");
  if (!recognitionConstructor) {
    voiceButton.disabled = true;
    $("#voice-status").textContent = "Voice input is not supported in this browser.";
  } else {
    voiceButton.addEventListener("click", () => {
      const recognition = new recognitionConstructor();
      recognition.lang = "en-IN";
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;
      voiceButton.disabled = true;
      $("#voice-status").textContent = "Listening…";
      recognition.addEventListener("result", (event) => {
        const transcript = event.results[0][0].transcript.trim();
        const amount = findAmount(transcript);
        $("#ca-description").value = transcript;
        if (amount) $("#ca-amount").value = formatPaiseInput(amount);
        const isIncome = INCOME_WORDS.test(transcript);
        $("#ca-type").value = isIncome ? "income" : "expense";
        $("#ca-category").value = isIncome ? "Income" : getCategory(transcript);
        $("#voice-status").textContent = amount
          ? `Heard: “${transcript}”`
          : `Heard “${transcript}” — enter the amount to continue.`;
      });
      recognition.addEventListener("error", (event) => {
        $("#voice-status").textContent = event.error === "not-allowed"
          ? "Microphone permission was denied."
          : `Voice input failed: ${event.error}.`;
      });
      recognition.addEventListener("end", () => { voiceButton.disabled = false; });
      try {
        recognition.start();
      } catch (error) {
        voiceButton.disabled = false;
        $("#voice-status").textContent = error instanceof Error ? `Could not start voice input: ${error.message}` : "Could not start voice input.";
      }
    });
  }

  const smsDialog = $("#sms-dialog");
  let parsedSms = null;
  $("#sms-open").addEventListener("click", () => {
    $("#sms-text").value = "";
    $("#sms-result").textContent = "";
    $("#sms-review").hidden = true;
    $("#sms-save").hidden = true;
    parsedSms = null;
    smsDialog.showModal();
  });
  $("#sms-parse").addEventListener("click", () => {
    const text = $("#sms-text").value.trim();
    parsedSms = parseSmsTransaction(text);
    if (!parsedSms) {
      $("#sms-result").textContent = "No transaction amount found. Check the message and try again.";
      $("#sms-review").hidden = true;
      $("#sms-save").hidden = true;
      return;
    }
    $("#sms-description").value = parsedSms.description;
    $("#sms-amount").value = formatPaiseInput(parsedSms.amount, true);
    $("#sms-type").value = parsedSms.type;
    $("#sms-category").value = parsedSms.category;
    $("#sms-review").hidden = false;
    $("#sms-result").textContent = `Review the details before saving · ${parsedSms.type === "income" ? "Income" : "Expense"}`;
    $("#sms-save").hidden = false;
  });
  $("#sms-save").addEventListener("click", () => {
    if (!parsedSms) return;
    const description = $("#sms-description").value.trim();
    const amount = parseRupeesToPaise($("#sms-amount").value);
    const type = $("#sms-type").value;
    const category = type === "income" ? "Income" : $("#sms-category").value;
    if (addTransaction({ description, amount, type, category })) smsDialog.close();
  });

  $("#sms-type").addEventListener("change", (event) => {
    if (event.currentTarget.value === "income") $("#sms-category").value = "Income";
    else if ($("#sms-category").value === "Income") $("#sms-category").value = "Other";
  });

  $("#ca-type").addEventListener("change", (event) => {
    if (event.currentTarget.value === "income") $("#ca-category").value = "Income";
    else if ($("#ca-category").value === "Income") $("#ca-category").value = "Other";
  });

  render();
  return { render };
}
