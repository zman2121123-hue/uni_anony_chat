'use strict';

const { mainMenuKeyboard } = require('../keyboards/main.keyboard');
const { chatControlKeyboard } = require('../keyboards/chat.keyboard');
const { startRegistration } = require('./registration.handler');
const chatService = require('../../services/chat.service');
const userService = require('../../services/user.service');
const { MENU_BUTTONS, PRIVACY_NOTICE } = require('../../utils/constants');
const { escapeHtml, formatGender } = require('../../utils/helpers');
const { card } = require('../../utils/ui');

function buildHelpMessage() {
  return [
    '❓ <b>Anonymous University Chat — Help & Guide</b>',
    '',
    card([
      '1. 🔍 <b>Find a Stranger</b> — Matches you randomly using your preferred gender.',
      '2. 🎯 <b>Find Someone by Filter</b> — Combine gender and university filters.',
      '3. 💬 <b>Anonymous Messaging</b> — Send text, photos, videos, voice notes, stickers, GIFs & documents.',
      '4. 🛡 <b>Safety Controls</b> — End chats anytime, block permanently, or submit reports.',
    ]),
    '',
    '<b>Commands:</b>',
    '• /start — Start or open main menu',
    '• /menu — Refresh main menu buttons',
    '• /next — End chat and find a new partner',
    '• /stop — End current chat or cancel search',
    '• /cancel — Cancel an active input prompt',
    '• /help — Show this guide',
    '',
    card(PRIVACY_NOTICE, { expandable: true }),
  ].join('\n');
}

function registerStartHandlers(bot) {
  bot.start(async (ctx) => {
    const user = ctx.state.user;

    if (!user.registration_complete) {
      const welcome = [
        '🎓 <b>CampusAnon — Anonymous University Chat</b>',
        '',
        card([
          '✨ <b>Random & Filtered Matching</b> — Connect across campuses by university & gender',
          '💬 <b>Full Media Relay</b> — Text, photos, voice notes, stickers & videos',
          '🛡 <b>Zero Identity Leaks</b> — Your Telegram handle & ID stay hidden',
        ]),
        '',
        card(PRIVACY_NOTICE, { expandable: true }),
        '',
        '👇 Complete your quick <b>5-step student setup</b> below:',
      ].join('\n');

      await ctx.reply(welcome, { parse_mode: 'HTML' });
      return startRegistration(ctx);
    }

    // Clear any stale input state
    if (user.state && Object.keys(user.state).length > 0) {
      ctx.state.user = await userService.clearUserState(user.id);
    }

    const activeChat = await chatService.getActiveConversation(user.id);
    if (activeChat) {
      return ctx.reply(
        [
          '💬 <b>Active Anonymous Chat</b>',
          '',
          card([
            `🎭 <b>Partner:</b> <code>${escapeHtml(activeChat.partner.anon_id)}</code>`,
            'Send a message below to continue chatting, or use the chat controls.',
          ]),
        ].join('\n'),
        { parse_mode: 'HTML', ...chatControlKeyboard() }
      );
    }

    // <--- Replaced returning-user block starts here
    return ctx.reply(
      [
        `🎓 <b>CampusAnon</b>  •  <code>${escapeHtml(user.anon_id)}</code>`,
        '',
        card([
          `🏫 <b>Campus:</b> ${escapeHtml(user.university?.name || 'Not set')}`,
          `🤝 <b>Match Preference:</b> ${formatGender(user.preferred_gender)}`,
          '🟢 <b>Status:</b> Ready to chat',
        ]),
        '',
        '👇 Choose an action below to start connecting:',
      ].join('\n'),
      { parse_mode: 'HTML', ...mainMenuKeyboard() }
    );
  });

  bot.command('menu', async (ctx) => {
    const user = ctx.state.user;
    if (!user.registration_complete) {
      return startRegistration(ctx);
    }
    const activeChat = await chatService.getActiveConversation(user.id);
    if (activeChat) {
      return ctx.reply('💬 You are currently in an active chat:', chatControlKeyboard());
    }
    return ctx.reply('📋 Main Menu:', mainMenuKeyboard());
  });

  bot.command('help', async (ctx) => {
    return ctx.reply(buildHelpMessage(), { parse_mode: 'HTML' });
  });

  bot.hears(MENU_BUTTONS.HELP, async (ctx) => {
    return ctx.reply(buildHelpMessage(), { parse_mode: 'HTML' });
  });

  bot.command('cancel', async (ctx) => {
    const user = ctx.state.user;
    if (user.state && Object.keys(user.state).length > 0) {
      ctx.state.user = await userService.clearUserState(user.id);
      if (!user.registration_complete) {
        return ctx.reply(
          'Action cancelled. Send /start whenever you are ready to complete registration.'
        );
      }
      const activeChat = await chatService.getActiveConversation(user.id);
      return ctx.reply(
        '✅ Current action cancelled.',
        activeChat ? chatControlKeyboard() : mainMenuKeyboard()
      );
    }
    return ctx.reply('Nothing to cancel right now.');
  });

  bot.action('noop', async (ctx) => {
    await ctx.answerCbQuery();
  });
}

module.exports = {
  registerStartHandlers,
};