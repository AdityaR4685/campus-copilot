import { getOrCreateProfile, updateProfile } from '../repositories/profileRepository.js';
import { badRequest } from '../utils/errors.js';

export async function getMe(req, res) {
  const profile = await getOrCreateProfile(req.user);
  res.json({
    user: {
      id: req.user.id,
      email: req.user.email,
      fullName: profile.full_name,
      studyGoal: profile.study_goal,
      preferredTheme: profile.preferred_theme,
      createdAt: profile.created_at,
    },
  });
}

export async function updateMe(req, res) {
  const { fullName, studyGoal, preferredTheme } = req.body || {};
  if (
    preferredTheme !== undefined &&
    !['system', 'light', 'dark'].includes(preferredTheme)
  ) {
    throw badRequest('preferredTheme must be one of: system, light, dark.');
  }

  await getOrCreateProfile(req.user);
  const updated = await updateProfile(req.user.id, {
    fullName,
    studyGoal,
    preferredTheme,
  });

  res.json({
    user: {
      id: updated.id,
      email: updated.email,
      fullName: updated.full_name,
      studyGoal: updated.study_goal,
      preferredTheme: updated.preferred_theme,
      updatedAt: updated.updated_at,
    },
  });
}
