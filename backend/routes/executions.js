const express = require('express');
const mongoose = require('mongoose');
const auth = require('../middleware/auth');
const Session = require('../models/Session');
const Question = require('../models/Question');
const Execution = require('../models/Execution');
const judge0 = require('../services/Judge0Service');
const jdoodle = require('../services/JDoodleService');
const router = express.Router();

const limitSchema = new mongoose.Schema({ _id: String, count: Number, expiresAt: { type: Date, index: { expires: 0 } } });
const RateBucket = mongoose.model('ExecutionRateBucket', limitSchema);
const validId = id => mongoose.isValidObjectId(id);

router.get('/questions', auth, async (req, res) => {
  try {
    const filter = { published: true };
    if (req.query.topic) filter.topic = String(req.query.topic).slice(0, 100);
    if (req.query.difficulty) filter.difficulty = String(req.query.difficulty).slice(0, 30);
    const questions = await Question.find(filter).select('title statement topic difficulty version sampleCases starterCode').limit(100).lean();
    res.json(questions);
  } catch (err) { res.status(500).json({ msg: 'Unable to load questions' }); }
});

router.post('/', auth, async (req, res) => {
  try {
    const { sessionId, questionId, sourceCode, language, mode, customInput } = req.body;
    if (!validId(sessionId) || !['python', 'java', 'cpp', 'javascript'].includes(language) || !['custom', 'sample', 'submit'].includes(mode) || typeof sourceCode !== 'string' || !sourceCode.trim() || Buffer.byteLength(sourceCode) > 50000 || (customInput !== undefined && (typeof customInput !== 'string' || Buffer.byteLength(customInput) > 10000))) return res.status(400).json({ msg: 'Invalid execution input' });
    const session = await Session.findOne({ _id: sessionId, participants: { $elemMatch: { user: req.user.id, role: 'candidate' } }, status: 'active' }).select('_id aiQuestion aiDeadline');
    if (!session) return res.status(404).json({ msg: 'Active interview not found' });
    if (session.aiQuestion && (session.aiDeadline <= new Date() || (mode !== 'custom' && String(session.aiQuestion) !== questionId))) return res.status(400).json({ msg: 'The interview has expired or the question does not match' });
    try { (process.env.EXECUTION_PROVIDER === 'jdoodle' ? jdoodle : judge0).configFor(language); } catch (error) { return res.status(503).json({ msg: 'Code execution is not configured for this language' }); }
    let question;
    if (mode !== 'custom') {
      if (!validId(questionId)) return res.status(400).json({ msg: 'Choose a question for sample tests or submission' });
      question = await Question.findOne({ _id: questionId, published: true }).select('+hiddenCases').lean();
      if (!question) return res.status(404).json({ msg: 'Question not found' });
      if (!question.sampleCases.length || (mode === 'submit' && !question.hiddenCases.length)) return res.status(400).json({ msg: 'This question does not have the required test cases' });
    }
    const bucket = Math.floor(Date.now() / 60000);
    const rate = await RateBucket.findOneAndUpdate({ _id: `${req.user.id}:${bucket}` }, { $inc: { count: 1 }, $setOnInsert: { expiresAt: new Date((bucket + 2) * 60000) } }, { upsert: true, new: true });
    if (rate.count > 5) return res.status(429).json({ msg: 'Too many runs. Please wait a minute.' });
    if (await Execution.countDocuments({ owner: req.user.id, status: { $in: ['queued', 'running'] } }) >= 2) return res.status(429).json({ msg: 'Wait for your current executions to finish.' });
    if (await Execution.countDocuments({ status: { $in: ['queued', 'running'] } }) >= 100) return res.status(503).json({ msg: 'Execution queue is full. Please try again later.' });
    const cases = mode === 'custom' ? [{ input: customInput || '' }] : [
      ...question.sampleCases.map(c => ({ input: c.input, expectedOutput: c.expectedOutput })),
      ...(mode === 'submit' ? question.hiddenCases.map(c => ({ input: c.input, expectedOutput: c.expectedOutput, hidden: true })) : [])
    ];
    if (cases.length > 12 || cases.some(c => Buffer.byteLength(c.input) > 10000 || (c.expectedOutput && Buffer.byteLength(c.expectedOutput) > 10000))) return res.status(400).json({ msg: 'Question exceeds execution limits' });
    const job = await Execution.create({ owner: req.user.id, session: sessionId, question: question?._id, questionVersion: question?.version, language, mode, sourceCode, cases });
    res.status(202).json({ id: job._id, status: job.status });
  } catch (err) { console.error('Create execution:', err.message); res.status(500).json({ msg: 'Unable to start execution' }); }
});

router.get('/:id', auth, async (req, res) => {
  try {
    if (!validId(req.params.id)) return res.status(404).json({ msg: 'Execution not found' });
    const job = await Execution.findOne({ _id: req.params.id, owner: req.user.id }).select('status result language mode question questionVersion createdAt updatedAt').lean();
    if (!job) return res.status(404).json({ msg: 'Execution not found' });
    res.json(job);
  } catch (err) { res.status(500).json({ msg: 'Unable to load execution' }); }
});
module.exports = router;
