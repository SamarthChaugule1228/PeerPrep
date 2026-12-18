const languages = { python: 'python3', java: 'java', cpp: 'cpp17', javascript: 'nodejs' };

function configFor(language) {
  if (!languages[language] || !process.env.JDOODLE_CLIENT_ID || !process.env.JDOODLE_CLIENT_SECRET) throw new Error('JDoodle is not configured');
  return { language: languages[language], versionIndex: process.env[`JDOODLE_VERSION_${language.toUpperCase()}`] || '0' };
}

async function runCase(config, sourceCode, test) {
  const response = await fetch('https://api.jdoodle.com/v1/execute', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ clientId: process.env.JDOODLE_CLIENT_ID, clientSecret: process.env.JDOODLE_CLIENT_SECRET, script: sourceCode, stdin: test.input, language: config.language, versionIndex: config.versionIndex }),
    signal: AbortSignal.timeout(45000)
  });
  if (!response.ok) throw new Error(`JDoodle returned HTTP ${response.status}`);
  const data = await response.json();
  if (data.statusCode === 417 && typeof data.output === 'string') return { verdict: 'Execution error', stdout: data.output.slice(0, 16000), time: data.cpuTime || null, memory: data.memory || null };
  if (data.statusCode !== 200 || data.error || typeof data.output !== 'string') throw new Error('JDoodle rejected the execution');
  const output = data.output.slice(0, 16000);
  // JDoodle REST can combine program and error output without a reliable exit status.
  // A matching output is evidence of a pass, not proof of a successful process exit.
  const matches = test.expectedOutput !== undefined && data.output.replace(/\r\n/g, '\n').trimEnd() === test.expectedOutput.replace(/\r\n/g, '\n').trimEnd();
  return { verdict: test.expectedOutput === undefined ? 'Finished (check output)' : matches ? 'Output matched' : 'Output did not match', stdout: output, time: data.cpuTime || null, memory: data.memory || null };
}

module.exports = { configFor, runCase };
