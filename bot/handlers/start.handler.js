'use strict';

const { mainMenuKeyboard } = require('../keyboards/main.keyboard');
const { chatControlKeyboard } = require('../keyboards/chat.keyboard');
const { startRegistration } = require('./registration.handler');
const chatService = require('../../services/chat.service');
const userService = require('../../services/user.service');
const { MENU_BUTTONS, PRIVACY_NOTICE } = require('../../utils/constants');
const { escapeHtml } = require('../../utils/helpers');

function buildHelpMessage() {
  return [
    '❓ <b>Anonymous University Chat — Help & Guide</b>',
    '',
    '<b>How It Works:</b>',
    '1. 🔍 <b>Find a Stranger</b> — Matches you with another available university student based on your preferred gender.',
    '2. 🎯 <b>Find Someone by Filter</b> — Combine specific gender and university filters.',
    '3. 💬 <b>Anonymous Messaging</b> — Send text, photos, videos, voice notes, audio, stickers, GIFs, video notes, and documents without exposing your identity.',
    '4. 🛡 <b>Safety Controls</b> — End chats anytime, block users permanently, or submit moderation reports.',
    '',
    '<b>Useful Commands:</b>',
    '• /start — Start or open main menu',
    '• /menu — Show main menu buttons',
    '• /next — End current chat and find a new partner',
    '• /stop — End current chat or cancel search',
    '• /cancel — Cancel any active input prompt',
    '• /help — Show this help guide',
    '',
    PRIVACY_NOTICE,
  ].join('\n');
}

function registerStartHandlers(bot) {
  bot.start(async (ctx) => {
    const user = ctx.state.user;

    if (!user.registration_complete) {
      const welcome = [
        '🎓 <b>Welcome to Anonymous University Chat!</b>',
        '',
        'Connect privately and anonymously with fellow university students across campuses.',
        '',
        '✨ <b>What you can do:</b>',
        '• Meet students randomly or filter by university & gender',
        '• Exchange text, photos, voice notes, stickers & media safely',
        '• Stay 100% anonymous to your chat partners',
        '',
        PRIVACY_NOTICE,
        '',
        'Let’s set up your anonymous student profile in <b>5 quick steps</b>!',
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
        `💬 Welcome back! You currently have an active anonymous chat with <b>${escapeHtml(activeChat.partner.anon_id)}</b>.\n\nSend a message to continue chatting, or use the controls below.`,
        { parse_mode: 'HTML', ...chatControlKeyboard() }
      );
    }

    return ctx.reply(
      `🎓 <b>Welcome back, ${escapeHtml(user.anon_id)}!</b>\n🏫 ${escapeHtml(user.university?.name || 'University not set')}\n\nChoose an option below to start connecting:`,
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

  // Safe handler for decorative/noop buttons
  bot.action('noop', async (ctx) => {
    await ctx.answerCbQuery();
  });
}

module.exports = {
  registerStartHandlers,
};