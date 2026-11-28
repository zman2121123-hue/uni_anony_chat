'use strict';

// Free built-in Telegram animated message effects (supported for all bots in private chats)
const EFFECTS = Object.freeze({
  CONFETTI: '5046509860389126442', // 🎉
  FIRE: '5104841245755180586',     // 🔥
  THUMBS_UP: '5107584321108051014', // 👍
  HEART: '5159385139981059251',    // ❤️
});

/**
 * Create a styled InlineKeyboardButton.
 * style: 'primary' (blue) | 'success' (green) | 'danger' (red) | undefined (default)
 */
function cbBtn(text, callbackData, style) {
  const btn = { text, callback_data: callbackData };
  if (style) btn.style = style;
  return btn;
}

/**
 * Create a styled Reply KeyboardButton.
 * style: 'primary' (blue) | 'success' (green) | 'danger' (red) | undefined (default)
 */
function keyBtn(text, style) {
  const btn = { text };
  if (style) btn.style = style;
  return btn;
}

/**
 * Wrap rows into a Telegraf-compatible inline_keyboard extra object.
 */
function inlineMenu(rows) {
  return {
    reply_markup: {
      inline_keyboard: rows,
    },
  };
}

/**
 * Wrap rows into a Telegraf-compatible reply keyboard with placeholder text.
 */
function replyMenu(rows, placeholder = 'Choose an option below...') {
  return {
    reply_markup: {
      keyboard: rows,
      resize_keyboard: true,
      is_persistent: true,
      input_field_placeholder: placeholder,
    },
  };
}

/**
 * Render a tinted Telegram blockquote card.
 */
function card(lines, { expandable = false } = {}) {
  const body = Array.isArray(lines) ? lines.join('\n') : String(lines);
  return expandable
    ? `<blockquote expandable>${body}</blockquote>`
    : `<blockquote>${body}</blockquote>`;
}

/**
 * Visual step progress bar for registration (e.g., ■■■□□  Step 3/5)
 */
function progressBar(current, total) {
  const filled = '■'.repeat(current);
  const empty = '□'.repeat(Math.max(0, total - current));
  return `<code>${filled}${empty}</code>  <b>Step ${current} of ${total}</b>`;
}

module.exports = {
  EFFECTS,
  cbBtn,
  keyBtn,
  inlineMenu,
  replyMenu,
  card,
  progressBar,
};
