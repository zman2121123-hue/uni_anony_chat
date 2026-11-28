const { card, EFFECTS } = require('../../utils/ui');
'use strict';

const matchingService = require('../../services/matching.service');
const userService = require('../../services/user.service');
const { requireRegistered } = require('../middleware/auth.middleware');
const { mainMenuKeyboard } = require('../keyboards/main.keyboard');
const { chatControlKeyboard, searchingKeyboard } = require('../keyboards/chat.keyboard');
const { MENU_BUTTONS } = require('../../utils/constants');
const {
  escapeHtml,
  formatGender,
  safeAnswerCb,
  safeSendMessage,
} = require('../../utils/helpers');

async function notifyMatchFound(ctx, matchResult) {
  const user = ctx.state.user;

  const userMsg = [
    '✨ <b>Match Found!</b>',
    '',
    card([
      `🎭 <b>Partner:</b> <code>${escapeHtml(matchResult.partner_anon_id)}</code>`,
      '💬 Send text, photos, voice notes, stickers, or videos.',
      '👤 Tap <b>Anonymous Profile</b> anytime to see their campus & bio.',
    ]),
  ].join('\n');

  await ctx.reply(userMsg, {
    parse_mode: 'HTML',
    message_effect_id: EFFECTS.CONFETTI,
    ...chatControlKeyboard(),
  });

  const partnerMsg = [
    '✨ <b>Match Found!</b>',
    '',
    card([
      `🎭 <b>Partner:</b> <code>${escapeHtml(user.anon_id)}</code>`,
      '💬 Send text, photos, voice notes, stickers, or videos.',
      '👤 Tap <b>Anonymous Profile</b> anytime to see their campus & bio.',
    ]),
  ].join('\n');

  await safeSendMessage(ctx.telegram, matchResult.partner_telegram_id, partnerMsg, {
    disable_notification: matchResult.partner_notifications_enabled === false,
    message_effect_id: EFFECTS.CONFETTI,
    ...chatControlKeyboard(),
  });
}

async function executeSearch(ctx, { filterGender, filterUniversityId, filterUniversityName, useFilters }) {
  const user = ctx.state.user;

  // Clear any non-chat input state
  if (user.state && Object.keys(user.state).length > 0) {
    ctx.state.user = await userService.clearUserState(user.id);
  }

  const result = await matchingService.attemptMatch(user.id, {
    filterGender,
    filterUniversityId,
    useFilters,
  });

  if (result.status === 'already_chatting') {
    return ctx.reply(
      '💬 You are already in an active conversation! End your current chat before searching for a new partner.',
      chatControlKeyboard()
    );
  }
  
  

  if (result.status === 'incomplete_profile') {
    return ctx.reply('📋 Please complete your profile first using /start.');
  }

  if (result.status === 'banned') {
    return ctx.reply('🚫 Your account is currently suspended.');
  }

  if (result.status === 'subscription_required') {
    const { showSubscriptionPaywall } = require('./subscription.handler');
    return showSubscriptionPaywall(ctx);
  }

  if (result.status === 'matched') {
    return notifyMatchFound(ctx, result);
  }

  // Queued state
  const genderLabel = formatGender(filterGender);
  const uniLabel = filterUniversityName ? escapeHtml(filterUniversityName) : 'Any University';

  return ctx.reply(
    [
      '🔍 <b>Searching for an available student...</b>',
      '',
      `• <b>Gender Filter:</b> ${genderLabel}`,
      `• <b>University Filter:</b> ${uniLabel}`,
      '',
      'You will be connected automatically as soon as a compatible student joins. You can cancel anytime below.',
    ].join('\n'),
    {
      parse_mode: 'HTML',
      ...searchingKeyboard(),
    }
  );
}

async function handleFindStranger(ctx) {
  const user = ctx.state.user;
  return executeSearch(ctx, {
    filterGender: user.preferred_gender || 'everyone',
    filterUniversityId: null,
    filterUniversityName: null,
    useFilters: false,
  });
}

async function handleStartFilteredSearch(ctx) {
  const user = ctx.state.user;
  return executeSearch(ctx, {
    filterGender: user.filter_gender || 'everyone',
    filterUniversityId: user.filter_university_id || null,
    filterUniversityName: user.filter_university?.name || null,
    useFilters: true,
  });
}

async function handleCancelSearch(ctx) {
  const user = ctx.state.user;
  const removed = await matchingService.cancelSearch(user.id);

  if (ctx.callbackQuery) {
    await safeAnswerCb(ctx, removed ? 'Search cancelled.' : 'You were not searching.');
  }

  if (removed) {
    return ctx.reply('❌ Search cancelled. You are back in the main menu.', mainMenuKeyboard());
  }
  return ctx.reply('You are not currently searching for a partner.', mainMenuKeyboard());
}

function registerMatchingHandlers(bot) {
  bot.hears(MENU_BUTTONS.FIND_STRANGER, requireRegistered, handleFindStranger);

  bot.action('match:filtered', requireRegistered, async (ctx) => {
    await safeAnswerCb(ctx, 'Starting filtered search...');
    return handleStartFilteredSearch(ctx);
  });

  bot.action('match:cancel', requireRegistered, handleCancelSearch);
}

module.exports = {
  registerMatchingHandlers,
  handleFindStranger,
  handleStartFilteredSearch,
  handleCancelSearch,
};