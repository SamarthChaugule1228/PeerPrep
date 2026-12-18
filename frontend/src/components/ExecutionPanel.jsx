import React, { useEffect, useRef, useState } from 'react';
import api from '../services/api';

const inputClass = 'w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100';

export default function ExecutionPanel({ sessionId, code, language, disabled, onLoadCode, fixedQuestion = null, lockQuestionSelection = false, onPassed }) {
  const [questions, setQuestions] = useState([]);
  const [questionId, setQuestionId] = useState(fixedQuestion?._id || '');
  const [mode, setMode] = useState('custom');
  const [customInput, setCustomInput] = useState('');
  const [job, setJob] = useState(null);
  const [snapshot, setSnapshot] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const timer = useRef(null);
  const active = useRef(true);
  const question = fixedQuestion || questions.find(q => q._id === questionId);

  useEffect(() => {
    if (fixedQuestion?._id) setQuestionId(fixedQuestion._id);
    else if (lockQuestionSelection) setQuestionId('');
  }, [fixedQuestion?._id, lockQuestionSelection]);

  useEffect(() => {
    active.current = true;
    if (!fixedQuestion && !lockQuestionSelection) api.get('/executions/questions').then(res => { if (active.current) setQuestions(res.data); }).catch(() => { if (active.current) setError('Could not load practice questions.'); });
    return () => { active.current = false; clearTimeout(timer.current); };
  }, []);

  const poll = async (id, deadline) => {
    if (!active.current) return;
    if (Date.now() > deadline) { setBusy(false); setError('The run is taking longer than expected. Please try again later.'); return; }
    try {
      const response = await api.get(`/executions/${id}`);
      if (!active.current) return;
      const { mode, status, result } = response.data;
      if (onPassed && mode === 'submit' && status === 'completed' &&
          result?.cases?.length && result.cases.every(c => ['Accepted', 'Output matched'].includes(c.verdict)) &&
          result.hidden && result.hidden.passed === result.hidden.total) {
        onPassed(response.data._id);
        return;
      }
      setJob(response.data);
      if (['completed', 'failed'].includes(response.data.status)) { setBusy(false); return; }
      timer.current = setTimeout(() => poll(id, deadline), 2000);
    } catch (err) { if (active.current) { setBusy(false); setError(err.response?.data?.msg || 'Could not retrieve execution results.'); } }
  };

  const run = async (runMode) => {
    if (!code?.trim()) { setError('Enter code before running.'); return; }
    if (runMode !== 'custom' && !questionId) { setError('Choose a practice question first.'); return; }
    setBusy(true); setError(''); setJob(null); setSnapshot({ code, language });
    try {
      const response = await api.post('/executions', { sessionId, sourceCode: code, language, mode: runMode, questionId: questionId || undefined, customInput });
      if (active.current) { setJob(response.data); poll(response.data.id, Date.now() + 13 * 60 * 1000); }
    } catch (err) { if (active.current) { setBusy(false); setError(err.response?.data?.msg || 'Could not start execution.'); } }
  };

  return (
    <section className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm dark:border-slate-700 dark:bg-slate-800/70">
      <h2 className="font-semibold text-slate-900 dark:text-white">Code execution</h2>
      {!fixedQuestion && !lockQuestionSelection && <label className="block text-slate-600 dark:text-slate-300">Practice question
        <select className={`${inputClass} mt-1`} value={questionId} onChange={e => setQuestionId(e.target.value)}>
          <option value="">No question selected</option>
          {questions.map(q => <option key={q._id} value={q._id}>{q.title} · {q.difficulty}</option>)}
        </select>
      </label>}
      {question && <div className="space-y-2 text-slate-700 dark:text-slate-200"><p className="whitespace-pre-wrap">{question.statement}</p>{question.sampleCases.map((test, index) => <pre key={index} className="overflow-auto rounded-lg bg-white p-2 text-xs dark:bg-slate-900">{`Sample ${index + 1}\nInput: ${test.input}\nOutput: ${test.expectedOutput}`}</pre>)}<button type="button" disabled={disabled || !question.starterCode?.[language]} onClick={() => { if (!code?.trim() || window.confirm('Replace the editor contents with starter code?')) onLoadCode(question.starterCode[language]); }} className="text-indigo-600 underline disabled:opacity-50 dark:text-indigo-300">Load starter code</button></div>}
      <label className="block text-slate-600 dark:text-slate-300">Run with
        <select className={`${inputClass} mt-1`} value={mode} onChange={e => setMode(e.target.value)}><option value="custom">Custom input</option><option value="sample">Sample tests</option></select>
      </label>
      {mode === 'custom' && <label className="block text-slate-600 dark:text-slate-300">Standard input<textarea className={`${inputClass} mt-1 font-mono`} rows={3} maxLength={10000} value={customInput} onChange={e => setCustomInput(e.target.value)} /></label>}
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={busy || disabled} onClick={() => run(mode)} className="rounded-xl bg-indigo-600 px-4 py-2 font-semibold text-white disabled:opacity-50">{busy ? 'Running…' : 'Run Code'}</button>
        <button type="button" disabled={busy || disabled || !questionId} onClick={() => run('submit')} className="rounded-xl bg-emerald-600 px-4 py-2 font-semibold text-white disabled:opacity-50">Submit</button>
      </div>
      {error && <p role="alert" className="text-rose-700 dark:text-rose-300">{error}</p>}
      {job && <div aria-live="polite" className="space-y-2 text-slate-700 dark:text-slate-200">
        <p>Status: {job.status}{snapshot && (snapshot.code !== code || snapshot.language !== language) ? ' · Results are for an earlier editor snapshot' : ''}</p>
        {job.result?.message && <p>{job.result.message}</p>}
        {job.result?.cases?.map((result, index) => <div key={index} className="rounded-xl bg-white p-3 dark:bg-slate-900"><p className="font-semibold">Case {index + 1}: {result.verdict}</p><p>Time: {result.time != null ? `${result.time} s` : '—'} · Memory: {result.memory != null ? `${result.memory} KB` : '—'}</p>{['stdout', 'stderr', 'compileOutput', 'expectedOutput'].map(key => result[key] ? <div key={key}><span>{key}:</span><pre className="max-h-48 overflow-auto whitespace-pre-wrap font-mono text-xs">{result[key]}</pre></div> : null)}</div>)}
        {job.result?.hidden?.total > 0 && <p>Hidden tests: {job.result.hidden.passed} / {job.result.hidden.total} {job.result.provider === 'jdoodle' ? 'outputs matched' : 'passed'}</p>}
        {job.result?.provider === 'jdoodle' && <p className="text-xs text-slate-500 dark:text-slate-400">JDoodle combines output and error messages; matching output does not confirm a successful exit.</p>}
      </div>}
    </section>
  );
}
