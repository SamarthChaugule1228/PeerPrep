import PracticeBanner from '../components/PracticeBanner';
import { AudioLines } from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import Editor from '@monaco-editor/react';
import api from '../services/api';
import ExecutionPanel from '../components/ExecutionPanel';
import { useTheme } from '../context/ThemeContext';
import useInterviewVoice from '../hooks/useInterviewVoice';
import { Mic, MicOff, Volume2 } from 'lucide-react';

const input = 'w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white';
const button = 'rounded-xl bg-indigo-600 px-4 py-2 font-semibold text-white disabled:opacity-50';

export default function AIInterview() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { darkMode } = useTheme();
  const [questions, setQuestions] = useState([]);
  const [history, setHistory] = useState([]);
  const [settings, setSettings] = useState({ topic: '', difficulty: '', language: 'python', duration: 30 });
  const [resume, setResume] = useState(null);
  const [interview, setInterview] = useState(null);
  const [question, setQuestion] = useState(null);
  const [code, setCode] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(Date.now());
  const actRef = useRef(null);
  const [submission, setSubmission] = useState(null);
  const dsa = interview?.topic === 'DSA';
  const review = dsa && (submission || interview.voiceSubmission);
  const started = useRef(null);
  const autoFinished = useRef(false);
  const voice = useInterviewVoice({
    handsFree: dsa,
    onAnswer: answer => { setMessage(answer); actRef.current?.('message', answer); },
    onError: (reason, partial) => { setError(reason); if (partial) setMessage(partial); },
  });
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(timer); }, []);
  useEffect(() => {
    let live = true;
    setSubmission(null); started.current = null; autoFinished.current = false; setMessage('');
    setInterview(null); setQuestion(null); setError('');
    if (id) api.get(`/ai-interviews/${id}`).then(({ data }) => { if (live) { setInterview(data.interview); setQuestion(data.question); setCode(data.interview.code || ''); } }).catch(err => { if (live) setError(err.response?.data?.msg || 'Could not load interview.'); });
    else Promise.all([api.get('/executions/questions'), api.get('/ai-interviews')]).then(([q, h]) => { if (live) { setQuestions(q.data); setHistory(h.data); if (q.data[0]) setSettings(s => ({ ...s, topic: q.data[0].topic, difficulty: q.data[0].difficulty })); } }).catch(() => { if (live) setError('Could not load interview setup.'); });
    return () => { live = false; };
  }, [id]);
  useEffect(() => {
    if (review || !id || !interview || interview.status !== 'active' || code === interview.code || now >= new Date(interview.deadline).getTime()) return;
    const timer = setTimeout(() => api.put(`/ai-interviews/${id}/code`, { code }).catch(() => setError('Could not save code. Please try again.')), 1000);
    return () => clearTimeout(timer);
  }, [id, code, interview?.status, review]);
  const expired = interview && now >= new Date(interview.deadline).getTime();
  const remaining = interview ? Math.max(0, Math.ceil((new Date(interview.deadline).getTime() - now) / 1000)) : 0;
  useEffect(() => { if (voice.enabled && (expired || interview?.status === 'finished')) voice.disable(); }, [expired, interview?.status, voice.enabled]);
  useEffect(() => () => voice.disable(), [id]);

  const create = async e => {
    e.preventDefault(); setBusy(true); setError('');
    try {
      if (!resume || !resume.name.toLowerCase().endsWith('.pdf') || resume.size > 2 * 1024 * 1024) throw new Error('Choose a PDF resume no larger than 2 MB.');
      const upload = await api.post('/ai-interviews/resume', resume, { headers: { 'Content-Type': 'application/pdf' } });
      const res = await api.post('/ai-interviews', { ...settings, resumeId: upload.data.resumeId });
      navigate(`/ai-interview/${res.data.interview._id}`);
    }
    catch (err) { setError(err.response?.data?.msg || err.message || 'Could not start interview.'); }
    finally { setBusy(false); }
  };
  const act = async (action, spokenAnswer) => {
    if (action === 'finish') voice.disable(); else voice.interrupt();
    setBusy(true); setError('');
    try {
      const res = await api.post(`/ai-interviews/${id}/${action}`, { ...(review ? { submissionId: review } : { code }), ...(action === 'message' ? { message: spokenAnswer ?? message } : {}) });
      setInterview(res.data.interview);
      if (action === 'message') setMessage('');
      if (res.data.interview.status === 'finished') voice.disable();
      else if (!dsa || review) {
        const latest = res.data.interview.messages?.at(-1);
        if (latest?.role === 'assistant') voice.speak(latest.content);
      }
    } catch (err) { setError(err.response?.data?.msg || 'Unable to contact interviewer.'); }
    finally { setBusy(false); }
  };
  actRef.current = act;
  const startVoice = () => {
    setError('');
    if (message.trim()) { setError('Send or clear your draft before starting voice.'); return; }
    if (!voice.enable()) return;
    const last = interview?.messages?.at(-1);
    if (!last) act('start');
    else if (last.role === 'assistant') voice.speak(last.content);
    else voice.listen();
  };
  const resumeReview = () => {
    setError('');
    if (!voice.enable()) return;
    if (message) act('message', message);
    else if (interview.voiceSubmission) voice.speak(interview.messages.at(-1)?.content);
    else act('start');
  };
  useEffect(() => {
    if (!review || interview.status !== 'active' || busy) return;
    if (expired) {
      if (!autoFinished.current) { autoFinished.current = true; act('finish'); }
    } else if (started.current !== review) {
      started.current = review;
      resumeReview();
    }
  }, [review, expired, busy, interview?.status]);

  if (review && interview.status === 'active') {
    const phase = busy || expired ? 'Thinking' : voice.phase === 'speaking' ? 'Speaking' : 'Listening';
    return <main className="grid min-h-[80vh] place-items-center bg-slate-950 px-6 text-center text-white">
      <div className="space-y-10">
        <div className="mx-auto grid h-48 w-48 place-items-center rounded-full bg-gradient-to-br from-indigo-400 via-violet-600 to-slate-950 shadow-[0_0_90px_#7c3aed66] motion-safe:animate-pulse">
          {phase === 'Listening' ? <Mic size={48}/> : phase === 'Speaking' ? <Volume2 size={48}/> : <span className="text-5xl">...</span>}
        </div>
        {error ? <div className="max-w-md space-y-4"><p role="alert">{error}</p>
          {!expired && <button className={button} disabled={busy} onClick={resumeReview}>Retry voice</button>}</div>
          : <h1 role="status" className="text-3xl font-semibold">{phase}</h1>}
        <button disabled={busy} onClick={() => act('finish')} className="rounded-full border border-slate-600 px-6 py-3 text-sm hover:bg-slate-800 disabled:opacity-50">End interview</button>
      </div>
    </main>;
  }
  return <div className="product-surface min-h-screen bg-slate-50 px-4 py-10 text-slate-900 dark:bg-slate-950 dark:text-slate-100"><div className="mx-auto max-w-6xl space-y-6">
    {!id ? <PracticeBanner icon={AudioLines}>
      <p className="page-kicker">AI PRACTICE</p>
      <h1 className="mt-3 text-3xl font-semibold sm:text-4xl">Your AI interviewer</h1>
      <p className="mt-3 max-w-lg text-slate-600 dark:text-slate-300">Bring your resume, solve a problem and explain your decisions aloud. Get a personal report when you finish.</p>
      <Link to="/dashboard" className="mt-5 inline-block text-sm font-semibold text-indigo-700 dark:text-indigo-300">Back to overview</Link>
    </PracticeBanner> : (<div className="ai-page-heading flex flex-wrap items-center justify-between gap-4"><div><Link to="/dashboard" className="text-sm text-indigo-600 dark:text-indigo-300">← Dashboard</Link><p className="page-kicker mt-5">PRACTICE, PERSONALISED</p><h1 className="mt-2 text-3xl font-bold">Your AI interviewer<span className="text-violet-500">.</span></h1><p className="mt-2 max-w-xl text-sm leading-6 text-slate-500 dark:text-slate-400">A thoughtful space to talk through your experience and sharpen your approach.</p></div>{interview && <p className="rounded-xl bg-indigo-100 px-4 py-2 font-mono dark:bg-indigo-950">{interview.status === 'finished' ? 'Finished' : `${Math.floor(remaining / 60)}:${String(remaining % 60).padStart(2, '0')}`}</p>}</div>)}
    {error && <p role="alert" className="rounded-xl bg-rose-100 p-3 text-rose-800">{error}</p>}
    {!id && <div className="ai-setup-grid grid gap-5 lg:grid-cols-2"><form onSubmit={create} className="space-y-4 rounded-2xl bg-white p-6 shadow-sm dark:bg-slate-900"><div className="ai-setup-icon">✳</div><h2 className="text-xl font-semibold">Make this session yours</h2><p className="text-sm text-slate-500">Choose from the available question bank. Passing a DSA submission starts a voice interview.</p>
      <label className="block">Topic and difficulty<select className={input} value={`${settings.topic}|${settings.difficulty}`} onChange={e => { const [topic, difficulty] = e.target.value.split('|'); setSettings(s => ({ ...s, topic, difficulty })); }}>{[...new Set(questions.map(q => `${q.topic}|${q.difficulty}`))].map(v => <option key={v} value={v}>{v.replace('|', ' · ')}</option>)}</select></label>
      <label className="block">Language<select className={input} value={settings.language} onChange={e => setSettings(s => ({ ...s, language: e.target.value }))}><option value="python">Python</option><option value="java">Java</option><option value="cpp">C++</option><option value="javascript">JavaScript</option></select></label>
      <label className="block">Duration<select className={input} value={settings.duration} onChange={e => setSettings(s => ({ ...s, duration: Number(e.target.value) }))}>{[15, 30, 45, 60].map(n => <option key={n} value={n}>{n} minutes</option>)}</select></label>
      <label className="block">Resume (required)<input className={`${input} mt-1`} type="file" accept=".pdf,application/pdf" required onChange={e => setResume(e.target.files?.[0] || null)} /></label>
      <p className="text-sm text-slate-500 dark:text-slate-400">Upload a text-based PDF (up to 2 MB and 10 pages). Its text is saved with this interview and sent to Groq to personalize questions and feedback.</p>
      <button disabled={busy || !settings.topic || !resume} className={button}>{busy ? 'Preparing interview…' : 'Start interview'}</button></form>
      <div className="ai-history rounded-2xl bg-white p-6 shadow-sm dark:bg-slate-900"><p className="page-kicker">PICK UP WHERE YOU LEFT OFF</p><h2 className="mt-3 text-xl font-semibold">Your interviews</h2>{history.length === 0 ? <div className="ai-history-empty"><span>✳</span><strong>Your practice starts here.</strong><p>After your first session, you’ll find your interviews and reports here.</p></div> : history.map(item => <Link key={item._id} to={`/ai-interview/${item._id}`} className="mt-3 block rounded-xl border border-slate-200 p-3 dark:border-slate-700">{item.topic} · {item.difficulty} · {item.status} →</Link>)}</div></div>}
    {id && interview && question && <div className="grid gap-5 lg:grid-cols-2"><div className="space-y-4"><section className="rounded-2xl bg-white p-5 dark:bg-slate-900"><h2 className="text-xl font-bold">{question.title}</h2><p className="mt-3 whitespace-pre-wrap">{question.statement}</p></section><div className="h-[400px] overflow-hidden rounded-2xl border border-slate-700"><Editor height="100%" language={interview.language} value={code} onChange={v => setCode(v || '')} theme={darkMode ? 'vs-dark' : 'light'} options={{ readOnly: interview.status === 'finished' || expired, minimap: { enabled: false }, automaticLayout: true }} /></div><ExecutionPanel onPassed={dsa ? setSubmission : undefined} sessionId={interview.session} code={code} language={interview.language} disabled={interview.status !== 'active' || expired} onLoadCode={setCode} fixedQuestion={question} /></div>
    <div className="space-y-4">{dsa ? interview.status === 'active' && <section className="space-y-5 rounded-2xl bg-white p-6 shadow-sm dark:bg-slate-900">
      <p className="page-kicker">CODE REVIEW</p><h2 className="text-xl font-semibold">Pass the tests to begin your voice interview</h2>
      <p>Submit your solution, then allow microphone access. Answer five questions aloud. A five-second pause sends your answer.</p>
      <p className="text-sm text-slate-500">Your browser may process speech online. Recognized answers are saved with the interview.</p>
      {!voice.supported && <p role="alert">Open this session in a browser with speech recognition and speech playback.</p>}
      {interview.hintCount > 0 && <p>{interview.messages.at(-1)?.content}</p>}
      <button className={button} disabled={busy || expired || interview.hintCount >= 5} onClick={() => act('hint')}>Get hint</button>
      <button className="ml-4" disabled={busy} onClick={() => act('finish')}>Finish early</button>
    </section> : <section className="rounded-2xl bg-white p-5 dark:bg-slate-900"><h2 className="text-xl font-semibold">Interview conversation</h2><div className="mt-4 max-h-[460px] space-y-3 overflow-auto">{interview.messages.map((m, index) => <div key={index} className={`rounded-xl p-3 ${m.role === 'user' ? 'bg-indigo-100 dark:bg-indigo-950' : 'bg-slate-100 dark:bg-slate-800'}`}><p className="text-xs font-semibold uppercase">{m.role === 'user' ? 'You' : 'Interviewer'}</p><p className="mt-1 whitespace-pre-wrap">{m.content}</p></div>)}{interview.messages.length === 0 && <button onClick={() => act('start')} disabled={busy || expired} className={button}>Begin conversation</button>}</div>
    {interview.status === 'active' && <div className="mt-4 space-y-3">
      <div className="rounded-xl border border-indigo-100 bg-indigo-50/70 p-4 dark:border-indigo-900 dark:bg-indigo-950/30">
        <div className="flex flex-wrap items-center justify-between gap-3"><div><p className="font-semibold text-slate-800 dark:text-slate-100">Voice interview</p><p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">The interviewer speaks, then listens. Your recognized answer is sent automatically when you pause or choose “Done speaking.” Your browser may send audio to its speech-recognition provider; recognized text is saved with the interview.</p></div>
          {!voice.enabled ? <button type="button" onClick={startVoice} disabled={busy || expired || !voice.supported} className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"><Mic size={16} /> Start voice</button> : <button type="button" onClick={voice.disable} className="inline-flex items-center gap-2 rounded-xl border border-indigo-200 px-4 py-2 text-sm font-semibold text-indigo-700 dark:border-indigo-800 dark:text-indigo-200"><MicOff size={16} /> Pause voice</button>}
        </div>
        {!voice.supported && <p className="mt-2 text-xs text-amber-700 dark:text-amber-300">Voice recognition is unavailable in this browser. Use a supported browser or type below.</p>}
        {voice.enabled && <div aria-live="polite" className="mt-3 text-sm text-indigo-700 dark:text-indigo-200">{busy ? 'Thinking…' : voice.phase === 'speaking' ? 'Interviewer is speaking…' : voice.phase === 'starting' ? 'Starting microphone…' : voice.phase === 'listening' ? 'Listening… Speak your answer.' : 'Voice is ready.'}{voice.transcript && <p className="mt-2 rounded-lg bg-white/70 p-2 text-slate-700 dark:bg-slate-900 dark:text-slate-200">{voice.transcript}</p>}</div>}
        {voice.enabled && !busy && <div className="mt-3 flex flex-wrap gap-3">{voice.phase === 'listening' && <button type="button" onClick={() => voice.stopListening()} className="text-xs font-semibold text-indigo-700 underline dark:text-indigo-300">Done speaking</button>}{voice.phase === 'idle' && <button type="button" onClick={voice.listen} className="text-xs font-semibold text-indigo-700 underline dark:text-indigo-300">Try speaking again</button>}{voice.phase === 'idle' && interview.messages.at(-1)?.role === 'assistant' && <button type="button" onClick={() => voice.speak(interview.messages.at(-1).content)} className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-700 underline dark:text-indigo-300"><Volume2 size={13} /> Replay question</button>}</div>}
      </div>
      <label className="block text-sm font-medium text-slate-600 dark:text-slate-300">Your answer<textarea className={`${input} mt-2`} rows={3} maxLength={4000} value={message} onChange={e => setMessage(e.target.value)} placeholder="Type your answer, or use voice above" disabled={expired || voice.phase === 'listening' || voice.phase === 'starting'} /></label><div className="flex flex-wrap gap-2"><button className={button} disabled={busy || expired || !message.trim() || voice.phase === 'listening' || voice.phase === 'starting'} onClick={() => act('message')}>Send</button><button className={button} disabled={busy || expired || interview.hintCount >= 5} onClick={() => act('hint')}>Get hint</button><button className="rounded-xl bg-emerald-600 px-4 py-2 font-semibold text-white disabled:opacity-50" disabled={busy} onClick={() => act('finish')}>{busy ? 'Working…' : 'Finish and get report'}</button></div>{expired && <p>Time is up. Finish to generate your report.</p>}</div>}</section>}
    {interview.report && <section className="space-y-3 rounded-2xl bg-white p-5 dark:bg-slate-900"><h2 className="text-xl font-semibold">Performance report</h2><p>{interview.report.summary}</p>{interview.report.criteria.map(c => <div key={c.name} className="rounded-xl bg-slate-100 p-3 dark:bg-slate-800"><p className="font-semibold capitalize">{c.name}: {c.score ?? 'Not enough evidence'}{c.score != null && ' / 5'}</p><p className="text-sm">{c.evidence}</p></div>)}<h3 className="font-semibold">Strengths</h3><ul className="list-inside list-disc">{interview.report.strengths.map((v, i) => <li key={i}>{v}</li>)}</ul>{interview.report.weaknesses?.length > 0 && <><h3 className="font-semibold">Weaknesses</h3><ul className="list-inside list-disc">{interview.report.weaknesses.map((v,i) => <li key={i}>{v}</li>)}</ul></>}<h3 className="font-semibold">Improvement plan</h3><ul className="list-inside list-disc">{interview.report.improvements.map((v, i) => <li key={i}>{v}</li>)}</ul><p className="text-xs text-slate-500">AI feedback is an estimate based on the available evidence.</p></section>}</div></div>}
  </div></div>;
}
