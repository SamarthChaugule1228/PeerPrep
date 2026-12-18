const Execution = require('../models/Execution');
const mongoose = require('mongoose');

const languageConfig = { python: 'JUDGE0_LANGUAGE_PYTHON', java: 'JUDGE0_LANGUAGE_JAVA', cpp: 'JUDGE0_LANGUAGE_CPP', javascript: 'JUDGE0_LANGUAGE_JAVASCRIPT' };
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const encode = value => Buffer.from(value, 'utf8').toString('base64');
const decode = value => value ? Buffer.from(value, 'base64').toString('utf8').slice(0, 16000) : '';

function configFor(language) {
  const url = process.env.JUDGE0_URL;
  const id = Number(process.env[languageConfig[language]]);
  if (!url || !Number.isInteger(id) || id <= 0) throw new Error('Code execution is not configured for this language');
  const parsed = new URL(url);
  if (!['http:', 'https:'].includes(parsed.protocol) || parsed.username || parsed.password) throw new Error('Invalid Judge0 URL');
  return { url: url.replace(/\/$/, ''), id };
}

async function request(url, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...options.headers };
  if (process.env.JUDGE0_API_KEY) headers[process.env.JUDGE0_AUTH_HEADER || 'X-Auth-Token'] = process.env.JUDGE0_API_KEY;
  if (process.env.JUDGE0_RAPIDAPI_HOST) headers['X-RapidAPI-Host'] = process.env.JUDGE0_RAPIDAPI_HOST;
  const response = await fetch(url, { ...options, headers, signal: AbortSignal.timeout(10000) });
  if (!response.ok) throw new Error(`Judge0 returned HTTP ${response.status}`);
  return response.json();
}

async function runCase(config, source, test) {
  const created = await request(`${config.url}/submissions?base64_encoded=true&wait=false`, {
    method: 'POST', body: JSON.stringify({ source_code: encode(source), language_id: config.id, stdin: encode(test.input), cpu_time_limit: 2, wall_time_limit: 5, memory_limit: 262144, max_processes_and_or_threads: 32, enable_network: false })
  });
  if (!created.token) throw new Error('Judge0 did not return a submission token');
  const deadline = Date.now() + 45000;
  while (Date.now() < deadline) {
    await sleep(1000);
    const result = await request(`${config.url}/submissions/${encodeURIComponent(created.token)}?base64_encoded=true&fields=status,stdout,stderr,compile_output,time,memory,message`);
    if ([1, 2].includes(result.status?.id)) continue;
    if (!result.status?.id) throw new Error('Invalid Judge0 response');
    if ([13, 14].includes(result.status.id)) throw new Error('Judge0 could not process the submission');
    const names = { 3: 'Accepted', 4: 'Wrong answer', 5: 'Time limit exceeded', 6: 'Compilation error', 7: 'Runtime error', 8: 'Runtime error', 9: 'Runtime error', 10: 'Runtime error', 11: 'Runtime error', 12: 'Runtime error', 13: 'Internal error', 14: 'Execution error' };
    const stdout = decode(result.stdout);
    let verdict = names[result.status.id] || 'Execution error';
    if (verdict === 'Accepted' && test.expectedOutput !== undefined && stdout.replace(/\r\n/g, '\n').trimEnd() !== test.expectedOutput.replace(/\r\n/g, '\n').trimEnd()) verdict = 'Wrong answer';
    return { verdict, stdout, stderr: decode(result.stderr), compileOutput: decode(result.compile_output), time: result.time, memory: result.memory };
  }
  throw new Error('Judge0 timed out');
}

async function processExecution(job) {
  try {
    const provider = process.env.EXECUTION_PROVIDER === 'jdoodle' ? require('./JDoodleService') : { configFor, runCase };
    const config = provider.configFor(job.language);
    const results = [];
    for (const test of job.cases) {
      const result = await provider.runCase(config, job.sourceCode, test);
      if (test.hidden) results.push({ hidden: true, passed: ['Accepted', 'Output matched'].includes(result.verdict) });
      else results.push({ ...result, input: test.input, ...(test.expectedOutput !== undefined ? { expectedOutput: test.expectedOutput } : {}) });
    }
    const hidden = results.filter(r => r.hidden);
    const visible = results.filter(r => !r.hidden);
    const result = { provider: process.env.EXECUTION_PROVIDER === 'jdoodle' ? 'jdoodle' : 'judge0', cases: visible, hidden: { passed: hidden.filter(r => r.passed).length, total: hidden.length } };
    await Execution.updateOne({ _id: job._id, status: 'running', leaseUntil: job.leaseUntil }, { $set: { status: 'completed', result }, $unset: { leaseUntil: '' } });
  } catch (error) {
    console.error('Execution failed:', error.message);
    await Execution.updateOne({ _id: job._id, status: 'running', leaseUntil: job.leaseUntil }, { $set: { status: 'failed', result: { message: 'Execution service unavailable or timed out. Please try again.' } }, $unset: { leaseUntil: '' } });
  }
}

function startWorker() {
  let busy = false;
  const tick = async () => {
    if (busy || mongoose.connection.readyState !== 1) return;
    busy = true;
    try {
      // Expired jobs fail rather than being resubmitted: provider calls may already have run.
      await Execution.updateMany({ status: 'running', leaseUntil: { $lt: new Date() } }, { $set: { status: 'failed', result: { message: 'Execution interrupted. Please try again.' } }, $unset: { leaseUntil: '' } });
      const job = await Execution.findOneAndUpdate({ status: 'queued' }, { $set: { status: 'running', leaseUntil: new Date(Date.now() + 12 * 60 * 1000) } }, { sort: { createdAt: 1 }, new: true }).select('+sourceCode +cases');
      if (job) await processExecution(job);
    } catch (error) { console.error('Execution worker:', error.message); }
    finally { busy = false; }
  };
  setInterval(tick, 2000).unref();
}
module.exports = { configFor, startWorker, runCase };
