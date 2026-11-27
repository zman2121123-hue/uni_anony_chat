'use strict';

const { Markup } = require('telegraf');
const { truncate } = require('../../utils/helpers');

function universitySelectKeyboard(universities, prefix = 'reg', includeBack = false) {
  const rows = universities.map((uni) => [
    Markup.button.callback(
      `${uni.is_verified ? '🏫' : '🎓'} ${truncate(uni.name, 42)}`,
      `${prefix}:u:${uni.id}`
    ),
  ]);

  rows.push([Markup.button.callback('➕ My University Isn’t Listed (Add It)', `${prefix}:u:add`)]);

  if (includeBack) {
    rows.push([Markup.button.callback('↩️ Cancel', `${prefix}:cancel`)]);
  }

  return Markup.inlineKeyboard(rows);
}

function genderKeyboard(prefix = 'reg', includeBack = true) {
  const rows = [
    [
      Markup.button.callback('👨 Male', `${prefix}:g:male`),
      Markup.button.callback('👩 Female', `${prefix}:g:female`),
    ],
    [Markup.button.callback('🙈 Prefer not to say', `${prefix}:g:prefer_not_to_say`)],
  ];

  if (includeBack) {
    rows.push([Markup.button.callback('⬅️ Back to University', `${prefix}:back:uni`)]);
  }

  return Markup.inlineKeyboard(rows);
}

function ageKeyboard(prefix = 'reg', includeBack = true) {
  const rows = [[Markup.button.callback('⏭ Skip Age', `${prefix}:age:skip`)]];
  if (includeBack) {
    rows.push([Markup.button.callback('⬅️ Back to Gender', `${prefix}:back:gender`)]);
  } else {
    rows.push([Markup.button.callback('↩️ Cancel', `${prefix}:cancel`)]);
  }
  return Markup.inlineKeyboard(rows);
}

function preferredGenderKeyboard(prefix = 'reg', includeBack = true) {
  const rows = [
    [Markup.button.callback('🌍 Everyone', `${prefix}:p:everyone`)],
    [
      Markup.button.callback('👨 Male', `${prefix}:p:male`),
      Markup.button.callback('👩 Female', `${prefix}:p:female`),
    ],
  ];

  if (includeBack) {
    rows.push([Markup.button.callback('⬅️ Back to Age', `${prefix}:back:age`)]);
  } else {
    rows.push([Markup.button.callback('↩️ Cancel', `${prefix}:cancel`)]);
  }
  return Markup.inlineKeyboard(rows);
}

function bioKeyboard(prefix = 'reg', includeBack = true) {
  const rows = [[Markup.button.callback('⏭ Skip Bio', `${prefix}:bio:skip`)]];
  if (includeBack) {
    rows.push([Markup.button.callback('⬅️ Back to Preference', `${prefix}:back:pref`)]);
  } else {
    rows.push([
      Markup.button.callback('🗑 Clear Bio', `${prefix}:bio:clear`),
      Markup.button.callback('↩️ Cancel', `${prefix}:cancel`),
    ]);
  }
  return Markup.inlineKeyboard(rows);
}

module.exports = {
  universitySelectKeyboard,
  genderKeyboard,
  ageKeyboard,
  preferredGenderKeyboard,
  bioKeyboard,
};