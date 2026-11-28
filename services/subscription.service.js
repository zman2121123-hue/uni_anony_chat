'use strict';

const { supabase } = require('../config/supabase');
const config = require('../config/env');
const { isValidUUID } = require('../utils/helpers');

function hasActiveSubscription(user) {
  if (!user || !user.subscription_expires_at) return false;
  return new Date(user.subscription_expires_at).getTime() > Date.now();
}

function formatSubscriptionExpiry(user) {
  if (!hasActiveSubscription(user)) return null;
  const expiresMs = new Date(user.subscription_expires_at).getTime();
  const daysLeft = Math.max(1, Math.ceil((expiresMs - Date.now()) / 86_400_000));
  const dateStr = new Date(expiresMs).toISOString().slice(0, 10);
  return { dateStr, daysLeft };
}

async function getPendingPaymentForUser(userId) {
  if (!isValidUUID(userId)) return null;
  const { data, error } = await supabase
    .from('payment_requests')
    .select('id, amount_etb, payment_method, status, created_at')
    .eq('user_id', userId)
    .eq('status', 'pending')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) throw error;
  return data;
}

async function createPaymentRequest({
  userId,
  paymentMethod,
  transactionRef = null,
  receiptFileId = null,
  receiptFileType = null,
}) {
  if (!isValidUUID(userId)) throw new Error('Invalid user ID.');

  const existingPending = await getPendingPaymentForUser(userId);
  if (existingPending) {
    return { status: 'already_pending', payment: existingPending };
  }

  const cleanRef = transactionRef ? String(transactionRef).trim().slice(0, 120) : null;

  // Reject already-approved duplicate transaction references
  if (cleanRef) {
    const { data: dup, error: dupErr } = await supabase
      .from('payment_requests')
      .select('id')
      .eq('status', 'approved')
      .ilike('transaction_ref', cleanRef)
      .maybeSingle();

    if (dupErr) throw dupErr;
    if (dup) {
      return { status: 'duplicate_ref' };
    }
  }

  const { data, error } = await supabase
    .from('payment_requests')
    .insert({
      user_id: userId,
      plan_code: 'filter_monthly',
      amount_etb: config.subscription.priceEtb,
      duration_days: config.subscription.durationDays,
      payment_method: paymentMethod,
      transaction_ref: cleanRef,
      receipt_file_id: receiptFileId,
      receipt_file_type: receiptFileType,
      status: 'pending',
    })
    .select('id, amount_etb, duration_days, payment_method, transaction_ref, receipt_file_id, receipt_file_type, created_at')
    .single();

  if (error) throw error;
  return { status: 'created', payment: data };
}

async function getPendingPayments(page = 0, pageSize = 5) {
  const from = page * pageSize;
  const to = from + pageSize - 1;

  const { data, count, error } = await supabase
    .from('payment_requests')
    .select(
      `
      id,
      amount_etb,
      duration_days,
      payment_method,
      transaction_ref,
      receipt_file_id,
      receipt_file_type,
      status,
      created_at,
      user:users!payment_requests_user_id_fkey(id, anon_id, telegram_id)
    `,
      { count: 'exact' }
    )
    .eq('status', 'pending')
    .order('created_at', { ascending: true })
    .range(from, to);

  if (error) throw error;
  return { payments: data || [], total: count || 0 };
}

async function getPaymentById(paymentId) {
  if (!isValidUUID(paymentId)) return null;
  const { data, error } = await supabase
    .from('payment_requests')
    .select(`
      id,
      amount_etb,
      duration_days,
      payment_method,
      transaction_ref,
      receipt_file_id,
      receipt_file_type,
      status,
      created_at,
      user:users!payment_requests_user_id_fkey(id, anon_id, telegram_id)
    `)
    .eq('id', paymentId)
    .maybeSingle();

  if (error) throw error;
  return data;
}

async function approvePayment(paymentId, adminTelegramId) {
  if (!isValidUUID(paymentId)) throw new Error('Invalid payment ID.');
  const { data, error } = await supabase.rpc('approve_payment_request', {
    p_payment_id: paymentId,
    p_admin_telegram_id: adminTelegramId,
  });

  if (error) throw error;
  return data;
}

async function rejectPayment(paymentId, adminTelegramId, reason = 'Receipt could not be verified') {
  if (!isValidUUID(paymentId)) throw new Error('Invalid payment ID.');

  const { data, error } = await supabase
    .from('payment_requests')
    .update({
      status: 'rejected',
      reviewed_by_telegram_id: adminTelegramId,
      rejection_reason: reason,
    })
    .eq('id', paymentId)
    .eq('status', 'pending')
    .select(`
      id,
      user_id,
      user:users!payment_requests_user_id_fkey(telegram_id, anon_id)
    `)
    .maybeSingle();

  if (error) throw error;
  return data;
}

module.exports = {
  hasActiveSubscription,
  formatSubscriptionExpiry,
  getPendingPaymentForUser,
  createPaymentRequest,
  getPendingPayments,
  getPaymentById,
  approvePayment,
  rejectPayment,
};