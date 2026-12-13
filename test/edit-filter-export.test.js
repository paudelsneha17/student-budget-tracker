const request = require('supertest');
const { createApp } = require('../src/app');
const { createStore } = require('../src/store');
const { makePgStore } = require('./helpers');

const backends = [
  ['memory', () => createStore({ databaseUrl: '' })],
  ['postgres', () => makePgStore().store]
];

describe.each(backends)('Edit, filter and export (%s)', (name, make) => {
  let app;
  let store;

  beforeAll(async () => {
    store = make();
    await store.init();
    app = createApp(store);
  });

  beforeEach(async () => {
    await store.reset();
    const add = body => request(app).post('/api/transactions').send(body);
    await add({ description: 'Groceries', amount: 40, type: 'expense', category: 'Food', date: '2026-11-03' });
    await add({ description: 'Campus job', amount: 300, type: 'income', category: 'Income', date: '2026-12-01' });
    await add({ description: 'Pizza, large', amount: 18.5, type: 'expense', category: 'Food', date: '2026-12-04' });
    await add({ description: '=SUM(A1)', amount: 5, type: 'expense', category: 'Other', date: '2026-12-05' });
  });

  test('edits a transaction', async () => {
    const [first] = (await request(app).get('/api/transactions')).body;
    const res = await request(app)
      .put('/api/transactions/' + first.id)
      .send({ description: 'Groceries (Hy-Vee)', amount: 45.25, type: 'expense', category: 'Food', date: '2026-11-03' })
      .expect(200);
    expect(res.body).toMatchObject({ id: first.id, description: 'Groceries (Hy-Vee)', amount: 45.25 });
  });

  test('editing validates input and handles missing ids', async () => {
    await request(app).put('/api/transactions/9999').send({ description: 'x', amount: 1, type: 'expense' }).expect(404);
    await request(app).put('/api/transactions/1').send({ description: 'x', amount: -1, type: 'expense' }).expect(400);
  });

  test('filters by month, category and type', async () => {
    expect((await request(app).get('/api/transactions?month=2026-12')).body).toHaveLength(3);
    expect((await request(app).get('/api/transactions?category=Food')).body).toHaveLength(2);
    expect((await request(app).get('/api/transactions?month=2026-12&type=expense&category=Food')).body).toHaveLength(1);
    await request(app).get('/api/transactions?month=dec').expect(400);
  });

  test('summary can be limited to one month', async () => {
    const res = await request(app).get('/api/summary?month=2026-12').expect(200);
    expect(res.body).toMatchObject({ income: 300, expenses: 23.5, balance: 276.5 });
  });

  test('exports CSV with escaping and the same filters', async () => {
    const res = await request(app).get('/api/transactions/export.csv?month=2026-12').expect(200);
    expect(res.headers['content-type']).toMatch(/text\/csv/);
    const lines = res.text.trim().split('\n');
    expect(lines[0]).toBe('Date,Description,Category,Type,Amount');
    expect(lines).toHaveLength(4);
    expect(res.text).toContain('"Pizza, large"');
    expect(res.text).toContain("'=SUM(A1)");
  });
});
