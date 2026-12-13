const request = require('supertest');
const { createApp } = require('../src/app');
const { createStore } = require('../src/store');
const { makePgStore } = require('./helpers');

// Run the same API tests against both storage backends
const backends = [
  ['memory', () => createStore({ databaseUrl: '' })],
  ['postgres', () => makePgStore().store]
];

describe.each(backends)('Budget Tracker API (%s)', (name, make) => {
  let store;
  let app;

  beforeAll(async () => {
    store = make();
    await store.init();
    app = createApp(store);
  });

  beforeEach(() => store.reset());

  test('health check works and reports storage', async () => {
    const res = await request(app).get('/api/health').expect(200);
    expect(res.body.status).toBe('healthy');
    expect(res.body.storage).toBe(name);
  });

  test('starts with no transactions', async () => {
    const res = await request(app).get('/api/transactions').expect(200);
    expect(res.body).toEqual([]);
  });

  test('adds an expense', async () => {
    const res = await request(app)
      .post('/api/transactions')
      .send({ description: 'Groceries', amount: 42.5, type: 'expense', category: 'Food', date: '2026-12-01' })
      .expect(201);
    expect(res.body).toMatchObject({ description: 'Groceries', amount: 42.5, category: 'Food', date: '2026-12-01' });
  });

  test('rejects a negative amount', async () => {
    await request(app).post('/api/transactions').send({ description: 'Bad', amount: -5, type: 'expense' }).expect(400);
  });

  test('rejects a missing description', async () => {
    await request(app).post('/api/transactions').send({ amount: 10, type: 'income' }).expect(400);
  });

  test('rejects a badly formatted date', async () => {
    await request(app).post('/api/transactions').send({ description: 'X', amount: 1, type: 'expense', date: '12/01/2026' }).expect(400);
  });

  test('deletes a transaction', async () => {
    const created = await request(app).post('/api/transactions').send({ description: 'Bus', amount: 2, type: 'expense', category: 'Transport' });
    await request(app).delete('/api/transactions/' + created.body.id).expect(200);
    await request(app).delete('/api/transactions/' + created.body.id).expect(404);
  });

  test('summary adds up income, expenses, and balance', async () => {
    await request(app).post('/api/transactions').send({ description: 'Campus job', amount: 300, type: 'income', category: 'Income' });
    await request(app).post('/api/transactions').send({ description: 'Textbook', amount: 80, type: 'expense', category: 'Books' });
    await request(app).post('/api/transactions').send({ description: 'Pizza', amount: 20.25, type: 'expense', category: 'Food' });
    const res = await request(app).get('/api/summary').expect(200);
    expect(res.body.income).toBe(300);
    expect(res.body.expenses).toBe(100.25);
    expect(res.body.balance).toBe(199.75);
    expect(res.body.byCategory).toEqual({ Books: 80, Food: 20.25 });
  });
});
