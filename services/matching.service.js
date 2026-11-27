'use strict';

const { supabase } = require('../config/supabase');
const { isValidUUID } = require('../utils/helpers');

async function attemptMatch(userId, { filterGender = 'everyone', filterUniversityId = null, useFilters = false } = {}) {
  if (!isValidUUID(userId)) throw new Error('Invalid user ID.');

  const safeUniId = isValidUUID(filterUniversityId) ? filterUniversityId : null;
  const safeGender = ['everyone', 'male', 'female'].includes(filterGender)
    ? filterGender
    : 'everyone';

  const { data, error } = await supabase.rpc('attempt_match', {
    p_user_id: userId,
    p_filter_gender: safeGender,
    p_filter_university_id: safeUniId,
    p_use_filters: Boolean(useFilters),
  });

  if (error) throw error;
  return data;
}

async function cancelSearch(userId) {
  if (!isValidUUID(userId)) return false;

  const { data, error } = await supabase
    .from('matching_queue')
    .delete()
    .eq('user_id', userId)
    .select('user_id');

  if (error) throw error;
  return Boolean(data && data.length > 0);
}

async function getQueueEntry(userId) {
  if (!isValidUUID(userId)) return null;
  const { data, error } = await supabase
    .from('matching_queue')
    .select('user_id, filter_gender, filter_university_id, use_filters, joined_at')
    .eq('user_id', userId)
    .maybeSingle();

  if (error) throw error;
  return data;
}

module.exports = {
  attemptMatch,
  cancelSearch,
  getQueueEntry,
};