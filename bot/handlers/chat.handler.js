'use strict';

const chatService = require('../../services/chat.service');
const matchingService = require('../../services/matching.service');
const userService = require('../../services/user.service');
const { requireRegistered } = require('../middleware/auth.middleware');
const { handleFindStranger, handleCancelSearch } = require('./matching.handler');
const { startReportFlow } = require('./report.handler');
const { mainMenuKeyboard } = require('../keyboards/main.keyboard');
const {
  chatControlKeyboard,
  searchingKeyboard,
  confirmBlockKeyboard,
  recentPartnersKeyboard,
} = require('../keyboards/chat.keyboard');
const {
  MENU_BUTTONS,
  CHAT_BUTTONS,
  SUPPORTED_MEDIA_TYPES,
  PRIVACY_SENSITIVE_TYPES,
} = require('../../utils/constants');
const {
  escapeHtml,
  isValidUUID,
  safeAnswerCb,
  safeEditOrReply,
  safeSendMessage,
} = require('../../utils/helpers');
const logger = require('../../utils/logger');

function detectMessageType(message) {
  if (!message) return 'unknown';
  for (const type of SUPPORTED_MEDIA_TYPES) {
    if (message[type] !== undefined) return type;
  }
  for (const blocked of PRIVACY_SENSITIVE_TYPES) {
    if (message[blocked] !== undefined) return blocked;
  }
  return 'unsupported';
}

async function handleEndChat(ctx, { silentIfNotInChat = false } = {}) {
  const user = ctx.state.user;
  const result = await chatService.endConversation(user.id, 'user_ended');

  if (result.status !== 'ended') {
    if (!silentIfNotInChat) {
      // Also check if they are in the matching queue
      const wasSearching = await matchingService.cancelSearch(user.id);
      if (wasSearching) {
        await ctx.reply('❌ Search cancelled.', mainMenuKeyboard());
      } else {
        await ctx.reply('You are not currently in an active conversation.', mainMenuKeyboard());
      }
    }
    return false;
  }

  await ctx.reply(
    '❌ <b>Chat Ended.</b>\n\nYou can start a new anonymous conversation anytime using the menu below.',
    { parse_mode: 'HTML', ...mainMenuKeyboard() }
  );

  if (result.partner_telegram_id) {
    await safeSendMessage(
      ctx.telegram,
      result.partner_telegram_id,
      '👋 <b>Your chat partner has ended the conversation.</b>\n\nTap <b>🔍 Find a Stranger</b> whenever you are ready to meet someone new!',
      mainMenuKeyboard()
    );
  }

  return true;
}

async function handleFindNewPartner(ctx) {
  await handleEndChat(ctx, { silentIfNotInChat: true });
  return handleFindStranger(ctx);
}

async function handleShowPartnerProfile(ctx) {
  const user = ctx.state.user;
  const activeChat = await chatService.getActiveConversation(user.id);

  if (!activeChat) {
    return ctx.reply('You are not in an active conversation.', mainMenuKeyboard());
  }

  const p = activeChat.partner;
  const lines = [
    '👤 <b>Partner’s Anonymous Profile</b>',
    '',
    `🆔 <b>Anonymous ID:</b> <code>${escapeHtml(p.anon_id)}</code>`,
    `🏫 <b>University:</b> ${escapeHtml(p.university?.name || 'Not listed')}`,
    `📝 <b>Bio:</b> ${p.bio ? escapeHtml(p.bio) : 'No bio provided'}`,
    '',
    '<i>Personal Telegram details, exact age, and private registration preferences are never disclosed.</i>',
  ];

  return ctx.reply(lines.join('\n'), { parse_mode: 'HTML' });
}

async function handleMyChat(ctx) {
  const user = ctx.state.user;
  const activeChat = await chatService.getActiveConversation(user.id);

  if (activeChat) {
    return ctx.reply(
      `💬 <b>Active Conversation</b>\n\nYou are chatting anonymously with <b>${escapeHtml(activeChat.partner.anon_id)}</b>.\nMessages exchanged: <b>${activeChat.message_count}</b>\n\nJust type or send media to continue talking.`,
      { parse_mode: 'HTML', ...chatControlKeyboard() }
    );
  }

  const queueEntry = await matchingService.getQueueEntry(user.id);
  if (queueEntry) {
    return ctx.reply(
      '🔍 You are currently in the matching queue waiting for a compatible student.',
      searchingKeyboard()
    );
  }

  return ctx.reply(
    '💬 You don’t have an active chat right now.\n\nTap <b>🔍 Find a Stranger</b> or <b>🎯 Find Someone by Filter</b> to start chatting!',
    { parse_mode: 'HTML', ...mainMenuKeyboard() }
  );
}

async function handleBlockCurrentPartner(ctx) {
  const user = ctx.state.user;
  const activeChat = await chatService.getActiveConversation(user.id);

  if (!activeChat) {
    return ctx.reply('You are not currently in a chat.', mainMenuKeyboard());
  }

  return ctx.reply(
    `🚫 <b>Block ${escapeHtml(activeChat.partner.anon_id)}?</b>\n\nBlocking will immediately end this conversation and guarantee you are never matched with this student again.`,
    {
      parse_mode: 'HTML',
      ...confirmBlockKeyboard(activeChat.id),
    }
  );
}

async function handleRelayMessage(ctx) {
  const user = ctx.state.user;
  const activeChat = await chatService.getActiveConversation(user.id);

  if (!activeChat) {
    const queueEntry = await matchingService.getQueueEntry(user.id);
    if (queueEntry) {
      return ctx.reply(
        '⏳ Still searching for a partner... You will be notified as soon as a match is found.',
        searchingKeyboard()
      );
    }
    return ctx.reply(
      'You are not in a chat right now. Use the menu below to find a student to talk to!',
      mainMenuKeyboard()
    );
  }

  const msgType = detectMessageType(ctx.message);

  if (PRIVACY_SENSITIVE_TYPES.includes(msgType)) {
    return ctx.reply(
      '🔒 For your safety and anonymity, contacts and locations cannot be sent through anonymous chat.'
    );
  }

  if (!SUPPORTED_MEDIA_TYPES.includes(msgType)) {
    return ctx.reply(
      '⚠️ This message type is not supported in anonymous chat. You can send text, photos, videos, voice messages, audio files, documents, stickers, GIFs, and video notes.'
    );
  }

  const partnerTelegramId = activeChat.partner.telegram_id;

  try {
    // copyMessage relays message & media WITHOUT forwarding headers or exposing sender identity
    await ctx.telegram.copyMessage(
      partnerTelegramId,
      ctx.chat.id,
      ctx.message.message_id
    );

    // Record metadata only (no message content stored)
    chatService
      .recordMessageMetadata(activeChat.id, user.id, msgType)
      .catch((err) => logger.warn('Failed to log message metadata', { error: err }));
  } catch (err) {
    const code = err.response?.error_code;
    const desc = (err.response?.description || err.message || '').toLowerCase();

    // Partner blocked the bot or deleted their Telegram account
    if (
      code === 403 ||
      desc.includes('bot was blocked') ||
      desc.includes('user is deactivated') ||
      desc.includes('chat not found')
    ) {
      await chatService.endConversation(user.id, 'partner_unreachable');
      return ctx.reply(
        '👋 Your partner is no longer reachable and the conversation has ended.\n\nTap <b>🔍 Find a Stranger</b> to match with someone else!',
        { parse_mode: 'HTML', ...mainMenuKeyboard() }
      );
    }

    if (code === 429) {
      return ctx.reply('⏳ Telegram rate limit reached. Please wait a few seconds before sending more messages.');
    }

    if (desc.includes('too big') || desc.includes('file is too big')) {
      return ctx.reply('⚠️ That file exceeds Telegram’s bot transfer size limit.');
    }

    logger.error('Message relay error', {
      conversationId: activeChat.id,
      msgType,
      code,
      desc,
    });
    return ctx.reply('⚠️ Could not deliver your message right now. Please try again.');
  }
}

function registerChatHandlers(bot) {
  bot.hears(MENU_BUTTONS.MY_CHAT, requireRegistered, handleMyChat);
  bot.hears(CHAT_BUTTONS.END_CHAT, requireRegistered, (ctx) => handleEndChat(ctx));
  bot.hears(CHAT_BUTTONS.FIND_NEW, requireRegistered, handleFindNewPartner);
  bot.hears(CHAT_BUTTONS.PARTNER_PROFILE, requireRegistered, handleShowPartnerProfile);
  bot.hears(CHAT_BUTTONS.BLOCK_USER, requireRegistered, handleBlockCurrentPartner);
  bot.hears(CHAT_BUTTONS.REPORT_USER, requireRegistered, async (ctx) => {
    const activeChat = await chatService.getActiveConversation(ctx.state.user.id);
    if (!activeChat) {
      return ctx.reply('You are not in an active conversation.', mainMenuKeyboard());
    }
    return startReportFlow(ctx, activeChat.id, activeChat.partner.id);
  });

  bot.command('stop', requireRegistered, async (ctx) => {
    const ended = await handleEndChat(ctx, { silentIfNotInChat: true });
    if (!ended) {
      await handleCancelSearch(ctx);
    }
  });

  bot.command('next', requireRegistered, handleFindNewPartner);

  // Confirm blocking active chat partner
  bot.action(/^chat:blkcf:([0-9a-f-]{36})$/i, requireRegistered, async (ctx) => {
    const convId = ctx.match[1];
    if (!isValidUUID(convId)) return safeAnswerCb(ctx, 'Invalid request.');

    const user = ctx.state.user;
    const participation = await chatService.getConversationPartnerForUser(convId, user.id);
    if (!participation) {
      return safeAnswerCb(ctx, 'Conversation not found.', true);
    }

    await userService.blockUser(user.id, participation.partnerId);

    const endResult = await chatService.endConversation(user.id, 'user_blocked');

    await safeAnswerCb(ctx, 'User blocked permanently.');
    await safeEditOrReply(
      ctx,
      '🚫 <b>User Blocked.</b>\n\nYou will never be matched with this student again.'
    );
    await ctx.reply('Returned to main menu:', mainMenuKeyboard());

    if (endResult.status === 'ended' && endResult.partner_telegram_id) {
      await safeSendMessage(
        ctx.telegram,
        endResult.partner_telegram_id,
        '👋 <b>Your chat partner has ended the conversation.</b>\n\nTap <b>🔍 Find a Stranger</b> whenever you are ready to meet someone new!',
        mainMenuKeyboard()
      );
    }
  });

  // View recent partners to block or report past interactions
  bot.action('chat:recent', requireRegistered, async (ctx) => {
    await safeAnswerCb(ctx);
    const recent = await chatService.getRecentPartners(ctx.state.user.id, 5);
    if (recent.length === 0) {
      return safeEditOrReply(
        ctx,
        '🕘 <b>Recent Partners</b>\n\nYou have no ended conversations yet.',
        recentPartnersKeyboard([])
      );
    }

    return safeEditOrReply(
      ctx,
      '🕘 <b>Recent Partners</b>\n\nSelect a recent anonymous partner to permanently block or report:',
      recentPartnersKeyboard(recent)
    );
  });

  // Block a past partner from recent list
  bot.action(/^chat:blkrec:([0-9a-f-]{36})$/i, requireRegistered, async (ctx) => {
    const convId = ctx.match[1];
    if (!isValidUUID(convId)) return safeAnswerCb(ctx, 'Invalid request.');

    const user = ctx.state.user;
    const participation = await chatService.getConversationPartnerForUser(convId, user.id);
    if (!participation) {
      return safeAnswerCb(ctx, 'Conversation not found.', true);
    }

    await userService.blockUser(user.id, participation.partnerId);
    await safeAnswerCb(ctx, 'User blocked permanently.', true);
    return safeEditOrReply(
      ctx,
      '🚫 <b>Partner Blocked.</b>\n\nYou will never be matched with this student again.'
    );
  });

  bot.action('chat:dismiss', async (ctx) => {
    await safeAnswerCb(ctx, 'Cancelled.');
    try {
      await ctx.deleteMessage();
    } catch {
      // ignore if already deleted
    }
  });
}

module.exports = {
  registerChatHandlers,
  handleRelayMessage,
  handleEndChat,
  handleFindNewPartner,
};