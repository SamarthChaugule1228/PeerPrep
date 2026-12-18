const express = require('express');
const crypto = require('crypto');
const mongoose = require('mongoose');
const auth = require('../middleware/auth');
const AIInterview = require('../models/AIInterview');
const Session = require('../models/Session');
const Question = require('../models/Question');
const Execution = require('../models/Execution');
const ResumeUpload = require('../models/ResumeUpload');
const router = express.Router();
router.use(auth);

const fields = 'title statement topic difficulty version sampleCases';
const validId = mongoose.isValidObjectId;
const languageIds = ['python', 'java', 'cpp', 'javascript'];
const rateSchema = new mongoose.Schema({ _id: String, count: Number, expiresAt: { type: Date, index: { expires: 0 } } });
const Rate = mongoose.model('AIInterviewRateBucket', rateSchema);

async function limited(userId) {
  const bucket = Math.floor(Date.now() / 60000);
  const record = await Rate.findOneAndUpdate({ _id: `${userId}:${bucket}` }, { $inc: { count: 1 }, $setOnInsert: { expiresAt: new Date((bucket + 2) * 60000) } }, { upsert: true, new: true });
  return record.count > 10;
}

function aiBaseUrl() {
  const configured = process.env.AI_SERVICE_URL?.trim();
  if (!configured && (process.env.RENDER === 'true' || process.env.NODE_ENV === 'production')) {
    throw new Error('AI_SERVICE_URL is missing');
  }
  return (configured || 'http://127.0.0.1:8001').replace(/\/+$/, '');
}

async function invoke(interview, action, question, execution) {
  if (!process.env.JWT_SECRET) throw new Error('AI service authentication is not configured');
  const base = aiBaseUrl();
  let response;
  try {
    const serviceToken = crypto.createHmac('sha256', process.env.JWT_SECRET).update('peerprep-ai-service-v1').digest('hex');
    response = await fetch(`${base}/internal/generate`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-service-token': serviceToken }, signal: AbortSignal.timeout(30000), body: JSON.stringify({
      action, question: question.statement, topic: interview.topic, difficulty: interview.difficulty,
      language: interview.language, conversation: interview.messages.slice(-38).map(m => ({ role: m.role, content: m.content.slice(0, 4000) })),
      code: interview.code, execution, hint_count: interview.hintCount,
      resume: (interview.resumeText || '').slice(0, 12000)
    }) });
  } catch (_) { const e = new Error('AI service is unavailable or timed out. Your work is saved.'); e.status = 503; throw e; }
  if (!response.ok) { const e = new Error(response.status === 429 ? 'AI service is busy. Try again later.' : 'AI service is unavailable. Your work is saved.'); e.status = response.status === 429 ? 429 : 503; throw e; }
  const body = await response.json();
  if (typeof body.output !== 'string' || !body.output.trim()) throw new Error('AI service returned an empty response');
  return body.output;
}

function normalizeReport(raw) {
  const report = JSON.parse(raw);
  const names = ['problem solving', 'code correctness', 'complexity', 'communication', 'edge cases'];
  if (typeof report.summary !== 'string' || !Array.isArray(report.criteria) || !Array.isArray(report.strengths) || !Array.isArray(report.improvements)) throw new Error('Invalid report');
  const criteria = names.map(name => {
    const c = report.criteria.find(item => typeof item?.name === 'string' && item.name.toLowerCase() === name);
    if (!c || typeof c.evidence !== 'string' || !(c.score === null || (Number.isInteger(c.score) && c.score >= 1 && c.score <= 5))) throw new Error('Invalid report criterion');
    return { name, score: c.score, evidence: c.evidence.slice(0, 1500) };
  });
  const strings = list => list.filter(v => typeof v === 'string').slice(0, 8).map(v => v.slice(0, 500));
  return { summary: report.summary.slice(0, 3000), criteria, strengths: strings(report.strengths), weaknesses: strings(report.weaknesses || []), improvements: strings(report.improvements) };
}

router.get('/', async (req, res) => {
  try { res.json(await AIInterview.find({ owner: req.user.id }).select('topic difficulty language status deadline createdAt report').sort({ createdAt: -1 }).limit(30).lean()); }
  catch (_) { res.status(500).json({ msg: 'Could not load interviews' }); }
});

router.post('/resume', express.raw({ type: 'application/pdf', limit: '2mb' }), async (req, res) => {
  try {
    if (!Buffer.isBuffer(req.body) || req.body.length < 5 || req.body.subarray(0, 5).toString() !== '%PDF-') return res.status(400).json({ msg: 'Upload a valid PDF resume (maximum 2 MB).' });
    if (await limited(req.user.id)) return res.status(429).json({ msg: 'Too many requests. Please wait a minute.' });
    let base;
    try { base = aiBaseUrl(); }
    catch (err) {
      console.error('Resume upload:', err.message);
      return res.status(503).json({ msg: 'Resume processing has not been configured on this server.' });
    }
    const serviceToken = crypto.createHmac('sha256', process.env.JWT_SECRET).update('peerprep-ai-service-v1').digest('hex');
    // A sleeping Render service can take longer than a normal inference request to start.
    const response = await fetch(`${base}/internal/extract-resume`, {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(90000),
      headers: { 'Content-Type': 'application/pdf', 'x-service-token': serviceToken }, body: req.body,
    });
    if (!response.ok) {
      if (response.status === 400) {
        const { detail } = await response.json();
        return res.status(400).json({ msg: typeof detail === 'string' ? detail : 'Check your PDF and try again.' });
      }
      console.error('Resume extraction HTTP status:', response.status);
      const msg = [401, 403].includes(response.status) ? 'The AI service rejected server authentication.'
        : response.status === 404 ? 'The resume extraction endpoint was not found.'
        : 'The AI service is temporarily unavailable. Try again in a minute.';
      return res.status(503).json({ msg });
    }
    const result = await response.json();
    if (typeof result.text !== 'string' || result.text.length < 50 || result.text.length > 12000) return res.status(400).json({ msg: 'Could not read the resume text.' });
    const resume = await ResumeUpload.create({ owner: req.user.id, text: result.text });
    res.status(201).json({ resumeId: resume._id });
  } catch (err) {
    console.error('Resume upload:', err.name, err.cause?.code || err.code || '');
    const msg = err.name === 'TimeoutError' ? 'Resume processing timed out. Please retry in a minute.'
      : err.name === 'SyntaxError' ? 'The AI service returned an unexpected response.'
      : err.name === 'TypeError' ? 'Could not connect to the resume service.'
      : 'Could not save the processed resume. Please retry.';
    res.status(503).json({ msg });
  }
});

router.post('/', async (req, res) => {
  try {
    const { topic, difficulty, language, duration, resumeId } = req.body;
    if (typeof topic !== 'string' || topic.length > 100 || !['Beginner', 'Intermediate', 'Advanced'].includes(difficulty) || !languageIds.includes(language) || ![15, 30, 45, 60].includes(duration)) return res.status(400).json({ msg: 'Invalid interview settings' });
    if (!validId(resumeId)) return res.status(400).json({ msg: 'Upload your resume before starting an interview.' });
    if (await limited(req.user.id)) return res.status(429).json({ msg: 'Too many requests. Please wait a minute.' });
    const resume = await ResumeUpload.findOne({ _id: resumeId, owner: req.user.id, expiresAt: { $gt: new Date() } }).select('+text');
    if (!resume) return res.status(400).json({ msg: 'Resume upload expired or was not found. Please upload it again.' });
    const question = await Question.findOne({ published: true, topic, difficulty }).select(fields).lean();
    if (!question) return res.status(404).json({ msg: 'No questions are available for that topic and difficulty yet.' });
    const deadline = new Date(Date.now() + duration * 60000);
    const session = await Session.create({ participants: [{ user: req.user.id, role: 'candidate' }], language, question: question.statement, interviewType: topic, difficulty, aiQuestion: question._id, aiDeadline: deadline });
    const interview = await AIInterview.create({ owner: req.user.id, session: session._id, question: question._id, questionVersion: question.version, topic, difficulty, language, duration, deadline, code: '', resumeText: resume.text });
    res.status(201).json({ interview, question });
  } catch (err) { console.error('AI interview creation:', err.message); res.status(500).json({ msg: 'Could not create interview' }); }
});

router.get('/:id', async (req, res) => {
  try {
    if (!validId(req.params.id)) return res.status(404).json({ msg: 'Interview not found' });
    const interview = await AIInterview.findOne({ _id: req.params.id, owner: req.user.id }).lean();
    if (!interview) return res.status(404).json({ msg: 'Interview not found' });
    const question = await Question.findById(interview.question).select(fields).lean();
    res.json({ interview, question });
  } catch (_) { res.status(500).json({ msg: 'Could not load interview' }); }
});

router.put('/:id/code', async (req, res) => {
  try {
    if (!validId(req.params.id) || typeof req.body.code !== 'string' || Buffer.byteLength(req.body.code) > 50000) return res.status(400).json({ msg: 'Invalid code' });
    const interview = await AIInterview.findOneAndUpdate({ _id: req.params.id, owner: req.user.id, voiceSubmission: null, status: 'active', deadline: { $gt: new Date() } }, { $set: { code: req.body.code } }, { new: true }).select('_id');
    if (!interview) return res.status(404).json({ msg: 'Active interview not found or time has expired' });
    res.json({ saved: true });
  } catch (_) { res.status(500).json({ msg: 'Could not save code' }); }
});

router.post('/:id/:action', async (req, res) => {
  const { id, action } = req.params;
  if (!validId(id) || !['start', 'message', 'hint', 'finish'].includes(action)) return res.status(404).json({ msg: 'Not found' });
  const text = req.body.message;
  if (action === 'message' && (typeof text !== 'string' || !text.trim() || text.length > 4000)) return res.status(400).json({ msg: 'Enter a response of up to 4000 characters' });
  if (req.body.code !== undefined && (typeof req.body.code !== 'string' || Buffer.byteLength(req.body.code) > 50000)) return res.status(400).json({ msg: 'Invalid code' });
  let interview;
  let lease;
  try {
    if (await limited(req.user.id)) return res.status(429).json({ msg: 'Too many requests. Please wait a minute.' });
    const filter = { _id: id, owner: req.user.id, status: 'active', $or: [{ lockUntil: { $exists: false } }, { lockUntil: { $lt: new Date() } }] };
    if (action !== 'finish') filter.deadline = { $gt: new Date() };
    interview = await AIInterview.findOneAndUpdate(filter, { $set: { lockUntil: new Date(Date.now() + 40000) } }, { new: true }).select('+resumeText');
    if (!interview) return res.status(409).json({ msg: 'Interview is unavailable, expired, or processing another request.' });
    lease = interview.lockUntil;
    const review = interview.topic === 'DSA';
    if (review && action === 'message' && !interview.voiceSubmission) return res.status(400).json({ msg: 'Pass the tests first.' });
    if (interview.voiceSubmission && action === 'hint') return res.status(400).json({ msg: 'Coding is complete.' });
    if (action === 'start' && (review ? interview.voiceSubmission : interview.messages.length)) return res.json({ interview });
    if (action === 'hint' && interview.hintCount >= 5) return res.status(400).json({ msg: 'Hint limit reached.' });
    if (interview.messages.length >= 38 && action !== 'finish') return res.status(400).json({ msg: 'Conversation limit reached. Finish the interview for feedback.' });
    if (!interview.voiceSubmission && req.body.code !== undefined) interview.code = req.body.code;
    if (action === 'message') interview.messages.push({ role: 'user', content: text.trim() });
    const question = await Question.findById(interview.question).select(fields).lean();
    if (!question || question.version !== interview.questionVersion) throw new Error('Interview question unavailable or changed');
    const submission = interview.voiceSubmission || (review && action === 'start' ? req.body.submissionId : null);
    if (review && action === 'start' && !validId(submission)) return res.status(400).json({ msg: 'Submit a passing solution first.' });
    const latest = await Execution.findOne({ ...(submission ? { _id: submission } : {}), owner: req.user.id, session: interview.session, question: interview.question, questionVersion: interview.questionVersion, mode: 'submit', status: 'completed' }).sort({ createdAt: -1 }).select('+sourceCode').lean();
    if (review && action === 'start') {
      const { cases, hidden } = latest?.result || {};
      if (!latest || latest.language !== interview.language || !cases?.length ||
          !cases.every(c => ['Accepted', 'Output matched'].includes(c.verdict)) ||
          !hidden || hidden.total !== hidden.passed) {
        return res.status(400).json({ msg: 'Pass all sample and hidden tests before the voice interview.' });
      }
      interview.voiceSubmission = latest._id;
      interview.code = latest.sourceCode;
    }
    const execution = latest ? { voiceReview: Boolean(interview.voiceSubmission), language: latest.language, sameCode: latest.sourceCode === interview.code, provider: latest.result?.provider, samples: latest.result?.cases?.map(c => ({ verdict: c.verdict })), hidden: latest.result?.hidden } : null;
    const finishing = action === 'finish' || (interview.voiceSubmission && interview.messages.filter(m => m.role === 'user').length >= 5);
    const result = await invoke(interview, finishing ? 'report' : action, question, execution);
    if (finishing) { interview.report = normalizeReport(result); interview.status = 'finished'; }
    else { interview.messages.push({ role: 'assistant', content: result.slice(0, 4000) }); if (action === 'hint') interview.hintCount += 1; }
    interview.lockUntil = undefined;
    await interview.save();
    if (finishing) await Session.updateOne({ _id: interview.session }, { status: 'ended' });
    res.json({ interview });
  } catch (err) {
    console.error('AI interview:', err.message);
    res.status(err.status || 503).json({ msg: err.status ? err.message : 'Could not generate a response. Please try again.' });
  } finally {
    if (interview && lease) await AIInterview.updateOne({ _id: interview._id, lockUntil: lease }, { $unset: { lockUntil: '' } }).catch(() => {});
  }
});
router.use((err, _req, res, next) => {
  if (err.type === 'entity.too.large') return res.status(413).json({ msg: 'Resume must be no larger than 2 MB.' });
  next(err);
});
module.exports = router;
