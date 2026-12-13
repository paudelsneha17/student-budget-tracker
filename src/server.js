const { createApp } = require('./app');
const { createStore } = require('./store');

const PORT = process.env.PORT || 8080;

async function start() {
  const store = createStore();
  await store.init();
  const app = createApp(store);
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Student Budget Tracker running on port ${PORT} (storage: ${store.kind})`);
  });
}

start().catch(err => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
