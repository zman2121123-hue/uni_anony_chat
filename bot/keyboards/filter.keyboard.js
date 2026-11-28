'use strict';

const { formatGender, truncate } = require('../../utils/helpers');
const { cbBtn, inlineMenu } = require('../../utils/ui');

function filterMenuKeyboard(user) {
  const genderText = formatGender(user.filter_gender || 'everyone');
  const uniText = user.filter_university?.name
    ? truncate(user.filter_university.name, 24)
    : 'Any University';

  return inlineMenu([
    [cbBtn(`👤 Gender: ${genderText}`, 'flt:gender')],
    [cbBtn(`🏫 University: ${uniText}`, 'flt:uni')],
    [cbBtn('🚀 Start Filtered Search', 'match:filtered', 'success')],
    [cbBtn('🔄 Reset to Any', 'flt:reset')],
  ]);
}

function filterGenderKeyboard(currentGender) {
  const is = (g) => currentGender === g;
  return inlineMenu([
    [
      cbBtn(
        `${is('everyone') ? '✅ ' : ''}🌍 Everyone`,
        'flt:setg:everyone',
        is('everyone') ? 'primary' : undefined
      ),
    ],
    [
      cbBtn(
        `${is('male') ? '✅ ' : ''}👨 Male`,
        'flt:setg:male',
        is('male') ? 'primary' : undefined
      ),
      cbBtn(
        `${is('female') ? '✅ ' : ''}👩 Female`,
        'flt:setg:female',
        is('female') ? 'primary' : undefined
      ),
    ],
    [cbBtn('⬅️ Back to Filters', 'flt:open')],
  ]);
}

function filterUniversityListKeyboard(universities, currentUniversityId) {
  const rows = [
    [
      cbBtn(
        `${!currentUniversityId ? '✅ ' : ''}🌍 Any University`,
        'flt:setu:any',
        !currentUniversityId ? 'primary' : undefined
      ),
    ],
  ];

  for (const uni of universities) {
    const selected = currentUniversityId === uni.id;
    rows.push([
      cbBtn(
        `${selected ? '✅ ' : ''}🏫 ${truncate(uni.name, 38)}`,
        `flt:setu:${uni.id}`,
        selected ? 'primary' : undefined
      ),
    ]);
  }

  rows.push([cbBtn('🔍 Search University by Name', 'flt:uni:search', 'primary')]);
  rows.push([cbBtn('⬅️ Back to Filters', 'flt:open')]);
  return inlineMenu(rows);
}

module.exports = {
  filterMenuKeyboard,
  filterGenderKeyboard,
  filterUniversityListKeyboard,
};