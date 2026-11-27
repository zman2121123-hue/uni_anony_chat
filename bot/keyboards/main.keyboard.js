'use strict';

const { Markup } = require('telegraf');
const { MENU_BUTTONS } = require('../../utils/constants');

function mainMenuKeyboard() {
  return Markup.keyboard([
    [MENU_BUTTONS.FIND_STRANGER, MENU_BUTTONS.FIND_BY_FILTER],
    [MENU_BUTTONS.MY_CHAT, MENU_BUTTONS.MY_PROFILE],
    [MENU_BUTTONS.SETTINGS, MENU_BUTTONS.HELP],
  ]).resize();
}

function removeKeyboard() {
  return Markup.removeKeyboard();
}

function profileKeyboard() {
  return Markup.inlineKeyboard([
    [Markup.button.callback('🏫 Change University', 'prof:edit:uni')],
    [Markup.button.callback('🤝 Change Preferred Gender', 'prof:edit:pref')],
    [Markup.button.callback('🎂 Change Age', 'prof:edit:age')],
    [Markup.button.callback('📝 Edit Bio', 'prof:edit:bio')],
    [Markup.button.callback('🎯 Matching Filters', 'flt:open')],
  ]);
}

function settingsKeyboard(notificationsEnabled) {
  const notifLabel = notificationsEnabled
    ? '🔔 Notifications: ON (Tap to Disable)'
    : '🔕 Notifications: OFF (Tap to Enable)';

  return Markup.inlineKeyboard([
    [Markup.button.callback(notifLabel, 'prof:toggle:notif')],
    [Markup.button.callback('🎯 Configure Matching Filters', 'flt:open')],
    [Markup.button.callback('🚫 Manage Blocked Users', 'prof:blocks')],
    [Markup.button.callback('🕘 Block / Report Recent Partner', 'chat:recent')],
    [Markup.button.callback('🗑 Delete My Account', 'prof:del:ask')],
  ]);
}

function deleteAccountConfirmKeyboard() {
  return Markup.inlineKeyboard([
    [Markup.button.callback('⚠️ Yes, Permanently Delete My Account', 'prof:del:confirm')],
    [Markup.button.callback('↩️ Cancel', 'prof:settings')],
  ]);
}

module.exports = {
  mainMenuKeyboard,
  removeKeyboard,
  profileKeyboard,
  settingsKeyboard,
  deleteAccountConfirmKeyboard,
};