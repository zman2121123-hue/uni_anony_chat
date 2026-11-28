'use strict';

const { Markup } = require('telegraf');
const { MENU_BUTTONS } = require('../../utils/constants');
const { cbBtn, keyBtn, inlineMenu, replyMenu } = require('../../utils/ui');

function mainMenuKeyboard() {
  return replyMenu(
    [
      [
        keyBtn(MENU_BUTTONS.FIND_STRANGER, 'primary'),
        keyBtn(MENU_BUTTONS.FIND_BY_FILTER, 'primary'),
      ],
      [keyBtn(MENU_BUTTONS.MY_CHAT), keyBtn(MENU_BUTTONS.MY_PROFILE)],
      [keyBtn(MENU_BUTTONS.SETTINGS), keyBtn(MENU_BUTTONS.HELP)],
    ],
    'Tap Find a Stranger or choose a menu option...'
  );
}

function removeKeyboard() {
  return Markup.removeKeyboard();
}

function profileKeyboard() {
  return inlineMenu([
    [
      cbBtn('🏫 University', 'prof:edit:uni'),
      cbBtn('🤝 Preference', 'prof:edit:pref'),
    ],
    [
      cbBtn('🎂 Age', 'prof:edit:age'),
      cbBtn('📝 Edit Bio', 'prof:edit:bio'),
    ],
    [cbBtn('🎯 Configure Matching Filters', 'flt:open', 'primary')],
  ]);
}

function settingsKeyboard(notificationsEnabled) {
  const notifLabel = notificationsEnabled
    ? '🔔 Notifications: ON'
    : '🔕 Notifications: OFF';

  return inlineMenu([
    [
      cbBtn(
        notifLabel,
        'prof:toggle:notif',
        notificationsEnabled ? 'success' : undefined
      ),
    ],
    [cbBtn('🎯 Matching Filters', 'flt:open', 'primary')],
    [
      cbBtn('🚫 Blocked List', 'prof:blocks'),
      cbBtn('🕘 Recent Partners', 'chat:recent'),
    ],
    [cbBtn('🗑 Delete My Account', 'prof:del:ask', 'danger')],
  ]);
}

function deleteAccountConfirmKeyboard() {
  return inlineMenu([
    [cbBtn('⚠️ Yes, Permanently Delete', 'prof:del:confirm', 'danger')],
    [cbBtn('↩️ Keep My Account', 'prof:settings')],
  ]);
}

module.exports = {
  mainMenuKeyboard,
  removeKeyboard,
  profileKeyboard,
  settingsKeyboard,
  deleteAccountConfirmKeyboard,
};