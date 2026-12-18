import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';

export default function InterviewerProfileForm() {
  const { user, updateInterviewerProfile } = useAuth();
  const [form, setForm] = useState({ company: user?.interviewerProfile?.company || '', designation: user?.interviewerProfile?.designation || '', yearsExperience: user?.interviewerProfile?.yearsExperience ?? '' });
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const submit = async event => {
    event.preventDefault(); setSaving(true); setError(''); setMessage('');
    try { await updateInterviewerProfile({ ...form, yearsExperience: Number(form.yearsExperience) }); setMessage('Interviewer details saved. You can choose either role when you practice.'); }
    catch (err) { setError(err.response?.data?.msg || 'Unable to save details.'); }
    finally { setSaving(false); }
  };
  const style = 'mt-2 w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm dark:border-slate-700 dark:bg-slate-800';
  return <section className="rounded-[30px] border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"><p className="page-kicker">INTERVIEWER DETAILS</p><h2 className="mt-3 text-xl font-semibold">Share your professional experience</h2><p className="mt-2 text-sm text-slate-500 dark:text-slate-400">Required to conduct interviews. You can still join as a candidate at any time. These details are self-reported.</p><form onSubmit={submit} className="mt-5 grid gap-4 md:grid-cols-3"><label className="text-sm font-medium">Company<input required maxLength={120} className={style} value={form.company} onChange={e => setForm({ ...form, company: e.target.value })} /></label><label className="text-sm font-medium">Job designation<input required maxLength={120} className={style} value={form.designation} onChange={e => setForm({ ...form, designation: e.target.value })} /></label><label className="text-sm font-medium">Years of experience<input required type="number" min="0" max="70" step="0.5" className={style} value={form.yearsExperience} onChange={e => setForm({ ...form, yearsExperience: e.target.value })} /></label><div className="md:col-span-3"><button disabled={saving} className="rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white disabled:opacity-50">{saving ? 'Saving…' : 'Save interviewer details'}</button>{error && <p role="alert" className="mt-3 text-sm text-rose-600">{error}</p>}{message && <p role="status" className="mt-3 text-sm text-emerald-600">{message}</p>}</div></form></section>;
}
