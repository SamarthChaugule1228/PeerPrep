// Manual integration test: requires the dedicated local test database and a running API on port 5015.
require('dotenv').config();
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Session = require('../models/Session');
const Question = require('../models/Question');

async function main() {
  const uri = 'mongodb://127.0.0.1:27017/peerprep_execution_test';
  await mongoose.connect(uri);
  const user = await User.create({ name: 'Execution Test', email: `execution-test-${Date.now()}@example.invalid`, password: 'not-a-login-password' });
  const session = await Session.create({ participants: [{ user: user._id, role: 'candidate' }] });
  const question = await Question.findOne({ published: true }).lean();
  assert.ok(question, 'Seed the test database first');
  const token = jwt.sign({ user: { id: String(user._id) } }, process.env.JWT_SECRET, { expiresIn: '10m' });
  const base = 'http://127.0.0.1:5015/api/executions';
  const sources = {
    python: 'a,b=map(int,input().split());print(a+b)',
    javascript: "const fs=require('fs');const [a,b]=fs.readFileSync(0,'utf8').trim().split(/\\s+/).map(Number);console.log(a+b)",
    cpp: '#include <iostream>\nint main(){int a,b;std::cin>>a>>b;std::cout<<a+b;}',
    java: 'import java.util.*; public class Main { public static void main(String[] args){ Scanner s=new Scanner(System.in); System.out.print(s.nextInt()+s.nextInt()); } }'
  };
  async function execute(language, mode) {
    const res = await fetch(base, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-auth-token': token }, body: JSON.stringify({ sessionId: session._id, sourceCode: sources[language], language, mode, questionId: question._id, customInput: '2 3' }) });
    const created = await res.json();
    assert.equal(res.status, 202, JSON.stringify(created));
    for (let i = 0; i < 90; i++) {
      await new Promise(resolve => setTimeout(resolve, 1500));
      const poll = await fetch(`${base}/${created.id}`, { headers: { 'x-auth-token': token } });
      const job = await poll.json();
      if (job.status === 'failed') throw new Error('Execution failed: ' + JSON.stringify(job.result));
      if (job.status === 'completed') return job.result;
    }
    throw new Error('Execution timed out');
  }
  for (const language of Object.keys(sources)) {
    const result = await execute(language, 'custom');
    assert.equal(result.cases[0].stdout.trim(), '5', `${language}: ${JSON.stringify(result)}`);
    console.log(`${language}: custom execution passed`);
  }
  const submitted = await execute('python', 'submit');
  assert.equal(submitted.hidden.passed, submitted.hidden.total);
  assert.equal(submitted.hidden.total, 3);
  assert.equal(submitted.cases.length, 2);
  assert.ok(!JSON.stringify(submitted).includes('1000000'));
  console.log('Python submission: samples and 3 hidden tests passed; hidden input was not returned');
}
main().catch(err => { console.error(err.message); process.exitCode = 1; }).finally(() => mongoose.disconnect());
