'use strict';

const GENDERS = Object.freeze({
  MALE: 'male',
  FEMALE: 'female',
  PREFER_NOT_TO_SAY: 'prefer_not_to_say',
});

const FILTER_GENDERS = Object.freeze({
  EVERYONE: 'everyone',
  MALE: 'male',
  FEMALE: 'female',
});

const REPORT_CATEGORIES = Object.freeze({
  ib: { key: 'inappropriate_behavior', label: 'Inappropriate Behavior' },
  har: { key: 'harassment', label: 'Harassment' },
  spm: { key: 'spam', label: 'Spam' },
  im: { key: 'inappropriate_media', label: 'Inappropriate Media' },
});

const MENU_BUTTONS = Object.freeze({
  FIND_STRANGER: '🔍 Find a Stranger',
  FIND_BY_FILTER: '🎯 Find Someone by Filter',
  MY_CHAT: '💬 My Chat',
  MY_PROFILE: '👤 My Profile',
  SETTINGS: '⚙️ Settings',
  HELP: '❓ Help',
});

const CHAT_BUTTONS = Object.freeze({
  END_CHAT: '❌ End Chat',
  FIND_NEW: '🔄 Find New Partner',
  BLOCK_USER: '🚫 Block User',
  REPORT_USER: '⚠️ Report User',
  PARTNER_PROFILE: '👤 Anonymous Profile',
});

const SUPPORTED_MEDIA_TYPES = Object.freeze([
  'text',
  'photo',
  'video',
  'voice',
  'audio',
  'document',
  'sticker',
  'animation',
  'video_note',
]);

const PRIVACY_SENSITIVE_TYPES = Object.freeze([
  'contact',
  'location',
  'venue',
]);

const MIN_AGE = 18;
const MAX_AGE = 99;
const MAX_BIO_LENGTH = 200;
const MAX_REPORT_DESC_LENGTH = 500;
const MAX_UNIVERSITY_NAME_LENGTH = 120;

const PRIVACY_NOTICE =
  '🔒 <b>Privacy Notice:</b> Your anonymity is strictly protected <i>between matched students</i>—your Telegram username, ID, phone number, real name, and profile photo are never shared with partners. However, please remember that messages pass through Telegram and this bot server, so anonymity is not absolute from Telegram or platform administrators acting on safety reports.';

module.exports = {
  GENDERS,
  FILTER_GENDERS,
  REPORT_CATEGORIES,
  MENU_BUTTONS,
  CHAT_BUTTONS,
  SUPPORTED_MEDIA_TYPES,
  PRIVACY_SENSITIVE_TYPES,
  MIN_AGE,
  MAX_AGE,
  MAX_BIO_LENGTH,
  MAX_REPORT_DESC_LENGTH,
  MAX_UNIVERSITY_NAME_LENGTH,
  PRIVACY_NOTICE,
};