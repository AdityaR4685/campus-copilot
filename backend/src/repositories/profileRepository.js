import { getSupabaseAdmin } from '../config/supabase.js';
import { serviceUnavailable } from '../utils/errors.js';

export async function getOrCreateProfile(user) {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .maybeSingle();

  if (error) {
    throw serviceUnavailable(`Failed to load profile: ${error.message}`);
  }

  if (data) return data;

  const { data: created, error: insertErr } = await supabase
    .from('profiles')
    .insert({
      id: user.id,
      email: user.email || '',
      full_name: user.fullName || '',
    })
    .select('*')
    .single();

  if (insertErr) {
    throw serviceUnavailable(`Failed to initialize user profile: ${insertErr.message}`);
  }
  return created;
}

export async function updateProfile(userId, updates) {
  const supabase = getSupabaseAdmin();
  const payload = {};
  if (typeof updates.fullName === 'string') {
    payload.full_name = updates.fullName.trim().slice(0, 120);
  }
  if (typeof updates.studyGoal === 'string') {
    payload.study_goal = updates.studyGoal.trim().slice(0, 300);
  }
  if (
    typeof updates.preferredTheme === 'string' &&
    ['system', 'light', 'dark'].includes(updates.preferredTheme)
  ) {
    payload.preferred_theme = updates.preferredTheme;
  }

  const { data, error } = await supabase
    .from('profiles')
    .update(payload)
    .eq('id', userId)
    .select('*')
    .single();

  if (error) {
    throw serviceUnavailable(`Failed to update profile: ${error.message}`);
  }
  return data;
}
