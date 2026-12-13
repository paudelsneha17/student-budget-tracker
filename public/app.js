const money = n => (n < 0 ? '-$' : '$') + Math.abs(n).toFixed(2);

async function loadCategories() {
  const res = await fetch('/api/categories');
  const cats = await res.json();
  document.getElementById('category').innerHTML =
    cats.map(c => `<option value="${c}">${c}</option>`).join('');
  document.getElementById('filter-category').innerHTML = '<option value="">All</option>' +
    cats.map(c => `<option value="${c}">${c}</option>`).join('');
  document.getElementById('budget-category').innerHTML =
    cats.filter(c => c !== 'Income').map(c => `<option value="${c}">${c}</option>`).join('');
}

async function refreshBudgets() {
  const res = await fetch('/api/budgets');
  const { budgets } = await res.json();
  const box = document.getElementById('budgets');
  if (!budgets.length) {
    box.innerHTML = '<p class="muted">No budgets yet. Set a monthly limit for a category above.</p>';
    return;
  }
  const note = b => b.status === 'over'
    ? `Over by ${money(-b.remaining)}`
    : `${money(b.remaining)} left`;
  box.innerHTML = budgets.map(b => `<div class="bar budget ${b.status}">
      <span class="label">${b.category}</span>
      <div class="track"><div class="fill" style="width:${Math.min(b.percent, 100)}%"></div></div>
      <span class="amounts">${money(b.spent)} / ${money(b.limit)}</span>
      <span class="note">${note(b)}</span>
      <button class="del" data-cat="${b.category}" title="Remove budget">✕</button>
    </div>`).join('');
  box.querySelectorAll('.del').forEach(btn => {
    btn.onclick = async () => {
      await fetch('/api/budgets/' + btn.dataset.cat, { method: 'DELETE' });
      refreshBudgets();
    };
  });
}

document.getElementById('budget-form').addEventListener('submit', async e => {
  e.preventDefault();
  const category = document.getElementById('budget-category').value;
  const limit = parseFloat(document.getElementById('budget-limit').value);
  const res = await fetch('/api/budgets/' + category, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ limit })
  });
  const err = document.getElementById('budget-error');
  if (!res.ok) {
    err.textContent = (await res.json()).error;
    return;
  }
  err.textContent = '';
  e.target.reset();
  refreshBudgets();
});

let editingId = null;

function filterQuery() {
  const params = new URLSearchParams();
  const month = document.getElementById('filter-month').value;
  const category = document.getElementById('filter-category').value;
  const type = document.getElementById('filter-type').value;
  if (month) params.set('month', month);
  if (category) params.set('category', category);
  if (type) params.set('type', type);
  const q = params.toString();
  return q ? '?' + q : '';
}

function startEdit(t) {
  editingId = t.id;
  document.getElementById('description').value = t.description;
  document.getElementById('amount').value = t.amount;
  document.getElementById('type').value = t.type;
  document.getElementById('category').value = t.category;
  document.getElementById('date').value = t.date;
  document.getElementById('submit-btn').textContent = 'Save changes';
  document.getElementById('cancel-edit').hidden = false;
  document.getElementById('description').focus();
}

function stopEdit() {
  editingId = null;
  document.getElementById('form').reset();
  document.getElementById('submit-btn').textContent = 'Add';
  document.getElementById('cancel-edit').hidden = true;
}

async function refresh() {
  const q = filterQuery();
  const month = document.getElementById('filter-month').value;
  document.getElementById('export').href = '/api/transactions/export.csv' + q;
  const [txRes, sumRes] = await Promise.all([
    fetch('/api/transactions' + q),
    fetch('/api/summary' + (month ? '?month=' + month : ''))
  ]);
  const transactions = await txRes.json();
  const summary = await sumRes.json();

  document.getElementById('income').textContent = money(summary.income);
  document.getElementById('expenses').textContent = money(summary.expenses);
  document.getElementById('balance').textContent = money(summary.balance);

  const list = document.getElementById('list');
  list.innerHTML = '';
  transactions.slice().reverse().forEach(t => {
    const row = document.createElement('tr');
    const sign = t.type === 'income' ? '+' : '-';
    row.innerHTML = `<td>${t.date}</td><td></td><td>${t.category}</td>
      <td class="right ${t.type === 'income' ? 'pos' : 'neg'}">${sign}${money(t.amount)}</td>
      <td class="actions"><button class="edit" title="Edit">✎</button><button class="del" title="Delete">✕</button></td>`;
    row.children[1].textContent = t.description;
    row.querySelector('.edit').onclick = () => startEdit(t);
    row.querySelector('.del').onclick = async () => {
      await fetch('/api/transactions/' + t.id, { method: 'DELETE' });
      if (editingId === t.id) stopEdit();
      refresh();
    };
    list.appendChild(row);
  });
  const empty = document.getElementById('empty');
  empty.style.display = transactions.length ? 'none' : 'block';
  empty.textContent = q ? 'No transactions match these filters.' : 'No transactions yet. Add your first one above.';

  const cats = Object.entries(summary.byCategory);
  const max = Math.max(...cats.map(c => c[1]), 1);
  document.getElementById('categories').innerHTML = cats.length
    ? cats.map(([name, amt]) => `<div class="bar"><span class="label">${name}</span>
        <div class="track"><div class="fill" style="width:${(amt / max) * 100}%"></div></div>
        <span>${money(amt)}</span></div>`).join('')
    : '<p class="muted">No expenses yet.</p>';

  refreshBudgets();
}

document.getElementById('form').addEventListener('submit', async e => {
  e.preventDefault();
  const body = {
    description: document.getElementById('description').value,
    amount: parseFloat(document.getElementById('amount').value),
    type: document.getElementById('type').value,
    category: document.getElementById('category').value,
    date: document.getElementById('date').value || undefined
  };
  const res = await fetch(editingId ? '/api/transactions/' + editingId : '/api/transactions', {
    method: editingId ? 'PUT' : 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  const err = document.getElementById('error');
  if (!res.ok) {
    err.textContent = (await res.json()).error;
    return;
  }
  err.textContent = '';
  stopEdit();
  refresh();
});

document.getElementById('cancel-edit').onclick = stopEdit;
['filter-month', 'filter-category', 'filter-type'].forEach(id =>
  document.getElementById(id).addEventListener('change', refresh));
document.getElementById('clear-filters').onclick = () => {
  ['filter-month', 'filter-category', 'filter-type'].forEach(id => { document.getElementById(id).value = ''; });
  refresh();
};

loadCategories().then(refresh);
