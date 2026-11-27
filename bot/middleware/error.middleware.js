'use strict';

const logger = require('../../utils/logger');
const { safeAnswerCb } = require('../../utils/helpers');

async function errorMiddleware(ctx, next) {
  try {
    await next();
  } catch (err) {
    logger.error('Unhandled Telegram update error', {
      updateType: ctx.updateType,
      telegramId: ctx.from?.id,
      error: err,
    });

    await safeAnswerCb(ctx, 'Something went wrong. Please try again.', false);

    try {
      await ctx.reply(
        '⚠️ Something went wrong while processing your request. Please try again in a moment.'
      );
    } catch (replyErr) {
      logger.debug('Could not send error reply to user', { message: replyErr.message });
    }
  }
}

module.exports = errorMiddleware;