'use strict';

const config = require('./env');

function isAdmin(telegramId) {
  if (telegramId === null || telegramId === undefined) return false;
  return config.adminTelegramIds.has(Number(telegramId));
}

function getAdminIds() {
  return Array.from(config.adminTelegramIds);
}

module.exports = {
  isAdmin,
  getAdminIds,
};