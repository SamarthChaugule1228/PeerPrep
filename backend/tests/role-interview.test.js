const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const express = require('express');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Session = require('../models/Session');
const Question = require('../models/Question');
const MatchingRequest = require('../models/MatchingRequest');
const MatchingService = require('../services/MatchingService');
const { initSocket } = require('../socket/socket');

const uri = process.env.ROLE_TEST_MONGO_URI;
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const next = (socket, event) => new Promise((resolve, reject) => {
  const timer = setTimeout(() => { socket.off(event, handler); reject(new Error(`Timed out waiting for ${event}`)); }, 5000);
  function handler(data) { clearTimeout(timer); resolve(data); }
  socket.once(event, handler);
});

test('role matching, room permissions and feedback flow', { skip: !uri, timeout: 30000 }, async () => {
  const { io: connect } = require('../../frontend/node_modules/socket.io-client');
  process.env.JWT_SECRET = 'isolated-role-flow-test';
  await mongoose.connect(uri);
  const app = express(); app.use(express.json());
  app.use('/api/auth', require('../routes/auth'));
  app.use('/api/feedback', require('../routes/feedback'));
  app.use('/api/matching', require('../routes/matching'));
  const server = http.createServer(app);
  const socketServer = initSocket(server);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const sockets = [];
  const tag = new mongoose.Types.ObjectId().toString();
  try {
    const users = await User.create(['Candidate', 'Candidate2', 'Interviewer', 'Unqualified', 'Interviewer2'].map((name, i) => ({ name, email: `${tag}-${i}@example.test`, password: 'test-password', ...([2, 4].includes(i) ? { interviewerProfile: { company: 'Example', designation: 'Engineer', yearsExperience: 3 } } : {}) })));
    const tokens = users.map(user => jwt.sign({ user: { id: String(user._id) } }, process.env.JWT_SECRET));
    const request = async (index, path, method = 'GET', body) => { const response = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', 'x-auth-token': tokens[index] }, ...(body ? { body: JSON.stringify(body) } : {}) }); return { status: response.status, data: await response.json() }; };
    const prefs = { interviewType: 'DSA', difficulty: 'Intermediate', preferredLanguage: 'Python', identityPreference: 'Named' };
    assert.equal((await request(3, '/api/matching/instant', 'POST', { ...prefs, rolePreference: 'interviewer' })).status, 400);
    assert.equal((await request(3, '/api/matching/instant', 'POST', { ...prefs, rolePreference: 'candidate' })).status, 200);
    assert.equal((await request(3, '/api/auth/interviewer-profile', 'PUT', { company: '', designation: 'Engineer', yearsExperience: 2 })).status, 400);
    assert.equal((await request(3, '/api/auth/interviewer-profile', 'PUT', { company: 'Example', designation: 'Engineer', yearsExperience: 2 })).status, 200);
    assert.equal((await request(3, '/api/matching/instant', 'POST', { ...prefs, rolePreference: 'interviewer' })).status, 200);
    const first = await MatchingRequest.create({ ...prefs, userId: users[0]._id, type: 'instant', rolePreference: 'candidate' });
    const second = await MatchingRequest.create({ ...prefs, userId: users[1]._id, type: 'instant', rolePreference: 'candidate' });
    assert.ok((await MatchingService.matchRequests(first._id, second._id)).error);
    const interviewerRequest = await MatchingRequest.create({ ...prefs, userId: users[2]._id, type: 'instant', rolePreference: 'interviewer' });
    const interviewerRequest2 = await MatchingRequest.create({ ...prefs, userId: users[4]._id, type: 'instant', rolePreference: 'interviewer' });
    assert.ok((await MatchingService.matchRequests(interviewerRequest._id, interviewerRequest2._id)).error);
    const result = await MatchingService.matchRequests(first._id, interviewerRequest._id);
    assert.ok(result.session, result.error);
    assert.deepEqual(result.session.participants.map(p => p.role).sort(), ['candidate', 'interviewer']);
    const start = new Date(Date.now() + 3600000), end = new Date(Date.now() + 7200000);
    const scheduled = await MatchingRequest.create([0, 2].map(index => ({ ...prefs, userId: users[index]._id, type: 'scheduled', rolePreference: index === 0 ? 'candidate' : 'interviewer', scheduledDate: start, scheduledStartTime: start, scheduledEndTime: end })));
    assert.ok((await MatchingService.matchRequests(scheduled[0]._id, scheduled[1]._id)).session);
    for (const index of [0, 1, 2]) {
      const socket = connect(base, { auth: { token: tokens[index] }, transports: ['websocket'] }); sockets.push(socket); await next(socket, 'connect');
    }
    const [candidate, candidate2, interviewer] = sockets;
    let sameRoleMatched = false; candidate.on('matched', () => { sameRoleMatched = true; });
    candidate.emit('find-peer', { ...prefs, rolePreference: 'candidate' });
    candidate2.emit('find-peer', { ...prefs, rolePreference: 'candidate' });
    await wait(300); assert.equal(sameRoleMatched, false);
    const candidateMatch = next(candidate, 'matched'); const interviewerMatch = next(interviewer, 'matched');
    interviewer.emit('find-peer', { ...prefs, rolePreference: 'interviewer' });
    const match = await candidateMatch; assert.equal(match.role, 'candidate'); assert.equal((await interviewerMatch).role, 'interviewer');
    candidate2.emit('cancel-search');
    const sessionId = String(match.sessionId);
    const cData = next(candidate, 'session-data'); candidate.emit('join-room', sessionId);
    assert.equal((await cData).role, 'candidate');
    const iData = next(interviewer, 'session-data'); interviewer.emit('join-room', sessionId);
    const interviewerData = await iData;
    assert.equal(interviewerData.role, 'interviewer'); assert.equal(interviewerData.code, undefined);
    const question = await Question.create({ title: tag, statement: 'Find a path', topic: 'Graphs', difficulty: 'Intermediate', published: true });
    const update = next(candidate, 'question-update'); interviewer.emit('question-select', { sessionId, questionId: String(question._id) });
    assert.equal((await update).question, 'Find a path');
    candidate.emit('question-change', { sessionId, question: 'Unauthorized question' });
    interviewer.emit('code-change', { sessionId, code: 'unauthorized' });
    candidate.emit('code-change', { sessionId, code: 'candidate solution' });
    await wait(300);
    let saved = await Session.findById(sessionId);
    assert.equal(saved.question, 'Find a path'); assert.equal(saved.code, 'candidate solution');
    assert.equal((await request(2, '/api/feedback', 'POST', { sessionId, communication: 5, technical: 4, overall: 5 })).status, 400);
    let candidatePrompt = false; candidate.on('show-feedback', () => { candidatePrompt = true; });
    const ended = next(candidate, 'interview-ended'); const prompt = next(interviewer, 'show-feedback');
    candidate.emit('end-interview', { sessionId }); await ended; await prompt; await wait(100);
    assert.equal(candidatePrompt, false);
    assert.equal((await request(0, '/api/feedback', 'POST', { sessionId, communication: 5, technical: 4, overall: 5 })).status, 403);
    assert.equal((await request(2, '/api/feedback', 'POST', { sessionId, communication: 5, technical: 4, overall: 5, note: 'Great work' })).status, 200);
    const history = await request(0, '/api/feedback/history');
    assert.equal(history.data.find(item => item._id === sessionId).feedback.note, 'Great work');
    assert.equal((await request(2, '/api/feedback/history')).data.find(item => item._id === sessionId).feedback, null);
  } finally {
    sockets.forEach(socket => socket.disconnect());
    await new Promise(resolve => socketServer.close(resolve));
    await mongoose.disconnect();
  }
});
