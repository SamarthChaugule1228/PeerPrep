const mongoose = require('mongoose');

const preferencesSchema = new mongoose.Schema({
  interviewType: {
    type: String,
    enum: ['DSA', 'HR', 'CS Fundamentals', 'System Design', 'Resume Discussion'],
    default: 'DSA'
  },
  difficulty: {
    type: String,
    enum: ['Beginner', 'Intermediate', 'Advanced'],
    default: 'Intermediate'
  },
  targetCompany: String,
  preferredLanguage: {
    type: String,
    enum: ['Java', 'C++', 'Python'],
    default: 'Python'
  },
  identityPreference: {
    type: String,
    enum: ['Anonymous', 'Named'],
    default: 'Named'
  },
  rolePreference: {
    type: String,
    enum: ['candidate', 'interviewer'],
    default: 'candidate'
  }
}, { _id: false });

const userSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true
  },
  email: {
    type: String,
    required: true,
    unique: true
  },
  password: {
    type: String,
    required: true
  },
  // New profile fields
  college: { type: String, default: '' },
  degree: { type: String, default: '' },
  branch: { type: String, default: '' },
  year: { type: String, enum: ['TE', 'BE', 'Other', ''], default: '' },
  graduationYear: { type: Number, default: null },
  interviewerProfile: {
    company: { type: String, trim: true, maxlength: 120, default: '' },
    designation: { type: String, trim: true, maxlength: 120, default: '' },
    yearsExperience: { type: Number, min: 0, max: 70, default: null }
  },
  preferences: {
    type: preferencesSchema,
    default: () => ({})
  }
});

module.exports = mongoose.model('User', userSchema);
