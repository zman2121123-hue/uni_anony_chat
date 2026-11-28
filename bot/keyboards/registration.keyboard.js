'use strict';

const { truncate } = require('../../utils/helpers');
const { cbBtn, inlineMenu } = require('../../utils/ui');

function universitySelectKeyboard(
  universities,
  prefix = 'reg',
  includeBack = false,
  { showMore = true } = {}
) {
  const rows = universities.map((uni) => [
    cbBtn(
      `${uni.is_verified ? '🏫' : '🎓'} ${truncate(uni.name, 42)}`,
      `${prefix}:u:${uni.id}`
    ),
  ]);

  if (showMore) {
    rows.push([
      cbBtn('📋 More Universities', `${prefix}:u:more:0`, 'primary'),
      cbBtn('➕ Add Mine', `${prefix}:u:add`, 'success'),
    ]);
  } else {
    rows.push([cbBtn('➕ Add My University', `${prefix}:u:add`, 'success')]);
  }

  if (includeBack) {
    rows.push([cbBtn('↩️ Cancel', `${prefix}:cancel`)]);
  }

  return inlineMenu(rows);
}

function moreUniversitiesKeyboard(
  universities,
  { page = 0, hasMore = false, prefix = 'reg', includeBack = false } = {}
) {
  const rows = universities.map((uni) => [
    cbBtn(
      `${uni.is_verified ? '🏫' : '🎓'} ${truncate(uni.name, 42)}`,
      `${prefix}:u:${uni.id}`
    ),
  ]);

  const navRow = [];
  if (page > 0) {
    navRow.push(cbBtn('⬅️ Prev', `${prefix}:u:more:${page - 1}`));
  }
  if (hasMore) {
    navRow.push(cbBtn('Next ➡️', `${prefix}:u:more:${page + 1}`));
  }
  if (navRow.length > 0) rows.push(navRow);

  rows.push([
    cbBtn('⬅️ Top 3', `${prefix}:u:top`),
    cbBtn('➕ Add Mine', `${prefix}:u:add`, 'success'),
  ]);

  if (includeBack) {
    rows.push([cbBtn('↩️ Cancel', `${prefix}:cancel`)]);
  }

  return inlineMenu(rows);
}

function genderKeyboard(prefix = 'reg', includeBack = true) {
  const rows = [
    [
      cbBtn('👨 Male', `${prefix}:g:male`, 'primary'),
      cbBtn('👩 Female', `${prefix}:g:female`, 'primary'),
    ],
    [cbBtn('🙈 Prefer not to say', `${prefix}:g:prefer_not_to_say`)],
  ];

  if (includeBack) {
    rows.push([cbBtn('⬅️ Back', `${prefix}:back:uni`)]);
  }

  return inlineMenu(rows);
}

function ageKeyboard(prefix = 'reg', includeBack = true) {
  const rows = [[cbBtn('⏭ Skip Age', `${prefix}:age:skip`)]];
  rows.push([
    includeBack
      ? cbBtn('⬅️ Back', `${prefix}:back:gender`)
      : cbBtn('↩️ Cancel', `${prefix}:cancel`),
  ]);
  return inlineMenu(rows);
}

function preferredGenderKeyboard(prefix = 'reg', includeBack = true) {
  const rows = [
    [cbBtn('🌍 Everyone', `${prefix}:p:everyone`, 'primary')],
    [
      cbBtn('👨 Male', `${prefix}:p:male`),
      cbBtn('👩 Female', `${prefix}:p:female`),
    ],
  ];

  rows.push([
    includeBack
      ? cbBtn('⬅️ Back', `${prefix}:back:age`)
      : cbBtn('↩️ Cancel', `${prefix}:cancel`),
  ]);
  return inlineMenu(rows);
}

function bioKeyboard(prefix = 'reg', includeBack = true) {
  const rows = [[cbBtn('⏭ Skip & Finish', `${prefix}:bio:skip`, 'success')]];
  if (includeBack) {
    rows.push([cbBtn('⬅️ Back', `${prefix}:back:pref`)]);
  } else {
    rows.push([
      cbBtn('🗑 Clear Bio', `${prefix}:bio:clear`, 'danger'),
      cbBtn('↩️ Cancel', `${prefix}:cancel`),
    ]);
  }
  return inlineMenu(rows);
}

module.exports = {
  universitySelectKeyboard,
  moreUniversitiesKeyboard,
  genderKeyboard,
  ageKeyboard,
  preferredGenderKeyboard,
  bioKeyboard,
};