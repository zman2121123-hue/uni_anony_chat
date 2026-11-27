'use strict';

const { supabase } = require('../config/supabase');
const userService = require('./user.service');
const chatService = require('./chat.service');
const matchingService = require('./matching.service');
const { isValidUUID } = require('../utils/helpers');

async function getDashboardStats() {
  const { data, error } = await supabase.rpc('get_admin_dashboard_stats');
  if (error) throw error;
  return data;
}

async function logAdminAction({
  adminTelegramId,
  actionType,
  targetUserId = null,
  targetReportId = null,
  details = {},
}) {
  const { error } = await supabase.from('admin_actions').insert({
    admin_telegram_id: adminTelegramId,
    action_type: actionType,
    target_user_id: isValidUUID(targetUserId) ? targetUserId : null,
    target_report_id: isValidUUID(targetReportId) ? targetReportId : null,
    details,
  });

  if (error) throw error;
}

async function banUser(targetUserId, adminTelegramId, reason = 'Violation of community guidelines') {
  if (!isValidUUID(targetUserId)) throw new Error('Invalid target user ID.');

  // End any active chat and remove from matching queue
  const endResult = await chatService.endConversation(targetUserId, 'partner_banned');
  await matchingService.cancelSearch(targetUserId);

  const updated = await userService.updateUser(targetUserId, {
    is_banned: true,
    ban_reason: reason,
    banned_at: new Date().toISOString(),
    state: {},
  });

  await logAdminAction({
    adminTelegramId,
    actionType: 'ban_user',
    targetUserId,
    details: { reason },
  });

  return {
    user: updated,
    partnerTelegramId:
      endResult && endResult.status === 'ended' ? endResult.partner_telegram_id : null,
  };
}

async function unbanUser(targetUserId, adminTelegramId) {
  if (!isValidUUID(targetUserId)) throw new Error('Invalid target user ID.');

  const updated = await userService.updateUser(targetUserId, {
    is_banned: false,
    ban_reason: null,
    banned_at: null,
  });

  await logAdminAction({
    adminTelegramId,
    actionType: 'unban_user',
    targetUserId,
  });

  return updated;
}

async function lookupUser(query) {
  const clean = String(query || '').trim();
  if (!clean) return null;

  if (/^\d+$/.test(clean)) {
    return userService.getUserByTelegramId(Number(clean));
  }
  if (isValidUUID(clean)) {
    return userService.getUserById(clean);
  }
  return userService.getUserByAnonId(clean);
}

async function getUserReportCount(userId) {
  if (!isValidUUID(userId)) return 0;
  const { count, error } = await supabase
    .from('reports')
    .select('id', { count: 'exact', head: true })
    .eq('reported_user_id', userId);

  if (error) throw error;
  return count || 0;
}

module.exports = {
  getDashboardStats,
  logAdminAction,
  banUser,
  unbanUser,
  lookupUser,
  getUserReportCount,
};