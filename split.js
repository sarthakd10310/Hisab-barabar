import {
  createCsv,
  createId,
  dateMonth,
  formatDate,
  formatMoney,
  formatPaiseInput,
  parseRupeesToPaise,
  toDateInputValue,
  downloadCsv,
} from "./storage.js";
import { createIcon } from "./icons.js";

const $ = (selector) => document.querySelector(selector);
const escapeUpi = (upi, name, amount) => `upi://pay?pa=${encodeURIComponent(upi)}&pn=${encodeURIComponent(name)}&am=${formatPaiseInput(amount, true)}&cu=INR&tn=${encodeURIComponent("Hisab Barabar settlement")}`;

function make(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

export function distribute(amount, ids) {
  if (!ids.length || !Number.isSafeInteger(amount) || amount < 0) return [];
  const base = Math.floor(amount / ids.length);
  const remainder = amount % ids.length;
  return ids.map((personId, index) => ({ personId, amount: base + (index < remainder ? 1 : 0) }));
}

export function distributeByWeights(amount, participants) {
  if (!Number.isSafeInteger(amount) || amount < 0 || !participants.length
    || participants.some(({ weight }) => !Number.isSafeInteger(weight) || weight < 0)) return [];
  const totalWeight = participants.reduce((sum, { weight }) => sum + BigInt(weight), 0n);
  if (totalWeight === 0n) return [];
  const weighted = participants.map(({ personId, weight }, index) => {
    const product = BigInt(amount) * BigInt(weight);
    return { personId, index, amount: product / totalWeight, remainder: product % totalWeight };
  });
  const allocated = weighted.reduce((sum, item) => sum + item.amount, 0n);
  let remaining = Number(BigInt(amount) - allocated);
  [...weighted].sort((a, b) => a.remainder === b.remainder ? a.index - b.index : (a.remainder > b.remainder ? -1 : 1))
    .slice(0, remaining)
    .forEach(({ index }) => { weighted[index].amount += 1n; });
  return weighted.map(({ personId, amount: share }) => ({ personId, amount: Number(share) }));
}

function parseWeight(value, maxWeight = Number.MAX_SAFE_INTEGER) {
  const text = String(value).trim();
  if (!/^\d{1,14}(?:\.\d{1,2})?$/.test(text)) return null;
  const [whole, fraction = ""] = text.split(".");
  const weight = BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0"));
  return weight <= BigInt(maxWeight) ? Number(weight) : null;
}

function formatAmount(amount, currency) {
  return formatMoney(amount, currency);
}

export function getTransfers(group) {
  const balances = new Map(group.people.map(({ id }) => [id, 0]));
  group.expenses.forEach((expense) => {
    balances.set(expense.paidBy, (balances.get(expense.paidBy) || 0) + expense.amount);
    expense.shares.forEach((share) => balances.set(share.personId, (balances.get(share.personId) || 0) - share.amount));
  });

  (group.payments || []).forEach(({ from, to, amount }) => {
    balances.set(from, (balances.get(from) || 0) + amount);
    balances.set(to, (balances.get(to) || 0) - amount);
  });
  const creditors = [...balances].filter(([, amount]) => amount > 0).map(([id, amount]) => ({ id, amount }));
  const debtors = [...balances].filter(([, amount]) => amount < 0).map(([id, amount]) => ({ id, amount: -amount }));
  const transfers = [];
  while (debtors.length && creditors.length) {
    const debtor = debtors.sort((a, b) => b.amount - a.amount)[0];
    const creditor = creditors.sort((a, b) => b.amount - a.amount)[0];
    const amount = Math.min(debtor.amount, creditor.amount);
    transfers.push({ from: debtor.id, to: creditor.id, amount });
    debtor.amount -= amount;
    creditor.amount -= amount;
    if (!debtor.amount) debtors.shift();
    if (!creditor.amount) creditors.shift();
  }
  return transfers;
}

export function getPersonalBalance(group) {
  const person = group.people.find(({ isMe }) => isMe);
  if (!person) return null;
  const transfers = getTransfers(group);
  return {
    personId: person.id,
    owes: transfers.filter(({ from }) => from === person.id).reduce((sum, transfer) => sum + transfer.amount, 0),
    gets: transfers.filter(({ to }) => to === person.id).reduce((sum, transfer) => sum + transfer.amount, 0),
  };
}

export function initSplit(state, { save, notify, confirm }) {
  let group = state.groups.find(({ id }) => id === state.activeGroupId) || state.groups[0];
  const groupSelect = $("#group-select");
  const peopleChoices = $("#split-people");
  const exactShares = $("#exact-shares");
  const amountInput = $("#split-amount");
  const modeInputs = [...document.querySelectorAll('input[name="split-mode"]')];
  const paymentDialog = $("#payment-dialog");
  const groupDialog = $("#group-dialog");
  let editingExpenseId = null;
  let editingGroupId = null;
  let allocationInputMode = null;
  let paymentTransfer = null;

  function commit(message) {
    const saved = save();
    if (saved && message) notify(message);
    return saved;
  }

  function selectedPeople() {
    return [...peopleChoices.querySelectorAll('input[name="split-person"]:checked')].map(({ value }) => value);
  }

  function renderGroups() {
    group = state.groups.find(({ id }) => id === state.activeGroupId) || state.groups[0];
    state.activeGroupId = group.id;
    groupSelect.replaceChildren(...state.groups.map((item) => {
      const option = make("option", "", item.name);
      option.value = item.id;
      return option;
    }));
    groupSelect.value = group.id;
    $("#delete-group").disabled = state.groups.length === 1;
    $("#edit-group").textContent = `Trip settings · ${group.currency}`;
    $("#split-currency-label").textContent = group.currency;
    $("#payment-currency-label").textContent = group.currency;
  }

  function renderPeople(selectedPeopleOverride = null) {
    const paidBy = $("#split-paid-by");
    const oldPaidBy = paidBy.value;
    $("#person-list").replaceChildren(...group.people.map((person) => {
      const row = make("div", "person-row");
      const identity = make("div", "person-identity");
      identity.append(make("span", "person-avatar", person.name.trim().charAt(0).toUpperCase()));
      const details = make("span", "person-details");
      details.append(make("strong", "", person.name));
      details.append(make("small", "", person.archived ? "Archived" : (person.upi || "No UPI ID")));
      identity.append(details);
      const archive = make("button", "archive-person", person.archived ? "Restore" : "Archive");
      archive.type = "button";
      archive.setAttribute("aria-label", `${person.archived ? "Restore" : "Archive"} ${person.name}`);
      archive.addEventListener("click", () => {
        if (person.archived) {
          person.archived = false;
          commit(`${person.name} was restored to ${group.name}.`);
        } else {
          const hasHistory = group.expenses.some((expense) => expense.paidBy === person.id || expense.shares.some((share) => share.personId === person.id))
            || (group.payments || []).some((payment) => payment.from === person.id || payment.to === person.id);
          if (hasHistory) {
            person.archived = true;
            commit(`${person.name} was archived; their history is preserved.`);
          } else {
            group.people = group.people.filter(({ id }) => id !== person.id);
            commit(`${person.name} was removed from ${group.name}.`);
          }
        }
        render();
      });
      const markAsMe = make("button", `self-person${person.isMe ? " is-selected" : ""}`, person.isMe ? "You" : "This is me");
      markAsMe.type = "button";
      markAsMe.setAttribute("aria-label", person.isMe ? `Unset ${person.name} as you` : `Mark ${person.name} as you`);
      markAsMe.setAttribute("aria-pressed", String(person.isMe));
      markAsMe.addEventListener("click", () => {
        const selected = !person.isMe;
        group.people.forEach((member) => { member.isMe = false; });
        person.isMe = selected;
        if (!commit()) {
          render();
          return;
        }
        render();
        notify(selected ? `${person.name} is marked as you.` : `${person.name} is no longer marked as you.`);
      });
      const actions = make("div", "person-actions");
      actions.append(markAsMe, archive);
      row.append(identity, actions);
      return row;
    }));
    $("#people-empty").hidden = group.people.length > 0;
    paidBy.replaceChildren();
    const editingExpense = editingExpenseId && group.expenses.find(({ id }) => id === editingExpenseId);
    group.people.filter(({ archived, id }) => !archived || editingExpense?.paidBy === id).forEach((person) => {
      const option = make("option", "", `${person.name}${person.archived ? " (archived)" : ""}`);
      option.value = person.id;
      paidBy.append(option);
    });
    const activePeople = group.people.filter(({ archived }) => !archived);
    const selectablePeople = editingExpense ? group.people : activePeople;
    paidBy.disabled = selectablePeople.length === 0;
    if (selectablePeople.some(({ id }) => id === oldPaidBy)) paidBy.value = oldPaidBy;
    else {
      const currentPerson = selectablePeople.find(({ isMe }) => isMe);
      if (currentPerson) paidBy.value = currentPerson.id;
    }
    $("#split-submit").disabled = activePeople.length === 0 && !editingExpense;

    const previouslySelected = new Set(selectedPeopleOverride || selectedPeople());
    peopleChoices.replaceChildren();
    if (!selectablePeople.length) {
      peopleChoices.append(make("p", "empty-note", group.people.length
        ? "Restore an archived person or add someone new to share expenses."
        : "Add people to this group to get started."));
    } else {
      selectablePeople.forEach((person) => {
        const label = make("label", "person-choice");
        const checkbox = document.createElement("input");
        checkbox.type = "checkbox";
        checkbox.name = "split-person";
        checkbox.value = person.id;
        checkbox.checked = previouslySelected.size === 0 || previouslySelected.has(person.id);
        checkbox.addEventListener("change", () => renderAllocationInputs());
        label.append(checkbox, make("span", "", `${person.name}${person.archived ? " (archived)" : ""}`));
        peopleChoices.append(label);
      });
    }
    renderAllocationInputs();
  }

  function currentSplitMode() {
    return document.querySelector('input[name="split-mode"]:checked')?.value || "equal";
  }

  function renderAllocationInputs(seedShares = null) {
    const mode = currentSplitMode();
    exactShares.hidden = mode === "equal";
    const previousAmounts = mode === allocationInputMode
      ? new Map([...exactShares.querySelectorAll("input[data-person-id]")].map((input) => [input.dataset.personId, input.value]))
      : new Map();
    allocationInputMode = mode;
    exactShares.replaceChildren();
    if (mode === "equal") return;
    const instructions = {
      exact: `Enter each person's amount in ${group.currency}. Shares must add up to the trip total.`,
      percentage: "Enter percentages totaling exactly 100.00%. Rounding is balanced to the minor unit.",
      shares: "Enter each person's share weight. At least one must be greater than zero.",
    };
    const heading = make("p", "subtle-copy", instructions[mode]);
    exactShares.append(heading);
    const selected = selectedPeople();
    const defaultPercentages = new Map();
    if (mode === "percentage" && selected.length) {
      const base = Math.floor(10000 / selected.length);
      selected.forEach((personId, index) => {
        defaultPercentages.set(personId, ((base + (index < 10000 % selected.length ? 1 : 0)) / 100).toFixed(2));
      });
    }
    const seedMap = new Map((seedShares || []).map(({ personId, amount }) => [personId, amount]));
    let seededPercentages = new Map();
    if (mode === "percentage" && seedShares?.length) {
      const normalized = distributeByWeights(10000, seedShares.map(({ personId, amount }) => ({ personId, weight: amount })));
      seededPercentages = new Map(normalized.map(({ personId, amount }) => [personId, (amount / 100).toFixed(2)]));
    }
    selected.forEach((personId) => {
      const person = group.people.find(({ id }) => id === personId);
      if (!person) return;
      const label = make("label", "exact-share-row");
      label.append(make("span", "", person.name));
      const input = document.createElement("input");
      input.type = "number";
      input.min = "0";
      input.max = mode === "percentage" ? "100" : "";
      input.step = "0.01";
      input.inputMode = "decimal";
      input.dataset.personId = personId;
      const inputLabel = mode === "exact" ? `exact share in ${group.currency}` : mode === "percentage" ? "share percentage" : "share weight";
      input.setAttribute("aria-label", `${person.name}'s ${inputLabel}`);
      input.placeholder = mode === "shares" ? "1" : "0.00";
      if (seedMap.has(personId)) {
        input.value = mode === "exact" ? formatPaiseInput(seedMap.get(personId))
          : mode === "percentage" ? seededPercentages.get(personId) || "0.00"
            : formatPaiseInput(seedMap.get(personId));
      } else if (previousAmounts.has(personId)) input.value = previousAmounts.get(personId);
      else if (mode === "percentage") input.value = defaultPercentages.get(personId) || "0.00";
      else if (mode === "shares") input.value = "1";
      label.append(input);
      exactShares.append(label);
    });
  }

  function allocationShares(total, mode) {
    const inputs = [...exactShares.querySelectorAll("input[data-person-id]")];
    if (mode === "exact") {
      const result = inputs.map((input) => ({ personId: input.dataset.personId, amount: parseRupeesToPaise(input.value) }));
      const sum = result.reduce((value, { amount }) => value + (Number.isSafeInteger(amount) ? amount : 0), 0);
      if (result.some(({ amount }) => !Number.isSafeInteger(amount) || amount < 0)
        || !Number.isSafeInteger(sum) || sum !== total) return null;
      return result;
    }
    const weights = inputs.map((input) => ({
      personId: input.dataset.personId,
      weight: parseWeight(input.value, mode === "percentage" ? 10000 : Number.MAX_SAFE_INTEGER),
    }));
    if (weights.some(({ weight }) => weight === null)) return null;
    if (mode === "percentage" && weights.reduce((sum, { weight }) => sum + weight, 0) !== 10000) return null;
    const result = distributeByWeights(total, weights);
    return result.length === inputs.length ? result : null;
  }

  function renderExpenses() {
    const list = $("#split-expense-list");
    list.replaceChildren();
    const total = group.expenses.reduce((sum, expense) => sum + expense.amount, 0);
    $("#split-summary").textContent = `${group.expenses.length} ${group.expenses.length === 1 ? "expense" : "expenses"} · ${formatAmount(total, group.currency)} total`;
    const month = $("#split-month").value;
    const query = $("#split-search").value.trim().toLocaleLowerCase();
    const filtered = group.expenses.filter((expense) => {
      const payer = group.people.find(({ id }) => id === expense.paidBy);
      return (!month || dateMonth(expense.date || expense.createdAt) === month)
        && (!query || `${expense.description} ${payer?.name || ""}`.toLocaleLowerCase().includes(query));
    }).sort((a, b) => (b.date || b.createdAt).localeCompare(a.date || a.createdAt));
    $("#split-empty").hidden = filtered.length > 0;
    $("#split-empty").textContent = group.expenses.length && !filtered.length
      ? "No expenses match this month or search."
      : "Shared expenses for this group will appear here.";
    filtered.forEach((expense) => {
      const payer = group.people.find(({ id }) => id === expense.paidBy);
      const item = make("article", "transaction-row");
      const copy = make("div", "transaction-copy");
      copy.append(make("strong", "", expense.description));
      const modeLabel = { equal: "Equal split", exact: "Exact split", percentage: "Percentage split", shares: "By shares" }[expense.mode];
      copy.append(make("small", "", `${formatDate(expense.date || expense.createdAt)} · Paid by ${payer?.name || "Unknown"} · ${modeLabel}`));
      const trailing = make("div", "transaction-trailing");
      trailing.append(make("strong", "", formatAmount(expense.amount, group.currency)));
      const edit = make("button", "delete-button", "Edit");
      edit.type = "button";
      edit.setAttribute("aria-label", `Edit ${expense.description}`);
      edit.addEventListener("click", () => beginExpenseEdit(expense));
      trailing.append(edit);
      const remove = make("button", "delete-button", "Delete");
      remove.type = "button";
      remove.setAttribute("aria-label", `Delete ${expense.description}`);
      remove.addEventListener("click", () => {
        const targetGroup = group;
        const index = targetGroup.expenses.findIndex(({ id }) => id === expense.id);
        const [deleted] = targetGroup.expenses.splice(index, 1);
        if (!commit()) {
          render();
          return;
        }
        render();
        notify("Shared expense deleted.", false, () => {
          targetGroup.expenses.splice(Math.min(index, targetGroup.expenses.length), 0, deleted);
          if (!commit()) {
            render();
            return;
          }
          render();
          notify("Shared expense restored.");
        });
      });
      trailing.append(remove);
      item.append(copy, trailing);
      list.append(item);
    });
  }

  function beginExpenseEdit(expense) {
    editingExpenseId = expense.id;
    allocationInputMode = null;
    $("#split-description").value = expense.description;
    amountInput.value = formatPaiseInput(expense.amount);
    $("#split-date").value = expense.date || toDateInputValue(expense.createdAt);
    $("#split-paid-by").value = expense.paidBy;
    modeInputs.forEach((input) => { input.checked = input.value === expense.mode; });
    renderPeople(expense.shares.map(({ personId }) => personId));
    renderAllocationInputs(expense.shares);
    $("#split-submit").textContent = "Save expense";
    $("#split-cancel-edit").hidden = false;
    $("#split-description").focus();
    $("#split-expense-form").scrollIntoView({ behavior: "smooth", block: "center" });
  }

  function renderSettlements() {
    const list = $("#settlement-list");
    const transfers = getTransfers(group);
    const personalBalance = getPersonalBalance(group);
    $("#personal-balance").hidden = personalBalance === null;
    if (personalBalance) {
      $("#you-owe").textContent = formatAmount(personalBalance.owes, group.currency);
      $("#you-get").textContent = formatAmount(personalBalance.gets, group.currency);
    }
    list.replaceChildren();
    $("#settled-state").hidden = transfers.length > 0;
    transfers.forEach((transfer) => {
      const payer = group.people.find(({ id }) => id === transfer.from);
      const recipient = group.people.find(({ id }) => id === transfer.to);
      if (!payer || !recipient) return;
      const row = make("article", "settlement-row");
      const details = make("div", "settlement-copy");
      details.append(make("strong", "", payer.name), make("small", "", `pays ${recipient.name}`));
      const actions = make("div", "settlement-actions");
      actions.append(make("strong", "settlement-amount", formatAmount(transfer.amount, group.currency)));
      const paid = make("button", "button button-secondary mark-paid", "Mark as paid");
      paid.type = "button";
      paid.addEventListener("click", () => {
        paymentTransfer = { from: transfer.from, to: transfer.to };
        const fromName = group.people.find(({ id }) => id === transfer.from)?.name || "Someone";
        const toName = group.people.find(({ id }) => id === transfer.to)?.name || "Someone";
        $("#payment-context").textContent = `${fromName} pays ${toName} · ${formatAmount(transfer.amount, group.currency)} remaining`;
        $("#payment-amount").value = formatPaiseInput(transfer.amount, true);
        $("#payment-amount").max = formatPaiseInput(transfer.amount, true);
        paymentDialog.showModal();
      });
      actions.append(paid);
      if (recipient.upi && group.currency === "INR") {
        const pay = make("a", "upi-button", "Pay via UPI");
        pay.href = escapeUpi(recipient.upi, recipient.name, transfer.amount);
        pay.setAttribute("aria-label", `Pay ${recipient.name} ${formatAmount(transfer.amount, group.currency)} via UPI`);
        actions.append(pay);
      }
      row.append(details, actions);
      list.append(row);
    });
    const history = $("#payment-history");
    const payments = [...(group.payments || [])].sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
    history.replaceChildren(...payments.map((payment) => {
      const row = make("div", "payment-history-row");
      const payerName = group.people.find(({ id }) => id === payment.from)?.name || "Archived person";
      const recipientName = group.people.find(({ id }) => id === payment.to)?.name || "Archived person";
      const date = new Date(payment.date);
      row.append(make("span", "", `${payerName} paid ${recipientName} · ${date.toLocaleDateString("en-IN", { day: "numeric", month: "short" })}`));
      row.append(make("strong", "", formatAmount(payment.amount, group.currency)));
      return row;
    }));
    $("#payment-history-empty").hidden = payments.length > 0;
  }

  function render(selectedPeopleOverride = null) {
    renderGroups();
    renderPeople(selectedPeopleOverride);
    renderExpenses();
    renderSettlements();
  }

  groupSelect.addEventListener("change", () => {
    if (editingExpenseId) resetExpenseEditor();
    state.activeGroupId = groupSelect.value;
    group = state.groups.find(({ id }) => id === state.activeGroupId);
    commit(`Switched to ${group.name}.`);
    render();
  });

  function openGroupDialog(groupToEdit = null) {
    editingGroupId = groupToEdit?.id || null;
    $("#group-dialog-title").textContent = editingGroupId ? "Trip settings" : "New trip";
    $("#group-name").value = groupToEdit?.name || "";
    $("#group-currency").value = groupToEdit?.currency || "INR";
    $("#group-currency").disabled = Boolean(groupToEdit && (groupToEdit.expenses.length || groupToEdit.payments.length));
    $("#group-save").textContent = editingGroupId ? "Save trip" : "Create trip";
    groupDialog.showModal();
    $("#group-name").focus();
  }

  $("#add-group").addEventListener("click", () => openGroupDialog());
  $("#edit-group").addEventListener("click", () => openGroupDialog(group));
  $("#group-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const name = $("#group-name").value.trim();
    const currency = $("#group-currency").value;
    const currentGroup = state.groups.find(({ id }) => id === editingGroupId);
    const duplicate = state.groups.some((item) => item.id !== editingGroupId && item.name.toLocaleLowerCase() === name.toLocaleLowerCase())
      && currentGroup?.name.toLocaleLowerCase() !== name.toLocaleLowerCase();
    if (!name || name.length > 50 || duplicate) {
      notify(duplicate ? "A trip with that name already exists." : "Enter a trip name of up to 50 characters.", true);
      $("#group-name").focus();
      return;
    }
    if (editingGroupId) {
      const target = state.groups.find(({ id }) => id === editingGroupId);
      if (!target) {
        notify("That trip could not be found.", true);
        groupDialog.close();
        return;
      }
      if ((target.expenses.length || target.payments.length) && currency !== target.currency) {
        notify("Currency cannot be changed after this trip has recorded activity.", true);
        return;
      }
      target.name = name;
      target.currency = currency;
    } else {
      const newGroup = { id: createId(), name, currency, people: [], expenses: [], payments: [] };
      state.groups.push(newGroup);
      state.activeGroupId = newGroup.id;
    }
    if (!commit()) {
      render();
      return;
    }
    group = state.groups.find(({ id }) => id === state.activeGroupId);
    groupDialog.close();
    render();
    notify(editingGroupId ? `${name} trip settings saved.` : `${name} is ready.`);
    editingGroupId = null;
  });

  $("#delete-group").addEventListener("click", () => {
    if (state.groups.length === 1) {
      notify("Keep at least one trip. Reset this trip if you want to clear it.", true);
      return;
    }
    confirm(`Delete "${group.name}" and all its people and expenses? This cannot be undone.`, () => {
      const deletedName = group.name;
      const previousGroups = state.groups;
      const previousGroupId = state.activeGroupId;
      state.groups = state.groups.filter(({ id }) => id !== group.id);
      state.activeGroupId = state.groups[0].id;
      group = state.groups[0];
      if (!commit(`${deletedName} was deleted.`)) {
        state.groups = previousGroups;
        state.activeGroupId = previousGroupId;
        group = state.groups.find(({ id }) => id === previousGroupId);
        render();
        return;
      }
      render();
    });
  });

  $("#person-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const nameInput = $("#person-name");
    const upiInput = $("#person-upi");
    const name = nameInput.value.trim();
    const upi = upiInput.value.trim();
    if (!name) {
      notify("Enter a person's name.", true);
      nameInput.focus();
      return;
    }
    if (group.people.some((person) => person.name.toLocaleLowerCase() === name.toLocaleLowerCase())) {
      notify("That person is already in this group.", true);
      nameInput.focus();
      return;
    }
    if (upi && !/^[\w.-]{2,256}@[A-Za-z][\w.-]{1,63}$/.test(upi)) {
      notify("Enter a valid UPI ID, such as name@bank.", true);
      upiInput.focus();
      return;
    }
    const selectedBeforeAdding = selectedPeople();
    const newPerson = { id: createId(), name, upi, isMe: false };
    group.people.push(newPerson);
    selectedBeforeAdding.push(newPerson.id);
    if (!commit(`${name} was added to ${group.name}.`)) {
      render();
      return;
    }
    event.currentTarget.reset();
    render(selectedBeforeAdding);
    nameInput.focus();
  });

  modeInputs.forEach((input) => input.addEventListener("change", () => renderAllocationInputs()));

  function resetExpenseEditor() {
    editingExpenseId = null;
    allocationInputMode = null;
    $("#split-expense-form").reset();
    $("#split-date").value = toDateInputValue(new Date());
    modeInputs.forEach((input) => { input.checked = input.value === "equal"; });
    $("#split-submit").textContent = "Add expense";
    $("#split-cancel-edit").hidden = true;
    renderPeople();
  }

  $("#split-cancel-edit").addEventListener("click", resetExpenseEditor);

  $("#split-expense-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const description = $("#split-description").value.trim();
    const amount = parseRupeesToPaise(amountInput.value);
    const paidBy = $("#split-paid-by").value;
    const selected = selectedPeople();
    const mode = currentSplitMode();
    const date = $("#split-date").value;
    const existing = editingExpenseId && group.expenses.find(({ id }) => id === editingExpenseId);
    const payer = group.people.find(({ id }) => id === paidBy);
    const keepArchivedPayer = existing && existing.paidBy === paidBy;
    if (!description || !Number.isSafeInteger(amount) || amount <= 0 || !selected.length
      || !payer || (payer.archived && !keepArchivedPayer)) {
      notify("Enter a description and valid amount, choose who paid, and select at least one person.", true);
      return;
    }
    if (!date) {
      notify("Choose the date of this expense.", true);
      return;
    }
    let shares = null;
    if (mode === "equal") {
      shares = distribute(amount, selected);
    } else shares = allocationShares(amount, mode);
    if (!shares) {
      const error = mode === "exact" ? "Exact shares must add up to the expense total."
        : mode === "percentage" ? "Enter valid percentages that total exactly 100.00%."
          : "Enter valid share weights, with at least one greater than zero.";
      notify(error, true);
      return;
    }
    const expense = {
      id: existing?.id || createId(),
      description,
      amount,
      paidBy,
      mode,
      shares,
      date,
      createdAt: existing?.createdAt || new Date().toISOString(),
    };
    if (existing) group.expenses[group.expenses.indexOf(existing)] = expense;
    else group.expenses.unshift(expense);
    if (!commit()) {
      render();
      return;
    }
    resetExpenseEditor();
    render();
    notify(existing ? "Shared expense updated." : "Expense added and balances updated.");
  });

  $("#split-month").addEventListener("change", renderExpenses);
  $("#split-search").addEventListener("input", renderExpenses);
  $("#split-export").addEventListener("click", () => {
    const month = $("#split-month").value;
    const query = $("#split-search").value.trim().toLocaleLowerCase();
    const rows = [["Date", "Description", "Paid by", "Split mode", "Shares", "Amount", "Currency"]];
    const visible = group.expenses.filter((expense) => {
      const payer = group.people.find(({ id }) => id === expense.paidBy);
      return (!month || dateMonth(expense.date || expense.createdAt) === month)
        && (!query || `${expense.description} ${payer?.name || ""}`.toLocaleLowerCase().includes(query));
    }).sort((a, b) => (b.date || b.createdAt).localeCompare(a.date || a.createdAt));
    visible.forEach((expense) => {
      const payer = group.people.find(({ id }) => id === expense.paidBy)?.name || "Unknown";
      const sharesText = expense.shares.map((share) => {
        const name = group.people.find(({ id }) => id === share.personId)?.name || "Archived person";
        return `${name}: ${formatPaiseInput(share.amount)}`;
      }).join("; ");
      rows.push([expense.date || toDateInputValue(expense.createdAt), expense.description, payer, expense.mode, sharesText, formatPaiseInput(expense.amount), group.currency]);
    });
    try {
      downloadCsv(`hisab-barabar-${group.name.replace(/[^\w-]+/g, "-")}-expenses.csv`, rows);
      notify(`${visible.length} shared expense${visible.length === 1 ? "" : "s"} exported.`);
    } catch (error) {
      notify(error instanceof Error ? `Could not export CSV: ${error.message}` : "Could not export CSV.", true);
    }
  });

  $("#payment-form").addEventListener("submit", (event) => {
    event.preventDefault();
    if (!paymentTransfer) return;
    const amount = parseRupeesToPaise($("#payment-amount").value);
    const outstanding = getTransfers(group).find(({ from, to }) => from === paymentTransfer.from && to === paymentTransfer.to)?.amount || 0;
    if (!Number.isSafeInteger(amount) || amount <= 0 || amount > outstanding) {
      notify("Enter a valid payment no greater than the remaining balance.", true);
      return;
    }
    group.payments = group.payments || [];
    group.payments.unshift({
      id: createId(),
      from: paymentTransfer.from,
      to: paymentTransfer.to,
      amount,
      date: new Date().toISOString(),
    });
    if (!commit("Payment recorded and balances updated.")) return;
    paymentTransfer = null;
    paymentDialog.close();
    render();
  });

  $("#payment-cancel").addEventListener("click", () => paymentDialog.close());

  $("#copy-summary").addEventListener("click", async () => {
    const transfers = getTransfers(group);
    const summary = transfers.length
      ? `*${group.name} — settlement summary*\n${transfers.map((transfer) => {
        const from = group.people.find(({ id }) => id === transfer.from)?.name || "Someone";
        const to = group.people.find(({ id }) => id === transfer.to)?.name || "Someone";
        return `• ${from} pays ${to} ${formatAmount(transfer.amount, group.currency)}`;
      }).join("\n")}`
      : `*${group.name}*\nAll settled up!`;
    try {
      if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(summary);
      else {
        const textarea = document.createElement("textarea");
        textarea.value = summary;
        textarea.style.position = "fixed";
        textarea.style.opacity = "0";
        document.body.append(textarea);
        textarea.select();
        const copied = document.execCommand("copy");
        textarea.remove();
        if (!copied) throw new Error("Clipboard access was denied.");
      }
      notify("WhatsApp-ready settlement summary copied.");
    } catch (error) {
      notify(error instanceof Error ? `Could not copy the summary: ${error.message}` : "Could not copy the summary.", true);
    }
  });

  $("#split-date").value = toDateInputValue(new Date());
  $("#split-date").max = toDateInputValue(new Date());
  render();
  return { render };
}
