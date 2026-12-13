const express = require('express');
const path = require('path');
const { createStore, round } = require('./store');

const CATEGORIES = ['Food', 'Rent', 'Books', 'Transport', 'Fun', 'Income', 'Other'];

function validate(body) {
  const { description, amount, type, category, date } = body;
  if (!description || typeof description !== 'string' || !description.trim()) return 'Description is required';
  if (typeof amount !== 'number' || !(amount > 0)) return 'Amount must be a positive number';
  if (!['income', 'expense'].includes(type)) return 'Type must be income or expense';
  if (category && !CATEGORIES.includes(category)) return 'Unknown category';
  if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) return 'Date must be YYYY-MM-DD';
  return null;
}

// Applies optional ?month=YYYY-MM, ?category= and ?type= filters
function applyFilters(transactions, query) {
  const { month, category, type } = query;
  if (month && !/^\d{4}-\d{2}$/.test(month)) return { error: 'Month must be YYYY-MM' };
  return {
    list: transactions.filter(t =>
      (!month || t.date.startsWith(month)) &&
      (!category || t.category === category) &&
      (!type || t.type === type))
  };
}

const csvCell = v => {
  let s = String(v);
  if (/^[=+\-@]/.test(s) && typeof v === 'string') s = "'" + s; // stop spreadsheet formula injection
  return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
};

const toRecord = body => ({
  description: body.description.trim(),
  amount: round(body.amount),
  type: body.type,
  category: body.category || 'Other',
  date: body.date || new Date().toISOString().slice(0, 10)
});

// Wraps async route handlers so database errors become 500 responses
const wrap = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

function createApp(store = createStore()) {
  const app = express();
  app.use(express.json());
  app.use(express.static(path.join(__dirname, '..', 'public')));

  app.get('/api/health', (req, res) => {
    res.json({ status: 'healthy', storage: store.kind });
  });

  app.get('/api/categories', (req, res) => {
    res.json(CATEGORIES);
  });

  app.get('/api/transactions', wrap(async (req, res) => {
    const { list, error } = applyFilters(await store.list(), req.query);
    if (error) return res.status(400).json({ error });
    res.json(list);
  }));

  app.get('/api/transactions/export.csv', wrap(async (req, res) => {
    const { list, error } = applyFilters(await store.list(), req.query);
    if (error) return res.status(400).json({ error });
    const lines = [['Date', 'Description', 'Category', 'Type', 'Amount'].join(',')]
      .concat(list.map(t => [t.date, t.description, t.category, t.type, t.amount.toFixed(2)].map(csvCell).join(',')));
    res.set('Content-Type', 'text/csv');
    res.set('Content-Disposition', 'attachment; filename="transactions.csv"');
    res.send(lines.join('\n') + '\n');
  }));

  app.put('/api/transactions/:id', wrap(async (req, res) => {
    const error = validate(req.body);
    if (error) return res.status(400).json({ error });
    const updated = await store.update(Number(req.params.id), toRecord(req.body));
    if (!updated) return res.status(404).json({ error: 'Transaction not found' });
    res.json(updated);
  }));

  app.post('/api/transactions', wrap(async (req, res) => {
    const error = validate(req.body);
    if (error) return res.status(400).json({ error });
    const saved = await store.create(toRecord(req.body));
    res.status(201).json(saved);
  }));

  app.delete('/api/transactions/:id', wrap(async (req, res) => {
    const removed = await store.remove(Number(req.params.id));
    if (!removed) return res.status(404).json({ error: 'Transaction not found' });
    res.json({ message: 'Deleted' });
  }));

  app.get('/api/summary', wrap(async (req, res) => {
    const { list: transactions, error } = applyFilters(await store.list(), { month: req.query.month });
    if (error) return res.status(400).json({ error });
    const income = transactions.filter(t => t.type === 'income').reduce((s, t) => s + t.amount, 0);
    const expenses = transactions.filter(t => t.type === 'expense').reduce((s, t) => s + t.amount, 0);
    const byCategory = {};
    transactions.filter(t => t.type === 'expense').forEach(t => {
      byCategory[t.category] = round((byCategory[t.category] || 0) + t.amount);
    });
    res.json({ income: round(income), expenses: round(expenses), balance: round(income - expenses), byCategory });
  }));

  // Monthly spending limits per expense category
  const currentMonth = () => new Date().toISOString().slice(0, 7);

  app.get('/api/budgets', wrap(async (req, res) => {
    const month = req.query.month || currentMonth();
    if (!/^\d{4}-\d{2}$/.test(month)) return res.status(400).json({ error: 'Month must be YYYY-MM' });
    const [budgets, transactions] = await Promise.all([store.listBudgets(), store.list()]);
    const result = budgets.map(({ category, limit }) => {
      const spent = round(transactions
        .filter(t => t.type === 'expense' && t.category === category && t.date.startsWith(month))
        .reduce((s, t) => s + t.amount, 0));
      const percent = Math.round((spent / limit) * 100);
      const status = spent > limit ? 'over' : percent >= 80 ? 'warning' : 'ok';
      return { category, limit, spent, remaining: round(limit - spent), percent, status };
    });
    res.json({ month, budgets: result });
  }));

  app.put('/api/budgets/:category', wrap(async (req, res) => {
    const { category } = req.params;
    const { limit } = req.body;
    if (!CATEGORIES.includes(category) || category === 'Income') return res.status(400).json({ error: 'Unknown expense category' });
    if (typeof limit !== 'number' || !(limit > 0)) return res.status(400).json({ error: 'Limit must be a positive number' });
    res.json(await store.setBudget(category, round(limit)));
  }));

  app.delete('/api/budgets/:category', wrap(async (req, res) => {
    const removed = await store.removeBudget(req.params.category);
    if (!removed) return res.status(404).json({ error: 'No budget set for that category' });
    res.json({ message: 'Deleted' });
  }));

  app.use((err, req, res, next) => {
    console.error(err);
    res.status(500).json({ error: 'Something went wrong on the server' });
  });

  return app;
}

module.exports = { createApp, CATEGORIES };
