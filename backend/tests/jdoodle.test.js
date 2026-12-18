const test = require('node:test');
const assert = require('node:assert/strict');
const { configFor, runCase } = require('../services/JDoodleService');

test('JDoodle sends credentials to the provider and labels matches conservatively', async () => {
  const oldFetch = global.fetch;
  const oldId = process.env.JDOODLE_CLIENT_ID;
  const oldSecret = process.env.JDOODLE_CLIENT_SECRET;
  process.env.JDOODLE_CLIENT_ID = 'test-id';
  process.env.JDOODLE_CLIENT_SECRET = 'test-secret';
  global.fetch = async (url, options) => {
    const body = JSON.parse(options.body);
    assert.equal(url, 'https://api.jdoodle.com/v1/execute');
    assert.equal(body.clientId, 'test-id');
    assert.equal(body.language, 'python3');
    return { ok: true, json: async () => ({ statusCode: 200, output: '5\n', cpuTime: '0.02', memory: '5120' }) };
  };
  try {
    const result = await runCase(configFor('python'), 'print(5)', { input: '', expectedOutput: '5' });
    assert.equal(result.verdict, 'Output matched');
    assert.equal(result.time, '0.02');
  } finally {
    global.fetch = oldFetch;
    if (oldId === undefined) delete process.env.JDOODLE_CLIENT_ID; else process.env.JDOODLE_CLIENT_ID = oldId;
    if (oldSecret === undefined) delete process.env.JDOODLE_CLIENT_SECRET; else process.env.JDOODLE_CLIENT_SECRET = oldSecret;
  }
});

test('JDoodle displays provider-reported execution errors', async () => {
  const oldFetch = global.fetch;
  global.fetch = async () => ({ ok: true, json: async () => ({ statusCode: 417, output: 'No public class found' }) });
  try { assert.equal((await runCase({ language: 'java', versionIndex: '0' }, 'class A {}', { input: '' })).verdict, 'Execution error'); }
  finally { global.fetch = oldFetch; }
});
