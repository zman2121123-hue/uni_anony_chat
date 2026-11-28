const { card, progressBar, EFFECTS } = require('../../utils/ui');
'use strict';

const universityService = require('../../services/university.service');
const userService = require('../../services/user.service');
const {
  universitySelectKeyboard,
  genderKeyboard,
  ageKeyboard,
  preferredGenderKeyboard,
  moreUniversitiesKeyboard,
  bioKeyboard,
} = require('../keyboards/registration.keyboard');
const { mainMenuKeyboard } = require('../keyboards/main.keyboard');
const {
  MIN_AGE,
  MAX_AGE,
  MAX_BIO_LENGTH,
  MAX_UNIVERSITY_NAME_LENGTH,
} = require('../../utils/constants');
const {
  escapeHtml,
  formatGender,
  isValidUUID,
  safeAnswerCb,
  safeEditOrReply,
} = require('../../utils/helpers');

async function promptUniversityStep(ctx) {
  const user = ctx.state.user;
  ctx.state.user = await userService.setUserState(user.id, {
    step: 'reg_uni_search',
  });

  const universities = await universityService.getPopularUniversities();
  return safeEditOrReply(
    ctx,
    '<b>Step 1 of 5 — Select Your University</b> 🏫\n\nTap your university below, or <b>type its name</b> if you are from another university:',
    universitySelectKeyboard(universities, 'reg', false)
  );
}

async function promptGenderStep(ctx) {
  const user = ctx.state.user;
  ctx.state.user = await userService.setUserState(user.id, {
    step: 'reg_gender',
  });

  return safeEditOrReply(
    ctx,
    '<b>Step 2 of 5 — Select Your Gender</b> 👤\n\nThis helps match students according to preferences:',
    genderKeyboard('reg', true)
  );
}

async function promptAgeStep(ctx) {
  const user = ctx.state.user;
  ctx.state.user = await userService.setUserState(user.id, {
    step: 'reg_age',
  });

  return safeEditOrReply(
    ctx,
    `<b>Step 3 of 5 — Your Age (Optional)</b> 🎂\n\nType your age as a number (must be <b>${MIN_AGE}+</b> under our platform safety policy), or tap <b>Skip Age</b>:`,
    ageKeyboard('reg', true)
  );
}

async function promptPreferredGenderStep(ctx) {
  const user = ctx.state.user;
  ctx.state.user = await userService.setUserState(user.id, {
    step: 'reg_pref_gender',
  });

  return safeEditOrReply(
    ctx,
    '<b>Step 4 of 5 — Who Would You Like to Match With?</b> 🤝\n\nChoose your default gender preference for random matching:',
    preferredGenderKeyboard('reg', true)
  );
}

async function promptBioStep(ctx) {
  const user = ctx.state.user;
  ctx.state.user = await userService.setUserState(user.id, {
    step: 'reg_bio',
  });

  return safeEditOrReply(
    ctx,
    `<b>Step 5 of 5 — Short Anonymous Bio (Optional)</b> 📝\n\nWrite a short bio (max ${MAX_BIO_LENGTH} characters, e.g., your major or hobbies — avoid sharing personal contact info), or tap <b>Skip Bio</b>:`,
    bioKeyboard('reg', true)
  );
}

async function completeRegistration(ctx, bioValue) {
  const user = ctx.state.user;

  // Ensure mandatory steps were completed
  if (!user.university_id || !user.gender) {
    return promptUniversityStep(ctx);
  }

  const updated = await userService.updateUser(user.id, {
    bio: bioValue,
    registration_complete: true,
    state: {},
  });
  ctx.state.user = updated;

const summary = [
    '🎉 <b>You’re All Set!</b>',
    '',
    card([
      `🆔 <b>ID:</b> <code>${escapeHtml(updated.anon_id)}</code>`,
      `🏫 <b>Campus:</b> ${escapeHtml(updated.university?.name || 'Not set')}`,
      `👤 <b>Gender:</b> ${formatGender(updated.gender)}`,
      `🎂 <b>Age:</b> ${updated.age || 'Hidden'}`,
      `🤝 <b>Matching:</b> ${formatGender(updated.preferred_gender)}`,
      `📝 <b>Bio:</b> ${updated.bio ? escapeHtml(updated.bio) : 'None'}`,
    ]),
    '',
    '👇 Tap <b>🔍 Find a Stranger</b> to start your first anonymous chat!',
  ].join('\n');

  await ctx.reply(summary, {
    parse_mode: 'HTML',
    message_effect_id: EFFECTS.CONFETTI,
    ...mainMenuKeyboard(),
  });
}

async function startRegistration(ctx) {
  return promptUniversityStep(ctx);
}

async function handleRegistrationText(ctx) {
  const user = ctx.state.user;
  const step = user.state?.step;
  const text = ctx.message?.text?.trim();

  if (!text) {
    await ctx.reply('Please send a text reply or use the inline buttons above.');
    return true;
  }

if (step === 'reg_uni_search') {
    const matches = await universityService.searchUniversities(text, 8);
    if (matches.length === 0) {
      await ctx.reply(
        `No university found matching "<b>${escapeHtml(text)}</b>".\n\nTap <b>Add My University</b> below to add your campus, or try another search term:`,
        {
          parse_mode: 'HTML',
          ...universitySelectKeyboard([], 'reg', false, { showMore: false }),
        }
      );
      return true;
    }

    await ctx.reply(
      `🔍 Search results for "<b>${escapeHtml(text)}</b>":\nTap your university below:`,
      {
        parse_mode: 'HTML',
        ...universitySelectKeyboard(matches, 'reg', false, { showMore: false }),
      }
    );
    return true;
  }

  if (step === 'reg_uni_add') {
    if (text.length < 2 || text.length > MAX_UNIVERSITY_NAME_LENGTH) {
      await ctx.reply(
        `Please enter a valid university name (between 2 and ${MAX_UNIVERSITY_NAME_LENGTH} characters).`
      );
      return true;
    }

    const { university, created } = await universityService.findOrCreateUniversity(text, false);
    ctx.state.user = await userService.updateUser(user.id, {
      university_id: university.id,
    });

    await ctx.reply(
      created
        ? `✅ Added and selected <b>${escapeHtml(university.name)}</b>!`
        : `✅ Found existing entry and selected <b>${escapeHtml(university.name)}</b>!`,
      { parse_mode: 'HTML' }
    );
    await promptGenderStep(ctx);
    return true;
  }

  if (step === 'reg_age') {
    if (!/^\d{1,3}$/.test(text)) {
      await ctx.reply(
        `Please enter a valid number for your age (${MIN_AGE}–${MAX_AGE}), or tap <b>Skip Age</b>.`,
        { parse_mode: 'HTML', ...ageKeyboard('reg', true) }
      );
      return true;
    }

    const age = Number.parseInt(text, 10);
    if (age < MIN_AGE) {
      await ctx.reply(
        `⚠️ You must be at least <b>${MIN_AGE} years old</b> to use this platform. If you entered a typo, please re-enter your age or tap <b>Skip Age</b>.`,
        { parse_mode: 'HTML', ...ageKeyboard('reg', true) }
      );
      return true;
    }
    if (age > MAX_AGE) {
      await ctx.reply(`Please enter a realistic age between ${MIN_AGE} and ${MAX_AGE}.`);
      return true;
    }

    ctx.state.user = await userService.updateUser(user.id, { age });
    await promptPreferredGenderStep(ctx);
    return true;
  }

  if (step === 'reg_bio') {
    if (text.length > MAX_BIO_LENGTH) {
      await ctx.reply(
        `Your bio is too long (${text.length}/${MAX_BIO_LENGTH} characters). Please shorten it or tap <b>Skip Bio</b>.`,
        { parse_mode: 'HTML', ...bioKeyboard('reg', true) }
      );
      return true;
    }
    await completeRegistration(ctx, text);
    return true;
  }

  if (step === 'reg_gender' || step === 'reg_pref_gender') {
    await ctx.reply('👆 Please choose one of the buttons above to continue.');
    return true;
  }

  return false;
}

function registerRegistrationHandlers(bot) {
  // Add new university during registration
  bot.action('reg:u:add', async (ctx) => {
    await safeAnswerCb(ctx);
    const user = ctx.state.user;
    ctx.state.user = await userService.setUserState(user.id, { step: 'reg_uni_add' });
    return safeEditOrReply(
      ctx,
      '➕ <b>Add Your University</b>\n\nPlease type the full official name of your university (e.g., <i>Hawassa University</i>):'
    );
  });
  // Browse paginated "More Universities" during registration
  bot.action(/^reg:u:more:(\d+)$/, async (ctx) => {
    await safeAnswerCb(ctx);
    const page = Number.parseInt(ctx.match[1], 10);
    const { universities, total, hasMore } =
      await universityService.getOtherUniversities(page, 6);

    const text =
      universities.length > 0
        ? `📋 <b>More Universities (Page ${page + 1})</b>\n\nTap your university below, type its name to search, or tap <b>➕ Add Mine</b>:`
        : '📋 <b>More Universities</b>\n\nNo other universities are listed yet. Type your university name or tap <b>➕ Add Mine</b>:';

    return safeEditOrReply(
      ctx,
      text,
      moreUniversitiesKeyboard(universities, {
        page,
        hasMore: total > 0 && hasMore,
        prefix: 'reg',
        includeBack: false,
      })
    );
  });

  // Return from "More Universities" back to the Top 3 view
  bot.action('reg:u:top', async (ctx) => {
    await safeAnswerCb(ctx);
    return promptUniversityStep(ctx);
  });

  // Select university by UUID
  bot.action(/^reg:u:([0-9a-f-]{36})$/i, async (ctx) => {
    await safeAnswerCb(ctx);
    const uniId = ctx.match[1];
    if (!isValidUUID(uniId)) return;

    const uni = await universityService.getUniversityById(uniId);
    if (!uni) {
      return ctx.reply('That university was not found. Please select again.');
    }

    ctx.state.user = await userService.updateUser(ctx.state.user.id, {
      university_id: uni.id,
    });
    return promptGenderStep(ctx);
  });

  // Select gender
  bot.action(/^reg:g:(male|female|prefer_not_to_say)$/, async (ctx) => {
    await safeAnswerCb(ctx);
    const gender = ctx.match[1];
    ctx.state.user = await userService.updateUser(ctx.state.user.id, { gender });
    return promptAgeStep(ctx);
  });

  // Skip age
  bot.action('reg:age:skip', async (ctx) => {
    await safeAnswerCb(ctx);
    ctx.state.user = await userService.updateUser(ctx.state.user.id, { age: null });
    return promptPreferredGenderStep(ctx);
  });

  // Select preferred gender
  bot.action(/^reg:p:(everyone|male|female)$/, async (ctx) => {
    await safeAnswerCb(ctx);
    const preferredGender = ctx.match[1];
    ctx.state.user = await userService.updateUser(ctx.state.user.id, {
      preferred_gender: preferredGender,
      filter_gender: preferredGender,
    });
    return promptBioStep(ctx);
  });

  // Skip bio and finish
  bot.action('reg:bio:skip', async (ctx) => {
    await safeAnswerCb(ctx);
    await safeEditOrReply(ctx, '✅ Saving your profile...');
    return completeRegistration(ctx, null);
  });

  // Back buttons
  bot.action('reg:back:uni', async (ctx) => {
    await safeAnswerCb(ctx);
    return promptUniversityStep(ctx);
  });

  bot.action('reg:back:gender', async (ctx) => {
    await safeAnswerCb(ctx);
    return promptGenderStep(ctx);
  });

  bot.action('reg:back:age', async (ctx) => {
    await safeAnswerCb(ctx);
    return promptAgeStep(ctx);
  });

  bot.action('reg:back:pref', async (ctx) => {
    await safeAnswerCb(ctx);
    return promptPreferredGenderStep(ctx);
  });
}

module.exports = {
  registerRegistrationHandlers,
  startRegistration,
  handleRegistrationText,
};