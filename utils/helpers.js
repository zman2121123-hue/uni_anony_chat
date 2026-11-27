'use strict';

const crypto = require('crypto');
const logger = require('./logger');

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function generateAnonId() {
  const randomHex = crypto.randomBytes(4).toString('hex').toUpperCase();
  return `STU-${randomHex}`;
}

function normalizeUniversityName(name) {
  return String(name || '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

function cleanDisplayText(text) {
  return String(text || '')
    .trim()
    .replace(/\s+/g, ' ');
}

function escapeHtml(value) {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function isValidUUID(value) {
  return typeof value === 'string' && UUID_REGEX.test(value);
}

function formatGender(gender) {
  switch (gender) {
    case 'male':
      return 'Male';
    case 'female':
      return 'Female';
    case 'prefer_not_to_say':
      return 'Prefer not to say';
    case 'everyone':
      return 'Everyone';
    default:
      return 'Not set';
  }
}

function formatReportCategory(category) {
  switch (category) {
    case 'inappropriate_behavior':
      return 'Inappropriate Behavior';
    case 'harassment':
      return 'Harassment';
    case 'spam':
      return 'Spam';
    case 'inappropriate_media':
      return 'Inappropriate Media';
    default:
      return 'Other';
  }
}

function formatRelativeTime(isoDate) {
  if (!isoDate) return 'recently';
  const diffMs = Date.now() - new Date(isoDate).getTime();
  const minutes = Math.max(1, Math.floor(diffMs / 60000));
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

function truncate(text, maxLen = 60) {
  const str = String(text || '');
  if (str.length <= maxLen) return str;
  return `${str.slice(0, maxLen - 1)}…`;
}

async function safeAnswerCb(ctx, text, showAlert = false) {
  if (!ctx.callbackQuery) return;
  try {
    await ctx.answerCbQuery(text, { show_alert: showAlert });
  } catch (err) {
    logger.debug('answerCbQuery ignored error', { message: err.message });
  }
}

async function safeEditOrReply(ctx, text, extra = {}) {
  const options = { parse_mode: 'HTML', ...extra };
  if (ctx.callbackQuery && ctx.callbackQuery.message) {
    try {
      return await ctx.editMessageText(text, options);
    } catch (err) {
      if (err.message && err.message.includes('message is not modified')) {
        return null;
      }
      logger.debug('editMessageText fallback to reply', { message: err.message });
    }
  }
  return ctx.reply(text, options);
}

async function safeSendMessage(telegram, chatId, text, extra = {}) {
  try {
    return await telegram.sendMessage(chatId, text, {
      parse_mode: 'HTML',
      ...extra,
    });
  } catch (err) {
    const description = err.response?.description || err.message || '';
    logger.warn('Failed to send direct message', {
      chatId,
      code: err.response?.error_code,
      description,
    });
    return null;
  }
}

module.exports = {
  generateAnonId,
  normalizeUniversityName,
  cleanDisplayText,
  escapeHtml,
  isValidUUID,
  formatGender,
  formatReportCategory,
  formatRelativeTime,
  truncate,
  safeAnswerCb,
  safeEditOrReply,
  safeSendMessage,
};