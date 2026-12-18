const mongoose = require('mongoose');
const executionSchema = new mongoose.Schema({
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  session: { type: mongoose.Schema.Types.ObjectId, ref: 'Session', required: true },
  question: { type: mongoose.Schema.Types.ObjectId, ref: 'Question' },
  questionVersion: Number,
  language: { type: String, required: true },
  mode: { type: String, enum: ['custom', 'sample', 'submit'], required: true },
  sourceCode: { type: String, required: true, select: false },
  cases: { type: [mongoose.Schema.Types.Mixed], select: false },
  status: { type: String, enum: ['queued', 'running', 'completed', 'failed'], default: 'queued', index: true },
  result: mongoose.Schema.Types.Mixed,
  leaseUntil: Date,
  expiresAt: { type: Date, default: () => new Date(Date.now() + 7 * 86400000), index: { expires: 0 } }
}, { timestamps: true });
module.exports = mongoose.model('Execution', executionSchema);
