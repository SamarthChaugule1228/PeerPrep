import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Check, Sparkles } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import FeaturesRulesModal from './FeaturesRulesModal';

function RegistrationDetails() {
  const [role, setRole] = useState('candidate');
  return <>
    <fieldset className="signup-fields">
      <legend>Practice preferences</legend>
      <label>Start as
        <select name="rolePreference" value={role} onChange={event => setRole(event.target.value)}>
          <option value="candidate">Candidate</option><option value="interviewer">Interviewer</option>
        </select>
      </label>
      <label>Language
        <select name="preferredLanguage"><option>Python</option><option>Java</option><option>C++</option></select>
      </label>
      <label>Interview type
        <select name="interviewType">{['DSA', 'HR', 'CS Fundamentals', 'System Design', 'Resume Discussion'].map(item => <option key={item}>{item}</option>)}</select>
      </label>
      <label>Difficulty
        <select name="difficulty" defaultValue="Intermediate"><option>Beginner</option><option>Intermediate</option><option>Advanced</option></select>
      </label>
      <p className="col-span-full text-xs leading-5 text-slate-500 dark:text-slate-400">You can switch roles and change these preferences later.</p>
    </fieldset>
    {role === 'interviewer' && <fieldset className="signup-fields">
      <legend>Interviewer details</legend>
      <label className="col-span-full">Company<input name="company" autoComplete="organization" required maxLength={120}/></label>
      <label>Job designation<input name="designation" autoComplete="organization-title" required maxLength={120}/></label>
      <label>Years of experience<input name="yearsExperience" type="number" min="0" max="70" step="0.5" required/></label>
    </fieldset>}
    <details className="rounded-2xl border border-indigo-100 p-4 dark:border-slate-700">
      <summary className="cursor-pointer text-sm font-semibold text-indigo-700 dark:text-indigo-300">Education (optional)</summary>
      <div className="signup-fields mt-4">
        <label className="col-span-full">College or university<input name="college" maxLength={160}/></label>
        <label>Degree<input name="degree" maxLength={120} placeholder="B.Tech"/></label>
        <label>Branch<input name="branch" maxLength={120} placeholder="Computer science"/></label>
        <label>Study year<select name="year"><option value="">Select year</option><option value="TE">Third year</option><option value="BE">Final year</option><option>Other</option></select></label>
        <label>Graduation year<input type="number" name="graduationYear" min="1900" max="2100" placeholder="2027" onInvalid={e => { e.target.closest('details').open = true; }}/></label>
        <p className="col-span-full text-xs leading-5 text-slate-500 dark:text-slate-400">These details may appear on experiences you share publicly.</p>
      </div>
    </details>
  </>;
}

export default function AuthPage({ mode }) {
  const isRegister = mode === 'register';
  const { login, register } = useAuth();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showInfo, setShowInfo] = useState(false);
  const handleSubmit = async event => {
    event.preventDefault(); setError(''); setLoading(true);
    try {
      if (isRegister) {
        const fields = Object.fromEntries(new FormData(event.currentTarget));
        const { company, designation, yearsExperience, graduationYear, ...details } = fields;
        await register(name.trim(), email.trim(), password, {
          ...details, graduationYear: graduationYear ? Number(graduationYear) : null,
          ...(details.rolePreference === 'interviewer' && {
            interviewerProfile: { company, designation, yearsExperience: Number(yearsExperience) },
          }),
        });
      } else await login(email, password);
      navigate('/dashboard');
    }
    catch (err) { setError(err.response?.data?.msg || (isRegister ? 'Registration failed' : 'Login failed')); }
    finally { setLoading(false); }
  };
  return <div className="auth-layout"><div className="auth-layout__inner"><aside className="auth-story"><span className="auth-story__star">✳</span><p className="auth-story__eyebrow">A LITTLE BETTER, EVERY DAY</p><h1>Make room<br />for <em>what’s next.</em></h1><p className="auth-story__body">Good interviews aren’t about having all the answers. They’re about showing up prepared to think.</p><div className="auth-story__list"><span><Check size={15} /> Practice with real people</span><span><Check size={15} /> Build confidence, one session at a time</span><span><Check size={15} /> Learn from feedback that matters</span></div><div className="auth-story__bottom"><Sparkles size={16} /> A more thoughtful way to prepare.</div></aside><section className="auth-form-wrap"><div className={isRegister ? 'auth-form signup-form' : 'auth-form'}><span className="page-kicker">{isRegister ? 'YOUR NEXT STEP' : 'GOOD TO SEE YOU AGAIN'}</span><h2>{isRegister ? 'Start your practice.' : 'Welcome back.'}</h2><p className="auth-form__subtitle">{isRegister ? 'Set up your account and choose how you want to practice.' : 'Sign in and pick up where you left off.'}</p>{error && <div role="alert" className="auth-error">{error}</div>}<form onSubmit={handleSubmit}>{isRegister && <label>Full name<input type="text" value={name} onChange={e => setName(e.target.value)} required autoComplete="name" placeholder="Your name" /></label>}<label>Email address<input type="email" value={email} onChange={e => setEmail(e.target.value)} required autoComplete="email" placeholder="you@example.com" /></label><label>Password<input type="password" value={password} onChange={e => setPassword(e.target.value)} required autoComplete={isRegister ? 'new-password' : 'current-password'} placeholder="Enter your password" /></label>
{isRegister && <RegistrationDetails/>}
<button className="auth-submit" disabled={loading}>{loading ? (isRegister ? 'Creating account…' : 'Signing in…') : (isRegister ? 'Create account' : 'Sign in')} <ArrowRight size={17} /></button></form><p className="auth-switch">{isRegister ? 'Already have an account?' : 'New to PeerPrep?'} <Link to={isRegister ? '/login' : '/register'}>{isRegister ? 'Sign in' : 'Create an account'} <ArrowRight size={13} /></Link></p><button className="auth-info" type="button" onClick={() => setShowInfo(true)}>Explore features & community guidelines</button></div></section></div>{showInfo && <FeaturesRulesModal onClose={() => setShowInfo(false)} />}</div>;
}
