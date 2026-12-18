import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { BriefcaseBusiness, GraduationCap, Moon, SlidersHorizontal, Sun, UserRound } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import PracticeBanner from '../components/PracticeBanner';
import ProfileForm from '../components/ProfileForm';
import InterviewerProfileForm from '../components/InterviewerProfileForm';

const card = 'rounded-[28px] border border-slate-200 bg-white p-5 sm:p-7 dark:border-slate-800 dark:bg-slate-900';
const action = 'inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white hover:bg-indigo-700';

export default function Profile({ settings = false }) {
  const { user } = useAuth();
  const { darkMode, toggleTheme } = useTheme();
  const { hash } = useLocation();

  const professional = user.interviewerProfile;
  const ready = professional?.company && professional.designation && professional.yearsExperience != null;
  const education = [['College', user.college], ['Degree', user.degree], ['Branch', user.branch], ['Year', user.year], ['Graduation', user.graduationYear]];
  const prefs = user.preferences || {};
  return <div className="product-page min-h-screen text-slate-900 dark:text-white">
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-10 sm:px-6 lg:px-8">
      <PracticeBanner icon={settings ? SlidersHorizontal : UserRound}>
        <p className="page-kicker">{settings ? 'PREFERENCES' : 'MY PROFILE'}</p>
        <h1 className="mt-3 text-3xl font-semibold sm:text-4xl">{settings ? 'Settings' : user.name}</h1>
        <p className="mt-2 break-all text-sm text-slate-600 dark:text-slate-300">{user.email}</p>
        <div className="mt-5 flex flex-wrap items-center gap-4">
          <Link className={action} to={settings ? '/profile' : '/find-interview'}>{settings ? 'View profile' : 'Start practice'}</Link>
          <Link className="text-sm font-semibold text-indigo-700 dark:text-indigo-300" to={settings ? '/find-interview' : '/settings'}>{settings ? 'Edit practice preferences' : 'Settings'}</Link>
        </div>
      </PracticeBanner>
      <div className="grid items-start gap-6 lg:grid-cols-[1.5fr_1fr]">
        {settings ? <section className={card}>
          <h2 className="text-xl font-semibold">Appearance</h2>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">Your theme is saved on this device.</p>
          <div className="mt-5 grid grid-cols-2 gap-3">
            {[false,true].map(dark => <button key={String(dark)} aria-pressed={darkMode === dark} onClick={() => darkMode !== dark && toggleTheme()}
              className={`rounded-2xl border p-4 text-left text-sm font-semibold aria-pressed:ring-2 aria-pressed:ring-indigo-500 ${dark ? 'border-slate-700 bg-slate-950 text-white' : 'border-slate-200 bg-slate-50 text-slate-900'}`}>
              {dark ? <Moon/> : <Sun/>}<span className="mt-5 block">{dark ? 'Dark' : 'Light'}</span>
            </button>)}
          </div>
          <p className="mt-6 text-sm">Press Ctrl or Command + K to search pages.</p>
        </section> : <section className={card}>
          <h2 className="flex items-center gap-3 text-xl font-semibold"><GraduationCap className="text-indigo-500"/> Education</h2>
          <dl className="my-4 divide-y divide-slate-100 dark:divide-slate-800">{education.map(([name,value]) =>
            <div key={name} className="flex justify-between gap-4 py-3 text-sm"><dt className="text-slate-500 dark:text-slate-400">{name}</dt><dd className="min-w-0 break-words text-right font-medium">{value || 'Not added'}</dd></div>)}</dl>
          <Link to={hash === '#education' ? '/profile' : '#education'} className="font-semibold text-indigo-600 dark:text-indigo-300">{hash === '#education' ? 'Close editor' : 'Edit education'}</Link>
        </section>}
        <section className={card}>
          <h2 className="flex items-center gap-3 text-xl font-semibold"><BriefcaseBusiness className="text-indigo-500"/> Interview roles</h2>
          <p className="mt-4 text-sm leading-6">{ready ? `${professional.designation} at ${professional.company} · ${professional.yearsExperience} years of experience` : 'You can practice as a candidate. Add your professional details to conduct interviews too.'}</p>
          <Link className="mt-3 inline-block text-sm font-semibold text-indigo-600 dark:text-indigo-300" to="/profile#professional">{ready ? 'Edit interviewer details' : 'Add interviewer details'}</Link>
          <p className="page-kicker mt-6">PRACTICE DEFAULTS</p>
          <div className="mt-3 flex flex-wrap gap-2">{[prefs.rolePreference, prefs.interviewType, prefs.preferredLanguage, prefs.difficulty, prefs.identityPreference].filter(Boolean).map(item => <span key={item} className="rounded-full bg-indigo-50 px-3 py-1.5 text-xs font-medium capitalize text-indigo-800 dark:bg-indigo-950 dark:text-indigo-200">{item}</span>)}</div>
        </section>
      </div>
      {!settings && hash === '#education' && <section id="education"><ProfileForm/></section>}
      {!settings && <div id="professional"><InterviewerProfileForm/></div>}
    </div>
  </div>;
}
