'use strict';

const { Markup } = require('telegraf');
const { CHAT_BUTTONS, REPORT_CATEGORIES } = require('../../utils/constants');
const { formatRelativeTime } = require('../../utils/helpers');

function chatControlKeyboard() {
  return Markup.keyboard([
    [CHAT_BUTTONS.END_CHAT, CHAT_BUTTONS.FIND_NEW],
    [CHAT_BUTTONS.PARTNER_PROFILE, CHAT_BUTTONS.REPORT_USER],
    [CHAT_BUTTONS.BLOCK_USER],
  ]).resize();
}

function searchingKeyboard() {
  return Markup.inlineKeyboard([
    [Markup.button.callback('❌ Cancel Search', 'match:cancel')],
  ]);
}

function confirmBlockKeyboard(conversationId) {
  return Markup.inlineKeyboard([
    [Markup.button.callback('🚫 Yes, Block & End Chat', `chat:blkcf:${conversationId}`)],
    [Markup.button.callback('↩️ Cancel', 'chat:dismiss')],
  ]);
}

function recentPartnersKeyboard(recentList) {
  const rows = recentList.map((item) => [
    Markup.button.callback(
      `🚫 Block ${item.partnerAnonId} (${formatRelativeTime(item.endedAt)})`,
      `chat:blkrec:${item.conversationId}`
    ),
    Markup.button.callback('⚠️ Report', `rep:rec:${item.conversationId}`),
  ]);
  rows.push([Markup.button.callback('↩️ Back to Settings', 'prof:settings')]);
  return Markup.inlineKeyboard(rows);
}

function reportCategoryKeyboard() {
  const rows = Object.entries(REPORT_CATEGORIES).map(([code, info]) => [
    Markup.button.callback(`⚠️ ${info.label}`, `rep:cat:${code}`),
  ]);
  rows.push([Markup.button.callback('↩️ Cancel Report', 'rep:cancel')]);
  return Markup.inlineKeyboard(rows);
}

function reportSkipDescKeyboard() {
  return Markup.inlineKeyboard([
    [Markup.button.callback('⏭ Submit Without Description', 'rep:submit:skip')],
    [Markup.button.callback('↩️ Cancel Report', 'rep:cancel')],
  ]);
}

function postReportActionKeyboard(conversationId, isActive) {
  const rows = [];
  if (isActive && conversationId) {
    rows.push([
      Markup.button.callback('🚫 Block Partner & End Chat', `chat:blkcf:${conversationId}`),
    ]);
  }
  return rows.length > 0 ? Markup.inlineKeyboard(rows) : undefined;
}

module.exports = {
  chatControlKeyboard,
  searchingKeyboard,
  confirmBlockKeyboard,
  recentPartnersKeyboard,
  reportCategoryKeyboard,
  reportSkipDescKeyboard,
  postReportActionKeyboard,
};