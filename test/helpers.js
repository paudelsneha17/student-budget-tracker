const { newDb } = require('pg-mem');
const { createStore } = require('../src/store');

// A fresh in-process PostgreSQL database for each test file
function makePgStore() {
  const db = newDb({ noAstCoverageCheck: true });
  const { Pool } = db.adapters.createPg();
  return { db, Pool, store: createStore({ pool: new Pool() }) };
}

module.exports = { makePgStore };
