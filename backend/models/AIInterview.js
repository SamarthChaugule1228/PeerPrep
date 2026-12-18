const mongoose = require('mongoose');
const interviewSchema = new mongoose.Schema({
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  session: { type: mongoose.Schema.Types.ObjectId, ref: 'Session', required: true },
  question: { type: mongoose.Schema.Types.ObjectId, ref: 'Question', required: true },
  voiceSubmission: { type: mongoose.Schema.Types.ObjectId, ref: 'Execution' },
  questionVersion: Number,
  topic: String,
  difficulty: String,
  language: String,
  duration: Number,
  deadline: Date,
  status: { type: String, enum: ['active', 'finished'], default: 'active' },
  messages: [{ role: { type: String, enum: ['assistant', 'user'] }, content: String, createdAt: { type: Date, default: Date.now } }],
  code: { type: String, default: '' },
  resumeText: { type: String, select: false },
  hintCount: { type: Number, default: 0 },
  report: mongoose.Schema.Types.Mixed,
  lockUntil: Date
}, { timestamps: true, toJSON: { transform: (_doc, result) => { delete result.resumeText; return result; } } });
interviewSchema.index({ owner: 1, createdAt: -1 });
module.exports = mongoose.model('AIInterview', interviewSchema);
