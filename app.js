const {
  registerSubscriptionHandlers,
  handleSubscriptionMessage,
} = require('./bot/handlers/subscription.handler');
'use strict';

const https = require('https');
const { Telegraf } = require('telegraf');

const config = require('./config/env');
const logger = require('./utils/logger');

const errorMiddleware = require('./bot/middleware/error.middleware');
const rateLimitMiddleware = require('./bot/middleware/rateLimit.middleware');
const { authMiddleware } = require('./bot/middleware/auth.middleware');

const { registerStartHandlers } = require('./bot/handlers/start.handler');
const {
  registerRegistrationHandlers,
  handleRegistrationText,
  startRegistration,
} = require('./bot/handlers/registration.handler');
const { registerMatchingHandlers } = require('./bot/handlers/matching.handler');
const { registerFilterHandlers, handleFilterText } = require('./bot/handlers/filter.handler');
const { registerProfileHandlers, handleProfileText } = require('./bot/handlers/profile.handler');
const { registerReportHandlers, handleReportText } = require('./bot/handlers/report.handler');
const { registerChatHandlers, handleRelayMessage } = require('./bot/handlers/chat.handler');
const { registerAdminHandlers, handleAdminText } = require('./bot/handlers/admin.handler');

function createBot() {
  const bot = new Telegraf(config.botToken);

  // Global Telegraf catch-all handler
  bot.catch((err, ctx) => {
    logger.error('Telegraf bot.catch intercepted error', {
      updateType: ctx?.updateType,
      telegramId: ctx?.from?.id,
      error: err,
    });
  });

  // 1. Core Middlewares (order matters)
  bot.use(errorMiddleware);
  bot.use(rateLimitMiddleware);
  bot.use(authMiddleware);

  // 2. Register feature handlers (commands, menu buttons, inline callbacks)
  registerStartHandlers(bot);
  registerRegistrationHandlers(bot);
  registerSubscriptionHandlers(bot);
  registerAdminHandlers(bot);
  registerMatchingHandlers(bot);
  registerFilterHandlers(bot);
  registerProfileHandlers(bot);
  registerReportHandlers(bot);
  registerChatHandlers(bot);

  // 3. Unified message router (handles stateful text inputs first, then anonymous chat relay)
  bot.on('message', async (ctx) => {
    const user = ctx.state.user;
    const step = user?.state?.step;

    // Stateful input flows take priority over chat relay
    if (step) {
      if (step.startsWith('reg_')) {
        const handled = await handleRegistrationText(ctx);
        if (handled) return;
      } else if (step.startsWith('edit_')) {
        const handled = await handleProfileText(ctx);
        if (handled) return;
      } else if (step.startsWith('filter_')) {
        const handled = await handleFilterText(ctx);
        if (handled) return;
      } else if (step.startsWith('report_')) {
        const handled = await handleReportText(ctx);
        if (handled) return;
      } else if (step.startsWith('admin_')) {
        const handled = await handleAdminText(ctx);
        if (handled) return;
      } else if (step.startsWith('sub_')) {
        const handled = await handleSubscriptionMessage(ctx);
        if (handled) return;
      }
    }

    // Enforce registration before chatting
    if (!user.registration_complete) {
      await ctx.reply('📋 Please finish setting up your anonymous profile first.');
      return startRegistration(ctx);
    }

    // Relay anonymous message or media to active chat partner
    return handleRelayMessage(ctx);
  });

  return bot;
}

module.exports = {
  createBot,
};                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  