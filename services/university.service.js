'use strict';

const { supabase } = require('../config/supabase');
const { normalizeUniversityName, cleanDisplayText, isValidUUID } = require('../utils/helpers');
const { MAX_UNIVERSITY_NAME_LENGTH } = require('../utils/constants');

const FEATURED_UNIVERSITIES = [
  'hawassa university',
  'bahir dar university',
  'addis ababa university',
];

async function getPopularUniversities() {
  const { data, error } = await supabase
    .from('universities')
    .select('id, name, is_verified, normalized_name')
    .in('normalized_name', FEATURED_UNIVERSITIES);

  if (error) throw error;

  // Preserve exact button order: Hawassa -> Bahir Dar -> Addis Ababa
  return (data || []).sort(
    (a, b) =>
      FEATURED_UNIVERSITIES.indexOf(a.normalized_name) -
      FEATURED_UNIVERSITIES.indexOf(b.normalized_name)
  );
}
async function getOtherUniversities(page = 0, pageSize = 6) {
  const from = page * pageSize;
  const to = from + pageSize - 1;
  const excludedList = `(${FEATURED_UNIVERSITIES.map((n) => `"${n}"`).join(',')})`;

  const { data, count, error } = await supabase
    .from('universities')
    .select('id, name, is_verified', { count: 'exact' })
    .not('normalized_name', 'in', excludedList)
    .order('is_verified', { ascending: false })
    .order('name', { ascending: true })
    .range(from, to);

  if (error) throw error;
  const total = count || 0;
  return {
    universities: data || [],
    total,
    hasMore: to + 1 < total,
  };
}

async function searchUniversities(query, limit = 10) {
  const clean = normalizeUniversityName(query);
  if (!clean) return getPopularUniversities(limit);

  const sanitizedPattern = clean.replace(/[%_]/g, '');
  const { data, error } = await supabase
    .from('universities')
    .select('id, name, is_verified')
    .ilike('normalized_name', `%${sanitizedPattern}%`)
    .order('is_verified', { ascending: false })
    .order('name', { ascending: true })
    .limit(limit);

  if (error) throw error;
  return data || [];
}

async function getUniversityById(id) {
  if (!isValidUUID(id)) return null;
  const { data, error } = await supabase
    .from('universities')
    .select('id, name, is_verified')
    .eq('id', id)
    .maybeSingle();

  if (error) throw error;
  return data;
}

async function findOrCreateUniversity(rawName, isVerified = false) {
  const displayName = cleanDisplayText(rawName);
  if (displayName.length < 2 || displayName.length > MAX_UNIVERSITY_NAME_LENGTH) {
    throw new Error(
      `University name must be between 2 and ${MAX_UNIVERSITY_NAME_LENGTH} characters.`
    );
  }

  const normalized = normalizeUniversityName(displayName);

  // Check existing first to prevent duplicates
  const { data: existing, error: fetchError } = await supabase
    .from('universities')
    .select('id, name, is_verified')
    .eq('normalized_name', normalized)
    .maybeSingle();

  if (fetchError) throw fetchError;
  if (existing) {
    return { university: existing, created: false };
  }

  const { data: inserted, error: insertError } = await supabase
    .from('universities')
    .insert({
      name: displayName,
      normalized_name: normalized,
      is_verified: Boolean(isVerified),
    })
    .select('id, name, is_verified')
    .single();

  // Handle rare race condition on unique normalized_name
  if (insertError && insertError.code === '23505') {
    const { data: retryData, error: retryErr } = await supabase
      .from('universities')
      .select('id, name, is_verified')
      .eq('normalized_name', normalized)
      .single();
    if (retryErr) throw retryErr;
    return { university: retryData, created: false };
  }

  if (insertError) throw insertError;
  return { university: inserted, created: true };
}

async function listAllUniversities(page = 0, pageSize = 10) {
  const from = page * pageSize;
  const to = from + pageSize - 1;

  const { data, count, error } = await supabase
    .from('universities')
    .select('id, name, is_verified, created_at', { count: 'exact' })
    .order('is_verified', { ascending: true })
    .order('name', { ascending: true })
    .range(from, to);

  if (error) throw error;
  return { universities: data || [], total: count || 0 };
}

async function setUniversityVerified(id, isVerified) {
  if (!isValidUUID(id)) throw new Error('Invalid university ID.');
  const { data, error } = await supabase
    .from('universities')
    .update({ is_verified: Boolean(isVerified) })
    .eq('id', id)
    .select('id, name, is_verified')
    .single();

  if (error) throw error;
  return data;
}

async function deleteUniversity(id) {
  if (!isValidUUID(id)) throw new Error('Invalid university ID.');
  const { error } = await supabase
    .from('universities')
    .delete()
    .eq('id', id);

  if (error) throw error;
  return true;
}

module.exports = {
  getPopularUniversities,
  searchUniversities,
  getUniversityById,
  getOtherUniversities,
  findOrCreateUniversity,
  listAllUniversities,
  setUniversityVerified,
  deleteUniversity,
};