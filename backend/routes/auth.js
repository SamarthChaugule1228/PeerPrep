const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const auth = require('../middleware/auth');
const EmailService = require('../services/EmailService');
const router = express.Router();
const { canInterview } = require('../services/interviewerEligibility');

// @route   POST /api/auth/register
router.post('/register', async (req, res) => {
  const { name, email, password, rolePreference = 'candidate', preferredLanguage = 'Python',
    difficulty = 'Intermediate', interviewType = 'DSA', interviewerProfile,
    college = '', degree = '', branch = '', year = '', graduationYear = null } = req.body || {};
  if (![name, email, password].every(value => typeof value === 'string' && value.trim())) {
    return res.status(400).json({ msg: 'Enter your name, email and password.' });
  }
  const preferences = { rolePreference, preferredLanguage, difficulty, interviewType };
  if (Object.values(preferences).some(value => typeof value !== 'string')) {
    return res.status(400).json({ msg: 'Choose valid practice preferences.' });
  }
  if (rolePreference === 'interviewer' && !canInterview({ interviewerProfile })) {
    return res.status(400).json({ msg: 'Enter your company, designation and years of experience.' });
  }
  if (![college, degree, branch, year].every(value => typeof value === 'string') ||
      college.length > 160 || degree.length > 120 || branch.length > 120 ||
      (graduationYear !== null && (!Number.isInteger(graduationYear) || graduationYear < 1900 || graduationYear > 2100))) {
    return res.status(400).json({ msg: 'Check your education details and graduation year.' });
  }
  try {
    let user = await User.findOne({ email });
    if (user) return res.status(400).json({ msg: 'User already exists' });

    user = new User({
      name: name.trim(), email, password, preferences,
      college: college.trim(), degree: degree.trim(), branch: branch.trim(), year, graduationYear,
      ...(rolePreference === 'interviewer' && { interviewerProfile }),
    });
    if (user.validateSync()) return res.status(400).json({ msg: 'Check your profile details and practice preferences.' });
    const salt = await bcrypt.genSalt(10);
    user.password = await bcrypt.hash(password, salt);
    await user.save();

    try {
      await EmailService.sendWelcomeEmail(user.email, user.name);
    } catch (emailErr) {
      console.error('Register welcome email failed:', emailErr.message);
    }

    const payload = { user: { id: user.id } };
    jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: '7d' }, (err, token) => {
      if (err) throw err;
      res.json({ token });
    });
  } catch (err) {
    console.error(err.message);
    res.status(500).send('Server error');
  }
});

// @route   POST /api/auth/login
router.post('/login', async (req, res) => {
  const { email, password } = req.body;
  try {
    const user = await User.findOne({ email });
    if (!user) return res.status(400).json({ msg: 'Invalid credentials' });

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) return res.status(400).json({ msg: 'Invalid credentials' });

    const payload = { user: { id: user.id } };
    jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: '7d' }, (err, token) => {
      if (err) throw err;
      res.json({ token });
    });
  } catch (err) {
    console.error(err.message);
    res.status(500).send('Server error');
  }
});

// @route   GET /api/auth/user
router.get('/user', auth, async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select('-password');
    res.json(user);
  } catch (err) {
    console.error(err.message);
    res.status(500).send('Server error');
  }
});

// @route   PUT /api/auth/preferences
router.put('/preferences', auth, async (req, res) => {
  try {
    const user = await User.findById(req.user.id);
    if (req.body.rolePreference === 'interviewer' && !canInterview(user)) return res.status(400).json({ msg: 'Add your company, designation and years of experience before interviewing.' });
    user.preferences = req.body;
    await user.save();
    res.json(user.preferences);
  } catch (err) {
    console.error(err.message);
    res.status(500).send('Server error');
  }
});

router.put('/interviewer-profile', auth, async (req, res) => {
  try {
    const { company, designation, yearsExperience } = req.body;
    if (typeof company !== 'string' || !company.trim() || company.trim().length > 120 || typeof designation !== 'string' || !designation.trim() || designation.trim().length > 120 || typeof yearsExperience !== 'number' || !Number.isFinite(yearsExperience) || yearsExperience < 0 || yearsExperience > 70) return res.status(400).json({ msg: 'Enter a company, designation and valid years of experience.' });
    const user = await User.findByIdAndUpdate(req.user.id, { $set: { interviewerProfile: { company: company.trim(), designation: designation.trim(), yearsExperience } } }, { new: true, runValidators: true }).select('-password');
    if (!user) return res.status(404).json({ msg: 'User not found' });
    res.json(user);
  } catch (err) { console.error(err.message); res.status(500).json({ msg: 'Unable to save interviewer details.' }); }
});

// @route   PUT /api/auth/profile
// @desc    Update user profile (college, degree, branch, year, graduationYear)
router.put('/profile', auth, async (req, res) => {
  try {
    const { college, degree, branch, year, graduationYear } = req.body;
    const updateFields = {};
    if (college !== undefined) updateFields.college = college;
    if (degree !== undefined) updateFields.degree = degree;
    if (branch !== undefined) updateFields.branch = branch;
    if (year !== undefined) updateFields.year = year;
    if (graduationYear !== undefined) updateFields.graduationYear = graduationYear;

    const user = await User.findByIdAndUpdate(
      req.user.id,
      { $set: updateFields },
      { new: true }
    ).select('-password');

    res.json(user);
  } catch (err) {
    console.error(err.message);
    res.status(500).send('Server error');
  }
});

module.exports = router;
