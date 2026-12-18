const test = require('node:test');
const assert = require('node:assert/strict');
const { runCase, configFor } = require('../services/Judge0Service');

test('requires a configured Judge0 host and language mapping', () => {
  const previous = process.env.JUDGE0_URL;
  delete process.env.JUDGE0_URL;
  assert.throws(() => configFor('python'), /not configured/);
  if (previous !== undefined) process.env.JUDGE0_URL = previous;
});

test('encodes input and compares output', async () => {
  const originalFetch = global.fetch;
  const requests = [];
  global.fetch = async (url, options) => {
    requests.push({ url, options });
    return { ok: true, json: async () => requests.length === 1 ? { token: 'abc' } : { status: { id: 3 }, stdout: Buffer.from('5\n').toString('base64'), time: '0.01', memory: 100 } };
  };
  try {
    const result = await runCase({ url: 'http://judge.test', id: 1 }, 'print(5)', { input: '2 3\n', expectedOutput: '6\n' });
    const body = JSON.parse(requests[0].options.body);
    assert.equal(Buffer.from(body.source_code, 'base64').toString(), 'print(5)');
    assert.equal(Buffer.from(body.stdin, 'base64').toString(), '2 3\n');
    assert.equal(body.enable_network, false);
    assert.equal(result.verdict, 'Wrong answer');
    assert.equal(result.stdout, '5\n');
    assert.equal(result.memory, 100);
  } finally { global.fetch = originalFetch; }
});

test('reports compiler errors', async () => {
  const originalFetch = global.fetch;
  let calls = 0;
  global.fetch = async () => ({ ok: true, json: async () => ++calls === 1 ? { token: 'abc' } : { status: { id: 6 }, compile_output: Buffer.from('syntax error').toString('base64') } });
  try {
    const result = await runCase({ url: 'http://judge.test', id: 1 }, 'invalid', { input: '', expectedOutput: '1' });
    assert.equal(result.verdict, 'Compilation error');
    assert.equal(result.compileOutput, 'syntax error');
  } finally { global.fetch = originalFetch; }
});

test('sends configured RapidAPI authentication headers', async () => {
  const originalFetch = global.fetch;
  const previous = { key: process.env.JUDGE0_API_KEY, header: process.env.JUDGE0_AUTH_HEADER, host: process.env.JUDGE0_RAPIDAPI_HOST };
  process.env.JUDGE0_API_KEY = 'test-key';
  process.env.JUDGE0_AUTH_HEADER = 'X-RapidAPI-Key';
  process.env.JUDGE0_RAPIDAPI_HOST = 'judge0-ce.p.rapidapi.com';
  let calls = 0;
  global.fetch = async (url, options) => {
    assert.equal(options.headers['X-RapidAPI-Key'], 'test-key');
    assert.equal(options.headers['X-RapidAPI-Host'], 'judge0-ce.p.rapidapi.com');
    return { ok: true, json: async () => ++calls === 1 ? { token: 'abc' } : { status: { id: 3 } } };
  };
  try { await runCase({ url: 'http://judge.test', id: 1 }, 'test', { input: '' }); }
  finally {
    global.fetch = originalFetch;
    for (const [key, value] of Object.entries({ JUDGE0_API_KEY: previous.key, JUDGE0_AUTH_HEADER: previous.header, JUDGE0_RAPIDAPI_HOST: previous.host })) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
  }
});
