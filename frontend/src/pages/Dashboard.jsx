import PracticeBanner from '../components/PracticeBanner';
import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import api from '../services/api';
import ScheduleInterviewModal from '../components/ScheduleInterviewModal';
import { Calendar, CheckCircle, ChevronRight, Clock, Play, AudioLines, ArrowUpRight } from 'lucide-react';
import { motion } from 'framer-motion';

const Dashboard = () => {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [showLinkedInPrompt, setShowLinkedInPrompt] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [stats, setStats] = useState({ upcoming: 0, waiting: 0, completed: 0 });
  const [upcomingInterviews, setUpcomingInterviews] = useState([]);

  useEffect(() => {
    if (!user) return;
    fetchDashboardData();

  }, [user]);

  const fetchDashboardData = async () => {
    try {
      setIsLoading(true);
      const [activeRes, scheduledRes, feedbackRes] = await Promise.all([
        api.get('/matching/active'),
        api.get('/matching/scheduled-list'),
        api.get('/feedback/stats'),
      ]);

      const active = activeRes.data || [];
      const scheduled = scheduledRes.data || [];
      const feedback = feedbackRes.data || { count: 0 };

      setStats({
        upcoming: scheduled.length,
        waiting: active.filter((request) => request.status === 'waiting').length,
        completed: feedback.count || 0,
      });
      setUpcomingInterviews(scheduled);
      setError('');
    } catch (err) {
      console.error('Failed to fetch dashboard data:', err);
      setError('Unable to load dashboard information right now.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleLinkedInFollow = () => {
    window.open('https://www.linkedin.com/company/peerprep-tech/?viewAsMember=true', '_blank', 'noopener,noreferrer');
    setShowLinkedInPrompt(false);
  };

  const handleScheduleInterview = async (scheduledData) => {
    try {
      setError('');
      const prefs = {
        interviewType: user?.preferences?.interviewType || 'DSA',
        difficulty: user?.preferences?.difficulty || 'Intermediate',
        targetCompany: user?.preferences?.targetCompany || '',
        preferredLanguage: user?.preferences?.preferredLanguage || 'Python',
        identityPreference: user?.preferences?.identityPreference || 'Named',
        rolePreference: user?.preferences?.rolePreference || 'candidate',
      };

      await api.post('/matching/scheduled', {
        ...prefs,
        ...scheduledData,
      });
      setShowScheduleModal(false);
      await fetchDashboardData();
    } catch (err) {
      setError(err.response?.data?.msg || 'Unable to schedule this interview.');
    }
  };

  const handleJoinInterview = (interview) => {
    if (interview.sessionId) {
      navigate(`/matchroom/${interview.sessionId}`, {
        state: {
          partner: { name: 'Partner', anonymous: interview.identityPreference === 'Anonymous' },
          role: interview.rolePreference || 'candidate',
          partnerUserId: interview.matchedWith,
          matchType: interview.matchType,
          message: 'Interview starting now...',
        },
      });
      return;
    }

    navigate('/scheduled-interviews');
  };

  const itemVariants = {
    hidden: { opacity: 0, y: 20 },
    visible: { opacity: 1, y: 0, transition: { duration: 0.45 } },
  };

  return (
    <div className="product-page min-h-screen text-slate-900 dark:text-slate-100">
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
        <PracticeBanner>
          <p className="text-xs font-bold uppercase tracking-[.22em] text-indigo-600 dark:text-indigo-300">Practice overview</p>
          <h1 className="mt-3 text-3xl font-semibold sm:text-4xl">Welcome back, {user?.name?.split(' ')[0]}.</h1>
          <p className="mt-3 text-slate-600 dark:text-slate-300">Choose a practice session or catch up on your feedback.</p>
          <div className="mt-5 flex flex-wrap items-center gap-5 text-sm font-semibold">
            <button onClick={() => navigate('/feedback')} className="rounded-xl bg-indigo-600 px-5 py-3 text-white shadow-md hover:bg-indigo-700">View feedback</button>
            <button onClick={() => setShowLinkedInPrompt(true)} className="text-indigo-700 hover:underline dark:text-indigo-300">Community updates ↗</button>
          </div>
        </PracticeBanner>
        {error && (
          <div className="mb-6 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        <motion.div
          initial="hidden"
          animate="visible"
          variants={{ hidden: { opacity: 0 }, visible: { opacity: 1, transition: { staggerChildren: 0.08 } } }}
          className="mt-6 space-y-6"
        >
          <div className="grid gap-4 sm:grid-cols-3">
            {[
              ['Upcoming interviews', stats.upcoming, Calendar, 'bg-indigo-100 text-indigo-700'],
              ['Awaiting a match', stats.waiting, Clock, 'bg-amber-100 text-amber-800'],
              ['Reviews received', stats.completed, CheckCircle, 'bg-emerald-100 text-emerald-800'],
            ].map(([label, value, Icon, tone]) => (
              <motion.div variants={itemVariants} key={label} className="flex items-center gap-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <Icon className={`h-12 w-12 rounded-2xl p-3 ${tone}`}/>
                <div><p className="text-sm text-slate-600 dark:text-slate-300">{label}</p><strong className="text-3xl font-semibold tabular-nums">{isLoading ? '…' : value}</strong></div>
              </motion.div>
            ))}
          </div>
          <div className="grid gap-4 md:grid-cols-3">
            {[
              ['AI interviewer', 'Solve a coding problem and talk through your approach.', AudioLines, () => navigate('/ai-interview')],
              ['Live interview', 'Join as a candidate or lead the interview.', Play, () => navigate('/find-interview')],
              ['Schedule an interview', 'Choose a time for a live session.', Calendar, () => setShowScheduleModal(true)],
            ].map(([title, description, Icon, action], index) => (
              <button key={title} onClick={action} className={`group flex flex-col rounded-3xl border p-6 text-left shadow-sm transition hover:border-indigo-400 hover:shadow-lg motion-safe:hover:-translate-y-1 ${index === 0 ? 'border-indigo-500 bg-gradient-to-br from-indigo-600 to-violet-700 text-white' : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900'}`}>
                <span className="mb-6 flex w-full justify-between"><Icon size={26}/><ArrowUpRight className="opacity-60 group-hover:opacity-100"/></span>
                <strong className="text-lg font-semibold tracking-tight">{title}</strong>
                <span className="mt-2 text-sm leading-6 opacity-80">{description}</span>
              </button>
            ))}
          </div>
          <motion.div
            variants={itemVariants}
            className="rounded-[28px] border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="mb-6 flex items-center justify-between gap-4">
              <h2 className="text-2xl font-semibold">Upcoming Interviews</h2>
              <button onClick={() => navigate('/scheduled-interviews')} className="inline-flex items-center gap-2 text-sm font-medium text-indigo-600 hover:underline dark:text-indigo-300">
                View All <ChevronRight size={16} />
              </button>
            </div>

            {isLoading ? (
              <div className="py-8 text-center text-slate-400">Loading interviews…</div>
            ) : upcomingInterviews.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 dark:border-slate-700 dark:bg-slate-800 p-8 text-center text-slate-600 dark:text-slate-300">
                No upcoming interviews yet. <button onClick={() => setShowScheduleModal(true)} className="font-semibold text-indigo-600 dark:text-indigo-300">Schedule one</button>
              </div>
            ) : (
              <div className="space-y-4">
                {upcomingInterviews.map((interview) => (
                  <div
                    key={interview._id || interview.id}
                    className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800 p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex flex-1 items-center gap-4">
                      <span className="inline-flex rounded-full bg-purple-500/20 px-3 py-1 text-xs font-semibold text-purple-700 dark:text-purple-200">
                        {interview.type === 'scheduled' ? 'Scheduled' : 'Instant'}
                      </span>
                      <div>
                        <h3 className="text-xl font-semibold">{interview.interviewType || 'Interview'}</h3>
                        <div className="mt-1 flex flex-wrap items-center gap-3 text-sm text-slate-600 dark:text-slate-300">
                          <span>{interview.rolePreference || 'Candidate'}</span>
                          <span>{new Date(interview.scheduledStartTime || interview.createdAt).toLocaleString()}</span>
                        </div>
                      </div>
                    </div>

                    <button
                      onClick={() => handleJoinInterview(interview)}
                      className="inline-flex items-center justify-center rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 px-6 py-3 text-sm font-semibold hover:opacity-95"
                    >
                      {interview.sessionId ? 'Join Now' : 'View'} →
                    </button>
                  </div>
                ))}
              </div>
            )}
          </motion.div>


        </motion.div>
      </div>

      {showLinkedInPrompt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 px-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-[28px] border border-slate-700 bg-slate-900/95 p-6 shadow-[0_28px_80px_rgba(15,23,42,0.8)]">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.22em] text-purple-300">Follow us</p>
                <h3 className="mt-2 text-2xl font-bold text-white">Stay connected with PeerPrep</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowLinkedInPrompt(false)}
                className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-700 bg-slate-800 text-xl text-slate-200 hover:bg-slate-700"
              >
                ×
              </button>
            </div>

            <p className="text-sm leading-6 text-slate-300">
              Follow our official LinkedIn page to stay updated with product news, interview tips, and community updates.
            </p>

            <div className="mt-6 flex flex-col gap-3 sm:flex-row">
              <button
                type="button"
                onClick={handleLinkedInFollow}
                className="flex-1 rounded-2xl bg-gradient-to-r from-purple-600 to-indigo-600 px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-purple-500/20 transition hover:opacity-95"
              >
                Follow on LinkedIn
              </button>
              <button
                type="button"
                onClick={() => setShowLinkedInPrompt(false)}
                className="flex-1 rounded-2xl border border-slate-700 bg-slate-800 px-4 py-3 text-sm font-semibold text-slate-200 transition hover:bg-slate-700"
              >
                Later
              </button>
            </div>
          </div>
        </div>
      )}

      {showScheduleModal && (
        <ScheduleInterviewModal
          serverError={error}
          onSchedule={handleScheduleInterview}
          onClose={() => setShowScheduleModal(false)}
        />
      )}
    </div>
  );
};

export default Dashboard;
