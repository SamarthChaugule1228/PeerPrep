import React, { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import Editor from '@monaco-editor/react';
import { io } from 'socket.io-client';
import { ArrowLeft, BookOpen, Camera, CameraOff, Clock3, Code2, Mic, MicOff, MonitorUp, Moon, Send, Sun, Video } from 'lucide-react';
import { useWebRTC } from '../hooks/useWebRTC';
import { useTheme } from '../context/ThemeContext';
import FeedbackModal from '../components/FeedbackModal';
import ExecutionPanel from '../components/ExecutionPanel';
import api from '../services/api';
import BACKEND_URL from '../config';

export default function MatchRoom() {
  const { sessionId } = useParams();
  const socketRef = useRef(null);
  const roleRef = useRef(null);
  const localVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);
  const { darkMode, toggleTheme } = useTheme();
  const [role, setRole] = useState(null);
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [code, setCode] = useState('');
  const [language, setLanguage] = useState('python');
  const [notes, setNotes] = useState('');
  const [question, setQuestion] = useState('');
  const [questionId, setQuestionId] = useState('');
  const [questionBank, setQuestionBank] = useState([]);
  const [bankSelection, setBankSelection] = useState('');
  const [customQuestion, setCustomQuestion] = useState('');
  const [timerEnd, setTimerEnd] = useState(null);
  const [clock, setClock] = useState(Date.now());
  const [feedbackSubmitted, setFeedbackSubmitted] = useState(false);
  const [showFeedback, setShowFeedback] = useState(false);

  useEffect(() => {
    let active = true;
    api.get('/executions/questions').then(({ data }) => { if (active) setQuestionBank(data); }).catch(() => { if (active) setNotice('Question bank is unavailable. The interviewer can still send a custom question.'); });
    const socket = io(BACKEND_URL, { auth: { token: localStorage.getItem('token') } });
    socketRef.current = socket;
    socket.on('connect', () => socket.emit('join-room', sessionId));
    socket.on('connect_error', () => setError('Unable to connect to the interview room.'));
    socket.on('room-error', setError);
    socket.on('session-data', data => {
      roleRef.current = data.role; setRole(data.role); setStatus(data.status);
      setQuestion(data.question || ''); setQuestionId(data.questionId || '');
      setLanguage(({ 'c++': 'cpp' })[String(data.language || '').toLowerCase()] || String(data.language || 'python').toLowerCase());
      if (data.role === 'candidate') { setCode(data.code || ''); setNotes(data.notes || ''); }
      setTimerEnd(data.timerEnd ? new Date(data.timerEnd) : null);
      setFeedbackSubmitted(Boolean(data.feedbackSubmitted));
      if (data.role === 'interviewer' && data.status === 'ended' && !data.feedbackSubmitted) setShowFeedback(true);
    });
    socket.on('question-update', data => { setQuestion(data.question || ''); setQuestionId(data.questionId || ''); setNotice('A new question was shared.'); });
    socket.on('timer-update', ({ timerEnd: end }) => setTimerEnd(end ? new Date(end) : null));
    socket.on('interview-ended', () => { setStatus('ended'); setTimerEnd(null); });
    socket.on('show-feedback', data => { if (data?.sessionId === sessionId && roleRef.current === 'interviewer') setShowFeedback(true); });
    socket.on('partner-disconnected', () => setNotice('Your partner disconnected. They can reconnect to this room.'));
    return () => { active = false; roleRef.current = null; socket.disconnect(); socketRef.current = null; };
  }, [sessionId]);

  useEffect(() => { const timer = setInterval(() => setClock(Date.now()), 1000); return () => clearInterval(timer); }, []);
  const media = useWebRTC(socketRef, sessionId, status === 'active' && role ? role === 'interviewer' : null);
  useEffect(() => { if (localVideoRef.current) localVideoRef.current.srcObject = media.localStream; }, [media.localStream]);
  useEffect(() => { if (remoteVideoRef.current) remoteVideoRef.current.srcObject = media.remoteStream; }, [media.remoteStream]);
  const emit = (event, payload = {}) => socketRef.current?.emit(event, { sessionId, ...payload });
  const selectedQuestion = questionBank.find(item => item._id === questionId);
  const seconds = timerEnd ? Math.max(0, Math.ceil((timerEnd.getTime() - clock) / 1000)) : null;
  const timerText = seconds === null ? 'Timer not started' : `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
  const endInterview = () => { if (window.confirm('End this interview for both participants?')) emit('end-interview'); };
  const sendCustom = () => { if (customQuestion.trim()) { emit('question-change', { question: customQuestion.trim() }); setCustomQuestion(''); } };
  const panel = 'rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-900';
  const control = 'inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100';

  return <div className="room-shell min-h-screen bg-[#f6f5f1] text-slate-900 dark:bg-slate-950 dark:text-slate-100">
    <header className="border-b border-slate-200 bg-white/90 px-4 py-4 dark:border-slate-800 dark:bg-slate-900"><div className="mx-auto flex max-w-[1500px] flex-wrap items-center justify-between gap-4"><div className="flex items-center gap-4"><Link to="/my-interviews" className={control}><ArrowLeft size={16} /> Interviews</Link><div><p className="page-kicker">{role === 'interviewer' ? 'INTERVIEWER WORKSPACE' : role === 'candidate' ? 'CANDIDATE WORKSPACE' : 'INTERVIEW ROOM'}</p><h1 className="mt-1 text-xl font-bold">{role === 'interviewer' ? 'Lead the conversation.' : 'Your practice space.'}</h1></div></div><div className="flex flex-wrap items-center gap-2"><span className="inline-flex items-center gap-2 rounded-xl bg-violet-50 px-3 py-2 font-mono text-sm text-violet-700 dark:bg-violet-950 dark:text-violet-200"><Clock3 size={16} /> {timerText}</span><button type="button" className={control} onClick={toggleTheme} aria-label="Toggle theme">{darkMode ? <Sun size={16} /> : <Moon size={16} />}</button>{status === 'active' && <button type="button" onClick={endInterview} className="rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700">End interview</button>}</div></div></header>
    <main className="mx-auto max-w-[1500px] space-y-4 p-4 sm:p-6">
      {error && <p role="alert" className="rounded-xl bg-rose-100 p-3 text-sm text-rose-800">{error}</p>}{notice && <p role="status" className="rounded-xl bg-indigo-50 p-3 text-sm text-indigo-700 dark:bg-indigo-950 dark:text-indigo-200">{notice}</p>}
      {status === 'loading' && <p className={panel}>Joining your interview…</p>}
      {status === 'ended' && <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-violet-50 p-4 text-sm text-violet-900 dark:bg-violet-950 dark:text-violet-100"><span>Interview ended. {role === 'candidate' ? 'Feedback will appear in your interview history when submitted.' : 'Your feedback helps the candidate improve.'}</span>{role === 'interviewer' && !feedbackSubmitted && <button onClick={() => setShowFeedback(true)} className="font-semibold underline">Give feedback</button>}<Link className="font-semibold underline" to="/my-interviews">View interview history</Link></div>}
      {role && <div className={`grid items-start gap-4 ${role === 'candidate' ? 'xl:grid-cols-[minmax(220px,0.8fr)_minmax(0,1.65fr)_minmax(250px,0.8fr)]' : 'lg:grid-cols-[minmax(0,1.2fr)_minmax(300px,1fr)]'}`}>
        <div className="space-y-4"><section className={panel}><div className="flex items-center gap-2 text-violet-600"><BookOpen size={18} /><h2 className="font-semibold">{role === 'interviewer' ? 'Question bank' : 'Interview question'}</h2></div>
          {role === 'interviewer' ? <div className="mt-4 space-y-4"><label className="block text-sm font-medium">Choose a question<select value={bankSelection} onChange={e => setBankSelection(e.target.value)} className="mt-2 w-full rounded-xl border border-slate-300 bg-white p-3 dark:border-slate-700 dark:bg-slate-800"><option value="">Select from the question bank</option>{questionBank.map(item => <option key={item._id} value={item._id}>{item.title} · {item.difficulty}</option>)}</select></label><button type="button" disabled={!bankSelection || status !== 'active'} onClick={() => emit('question-select', { questionId: bankSelection })} className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"><Send size={15} /> Send selected question</button><div className="border-t border-slate-100 pt-4 dark:border-slate-700"><label className="block text-sm font-medium">Or write a question<textarea value={customQuestion} onChange={e => setCustomQuestion(e.target.value)} maxLength={20000} rows={4} placeholder="Write a question for your candidate…" className="mt-2 w-full rounded-xl border border-slate-300 bg-white p-3 text-sm dark:border-slate-700 dark:bg-slate-800" /></label><button type="button" disabled={!customQuestion.trim() || status !== 'active'} onClick={sendCustom} className={`${control} mt-3`}><Send size={15} /> Send question</button></div><div className="rounded-xl bg-slate-50 p-3 text-sm dark:bg-slate-800"><p className="text-xs font-semibold uppercase text-slate-500">Currently shared</p><p className="mt-2 whitespace-pre-wrap">{question || 'No question shared yet.'}</p></div></div> : <p className="mt-4 whitespace-pre-wrap text-sm leading-6 text-slate-600 dark:text-slate-300">{question || 'Your interviewer will share a question here.'}</p>}
        </section>{role === 'candidate' && <section className={panel}><h2 className="font-semibold">Private notes</h2><p className="mt-1 text-xs text-slate-500">Only visible to you.</p><textarea value={notes} disabled={status !== 'active'} onChange={e => { setNotes(e.target.value); emit('notes-change', { notes: e.target.value }); }} rows={4} className="mt-3 w-full rounded-xl border border-slate-300 bg-white p-3 text-sm dark:border-slate-700 dark:bg-slate-800" placeholder="Keep track of your thinking…" /></section>}</div>
        {role === 'candidate' && <div className="space-y-4"><section className={panel}><div className="mb-4 flex flex-wrap items-center justify-between gap-3"><h2 className="inline-flex items-center gap-2 font-semibold"><Code2 size={18} className="text-violet-600" /> Coding workspace</h2><label className="text-sm">Language <select value={language} disabled={status !== 'active'} onChange={e => { setLanguage(e.target.value); emit('language-change', { language: e.target.value }); }} className="ml-2 rounded-xl border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-800"><option value="python">Python</option><option value="java">Java</option><option value="cpp">C++</option><option value="javascript">JavaScript</option></select></label></div><div className="h-[420px] overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700"><Editor height="100%" language={language} value={code} onChange={value => { setCode(value || ''); emit('code-change', { code: value || '' }); }} theme={darkMode ? 'vs-dark' : 'light'} options={{ readOnly: status !== 'active', minimap: { enabled: false }, automaticLayout: true, fontSize: 14 }} /></div></section><ExecutionPanel key={questionId || 'custom'} sessionId={sessionId} code={code} language={language} disabled={status !== 'active'} fixedQuestion={selectedQuestion || null} lockQuestionSelection onLoadCode={value => { setCode(value); emit('code-change', { code: value }); }} /></div>}
        <div className="space-y-4"><section className={panel}><div className="flex items-center justify-between"><h2 className="inline-flex items-center gap-2 font-semibold"><Video size={18} className="text-violet-600" /> Live conversation</h2><span className="text-xs text-slate-500">{media.connectionStatus}</span></div><div className="mt-4 grid gap-3"><div className="relative aspect-video overflow-hidden rounded-xl bg-slate-900"><video ref={remoteVideoRef} autoPlay playsInline className="h-full w-full object-contain" /><span className="absolute bottom-2 left-2 rounded-full bg-black/60 px-2 py-1 text-xs text-white">Partner · camera or shared screen</span>
          <button type="button" disabled={!media.remoteStream} className="absolute right-2 top-2 rounded-lg bg-black/70 px-3 py-2 text-xs text-white disabled:hidden" onClick={() => {
            const video = remoteVideoRef.current;
            if (video?.requestFullscreen) video.requestFullscreen().catch(() => setNotice('Full screen is unavailable in this browser.'));
            else if (video?.webkitEnterFullscreen) video.webkitEnterFullscreen();
            else setNotice('Full screen is unavailable in this browser.');
          }}>Full screen</button></div><div className="relative aspect-video overflow-hidden rounded-xl bg-slate-900"><video ref={localVideoRef} autoPlay muted playsInline className="h-full w-full object-cover" /><span className="absolute bottom-2 left-2 rounded-full bg-black/60 px-2 py-1 text-xs text-white">You</span></div></div><div className="mt-4 flex flex-wrap gap-2"><button type="button" disabled={status !== 'active'} className={control} onClick={media.toggleMic}>{media.micOn ? <Mic size={16} /> : <MicOff size={16} />}{media.micOn ? 'Mute' : 'Unmute'}</button><button type="button" disabled={status !== 'active'} className={control} onClick={media.toggleCam}>{media.camOn ? <Camera size={16} /> : <CameraOff size={16} />}{media.camOn ? 'Camera off' : 'Camera on'}</button><button type="button" disabled={status !== 'active' || (media.connectionStatus !== 'connected' && !media.screenSharing)} className={control} onClick={media.screenSharing ? media.stopScreenShare : media.startScreenShare}><MonitorUp size={16} />{media.screenSharing ? 'Stop sharing' : 'Share screen'}</button></div>{media.mediaError && <p className="mt-3 text-xs text-amber-700 dark:text-amber-300">{media.mediaError}</p>}</section>
        {role === 'interviewer' && status === 'active' && <section className={panel}><h2 className="font-semibold">Session timer</h2><p className="mt-1 text-xs text-slate-500">Choose a duration for both participants.</p><div className="mt-3 flex flex-wrap gap-2">{[15, 30, 45, 60].map(minutes => <button key={minutes} className={control} onClick={() => emit('timer-start', { duration: minutes * 60 })}>{minutes} min</button>)}<button className={control} onClick={() => emit('timer-stop')}>Stop</button></div></section>}
        {role === 'interviewer' && <p className="px-1 text-xs leading-5 text-slate-500">The candidate can share their screen when they want you to see their workspace.</p>}</div>
      </div>}
    </main>
    {showFeedback && role === 'interviewer' && <FeedbackModal sessionId={sessionId} onClose={() => { setShowFeedback(false); setFeedbackSubmitted(true); }} />}
  </div>;
}
