// Uses the dedicated local execution test database and API on port 5015.
require('dotenv').config();
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Execution = require('../models/Execution');
const { execFileSync } = require('node:child_process');

async function main() {
  await mongoose.connect('mongodb://127.0.0.1:27017/peerprep_execution_test');
  const user = await User.create({ name: 'AI Test', email: `ai-test-${Date.now()}@example.invalid`, password: 'not-a-login-password' });
  const token = jwt.sign({ user: { id: String(user._id) } }, process.env.JWT_SECRET, { expiresIn: '10m' });
  const stranger = jwt.sign({ user: { id: String(new mongoose.Types.ObjectId()) } }, process.env.JWT_SECRET, { expiresIn: '10m' });
  const base = 'http://127.0.0.1:5015/api/ai-interviews';
  async function request(path, method = 'GET', body, authToken = token) {
    const r = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', 'x-auth-token': authToken }, ...(body ? { body: JSON.stringify(body) } : {}) });
    return { status: r.status, data: await r.json() };
  }
  assert.equal((await request('', 'POST', { topic: 'DSA', difficulty: 'Beginner', language: 'python', duration: 15 })).status, 400);
  const pdf = execFileSync('../ai-service/.venv/Scripts/python.exe', ['-c', 'import sys; sys.path.insert(0, "../ai-service"); from test_main import make_resume_pdf; sys.stdout.buffer.write(make_resume_pdf())']);
  const uploadResponse = await fetch(`${base}/resume`, { method: 'POST', headers: { 'Content-Type': 'application/pdf', 'x-auth-token': token }, body: pdf });
  const upload = await uploadResponse.json();
  assert.equal(uploadResponse.status, 201, JSON.stringify(upload));
  assert.equal(upload.text, undefined);
  assert.equal((await request('', 'POST', { topic: 'DSA', difficulty: 'Beginner', language: 'python', duration: 15, resumeId: upload.resumeId }, stranger)).status, 400);
  let r = await request('', 'POST', { topic: 'DSA', difficulty: 'Beginner', language: 'python', duration: 15, resumeId: upload.resumeId });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  assert.equal(r.data.interview.resumeText, undefined);
  const { interview, question } = r.data;
  assert.equal((await request(`/${interview._id}`, 'GET', undefined, stranger)).status, 404);
  r = await request(`/${interview._id}/start`, 'POST', { code: interview.code });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.interview.resumeText, undefined);
  assert.equal(r.data.interview.messages.length, 1);
  r = await request(`/${interview._id}/message`, 'POST', { message: 'I will read two numbers, add them, and print the sum. The time and space complexity are constant.', code: interview.code });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.interview.messages.length, 3);
  r = await request(`/${interview._id}/hint`, 'POST', { code: interview.code });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.interview.hintCount, 1);
  // The execution record is synthetic to avoid spending the user's JDoodle allowance.
  await Execution.create({ owner: user._id, session: interview.session, question: question._id, questionVersion: question.version, mode: 'submit', language: 'python', sourceCode: interview.code || 'print(5)', cases: [], status: 'completed', result: { provider: 'jdoodle', cases: [{ verdict: 'Output matched' }], hidden: { passed: 3, total: 3 } } });
  r = await request(`/${interview._id}/finish`, 'POST', { code: interview.code });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.interview.status, 'finished');
  assert.equal(r.data.interview.report.criteria.length, 5);
  r = await request(`/${interview._id}`);
  assert.equal(r.data.interview.status, 'finished');
  console.log('AI interview: ownership, start, response, hint, execution evidence, report and resume passed');
}
main().catch(err => { console.error(err.message); process.exitCode = 1; }).finally(() => mongoose.disconnect());
