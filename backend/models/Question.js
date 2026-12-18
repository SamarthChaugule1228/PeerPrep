const mongoose = require('mongoose');

const testCase = new mongoose.Schema({ input: { type: String, required: true }, expectedOutput: { type: String, required: true } }, { _id: false });
const questionSchema = new mongoose.Schema({
  title: { type: String, required: true },
  statement: { type: String, required: true },
  topic: { type: String, required: true },
  difficulty: { type: String, enum: ['Beginner', 'Intermediate', 'Advanced'], required: true },
  version: { type: Number, default: 1 },
  published: { type: Boolean, default: false },
  sampleCases: [testCase],
  hiddenCases: { type: [testCase], select: false },
  starterCode: { type: Map, of: String, default: {} }
}, { timestamps: true });
questionSchema.index({ published: 1, topic: 1, difficulty: 1 });
module.exports = mongoose.model('Question', questionSchema);
