'use strict';

const { supabase } = require('../config/supabase');
const { generateAnonId, isValidUUID } = require('../utils/helpers');

const USER_SELECT = `
  id,
  telegram_id,
  anon_id,
  university_id,
  gender,
  age,
  preferred_gender,
  filter_gender,
  filter_university_id,
  bio,
  notifications_enabled,
  registration_complete,
  subscription_expires_at,
  is_banned,
  ban_reason,
  banned_at,
  state,
  last_active_at,
  created_at,
  university:universities!users_university_id_fkey(id, name),
  filter_university:universities!users_filter_university_id_fkey(id, name)
`;

async function getUserByTelegramId(telegramId) {
  const { data, error } = await supabase
    .from('users')
    .select(USER_SELECT)
    .eq('telegram_id', telegramId)
    .maybeSingle();

  if (error) throw error;
  return data;
}

async function getUserById(userId) {
  if (!isValidUUID(userId)) return null;
  const { data, error } = await supabase
    .from('users')
    .select(USER_SELECT)
    .eq('id', userId)
    .maybeSingle();

  if (error) throw error;
  return data;
}

async function getUserByAnonId(anonId) {
  const clean = String(anonId || '').trim().toUpperCase();
  if (!clean) return null;
  const { data, error } = await supabase
    .from('users')
    .select(USER_SELECT)
    .eq('anon_id', clean)
    .maybeSingle();

  if (error) throw error;
  return data;
}

async function findOrCreateUser(telegramId) {
  const existing = await getUserByTelegramId(telegramId);
  if (existing) {
    return { user: existing, isNew: false };
  }

  for (let attempt = 0; attempt < 5; attempt++) {
    const anonId = generateAnonId();
    const { data, error } = await supabase
      .from('users')
      .insert({
        telegram_id: telegramId,
        anon_id: anonId,
        state: {},
      })
      .select(USER_SELECT)
      .single();

    if (!error) {
      return { user: data, isNew: true };
    }

    // Handle concurrent creation for same telegram_id
    if (error.code === '23505') {
      const retryExisting = await getUserByTelegramId(telegramId);
      if (retryExisting) {
        return { user: retryExisting, isNew: false };
      }
      // Otherwise anon_id collision: retry loop
      continue;
    }

    throw error;
  }

  throw new Error('Failed to create unique anonymous profile.');
}

async function updateUser(userId, updates) {
  if (!isValidUUID(userId)) throw new Error('Invalid user ID.');
  const { data, error } = await supabase
    .from('users')
    .update(updates)
    .eq('id', userId)
    .select(USER_SELECT)
    .single();

  if (error) throw error;
  return data;
}

async function setUserState(userId, stateObj) {
  return updateUser(userId, { state: stateObj || {} });
}

async function clearUserState(userId) {
  return updateUser(userId, { state: {} });
}

async function touchLastActive(userId) {
  await supabase
    .from('users')
    .update({ last_active_at: new Date().toISOString() })
    .eq('id', userId);
}

async function blockUser(blockerId, blockedId) {
  if (!isValidUUID(blockerId) || !isValidUUID(blockedId)) {
    throw new Error('Invalid user IDs for block.');
  }
  if (blockerId === blockedId) {
    throw new Error('Cannot block yourself.');
  }

  const { error } = await supabase
    .from('blocked_users')
    .upsert(
      { blocker_id: blockerId, blocked_id: blockedId },
      { onConflict: 'blocker_id,blocked_id', ignoreDuplicates: true }
    );

  if (error) throw error;
  return true;
}

async function getBlockedUsers(blockerId) {
  const { data, error } = await supabase
    .from('blocked_users')
    .select(`
      id,
      blocked_id,
      created_at,
      blocked_user:users!blocked_users_blocked_id_fkey(id, anon_id)
    `)
    .eq('blocker_id', blockerId)
    .order('created_at', { ascending: false })
    .limit(20);

  if (error) throw error;
  return data || [];
}

async function unblockUser(blockerId, blockedId) {
  if (!isValidUUID(blockerId) || !isValidUUID(blockedId)) {
    throw new Error('Invalid user IDs for unblock.');
  }
  const { error } = await supabase
    .from('blocked_users')
    .delete()
    .eq('blocker_id', blockerId)
    .eq('blocked_id', blockedId);

  if (error) throw error;
  return true;
}

async function deleteUserAccount(userId) {
  if (!isValidUUID(userId)) throw new Error('Invalid user ID.');
  const { data, error } = await supabase.rpc('delete_user_account', {
    p_user_id: userId,
  });

  if (error) throw error;
  return data;
}

module.exports = {
  getUserByTelegramId,
  getUserById,
  getUserByAnonId,
  findOrCreateUser,
  updateUser,
  setUserState,
  clearUserState,
  touchLastActive,
  blockUser,
  getBlockedUsers,
  unblockUser,
  deleteUserAccount,
};