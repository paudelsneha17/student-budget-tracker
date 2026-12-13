const request = require('supertest');
const { createApp } = require('../src/app');
const { createStore } = require('../src/store');
const { makePgStore } = require('./helpers');

test('data survives an app restart when using PostgreSQL', async () => {
  const { Pool, store } = makePgStore();
  await store.init();
  await request(createApp(store))
    .post('/api/transactions')
    .send({ description: 'Rent', amount: 450, type: 'expense', category: 'Rent' })
    .expect(201);

  // Simulate a restart: a brand new store and app on the same database
  const restarted = createStore({ pool: new Pool() });
  await restarted.init();
  const res = await request(createApp(restarted)).get('/api/transactions').expect(200);
  expect(res.body).toHaveLength(1);
  expect(res.body[0]).toMatchObject({ description: 'Rent', amount: 450 });
});

test('falls back to in-memory storage when DATABASE_URL is not set', () => {
  expect(createStore({ databaseUrl: '' }).kind).toBe('memory');
});
