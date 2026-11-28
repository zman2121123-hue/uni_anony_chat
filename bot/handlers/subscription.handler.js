'use strict';

const subscriptionService = require('../../services/subscription.service');
const userService = require('../../services/user.service');
const config = require('../../config/env');
const { getAdminIds } = require('../../config/admin');
const { requireRegistered, requireAdmin } = require('../middleware/auth.middleware');
const {
  paywallKeyboard,
  paymentMethodKeyboard,
  cancelReceiptKeyboard,
  adminPaymentReviewKeyboard,
} = require('../keyboards/subscription.keyboard');
const { handleFindStranger } = require('./matching.handler');
const {
  escapeHtml,
  formatRelativeTime,
  isValidUUID,
  safeAnswerCb,
  safeEditOrReply,
  safeSendMessage,
} = require('../../utils/helpers');
const { card, cbBtn, inlineMenu, EFFECTS } = require('../../utils/ui');
const logger = require('../../utils/logger');

async function showSubscriptionPaywall(ctx) {
  const { priceEtb, durationDays } = config.subscription;
  const pending = await subscriptionService.getPendingPaymentForUser(ctx.state.user.id);

  if (pending) {
    return safeEditOrReply(
      ctx,
      [
        '⏳ <b>Payment Under Review</b>',
        '',
        card([
          `💳 <b>Method:</b> ${escapeHtml(pending.payment_method.toUpperCase())}`,
          `💰 <b>Amount:</b> ${pending.amount_etb} Birr`,
          `🕒 <b>Submitted:</b> ${formatRelativeTime(pending.created_at)}`,
        ]),
        '',
        'An admin will verify your receipt shortly. You will be notified here immediately once activated!',
      ].join('\n')
    );
  }

  return safeEditOrReply(
    ctx,
    [
      '💎 <b>Filter Pass — Premium Matching</b>',
      '',
      card([
        '🎯 <b>Filter by Gender</b> — Male, Female, or Everyone',
        '🏫 <b>Filter by University</b> — Match with students from any specific campus',
        '⚡ <b>Combined Filters</b> — e.g., Female students from Hawassa University',
        `💰 <b>Price:</b> <b>${priceEtb} Birr</b> for <b>${durationDays} days</b>`,
      ]),
      '',
      '<i>Random matching (🔍 Find a Stranger) remains 100% free forever.</i>',
    ].join('\n'),
    paywallKeyboard()
  );
}

async function notifyAdminsOfPayment(telegram, user, payment) {
  const adminIds = getAdminIds();
  if (adminIds.length === 0) return;

  const caption = [
    '💳 <b>New 70 Birr Subscription Payment</b>',
    '',
    `🆔 <b>Student:</b> <code>${escapeHtml(user.anon_id)}</code>`,
    `💰 <b>Amount:</b> ${payment.amount_etb} Birr (${payment.duration_days} days)`,
    `🏦 <b>Method:</b> ${escapeHtml(payment.payment_method.toUpperCase())}`,
    payment.transaction_ref
      ? `🧾 <b>Ref / Note:</b> <code>${escapeHtml(payment.transaction_ref)}</code>`
      : '🧾 <b>Ref / Note:</b> <i>See attached receipt</i>',
  ].join('\n');

  const keyboard = adminPaymentReviewKeyboard(payment.id);

  for (const adminId of adminIds) {
    try {
      if (payment.receipt_file_id && payment.receipt_file_type === 'photo') {
        await telegram.sendPhoto(adminId, payment.receipt_file_id, {
          caption,
          parse_mode: 'HTML',
          ...keyboard,
        });
      } else if (payment.receipt_file_id && payment.receipt_file_type === 'document') {
        await telegram.sendDocument(adminId, payment.receipt_file_id, {
          caption,
          parse_mode: 'HTML',
          ...keyboard,
        });
      } else {
        await safeSendMessage(telegram, adminId, caption, keyboard);
      }
    } catch (err) {
      logger.warn('Failed to push payment alert to admin', {
        adminId,
        message: err.message,
      });
    }
  }
}

async function handleSubscriptionMessage(ctx) {
  const user = ctx.state.user;
  if (user.state?.step !== 'sub_receipt') return false;

  const method = user.state?.data?.method || 'telebirr';
  const msg = ctx.message;

  let receiptFileId = null;
  let receiptFileType = null;
  let transactionRef = null;

  if (msg.photo && msg.photo.length > 0) {
    receiptFileId = msg.photo[msg.photo.length - 1].file_id;
    receiptFileType = 'photo';
    transactionRef = msg.caption ? msg.caption.trim() : null;
  } else if (msg.document) {
    receiptFileId = msg.document.file_id;
    receiptFileType = 'document';
    transactionRef = msg.caption ? msg.caption.trim() : null;
  } else if (msg.text && msg.text.trim().length >= 4) {
    receiptFileType = 'text';
    transactionRef = msg.text.trim();
  } else {
    await ctx.reply(
      '📸 Please send a <b>screenshot photo</b> of your payment receipt, or paste your <b>Transaction ID</b> (at least 4 characters).',
      { parse_mode: 'HTML', ...cancelReceiptKeyboard() }
    );
    return true;
  }

  const res = await subscriptionService.createPaymentRequest({
    userId: user.id,
    paymentMethod: method,
    transactionRef,
    receiptFileId,
    receiptFileType,
  });

  if (res.status === 'duplicate_ref') {
    await ctx.reply(
      '⚠️ That transaction reference has already been used. Please send a valid new payment receipt or tap Cancel.',
      cancelReceiptKeyboard()
    );
    return true;
  }

  ctx.state.user = await userService.clearUserState(user.id);

  if (res.status === 'already_pending') {
    await ctx.reply('⏳ You already have a pending payment under review. Please wait for verification.');
    return true;
  }

  await ctx.reply(
    [
      '✅ <b>Payment Proof Submitted!</b>',
      '',
      card([
        `💰 <b>Plan:</b> Filter Pass (${res.payment.amount_etb} Birr / ${res.payment.duration_days} Days)`,
        `🏦 <b>Method:</b> ${escapeHtml(method.toUpperCase())}`,
        '⏱ <b>Status:</b> Waiting for admin verification',
      ]),
      '',
      'You will receive an instant notification here as soon as your Filter Pass is activated!',
    ].join('\n'),
    { parse_mode: 'HTML' }
  );

  // Push receipt straight to admins in Telegram
  await notifyAdminsOfPayment(ctx.telegram, user, res.payment);
  return true;
}

async function renderAdminPendingPayments(ctx, page = 0) {
  const pageSize = 5;
  const { payments, total } = await subscriptionService.getPendingPayments(page, pageSize);

  const lines = [
    `💳 <b>Pending Filter Subscriptions (${total})</b>`,
    '',
  ];

  const rows = [];
  if (payments.length === 0) {
    lines.push('No pending payments right now.');
  } else {
    for (const p of payments) {
      const anon = p.user?.anon_id || 'Unknown';
      lines.push(
        `• <code>${escapeHtml(anon)}</code> — <b>${p.amount_etb} ETB</b> via ${escapeHtml(p.payment_method.toUpperCase())} (${formatRelativeTime(p.created_at)})`
      );
      rows.push([
        cbBtn(`Inspect ${anon} (${p.payment_method.toUpperCase()})`, `adm:pay:view:${p.id}`, 'primary'),
      ]);
    }
  }

  const nav = [];
  if (page > 0) nav.push(cbBtn('⬅️ Prev', `adm:pays:${page - 1}`));
  if ((page + 1) * pageSize < total) nav.push(cbBtn('Next ➡️', `adm:pays:${page + 1}`));
  if (nav.length) rows.push(nav);

  rows.push([cbBtn('⬅️ Admin Home', 'adm:home')]);
  return safeEditOrReply(ctx, lines.join('\n'), inlineMenu(rows));
}

function registerSubscriptionHandlers(bot) {
  bot.action('sub:start', requireRegistered, async (ctx) => {
    await safeAnswerCb(ctx);
    const { priceEtb, durationDays } = config.subscription;
    return safeEditOrReply(
      ctx,
      [
        `💳 <b>Choose Payment Method (${priceEtb} Birr / ${durationDays} Days)</b>`,
        '',
        'Select how you would like to pay:',
      ].join('\n'),
      paymentMethodKeyboard()
    );
  });

  bot.action(/^sub:m:(telebirr|cbe)$/, requireRegistered, async (ctx) => {
    await safeAnswerCb(ctx);
    const method = ctx.match[1];
    const { priceEtb, durationDays, telebirrNumber, telebirrName, cbeAccount, cbeName } =
      config.subscription;

    ctx.state.user = await userService.setUserState(ctx.state.user.id, {
      step: 'sub_receipt',
      data: { method },
    });

    const details =
      method === 'telebirr'
        ? [
            '📱 <b>Pay via Telebirr</b>',
            '',
            card([
              `💰 <b>Amount:</b> <code>${priceEtb}</code> Birr (${durationDays} days)`,
              `📞 <b>Telebirr Number:</b> <code>${escapeHtml(telebirrNumber)}</code>`,
              `👤 <b>Account Name:</b> ${escapeHtml(telebirrName)}`,
            ]),
          ]
        : [
            '🏦 <b>Pay via CBE Bank Transfer</b>',
            '',
            card([
              `💰 <b>Amount:</b> <code>${priceEtb}</code> Birr (${durationDays} days)`,
              `🔢 <b>CBE Account:</b> <code>${escapeHtml(cbeAccount)}</code>`,
              `👤 <b>Account Name:</b> ${escapeHtml(cbeName)}`,
            ]),
          ];

    return safeEditOrReply(
      ctx,
      [
        ...details,
        '',
        '📸 <b>Next Step:</b> After transferring, send a <b>screenshot of your receipt</b> here (or paste the <b>Transaction ID</b>).',
      ].join('\n'),
      cancelReceiptKeyboard()
    );
  });

  bot.action('sub:free', requireRegistered, async (ctx) => {
    await safeAnswerCb(ctx, 'Starting free random search...');
    return handleFindStranger(ctx);
  });

  bot.action('sub:cancel', requireRegistered, async (ctx) => {
    await safeAnswerCb(ctx, 'Cancelled.');
    ctx.state.user = await userService.clearUserState(ctx.state.user.id);
    return safeEditOrReply(ctx, '↩️ Subscription flow cancelled.');
  });

  // --- ADMIN PAYMENT VERIFICATION HANDLERS ---

  bot.action(/^adm:pays:(\d+)$/, requireAdmin, async (ctx) => {
    await safeAnswerCb(ctx);
    return renderAdminPendingPayments(ctx, Number.parseInt(ctx.match[1], 10));
  });

  bot.action(/^adm:pay:view:([0-9a-f-]{36})$/i, requireAdmin, async (ctx) => {
    await safeAnswerCb(ctx);
    const payment = await subscriptionService.getPaymentById(ctx.match[1]);
    if (!payment) {
      return ctx.reply('Payment request not found.');
    }

    const caption = [
      '💳 <b>Payment Receipt Inspection</b>',
      '',
      `🆔 <b>Student:</b> <code>${escapeHtml(payment.user?.anon_id || 'Unknown')}</code>`,
      `💰 <b>Amount:</b> ${payment.amount_etb} Birr (${payment.duration_days} days)`,
      `🏦 <b>Method:</b> ${escapeHtml(payment.payment_method.toUpperCase())}`,
      `🧾 <b>Ref:</b> ${payment.transaction_ref ? `<code>${escapeHtml(payment.transaction_ref)}</code>` : '<i>None</i>'}`,
      `📌 <b>Status:</b> ${escapeHtml(payment.status.toUpperCase())}`,
    ].join('\n');

    const kb = payment.status === 'pending' ? adminPaymentReviewKeyboard(payment.id) : undefined;

    if (payment.receipt_file_id && payment.receipt_file_type === 'photo') {
      return ctx.replyWithPhoto(payment.receipt_file_id, {
        caption,
        parse_mode: 'HTML',
        ...(kb || {}),
      });
    }
    if (payment.receipt_file_id && payment.receipt_file_type === 'document') {
      return ctx.replyWithDocument(payment.receipt_file_id, {
        caption,
        parse_mode: 'HTML',
        ...(kb || {}),
      });
    }
    return ctx.reply(caption, { parse_mode: 'HTML', ...(kb || {}) });
  });

  bot.action(/^adm:pay:ok:([0-9a-f-]{36})$/i, requireAdmin, async (ctx) => {
    const paymentId = ctx.match[1];
    if (!isValidUUID(paymentId)) return safeAnswerCb(ctx, 'Invalid payment ID.');

    const res = await subscriptionService.approvePayment(paymentId, ctx.from.id);
    if (res.status !== 'approved') {
      return safeAnswerCb(ctx, `Cannot approve (${res.status}).`, true);
    }

    const expiryDate = new Date(res.expires_at).toISOString().slice(0, 10);
    await safeAnswerCb(ctx, `Approved for ${res.user_anon_id}!`, true);

    try {
      await ctx.editMessageReplyMarkup({ inline_keyboard: [] });
    } catch {
      // ignore if message cannot be edited
    }
    await ctx.reply(
      `✅ Approved 30-day Filter Pass for <code>${escapeHtml(res.user_anon_id)}</code> (expires <b>${expiryDate}</b>).`,
      { parse_mode: 'HTML' }
    );

    // Notify student with confetti and a direct button to open Filters
    await safeSendMessage(
      ctx.telegram,
      Number(res.user_telegram_id),
      [
        '🎉 <b>Filter Pass Activated!</b>',
        '',
        card([
          '💎 <b>Plan:</b> Filter Pass (30 Days)',
          `📅 <b>Active Until:</b> <b>${expiryDate}</b>`,
          '🎯 You can now filter matches by Gender and University!',
        ]),
      ].join('\n'),
      {
        message_effect_id: EFFECTS.CONFETTI,
        ...inlineMenu([[cbBtn('🎯 Open Matching Filters Now', 'flt:open', 'success')]]),
      }
    );
  });

  bot.action(/^adm:pay:no:([0-9a-f-]{36})$/i, requireAdmin, async (ctx) => {
    const paymentId = ctx.match[1];
    if (!isValidUUID(paymentId)) return safeAnswerCb(ctx, 'Invalid payment ID.');

    const rejected = await subscriptionService.rejectPayment(paymentId, ctx.from.id);
    if (!rejected) {
      return safeAnswerCb(ctx, 'Already processed or not found.', true);
    }

    await safeAnswerCb(ctx, 'Payment rejected.', true);
    try {
      await ctx.editMessageReplyMarkup({ inline_keyboard: [] });
    } catch {
      // ignore
    }
    await ctx.reply(`❌ Rejected payment for <code>${escapeHtml(rejected.user?.anon_id || '')}</code>.`, {
      parse_mode: 'HTML',
    });

    if (rejected.user?.telegram_id) {
      await safeSendMessage(
        ctx.telegram,
        Number(rejected.user.telegram_id),
        '❌ <b>Payment Verification Failed</b>\n\nWe could not verify your payment receipt. Please double-check your transfer and try submitting a clear screenshot again via <b>🎯 Find Someone by Filter</b>.'
      );
    }
  });
}

module.exports = {
  registerSubscriptionHandlers,
  showSubscriptionPaywall,
  handleSubscriptionMessage,
};