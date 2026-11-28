'use strict';

const { CHAT_BUTTONS, REPORT_CATEGORIES } = require('../../utils/constants');
const { formatRelativeTime } = require('../../utils/helpers');
const { cbBtn, keyBtn, inlineMenu, replyMenu } = require('../../utils/ui');

function chatControlKeyboard() {
  return replyMenu(
    [
      [
        keyBtn(CHAT_BUTTONS.FIND_NEW, 'primary'),
        keyBtn(CHAT_BUTTONS.END_CHAT, 'danger'),
      ],
      [
        keyBtn(CHAT_BUTTONS.PARTNER_PROFILE),
        keyBtn(CHAT_BUTTONS.REPORT_USER),
      ],
      [keyBtn(CHAT_BUTTONS.BLOCK_USER, 'danger')],
    ],
    'Message your anonymous partner (text, photo, voice)...'
  );
}

function searchingKeyboard() {
  return inlineMenu([[cbBtn('❌ Cancel Search', 'match:cancel', 'danger')]]);
}

function confirmBlockKeyboard(conversationId) {
  return inlineMenu([
    [cbBtn('🚫 Yes, Block & End Chat', `chat:blkcf:${conversationId}`, 'danger')],
    [cbBtn('↩️ Cancel', 'chat:dismiss')],
  ]);
}

function recentPartnersKeyboard(recentList) {
  const rows = recentList.map((item) => [
    cbBtn(
      `🚫 Block ${item.partnerAnonId} (${formatRelativeTime(item.endedAt)})`,
      `chat:blkrec:${item.conversationId}`,
      'danger'
    ),
    cbBtn('⚠️ Report', `rep:rec:${item.conversationId}`),
  ]);
  rows.push([cbBtn('↩️ Back to Settings', 'prof:settings')]);
  return inlineMenu(rows);
}

function reportCategoryKeyboard() {
  const rows = Object.entries(REPORT_CATEGORIES).map(([code, info]) => [
    cbBtn(`⚠️ ${info.label}`, `rep:cat:${code}`),
  ]);
  rows.push([cbBtn('↩️ Cancel Report', 'rep:cancel')]);
  return inlineMenu(rows);
}

function reportSkipDescKeyboard() {
  return inlineMenu([
    [cbBtn('✅ Submit Without Description', 'rep:submit:skip', 'primary')],
    [cbBtn('↩️ Cancel Report', 'rep:cancel')],
  ]);
}

function postReportActionKeyboard(conversationId, isActive) {
  if (!isActive || !conversationId) return undefined;
  return inlineMenu([
    [cbBtn('🚫 Block Partner & End Chat', `chat:blkcf:${conversationId}`, 'danger')],
  ]);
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