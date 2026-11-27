'use strict';

const { Markup } = require('telegraf');
const { formatGender, truncate } = require('../../utils/helpers');

function filterMenuKeyboard(user) {
  const genderText = formatGender(user.filter_gender || 'everyone');
  const uniText = user.filter_university?.name
    ? truncate(user.filter_university.name, 26)
    : 'Any University';

  return Markup.inlineKeyboard([
    [Markup.button.callback(`👤 Gender: ${genderText}`, 'flt:gender')],
    [Markup.button.callback(`🏫 University: ${uniText}`, 'flt:uni')],
    [Markup.button.callback('🚀 Start Filtered Search', 'match:filtered')],
    [Markup.button.callback('🔄 Reset Filters to Any', 'flt:reset')],
  ]);
}

function filterGenderKeyboard(currentGender) {
  const mark = (g) => (currentGender === g ? '✅ ' : '');
  return Markup.inlineKeyboard([
    [Markup.button.callback(`${mark('everyone')}🌍 Everyone`, 'flt:setg:everyone')],
    [
      Markup.button.callback(`${mark('male')}👨 Male`, 'flt:setg:male'),
      Markup.button.callback(`${mark('female')}👩 Female`, 'flt:setg:female'),
    ],
    [Markup.button.callback('⬅️ Back to Filters', 'flt:open')],
  ]);
}

function filterUniversityListKeyboard(universities, currentUniversityId) {
  const rows = [
    [
      Markup.button.callback(
        `${!currentUniversityId ? '✅ ' : ''}🌍 Any University`,
        'flt:setu:any'
      ),
    ],
  ];

  for (const uni of universities) {
    const selected = currentUniversityId === uni.id ? '✅ ' : '';
    rows.push([
      Markup.button.callback(
        `${selected}🏫 ${truncate(uni.name, 40)}`,
        `flt:setu:${uni.id}`
      ),
    ]);
  }

  rows.push([Markup.button.callback('🔍 Search University by Name', 'flt:uni:search')]);
  rows.push([Markup.button.callback('⬅️ Back to Filters', 'flt:open')]);
  return Markup.inlineKeyboard(rows);
}

module.exports = {
  filterMenuKeyboard,
  filterGenderKeyboard,
  filterUniversityListKeyboard,
};