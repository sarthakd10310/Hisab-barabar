import { createId, formatPaiseInput, formatRupees, parseRupeesToPaise } from "./storage.js";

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

export function initSplit(state, { save, notify }) {
  let group = state.groups.find(({ id }) => id === state.activeGroupId) || state.groups[0];
  const groupSelect = $("#group-select");
  const peopleChoices = $("#split-people");
  const exactShares = $("#exact-shares");
  const amountInput = $("#split-amount");
  const modeInputs = [...document.querySelectorAll('input[name="split-mode"]')];
  const paymentDialog = $("#payment-dialog");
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
      row.append(identity, archive);
      return row;
    }));
    $("#people-empty").hidden = group.people.length > 0;
    paidBy.replaceChildren();
    group.people.filter(({ archived }) => !archived).forEach((person) => {
      const option = make("option", "", person.name);
      option.value = person.id;
      paidBy.append(option);
    });
    const activePeople = group.people.filter(({ archived }) => !archived);
    paidBy.disabled = activePeople.length === 0;
    if (activePeople.some(({ id }) => id === oldPaidBy)) paidBy.value = oldPaidBy;
    $("#split-submit").disabled = activePeople.length === 0;

    const previouslySelected = new Set(selectedPeopleOverride || selectedPeople());
    peopleChoices.replaceChildren();
    if (!activePeople.length) {
      peopleChoices.append(make("p", "empty-note", group.people.length
        ? "Restore an archived person or add someone new to share expenses."
        : "Add people to this group to get started."));
    } else {
      activePeople.forEach((person) => {
        const label = make("label", "person-choice");
        const checkbox = document.createElement("input");
        checkbox.type = "checkbox";
        checkbox.name = "split-person";
        checkbox.value = person.id;
        checkbox.checked = previouslySelected.size === 0 || previouslySelected.has(person.id);
        checkbox.addEventListener("change", renderExactShares);
        label.append(checkbox, make("span", "", person.name));
        peopleChoices.append(label);
      });
    }
    renderExactShares();
  }

  function renderExactShares() {
    const exactMode = document.querySelector('input[name="split-mode"]:checked')?.value === "exact";
    exactShares.hidden = !exactMode;
    const previousAmounts = new Map(
      [...exactShares.querySelectorAll("input[data-person-id]")].map((input) => [input.dataset.personId, input.value]),
    );
    exactShares.replaceChildren();
    if (!exactMode) return;
    const heading = make("p", "subtle-copy", "Enter each person's share in rupees. Shares must add up to the total.");
    exactShares.append(heading);
    selectedPeople().forEach((personId) => {
      const person = group.people.find(({ id }) => id === personId);
      if (!person) return;
      const label = make("label", "exact-share-row");
      label.append(make("span", "", person.name));
      const input = document.createElement("input");
      input.type = "number";
      input.min = "0";
      input.step = "0.01";
      input.inputMode = "decimal";
      input.dataset.personId = personId;
      input.setAttribute("aria-label", `${person.name}'s exact share in rupees`);
      input.placeholder = "0.00";
      if (previousAmounts.has(personId)) input.value = previousAmounts.get(personId);
      label.append(input);
      exactShares.append(label);
    });
  }

  function renderExpenses() {
    const list = $("#split-expense-list");
    list.replaceChildren();
    $("#split-empty").hidden = group.expenses.length > 0;
    const total = group.expenses.reduce((sum, expense) => sum + expense.amount, 0);
    $("#split-summary").textContent = `${group.expenses.length} ${group.expenses.length === 1 ? "expense" : "expenses"} · ${formatRupees(total)} total`;
    [...group.expenses].sort((a, b) => Date.parse(b.createdAt || 0) - Date.parse(a.createdAt || 0)).forEach((expense) => {
      const payer = group.people.find(({ id }) => id === expense.paidBy);
      const item = make("article", "transaction-row");
      const copy = make("div", "transaction-copy");
      copy.append(make("strong", "", expense.description));
      copy.append(make("small", "", `Paid by ${payer?.name || "Unknown"} · ${expense.mode === "exact" ? "Exact split" : "Equal split"}`));
      const trailing = make("div", "transaction-trailing");
      trailing.append(make("strong", "", formatRupees(expense.amount)));
      const remove = make("button", "delete-button", "Delete");
      remove.type = "button";
      remove.setAttribute("aria-label", `Delete ${expense.description}`);
      remove.addEventListener("click", () => {
        group.expenses = group.expenses.filter(({ id }) => id !== expense.id);
        commit("Shared expense deleted.");
        render();
      });
      trailing.append(remove);
      item.append(copy, trailing);
      list.append(item);
    });
  }

  function renderSettlements() {
    const list = $("#settlement-list");
    const transfers = getTransfers(group);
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
      actions.append(make("strong", "settlement-amount", formatRupees(transfer.amount)));
      const paid = make("button", "button button-secondary mark-paid", "Mark as paid");
      paid.type = "button";
      paid.addEventListener("click", () => {
        paymentTransfer = { from: transfer.from, to: transfer.to };
        const fromName = group.people.find(({ id }) => id === transfer.from)?.name || "Someone";
        const toName = group.people.find(({ id }) => id === transfer.to)?.name || "Someone";
        $("#payment-context").textContent = `${fromName} paid ${toName} · ${formatRupees(transfer.amount)} remaining`;
        $("#payment-amount").value = formatPaiseInput(transfer.amount, true);
        $("#payment-amount").max = formatPaiseInput(transfer.amount, true);
        paymentDialog.showModal();
      });
      actions.append(paid);
      if (recipient.upi) {
        const pay = make("a", "upi-button", "Pay via UPI");
        pay.href = escapeUpi(recipient.upi, recipient.name, transfer.amount);
        pay.setAttribute("aria-label", `Pay ${recipient.name} ${formatRupees(transfer.amount)} via UPI`);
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
      row.append(make("strong", "", formatRupees(payment.amount)));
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
    state.activeGroupId = groupSelect.value;
    group = state.groups.find(({ id }) => id === state.activeGroupId);
    commit(`Switched to ${group.name}.`);
    render();
  });

  $("#add-group").addEventListener("click", () => {
    const name = window.prompt("What should this trip or group be called?");
    if (name === null) return;
    const cleanName = name.trim();
    if (!cleanName || cleanName.length > 50) {
      notify("Enter a group name of up to 50 characters.", true);
      return;
    }
    const newGroup = { id: createId(), name: cleanName, people: [], expenses: [], payments: [] };
    state.groups.push(newGroup);
    state.activeGroupId = newGroup.id;
    group = newGroup;
    commit(`${cleanName} is ready.`);
    render();
  });

  $("#delete-group").addEventListener("click", () => {
    if (state.groups.length === 1) {
      notify("Keep at least one trip. Reset this trip if you want to clear it.", true);
      return;
    }
    if (!window.confirm(`Delete "${group.name}" and all its people and expenses? This cannot be undone.`)) return;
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
    const newPerson = { id: createId(), name, upi };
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

  modeInputs.forEach((input) => input.addEventListener("change", renderExactShares));

  $("#split-expense-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const description = $("#split-description").value.trim();
    const amount = parseRupeesToPaise(amountInput.value);
    const paidBy = $("#split-paid-by").value;
    const selected = selectedPeople();
    const mode = document.querySelector('input[name="split-mode"]:checked').value;
    if (!description || !Number.isSafeInteger(amount) || amount <= 0 || !selected.length || !group.people.some(({ id, archived }) => id === paidBy && !archived)) {
      notify("Enter a description and valid amount, choose who paid, and select at least one person.", true);
      return;
    }
    let shares;
    if (mode === "equal") {
      shares = distribute(amount, selected);
    } else {
      shares = [...exactShares.querySelectorAll("input[data-person-id]")].map((input) => ({
        personId: input.dataset.personId,
        amount: parseRupeesToPaise(input.value),
      }));
      if (shares.some((share) => !Number.isSafeInteger(share.amount) || share.amount < 0) || shares.reduce((sum, share) => sum + share.amount, 0) !== amount) {
        notify("Exact shares must be valid amounts that add up to the expense total.", true);
        return;
      }
    }
    group.expenses.unshift({ id: createId(), description, amount, paidBy, mode, shares, createdAt: new Date().toISOString() });
    if (!commit("Expense added and balances updated.")) {
      render();
      return;
    }
    event.currentTarget.reset();
    render();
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
        return `• ${from} pays ${to} ${formatRupees(transfer.amount)}`;
      }).join("\n")}`
      : `*${group.name}*\nAll settled up! 🎉`;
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

  render();
  return { render };
}
