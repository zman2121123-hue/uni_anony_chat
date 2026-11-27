'use strict';

const { supabase } = require('../config/supabase');
const { isValidUUID } = require('../utils/helpers');
const { MAX_REPORT_DESC_LENGTH } = require('../utils/constants');

async function createReport({ reporterId, reportedUserId, conversationId, category, description = null }) {
  if (!isValidUUID(reporterId) || !isValidUUID(reportedUserId)) {
    throw new Error('Invalid reporter or reported user ID.');
  }

  const cleanDesc = description
    ? String(description).trim().slice(0, MAX_REPORT_DESC_LENGTH)
    : null;

  const { data, error } = await supabase
    .from('reports')
    .insert({
      reporter_id: reporterId,
      reported_user_id: reportedUserId,
      conversation_id: isValidUUID(conversationId) ? conversationId : null,
      category,
      description: cleanDesc,
      status: 'pending',
    })
    .select('id, category, status, created_at')
    .single();

  if (error) throw error;
  return data;
}

async function getReports({ status = 'pending', page = 0, pageSize = 5 } = {}) {
  const from = page * pageSize;
  const to = from + pageSize - 1;

  let query = supabase
    .from('reports')
    .select(
      `
      id,
      category,
      description,
      status,
      created_at,
      conversation_id,
      reporter:users!reports_reporter_id_fkey(id, anon_id),
      reported:users!reports_reported_user_id_fkey(
        id, anon_id, gender, is_banned,
        university:universities!users_university_id_fkey(name)
      )
    `,
      { count: 'exact' }
    )
    .order('created_at', { ascending: false })
    .range(from, to);

  if (status && status !== 'all') {
    query = query.eq('status', status);
  }

  const { data, count, error } = await query;
  if (error) throw error;
  return { reports: data || [], total: count || 0 };
}

async function getReportById(reportId) {
  if (!isValidUUID(reportId)) return null;

  const { data, error } = await supabase
    .from('reports')
    .select(`
      id,
      category,
      description,
      status,
      admin_notes,
      created_at,
      conversation_id,
      reporter:users!reports_reporter_id_fkey(id, anon_id),
      reported:users!reports_reported_user_id_fkey(
        id, anon_id, gender, age, is_banned, ban_reason,
        university:universities!users_university_id_fkey(name)
      )
    `)
    .eq('id', reportId)
    .maybeSingle();

  if (error) throw error;
  return data;
}

async function updateReportStatus(reportId, status, adminTelegramId, adminNotes = null) {
  if (!isValidUUID(reportId)) throw new Error('Invalid report ID.');

  const { data, error } = await supabase
    .from('reports')
    .update({
      status,
      reviewed_by_telegram_id: adminTelegramId,
      admin_notes: adminNotes,
    })
    .eq('id', reportId)
    .select('id, status, reported_user_id')
    .single();

  if (error) throw error;
  return data;
}

module.exports = {
  createReport,
  getReports,
  getReportById,
  updateReportStatus,
};