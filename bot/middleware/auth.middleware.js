'use strict';

const userService = require('../../services/user.service');
const { isAdmin } = require('../../config/admin');
const { safeAnswerCb } = require('../../utils/helpers');

async function authMiddleware(ctx, next) {
  if (!ctx.from || ctx.from.is_bot) {
    return;
  }

  // Enforce private chats only to protect student anonymity
  if (ctx.chat && ctx.chat.type !== 'private') {
    if (ctx.message?.text?.startsWith('/start')) {
      await ctx.reply(
        '🔒 For privacy, this bot only works in direct private chats. Please message me directly!'
      );
    }
    return;
  }

  const { user } = await userService.findOrCreateUser(ctx.from.id);
  ctx.state.user = user;
  ctx.state.isAdmin = isAdmin(ctx.from.id);

  // Fire-and-forget last_active update (throttled to >60s intervals)
  const lastActiveMs = user.last_active_at ? new Date(user.last_active_at).getTime() : 0;
  if (Date.now() - lastActiveMs > 60_000) {
    userService.touchLastActive(user.id).catch(() => {});
  }

  // Enforce ban status for non-admins
  if (user.is_banned && !ctx.state.isAdmin) {
    const reasonText = user.ban_reason
      ? `\n<b>Reason:</b> ${user.ban_reason}`
      : '';
    const msg = `🚫 Your access to this platform has been suspended.${reasonText}\n\nIf you believe this was a mistake, contact platform moderation.`;
    if (ctx.callbackQuery) {
      await safeAnswerCb(ctx, 'Your account is suspended.', true);
    } else {
      await ctx.reply(msg, { parse_mode: 'HTML' });
    }
    return;
  }

  return next();
}

async function requireRegistered(ctx, next) {
  const user = ctx.state.user;
  if (!user || !user.registration_complete) {
    const msg =
      '📋 Please complete your quick student registration first using /start.';
    if (ctx.callbackQuery) {
      await safeAnswerCb(ctx, 'Please complete registration first.', true);
    } else {
      await ctx.reply(msg);
    }
    return;
  }
  return next();
}

async function requireAdmin(ctx, next) {
  if (!ctx.from || !isAdmin(ctx.from.id)) {
    if (ctx.callbackQuery) {
      await safeAnswerCb(ctx, 'Unauthorized.', true);
    } else {
      await ctx.reply('⛔ You are not authorized to access this command.');
    }
    return;
  }
  return next();
}

module.exports = {
  authMiddleware,
  requireRegistered,
  requireAdmin,
};