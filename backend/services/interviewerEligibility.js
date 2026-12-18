function canInterview(user) {
  const profile = user?.interviewerProfile;
  return typeof profile?.company === 'string' && Boolean(profile.company.trim()) &&
    typeof profile?.designation === 'string' && Boolean(profile.designation.trim()) &&
    typeof profile?.yearsExperience === 'number' && Number.isFinite(profile.yearsExperience) &&
    profile.yearsExperience >= 0 && profile.yearsExperience <= 70;
}
module.exports = { canInterview };
