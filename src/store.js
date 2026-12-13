// Storage layer for the Student Budget Tracker.
// Uses PostgreSQL when DATABASE_URL is set (production on Cloud Run with Neon),
// and falls back to an in-memory store for local development and tests.

const round = n => Math.round(Number(n) * 100) / 100;

function toTransaction(row) {
  return {
    id: Number(row.id),
    description: row.description,
    amount: round(row.amount),
    type: row.type,
    category: row.category,
    date: typeof row.date === 'string' ? row.date.slice(0, 10) : new Date(row.date).toISOString().slice(0, 10)
  };
}

function createMemoryStore() {
  let transactions = [];
  let nextId = 1;
  let budgets = {};

  return {
    kind: 'memory',
    async init() {},
    async list() {
      return transactions.map(t => ({ ...t }));
    },
    async create(t) {
      const saved = { id: nextId++, ...t };
      transactions.push(saved);
      return { ...saved };
    },
    async update(id, t) {
      const i = transactions.findIndex(x => x.id === id);
      if (i === -1) return null;
      transactions[i] = { id, ...t };
      return { ...transactions[i] };
    },
    async remove(id) {
      const before = transactions.length;
      transactions = transactions.filter(t => t.id !== id);
      return transactions.length < before;
    },
    async listBudgets() {
      return Object.entries(budgets).map(([category, limit]) => ({ category, limit }));
    },
    async setBudget(category, limit) {
      budgets[category] = limit;
      return { category, limit };
    },
    async removeBudget(category) {
      if (!(category in budgets)) return false;
      delete budgets[category];
      return true;
    },
    async reset() {
      transactions = [];
      nextId = 1;
      budgets = {};
    },
    async close() {}
  };
}

function createPgStore(pool) {
  return {
    kind: 'postgres',
    async init() {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS transactions (
          id SERIAL PRIMARY KEY,
          description TEXT NOT NULL,
          amount NUMERIC(12, 2) NOT NULL,
          type TEXT NOT NULL,
          category TEXT NOT NULL,
          date DATE NOT NULL
        )`);
      await pool.query(`
        CREATE TABLE IF NOT EXISTS budgets (
          category TEXT PRIMARY KEY,
          monthly_limit NUMERIC(12, 2) NOT NULL
        )`);
    },
    async list() {
      const { rows } = await pool.query('SELECT * FROM transactions ORDER BY id');
      return rows.map(toTransaction);
    },
    async create(t) {
      const { rows } = await pool.query(
        'INSERT INTO transactions (description, amount, type, category, date) VALUES ($1, $2, $3, $4, $5) RETURNING *',
        [t.description, t.amount, t.type, t.category, t.date]
      );
      return toTransaction(rows[0]);
    },
    async update(id, t) {
      const { rows } = await pool.query(
        'UPDATE transactions SET description = $1, amount = $2, type = $3, category = $4, date = $5 WHERE id = $6 RETURNING *',
        [t.description, t.amount, t.type, t.category, t.date, id]
      );
      return rows[0] ? toTransaction(rows[0]) : null;
    },
    async remove(id) {
      const { rowCount } = await pool.query('DELETE FROM transactions WHERE id = $1', [id]);
      return rowCount > 0;
    },
    async listBudgets() {
      const { rows } = await pool.query('SELECT * FROM budgets ORDER BY category');
      return rows.map(r => ({ category: r.category, limit: round(r.monthly_limit) }));
    },
    async setBudget(category, limit) {
      await pool.query(
        'INSERT INTO budgets (category, monthly_limit) VALUES ($1, $2) ON CONFLICT (category) DO UPDATE SET monthly_limit = EXCLUDED.monthly_limit',
        [category, limit]
      );
      return { category, limit };
    },
    async removeBudget(category) {
      const { rowCount } = await pool.query('DELETE FROM budgets WHERE category = $1', [category]);
      return rowCount > 0;
    },
    async reset() {
      await pool.query('DELETE FROM transactions');
      await pool.query('DELETE FROM budgets');
    },
    async close() {
      if (pool.end) await pool.end();
    }
  };
}

function createStore(options = {}) {
  if (options.pool) return createPgStore(options.pool);
  const url = options.databaseUrl !== undefined ? options.databaseUrl : process.env.DATABASE_URL;
  if (url) {
    const { Pool, types } = require('pg');
    // Return DATE columns as 'YYYY-MM-DD' text so time zones never shift the day
    types.setTypeParser(1082, v => v);
    const ssl = /sslmode=disable|localhost|127\.0\.0\.1|@db:/.test(url) ? false : { rejectUnauthorized: false };
    return createPgStore(new Pool({ connectionString: url, ssl }));
  }
  return createMemoryStore();
}

module.exports = { createStore, round };
