'use strict';

const logger = require('../../utils/logger');
const { safeAnswerCb } = require('../../utils/helpers');

const WINDOW_MS = 10_000; // 10 seconds
const MAX_REQUESTS_PER_WINDOW = 20;
const CALLBACK_DEBOUNCE_MS = 700;

const userBuckets = new Map();
const recentCallbacks = new Map();

// Periodic cleanup to avoid unbounded memory growth
const cleanupInterval = setInterval(() => {
  const now = Date.now();
  for (const [key, timestamps] of userBuckets.entries()) {
    const active = timestamps.filter((t) => now - t < WINDOW_MS);
    if (active.length === 0) {
      userBuckets.delete(key);
    } else {
      userBuckets.set(key, active);
    }
  }
  for (const [key, timestamp] of recentCallbacks.entries()) {
    if (now - timestamp > CALLBACK_DEBOUNCE_MS * 4) {
      recentCallbacks.delete(key);
    }
  }
}, 60_000);
cleanupInterval.unref();

async function rateLimitMiddleware(ctx, next) {
  const telegramId = ctx.from?.id;
  if (!telegramId) return next();

  const now = Date.now();

  // Duplicate callback query protection
  if (ctx.callbackQuery) {
    const cbData = ctx.callbackQuery.data || '';
    const cbKey = `${telegramId}:${cbData}`;
    const lastCb = recentCallbacks.get(cbKey);

    if (lastCb && now - lastCb < CALLBACK_DEBOUNCE_MS) {
      await safeAnswerCb(ctx);
      return;
    }
    recentCallbacks.set(cbKey, now);
  }

  // Sliding window rate limiter
  const timestamps = (userBuckets.get(telegramId) || []).filter(
    (t) => now - t < WINDOW_MS
  );
  timestamps.push(now);
  userBuckets.set(telegramId, timestamps);

  if (timestamps.length > MAX_REQUESTS_PER_WINDOW) {
    logger.warn('Rate limit exceeded', { telegramId, count: timestamps.length });
    if (ctx.callbackQuery) {
      await safeAnswerCb(ctx, '⏳ You are tapping too fast. Slow down a bit.', true);
    } else if (timestamps.length === MAX_REQUESTS_PER_WINDOW + 1) {
      await ctx.reply('⏳ Slow down! You are sending messages too quickly. Please wait a few seconds.');
    }
    return;
  }

  return next();
}

module.exports = rateLimitMiddleware;