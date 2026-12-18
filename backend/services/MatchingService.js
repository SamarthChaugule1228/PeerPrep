const mongoose = require('mongoose');
const User = require('../models/User');
const Session = require('../models/Session');
const MatchingRequest = require('../models/MatchingRequest');
const { canInterview } = require('./interviewerEligibility');

class MatchingService {
  static getOppositeRole(role) {
    if (role === 'candidate') return 'interviewer';
    if (role === 'interviewer') return 'candidate';
    return null;
  }

  static async findInterviewerMatch(request) {
    const oppositeRole = this.getOppositeRole(request.rolePreference);
    if (!oppositeRole) return null;
    const query = { _id: { $ne: request._id }, userId: { $ne: request.userId }, status: 'waiting', type: request.type,
      interviewType: request.interviewType, difficulty: request.difficulty, preferredLanguage: request.preferredLanguage, rolePreference: oppositeRole };
    if (request.type === 'scheduled') {
      query.scheduledStartTime = request.scheduledStartTime;
      query.scheduledEndTime = request.scheduledEndTime;
    }
    const matches = await MatchingRequest.find(query).sort({ createdAt: 1 }).limit(100);
    for (const match of matches) {
      const interviewerId = request.rolePreference === 'interviewer' ? request.userId : match.userId;
      if (canInterview(await User.findById(interviewerId).select('interviewerProfile'))) return match;
    }
    return null;
  }

  static async matchRequests(requestId1, requestId2, matchType = 'interviewer') {
    if (matchType !== 'interviewer' || String(requestId1) === String(requestId2)) return { error: 'Only candidate-interviewer matches are allowed' };
    const transaction = await mongoose.startSession();
    try {
      let createdSession;
      await transaction.withTransaction(async () => {
        const first = await MatchingRequest.findById(requestId1).session(transaction);
        const second = await MatchingRequest.findById(requestId2).session(transaction);
        if (!first || !second || first.status !== 'waiting' || second.status !== 'waiting' || first.userId.equals(second.userId) || this.getOppositeRole(first.rolePreference) !== second.rolePreference) throw new Error('Requests are not eligible for a candidate-interviewer match');
        if (first.type !== second.type || first.interviewType !== second.interviewType || first.difficulty !== second.difficulty || first.preferredLanguage !== second.preferredLanguage) throw new Error('Requests are not compatible');
        if (first.type === 'scheduled' && (+first.scheduledStartTime !== +second.scheduledStartTime || +first.scheduledEndTime !== +second.scheduledEndTime || first.scheduledStartTime <= new Date())) throw new Error('Scheduled times are not compatible');
        const interviewerId = first.rolePreference === 'interviewer' ? first.userId : second.userId;
        const interviewer = await User.findById(interviewerId).select('interviewerProfile').session(transaction);
        if (!canInterview(interviewer)) throw new Error('Interviewer profile is incomplete');
        [createdSession] = await Session.create([{
          participants: [{ user: first.userId, role: first.rolePreference }, { user: second.userId, role: second.rolePreference }],
          matchType: 'interviewer', language: first.preferredLanguage, interviewType: first.interviewType, difficulty: first.difficulty,
          isScheduled: first.type === 'scheduled', scheduledStartTime: first.scheduledStartTime, scheduledEndTime: first.scheduledEndTime
        }], { session: transaction });
        await MatchingRequest.updateOne({ _id: first._id, status: 'waiting' }, { $set: { status: 'matched', matchedWith: second.userId, matchType: 'interviewer', sessionId: createdSession._id } }, { session: transaction });
        await MatchingRequest.updateOne({ _id: second._id, status: 'waiting' }, { $set: { status: 'matched', matchedWith: first.userId, matchType: 'interviewer', sessionId: createdSession._id } }, { session: transaction });
      });
      return { session: createdSession, request1: await MatchingRequest.findById(requestId1), request2: await MatchingRequest.findById(requestId2) };
    } catch (err) { console.error('Error matching requests:', err.message); return { error: err.message }; }
    finally { await transaction.endSession(); }
  }

  static async matchInstantInterview(requestId) {
    const request = await MatchingRequest.findById(requestId);
    if (!request || request.status !== 'waiting' || request.type !== 'instant') return { error: 'Invalid instant request' };
    const match = await this.findInterviewerMatch(request);
    if (!match) return { matched: false, message: 'Waiting for a compatible candidate or interviewer' };
    const result = await this.matchRequests(requestId, match._id);
    return result.error ? result : { matched: true, matchType: 'interviewer', result };
  }

  // Legacy callers are intentionally prevented from creating peer fallback matches.
  static async applyInstantFallback() { return { success: false, message: 'Waiting for an opposite-role match' }; }
  static async applyScheduledFallback() { return { success: false, message: 'Waiting for an opposite-role match' }; }
  static async findCandidateMatch() { return null; }

  static async cancelRequest(requestId) {
    const result = await MatchingRequest.updateOne({ _id: requestId, status: 'waiting' }, { status: 'cancelled', expiredAt: new Date() });
    return result.modifiedCount === 1;
  }

  static async expireOldRequests(maxWaitSeconds = 3600) {
    return MatchingRequest.updateMany({ type: 'instant', status: 'waiting', createdAt: { $lt: new Date(Date.now() - maxWaitSeconds * 1000) } }, { status: 'expired', expiredAt: new Date() });
  }
}
module.exports = MatchingService;
