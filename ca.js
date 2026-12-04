import {
  createId,
  dateMonth,
  downloadCsv,
  formatDate,
  formatPaiseInput,
  formatRupees,
  parseRupeesToPaise,
  toDateInputValue,
} from "./storage.js";
import { createIcon } from "./icons.js";
import { getLanguage, translateText } from "./i18n.js";

const $ = (selector) => document.querySelector(selector);
const CATEGORY_RULES = [
  ["Food", /(?:\b(chai|tea|nashta|breakfast|lunch|dinner|food|khana|snack|coffee|restaurant|jevan)\b|चाय|चहा|नाश्ता|नाश्ते|खाना|खाने|भोजन|जेवण)/i],
  ["Transport", /(?:\b(travel|auto|rickshaw|cab|taxi|petrol|fuel|metro|bus|train|ola|uber)\b|प्रवास|ऑटो|रिक्शा|रिक्षा|पेट्रोल|बस)/i],
  ["Shopping", /(?:\b(kirana|grocery|groceries|shopping|market|vegetables?|kapde|clothes)\b|खरेदी|कपड़े|कपडे)/i],
  ["Housing", /\b(rent|maintenance)\b/i],
  ["Bills", /(?:\b(recharge|electricity|water bill|internet|mobile bill|bill|light)\b|रिचार्ज|बिल|बिजली|लाईट|लाइट)/i],
  ["Health", /(?:\b(medicine|medical|doctor|hospital|health|pharmacy|dawai|dawa)\b|दवाई|दवा|औषध|औषधं)/i],
  ["Entertainment", /\b(movie|cinema|game|concert|entertainment)\b/i],
];
const INCOME_WORDS = /(?:\b(salary|income|received|credited|credit|earned|refund|cashback|got paid|payment received|pocket money|pagar|pagaar|milale|mila|bonus|freelance)\b|वेतन|पगार|मिळाले|मिळाली|मिला|मिले|बोनस)/i;
const CATEGORY_COLORS = ["#77c994", "#79a9e8", "#e7b46b", "#bb95e8", "#6cc8c2", "#e28e92", "#93a5b1", "#caab80", "#99bb8a"];
const BUILTIN_CATEGORIES = {
  expense: ["Food", "Transport", "Shopping", "Housing", "Bills", "Health", "Entertainment", "Other"],
  income: ["Income", "Other"],
};

function make(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function getCategory(text) {
  return CATEGORY_RULES.find(([, pattern]) => pattern.test(text))?.[0] || "Other";
}

export function parseVoiceTransaction(text, customCategories = []) {
  if (typeof text !== "string") return null;
  const normalizedText = text
    .replace(/[०-९]/g, (digit) => String("०१२३४५६७८९".indexOf(digit)))
    .replace(/\bRs\.(?=\s*\d)/gi, "Rs");
  const amountMatch = normalizedText.match(/(?<![\d,.])(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?(?![\d,]|\.\d)/);
  if (!amountMatch) return null;
  const amount = parseRupeesToPaise(amountMatch[0].replace(/,/g, ""));
  if (!Number.isSafeInteger(amount) || amount <= 0) return null;
  const type = INCOME_WORDS.test(text) ? "income" : "expense";
  const customCategory = customCategories.find((category) => category.type === type
    && text.toLocaleLowerCase().includes(category.name.toLocaleLowerCase()));
  const category = customCategory?.name || (type === "income" ? "Income" : getCategory(text));
  const description = text.trim().slice(0, 100);
  return description ? { description, amount, category, type } : null;
}

function renderCategoryOptions(select, type, customCategories, selectedValue) {
  const choices = [
    ...BUILTIN_CATEGORIES[type].map((name) => ({ name, label: name, custom: false })),
    ...customCategories.filter((category) => category.type === type)
      .map((category) => ({ name: category.name, label: `${category.emoji} ${category.name}`, custom: true })),
  ];
  select.replaceChildren(...choices.map(({ name, label, custom }) => {
    const option = make("option", "", label);
    option.value = name;
    if (custom) option.dataset.userContent = "true";
    return option;
  }));
  const fallback = type === "income" ? "Income" : "Food";
  select.value = choices.some(({ name }) => name === selectedValue) ? selectedValue : fallback;
}

function displayCategory(category, customCategories) {
  const custom = customCategories.find((item) => item.name === category);
  return custom ? `${custom.emoji} ${category}` : category;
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

function monthTransactions(transactions, month = dateMonth(new Date())) {
  return transactions.filter((transaction) => dateMonth(transaction.date) === month);
}

export function initCA(state, { save, notify }) {
  const charts = { expense: null, income: null };
  const voiceButton = $("#voice-button");
  const voiceStatus = $("#voice-status");
  let editingTransactionId = null;
  const currentMonth = dateMonth(new Date());
  $("#ca-month").value = currentMonth;
  $("#ca-month").max = currentMonth;
  $("#ca-date").value = toDateInputValue(new Date());
  $("#ca-date").max = toDateInputValue(new Date());

  function commit(message) {
    const saved = save();
    if (saved && message) notify(message);
    return saved;
  }

  function addTransaction({ description, amount, category, type, date = new Date().toISOString() }) {
    const cleanDescription = typeof description === "string" ? description.trim() : "";
    if (!cleanDescription || !Number.isSafeInteger(amount) || amount <= 0
      || !["expense", "income"].includes(type) || typeof category !== "string" || !category.trim()) {
      notify("Enter a description and a valid amount greater than ₹0.", true);
      return false;
    }
    state.ca.transactions.unshift({
      id: createId(),
      description: cleanDescription.slice(0, 100),
      amount,
      category,
      type,
      date,
    });
    const saved = commit(`${type === "income" ? "Income" : "Expense"} saved.`);
    if (saved) $("#ca-month").value = dateMonth(date);
    render();
    return saved;
  }

  function renderCategoryControls() {
    renderCategoryOptions($("#ca-category"), $("#ca-type").value, state.ca.customCategories, $("#ca-category").value);
    renderCategoryOptions($("#sms-category"), $("#sms-type").value, state.ca.customCategories, $("#sms-category").value);
    renderCategoryOptions($("#preset-category"), $("#preset-type").value, state.ca.customCategories, $("#preset-category").value);
    $("#voice-language").value = state.ca.voiceLanguage;
  }

  function renderCustomCategories() {
    const list = $("#custom-category-list");
    list.replaceChildren();
    $("#custom-category-empty").hidden = state.ca.customCategories.length > 0;
    state.ca.customCategories.forEach((category) => {
      const row = make("div", "custom-category-row");
      row.append(make("span", "custom-category-label", `${category.emoji} ${category.name}`));
      row.append(make("small", "", category.type === "income" ? "Income" : "Expense"));
      const remove = make("button", "delete-button", "Delete");
      remove.type = "button";
      remove.setAttribute("aria-label", `Delete category ${category.name}`);
      remove.addEventListener("click", () => {
        state.ca.customCategories = state.ca.customCategories.filter(({ id }) => id !== category.id);
        commit("Custom category deleted. Existing transactions were kept.");
        render();
      });
      row.append(remove);
      list.append(row);
    });
  }

  function renderQuickAddPresets() {
    const list = $("#custom-quick-add");
    list.replaceChildren();
    $("#custom-quick-empty").hidden = state.ca.quickAddPresets.length > 0;
    state.ca.quickAddPresets.forEach((preset) => {
      const row = make("div", "custom-quick-item");
      const add = make("button", "custom-quick-chip");
      add.type = "button";
      add.setAttribute("aria-label", `Add ${preset.description}, ${formatRupees(preset.amount)}`);
      add.append(make("span", "", preset.description), make("strong", "", formatRupees(preset.amount)));
      add.addEventListener("click", () => addTransaction(preset));
      const remove = make("button", "delete-button preset-delete");
      remove.type = "button";
      remove.setAttribute("aria-label", `Delete preset ${preset.description}`);
      remove.append(createIcon("trash"));
      remove.addEventListener("click", () => {
        state.ca.quickAddPresets = state.ca.quickAddPresets.filter(({ id }) => id !== preset.id);
        commit("Quick-add preset deleted.");
        renderQuickAddPresets();
      });
      row.append(add, remove);
      list.append(row);
    });
  }

  function renderBudget() {
    $("#monthly-budget").value = state.ca.monthlyBudget ? formatPaiseInput(state.ca.monthlyBudget) : "";
    const transactions = monthTransactions(state.ca.transactions, currentMonth);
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

  function renderChart(transactions, type) {
    const entriesByCategory = new Map();
    transactions.filter((transaction) => transaction.type === type).forEach(({ category, amount }) => {
      entriesByCategory.set(category, (entriesByCategory.get(category) || 0) + amount);
    });
    const entries = [...entriesByCategory.entries()].sort((a, b) => b[1] - a[1]);
    const chartName = type === "income" ? "income" : "category";
    const canvas = $(`#${chartName}-chart`);
    const empty = $(`#${chartName}-chart-empty`);
    const legend = $(`#${chartName}-legend`);
    empty.hidden = entries.length > 0;
    canvas.hidden = entries.length === 0;
    legend.replaceChildren(...entries.map(([category, amount], index) => {
      const row = make("div", "legend-row");
      const label = make("span", "legend-label");
      const dot = make("span", "legend-dot");
      const custom = state.ca.customCategories.some((item) => item.name === category);
      const categoryLabel = make("span", "", custom
        ? displayCategory(category, state.ca.customCategories)
        : translateText(category));
      if (custom) categoryLabel.dataset.userContent = "true";
      dot.style.backgroundColor = CATEGORY_COLORS[index % CATEGORY_COLORS.length];
      label.append(dot, categoryLabel);
      row.append(label, make("strong", "", formatRupees(amount)));
      return row;
    }));
    if (!window.Chart || !entries.length) {
      charts[type]?.destroy();
      charts[type] = null;
      return;
    }
    charts[type]?.destroy();
    charts[type] = new window.Chart(canvas, {
      type: "doughnut",
      data: {
        labels: entries.map(([category]) => state.ca.customCategories.some((item) => item.name === category)
          ? displayCategory(category, state.ca.customCategories)
          : translateText(category)),
        datasets: [{
          data: entries.map(([, amount]) => amount),
          backgroundColor: entries.map((_, index) => CATEGORY_COLORS[index % CATEGORY_COLORS.length]),
          borderWidth: 0,
          hoverOffset: 5,
        }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        locale: getLanguage() === "hi" ? "hi-IN" : "en-IN",
        cutout: "72%",
        plugins: {
          legend: { display: false },
          tooltip: { callbacks: { label: (context) => `${context.label}: ${formatRupees(Math.round(context.raw))}` } },
        },
      },
    });
  }

  function renderMonthTotals(transactions) {
    const total = (type) => transactions.filter((transaction) => transaction.type === type)
      .reduce((sum, transaction) => sum + transaction.amount, 0);
    const [year, month] = ($("#ca-month").value || currentMonth).split("-").map(Number);
    const locale = getLanguage() === "hi" ? "hi-IN" : "en-IN";
    $("#ca-month-heading").textContent = new Date(year, month - 1, 1).toLocaleDateString(locale, { month: "long", year: "numeric" });
    $("#month-income-total").textContent = formatRupees(total("income"));
    $("#month-expense-total").textContent = formatRupees(total("expense"));
  }

  function renderTransactions() {
    const selectedMonth = $("#ca-month").value || currentMonth;
    const allThisMonth = monthTransactions(state.ca.transactions, selectedMonth);
    const query = $("#ca-search").value.trim().toLocaleLowerCase();
    const visible = allThisMonth.filter((transaction) => !query
      || `${transaction.description} ${transaction.category} ${transaction.type}`.toLocaleLowerCase().includes(query));
    const list = $("#ca-transactions");
    list.replaceChildren();
    $("#ca-empty").hidden = visible.length > 0;
    $("#ca-empty").textContent = allThisMonth.length && !visible.length
      ? "No transactions match your search."
      : `No transactions for ${selectedMonth}.`;
    $("#ca-count").textContent = String(visible.length);
    [...visible].sort((a, b) => Date.parse(b.date) - Date.parse(a.date)).forEach((transaction) => {
      const row = make("article", "transaction-row");
      const copy = make("div", "transaction-copy");
      copy.append(make("strong", "", transaction.description));
      const detail = make("small", "", `${formatDate(transaction.date)} · ${displayCategory(transaction.category, state.ca.customCategories)}`);
      if (state.ca.customCategories.some((item) => item.name === transaction.category)) detail.dataset.userContent = "true";
      copy.append(detail);
      const trailing = make("div", "transaction-trailing");
      const amount = make("strong", transaction.type === "income" ? "income-amount" : "", `${transaction.type === "income" ? "+" : "−"}${formatRupees(transaction.amount)}`);
      trailing.append(amount);
      const edit = make("button", "delete-button", "Edit");
      edit.type = "button";
      edit.setAttribute("aria-label", `Edit ${transaction.description}`);
      edit.addEventListener("click", () => beginTransactionEdit(transaction));
      trailing.append(edit);
      const remove = make("button", "delete-button", "Delete");
      remove.type = "button";
      remove.setAttribute("aria-label", `Delete ${transaction.description}`);
      remove.addEventListener("click", () => {
        const index = state.ca.transactions.findIndex(({ id }) => id === transaction.id);
        if (index < 0) return;
        const [deleted] = state.ca.transactions.splice(index, 1);
        if (!commit()) {
          render();
          return;
        }
        render();
        notify("Transaction deleted.", false, () => {
          state.ca.transactions.splice(Math.min(index, state.ca.transactions.length), 0, deleted);
          if (!commit()) {
            render();
            return;
          }
          render();
          notify("Transaction restored.");
        });
      });
      trailing.append(remove);
      row.append(copy, trailing);
      list.append(row);
    });
  }

  function beginTransactionEdit(transaction) {
    editingTransactionId = transaction.id;
    $("#ca-description").value = transaction.description;
    $("#ca-amount").value = formatPaiseInput(transaction.amount);
    $("#ca-type").value = transaction.type;
    $("#ca-date").value = toDateInputValue(transaction.date);
    renderCategoryOptions($("#ca-category"), transaction.type, state.ca.customCategories, transaction.category);
    $("#ca-submit").textContent = "Save changes";
    $("#ca-cancel-edit").hidden = false;
    $("#ca-description").focus();
    $("#ca-form").scrollIntoView({ behavior: "smooth", block: "center" });
  }

  function render() {
    renderCategoryControls();
    renderCustomCategories();
    renderQuickAddPresets();
    renderBudget();
    const transactions = monthTransactions(state.ca.transactions, $("#ca-month").value || currentMonth);
    renderMonthTotals(transactions);
    renderTransactions();
    renderChart(transactions, "expense");
    renderChart(transactions, "income");
  }

  $("#ca-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const amount = parseRupeesToPaise($("#ca-amount").value);
    const type = $("#ca-type").value;
    const transaction = {
      description: $("#ca-description").value.trim(),
      amount,
      category: $("#ca-category").value,
      type,
      date: $("#ca-date").value,
    };
    if (!transaction.date) {
      notify("Choose the transaction date.", true);
      return;
    }
    let saved;
    if (editingTransactionId) {
      const index = state.ca.transactions.findIndex(({ id }) => id === editingTransactionId);
      if (index < 0) {
        notify("That transaction could not be found.", true);
        editingTransactionId = null;
        return;
      }
      state.ca.transactions[index] = { ...state.ca.transactions[index], ...transaction };
      saved = commit("Transaction updated.");
      if (saved) $("#ca-month").value = dateMonth(transaction.date);
      render();
    } else saved = addTransaction(transaction);
    if (saved) {
      event.currentTarget.reset();
      editingTransactionId = null;
      $("#ca-date").value = toDateInputValue(new Date());
      $("#ca-submit").textContent = "Save transaction";
      $("#ca-cancel-edit").hidden = true;
      renderCategoryControls();
      render();
    }
  });

  $("#ca-cancel-edit").addEventListener("click", () => {
    editingTransactionId = null;
    $("#ca-form").reset();
    $("#ca-date").value = toDateInputValue(new Date());
    $("#ca-submit").textContent = "Save transaction";
    $("#ca-cancel-edit").hidden = true;
    renderCategoryControls();
  });

  $("#ca-month").addEventListener("change", render);
  $("#ca-search").addEventListener("input", renderTransactions);
  $("#ca-export").addEventListener("click", () => {
    const month = $("#ca-month").value || currentMonth;
    const query = $("#ca-search").value.trim().toLocaleLowerCase();
    const visible = monthTransactions(state.ca.transactions, month)
      .filter((transaction) => !query || `${transaction.description} ${transaction.category} ${transaction.type}`.toLocaleLowerCase().includes(query))
      .sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
    const rows = [["Date", "Description", "Type", "Category", "Amount", "Currency"]];
    visible.forEach((transaction) => rows.push([
      toDateInputValue(transaction.date),
      transaction.description,
      transaction.type,
      transaction.category,
      formatPaiseInput(transaction.amount),
      "INR",
    ]));
    try {
      downloadCsv(`hisab-barabar-transactions-${month}.csv`, rows);
      notify(`${visible.length} transaction${visible.length === 1 ? "" : "s"} exported.`);
    } catch (error) {
      notify(error instanceof Error ? `Could not export CSV: ${error.message}` : "Could not export CSV.", true);
    }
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

  const categoriesDialog = $("#categories-dialog");
  $("#categories-open").addEventListener("click", () => categoriesDialog.showModal());
  $("#category-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const name = $("#category-name").value.trim();
    const type = $("#category-type").value;
    const emoji = $("#category-emoji").value.trim() || "🏷️";
    const allNames = [...BUILTIN_CATEGORIES.expense, ...BUILTIN_CATEGORIES.income, ...state.ca.customCategories.map(({ name: value }) => value)];
    if (!name || allNames.some((value) => value.toLocaleLowerCase() === name.toLocaleLowerCase())) {
      notify(name ? "That category name is already in use." : "Enter a category name.", true);
      return;
    }
    state.ca.customCategories.push({ id: createId(), name, type, emoji });
    if (!commit("Custom category added.")) {
      render();
      return;
    }
    event.currentTarget.reset();
    render();
  });

  const presetDialog = $("#preset-dialog");
  $("#quick-add-open").addEventListener("click", () => presetDialog.showModal());
  $("#preset-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const description = $("#preset-description").value.trim();
    const amount = parseRupeesToPaise($("#preset-amount").value);
    const type = $("#preset-type").value;
    const category = $("#preset-category").value;
    if (!description || !Number.isSafeInteger(amount) || amount <= 0 || !category) {
      notify("Enter a preset label and a valid amount greater than ₹0.", true);
      return;
    }
    state.ca.quickAddPresets.push({ id: createId(), description, amount, category, type });
    if (!commit("Quick-add preset saved.")) {
      render();
      return;
    }
    event.currentTarget.reset();
    renderCategoryControls();
    renderQuickAddPresets();
    presetDialog.close();
  });

  const voiceLanguage = $("#voice-language");
  voiceLanguage.addEventListener("change", () => {
    state.ca.voiceLanguage = voiceLanguage.value;
    commit("Voice language updated.");
  });

  function setVoiceStatus(text, kind = "") {
    voiceStatus.textContent = text;
    voiceStatus.className = `voice-status${kind ? ` is-${kind}` : ""}`;
  }

  const voiceSupported = Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
  if (!voiceSupported) {
    voiceButton.disabled = true;
    setVoiceStatus("Voice input is not supported in this browser.", "error");
  }
  voiceButton.addEventListener("click", () => {
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Recognition) {
      voiceButton.disabled = true;
      setVoiceStatus("Voice input is not supported in this browser.", "error");
      return;
    }
    let recognition;
    try {
      recognition = new Recognition();
    } catch (error) {
      setVoiceStatus(error instanceof Error ? `Could not start voice input: ${error.message}` : "Could not start voice input.", "error");
      return;
    }
    recognition.lang = voiceLanguage.value === "en-IN-auto" ? "en-IN" : voiceLanguage.value;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;
    voiceButton.disabled = true;
    $("#voice-preview").hidden = false;
    $("#voice-preview").textContent = "";
    setVoiceStatus("Listening... Speak now", "listening");
    let handledFinalResult = false;
    recognition.addEventListener("result", (event) => {
      if (handledFinalResult) return;
      let finalTranscript = "";
      let interimTranscript = "";
      for (let index = 0; index < event.results.length; index += 1) {
        const result = event.results[index];
        if (result.isFinal) finalTranscript += `${result[0].transcript} `;
        else interimTranscript += `${result[0].transcript} `;
      }
      const preview = `${finalTranscript}${interimTranscript}`.trim();
      $("#voice-preview").textContent = preview ? `“${preview}”` : "";
      if (!finalTranscript.trim()) return;

      const transaction = parseVoiceTransaction(finalTranscript, state.ca.customCategories);
      handledFinalResult = true;
      if (!transaction) {
        setVoiceStatus("I heard you, but couldn't find an amount. Nothing was saved.", "error");
        recognition.stop();
        return;
      }
      $("#ca-description").value = transaction.description;
      $("#ca-amount").value = formatPaiseInput(transaction.amount);
      $("#ca-type").value = transaction.type;
      renderCategoryOptions($("#ca-category"), transaction.type, state.ca.customCategories, transaction.category);
      if (addTransaction(transaction)) {
        setVoiceStatus(`Saved ${transaction.type}: ${transaction.description} · ${formatRupees(transaction.amount)}`, "success");
      } else {
        setVoiceStatus("The transaction could not be saved. Check the app message and try again.", "error");
      }
      recognition.stop();
    });
    recognition.addEventListener("error", (event) => {
      const messages = {
        "not-allowed": "Microphone permission was denied. Allow microphone access in browser settings.",
        "service-not-allowed": "Microphone permission was denied. Allow microphone access in browser settings.",
        "audio-capture": "No microphone was found. Check your device's microphone.",
        "no-speech": "No speech detected. Tap the microphone to try again.",
        network: "Speech recognition could not connect. Check your connection and try again.",
      };
      setVoiceStatus(messages[event.error] || `Voice input failed: ${event.error}.`, "error");
    });
    recognition.addEventListener("end", () => {
      voiceButton.disabled = false;
      if (voiceStatus.classList.contains("is-listening")) setVoiceStatus("No speech detected. Tap the microphone to try again.", "error");
    });
    try {
      recognition.start();
    } catch (error) {
      voiceButton.disabled = false;
      setVoiceStatus(error instanceof Error ? `Could not start voice input: ${error.message}` : "Could not start voice input.", "error");
    }
  });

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
    renderCategoryOptions($("#sms-category"), parsedSms.type, state.ca.customCategories, parsedSms.category);
    $("#sms-review").hidden = false;
    $("#sms-result").textContent = `Review the details before saving · ${parsedSms.type === "income" ? "Income" : "Expense"}`;
    $("#sms-save").hidden = false;
  });
  $("#sms-save").addEventListener("click", () => {
    if (!parsedSms) return;
    const description = $("#sms-description").value.trim();
    const amount = parseRupeesToPaise($("#sms-amount").value);
    const type = $("#sms-type").value;
    const category = $("#sms-category").value;
    if (addTransaction({ description, amount, type, category })) smsDialog.close();
  });

  $("#sms-type").addEventListener("change", (event) => {
    renderCategoryOptions($("#sms-category"), event.currentTarget.value, state.ca.customCategories, $("#sms-category").value);
  });
  $("#ca-type").addEventListener("change", (event) => {
    renderCategoryOptions($("#ca-category"), event.currentTarget.value, state.ca.customCategories, $("#ca-category").value);
  });
  $("#preset-type").addEventListener("change", (event) => {
    renderCategoryOptions($("#preset-category"), event.currentTarget.value, state.ca.customCategories, $("#preset-category").value);
  });

  render();
  return { render };
}
