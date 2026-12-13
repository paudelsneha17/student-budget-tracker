const request = require('supertest');
const { createApp } = require('../src/app');
const { createStore } = require('../src/store');
const { makePgStore } = require('./helpers');

const backends = [
  ['memory', () => createStore({ databaseUrl: '' })],
  ['postgres', () => makePgStore().store]
];

describe.each(backends)('Budget limits (%s)', (name, make) => {
  let app;
  let store;

  beforeAll(async () => {
    store = make();
    await store.init();
    app = createApp(store);
  });

  beforeEach(() => store.reset());

  const spend = (amount, category, date) =>
    request(app).post('/api/transactions').send({ description: 'x', amount, type: 'expense', category, date });

  test('sets and lists a budget with spending for the month', async () => {
    await request(app).put('/api/budgets/Food').send({ limit: 200 }).expect(200);
    await spend(50, 'Food', '2026-12-02');
    await spend(30, 'Food', '2026-11-20'); // last month, should not count
    const res = await request(app).get('/api/budgets?month=2026-12').expect(200);
    expect(res.body.budgets).toEqual([
      { category: 'Food', limit: 200, spent: 50, remaining: 150, percent: 25, status: 'ok' }
    ]);
  });

  test('warns at 80% and flags going over', async () => {
    await request(app).put('/api/budgets/Fun').send({ limit: 100 });
    await request(app).put('/api/budgets/Books').send({ limit: 50 });
    await spend(85, 'Fun', '2026-12-05');
    await spend(60, 'Books', '2026-12-05');
    const res = await request(app).get('/api/budgets?month=2026-12');
    const byCat = Object.fromEntries(res.body.budgets.map(b => [b.category, b]));
    expect(byCat.Fun.status).toBe('warning');
    expect(byCat.Books.status).toBe('over');
    expect(byCat.Books.remaining).toBe(-10);
  });

  test('updating a budget replaces the old limit', async () => {
    await request(app).put('/api/budgets/Rent').send({ limit: 400 });
    await request(app).put('/api/budgets/Rent').send({ limit: 450 });
    const res = await request(app).get('/api/budgets');
    expect(res.body.budgets).toHaveLength(1);
    expect(res.body.budgets[0].limit).toBe(450);
  });

  test('rejects bad input', async () => {
    await request(app).put('/api/budgets/Pets').send({ limit: 10 }).expect(400);
    await request(app).put('/api/budgets/Income').send({ limit: 10 }).expect(400);
    await request(app).put('/api/budgets/Food').send({ limit: 0 }).expect(400);
    await request(app).get('/api/budgets?month=December').expect(400);
  });

  test('deletes a budget', async () => {
    await request(app).put('/api/budgets/Transport').send({ limit: 40 });
    await request(app).delete('/api/budgets/Transport').expect(200);
    await request(app).delete('/api/budgets/Transport').expect(404);
  });
});
