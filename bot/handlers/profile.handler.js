const subscriptionService = require('../../services/subscription.service');
'use strict';

const { Markup } = require('telegraf');
const userService = require('../../services/user.service');
const universityService = require('../../services/university.service');
const { requireRegistered } = require('../middleware/auth.middleware');
const {
  mainMenuKeyboard,
  profileKeyboard,
  settingsKeyboard,
  deleteAccountConfirmKeyboard,
} = require('../keyboards/main.keyboard');
const {
  preferredGenderKeyboard,
  moreUniversitiesKeyboard,
  ageKeyboard,
  bioKeyboard,
} = require('../keyboards/registration.keyboard');
const {
  MENU_BUTTONS,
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
  safeSendMessage,
} = require('../../utils/helpers');

function buildProfileMessage(user) {
  const sub = subscriptionService.formatSubscriptionExpiry(user);
  const planLine = sub
    ? `💎 <b>Filter Pass:</b> Active until ${sub.dateStr} (${sub.daysLeft}d left)`
    : '💎 <b>Filter Pass:</b> Free Plan (70 Birr/mo to unlock)';

  return [
    '👤 <b>Your Anonymous Profile</b>',
    '',
    `🆔 <b>Anonymous ID:</b> <code>${escapeHtml(user.anon_id)}</code>`,
    `🏫 <b>University:</b> ${escapeHtml(user.university?.name || 'Not set')}`,
    `👤 <b>Gender:</b> ${formatGender(user.gender)}`,
    `🎂 <b>Age:</b> ${user.age ? user.age : 'Not shared'}`,
    `🤝 <b>Preferred Match:</b> ${formatGender(user.preferred_gender)}`,
    `📝 <b>Bio:</b> ${user.bio ? escapeHtml(user.bio) : 'No bio set'}`,
    planLine,
    '',
    '<i>Only your Anonymous ID, University, and Bio are shown to matched partners.</i>',
  ].join('\n');
}

function buildSettingsMessage(user) {
  return [
    '⚙️ <b>Settings & Privacy</b>',
    '',
    `🔔 <b>Match Notifications:</b> ${user.notifications_enabled ? 'Enabled' : 'Disabled'}`,
    `🎯 <b>Active Gender Filter:</b> ${formatGender(user.filter_gender)}`,
    `🏫 <b>Active University Filter:</b> ${escapeHtml(user.filter_university?.name || 'Any University')}`,
    '',
    'Choose an option below:',
  ].join('\n');
}

async function handleProfileText(ctx) {
  const user = ctx.state.user;
  const step = user.state?.step;
  const text = ctx.message?.text?.trim();

  if (!text) {
    await ctx.reply('Please send a text message or use /cancel.');
    return true;
  }

if (step === 'edit_uni_search') {
    const matches = await universityService.searchUniversities(text, 8);
    await ctx.reply(
      matches.length > 0
        ? `🔍 Results for "<b>${escapeHtml(text)}</b>":`
        : `No university matched "<b>${escapeHtml(text)}</b>". Tap below to add it:`,
      {
        parse_mode: 'HTML',
        ...universitySelectKeyboard(matches, 'prof', true, { showMore: false }),
      }
    );
    return true;
  }

  if (step === 'edit_uni_add') {
    if (text.length < 2 || text.length > MAX_UNIVERSITY_NAME_LENGTH) {
      await ctx.reply(
        `University name must be between 2 and ${MAX_UNIVERSITY_NAME_LENGTH} characters.`
      );
      return true;
    }

    const { university } = await universityService.findOrCreateUniversity(text, false);
    ctx.state.user = await userService.updateUser(user.id, {
      university_id: university.id,
      state: {},
    });

    await ctx.reply(
      `✅ University updated to <b>${escapeHtml(university.name)}</b>!`,
      { parse_mode: 'HTML', ...mainMenuKeyboard() }
    );
    return true;
  }

  if (step === 'edit_age') {
    if (!/^\d{1,3}$/.test(text)) {
      await ctx.reply(`Please enter a number between ${MIN_AGE} and ${MAX_AGE}, or tap Cancel.`);
      return true;
    }
    const age = Number.parseInt(text, 10);
    if (age < MIN_AGE || age > MAX_AGE) {
      await ctx.reply(`Age must be between ${MIN_AGE} and ${MAX_AGE}.`);
      return true;
    }
    ctx.state.user = await userService.updateUser(user.id, { age, state: {} });
    await ctx.reply(`✅ Age updated to <b>${age}</b>.`, {
      parse_mode: 'HTML',
      ...mainMenuKeyboard(),
    });
    return true;
  }

  if (step === 'edit_bio') {
    if (text.length > MAX_BIO_LENGTH) {
      await ctx.reply(
        `Bio is too long (${text.length}/${MAX_BIO_LENGTH} characters). Please shorten it.`
      );
      return true;
    }
    ctx.state.user = await userService.updateUser(user.id, { bio: text, state: {} });
    await ctx.reply('✅ Your anonymous bio has been updated!', mainMenuKeyboard());
    return true;
  }

  return false;
}

function registerProfileHandlers(bot) {
  bot.hears(MENU_BUTTONS.MY_PROFILE, requireRegistered, async (ctx) => {
    const user = ctx.state.user;
    if (user.state && Object.keys(user.state).length > 0) {
      ctx.state.user = await userService.clearUserState(user.id);
    }
    return ctx.reply(buildProfileMessage(user), {
      parse_mode: 'HTML',
      ...profileKeyboard(),
    });
  });

  bot.hears(MENU_BUTTONS.SETTINGS, requireRegistered, async (ctx) => {
    const user = ctx.state.user;
    if (user.state && Object.keys(user.state).length > 0) {
      ctx.state.user = await userService.clearUserState(user.id);
    }
    return ctx.reply(buildSettingsMessage(user), {
      parse_mode: 'HTML',
      ...settingsKeyboard(user.notifications_enabled),
    });
  });

  bot.action('prof:settings', requireRegistered, async (ctx) => {
    await safeAnswerCb(ctx);
    const user = ctx.state.user;
    return safeEditOrReply(
      ctx,
      buildSettingsMessage(user),
      settingsKeyboard(user.notifications_enabled)
    );
  });

  bot.action('prof:cancel', requireRegistered, async (ctx) => {
    await safeAnswerCb(ctx, 'Cancelled.');
    ctx.state.user = await userService.clearUserState(ctx.state.user.id);
    return safeEditOrReply(ctx, buildProfileMessage(ctx.state.user), profileKeyboard());
  });

  // Edit university
  bot.action('prof:edit:uni', requireRegistered, async (ctx) => {
    await safeAnswerCb(ctx);
    ctx.state.user = await userService.setUserState(ctx.state.user.id, {
      step: 'edit_uni_search',
    });
    const universities = await universityService.getPopularUniversities(8);
    return safeEditOrReply(
      ctx,
      '🏫 <b>Change University</b>\n\nSelect a university below or type its name to search:',
      universitySelectKeyboard(universities, 'prof', true)
    );
  });

  bot.action('prof:u:add', requireRegistered, async (ctx) => {
    await safeAnswerCb(ctx);
    ctx.state.user = await userService.setUserState(ctx.state.user.id, {
      step: 'edit_uni_add',
    });
    return safeEditOrReply(
      ctx,
      '➕ Type the full official name of your university (or send /cancel):'
    );
  });

// Browse paginated "More Universities" when editing profile
  bot.action(/^prof:u:more:(\d+)$/, requireRegistered, async (ctx) => {
    await safeAnswerCb(ctx);
    const page = Number.parseInt(ctx.match[1], 10);
    const { universities, hasMore } =
      await universityService.getOtherUniversities(page, 6);

    return safeEditOrReply(
      ctx,
      universities.length > 0
        ? `📋 <b>More Universities (Page ${page + 1})</b>\n\nSelect your campus or type its name to search:`
        : '📋 <b>More Universities</b>\n\nNo other universities listed yet. Tap <b>➕ Add Mine</b> to add yours:',
      moreUniversitiesKeyboard(universities, {
        page,
        hasMore,
        prefix: 'prof',
        includeBack: true,
      })
    );
  });

  // Return to the Top 3 universities list
  bot.action('prof:u:top', requireRegistered, async (ctx) => {
    await safeAnswerCb(ctx);
    const universities = await universityService.getPopularUniversities();
    return safeEditOrReply(
      ctx,
      '🏫 <b>Change University</b>\n\nSelect a university below or type its name to search:',
      universitySelectKeyboard(universities, 'prof', true)
    );
  });

  bot.action(/^prof:u:([0-9a-f-]{36})$/i, requireRegistered, async (ctx) => {
    const uniId = ctx.match[1];
    if (!isValidUUID(uniId)) return safeAnswerCb(ctx, 'Invalid selection.');

    const uni = await universityService.getUniversityById(uniId);
    if (!uni) return safeAnswerCb(ctx, 'University not found.', true);

    ctx.state.user = await userService.updateUser(ctx.state.user.id, {
      university_id: uni.id,
      state: {},
    });
    await safeAnswerCb(ctx, 'University updated!');
    return safeEditOrReply(ctx, buildProfileMessage(ctx.state.user), profileKeyboard());
  });

  // Edit preferred gender
  bot.action('prof:edit:pref', requireRegistered, async (ctx) => {
    await safeAnswerCb(ctx);
    return safeEditOrReply(
      ctx,
      '🤝 <b>Change Preferred Match Gender</b>\n\nSelect who you prefer to match with:',
      preferredGenderKeyboard('prof', false)
    );
  });

  bot.action(/^prof:p:(everyone|male|female)$/, requireRegistered, async (ctx) => {
    const pref = ctx.match[1];
    ctx.state.user = await userService.updateUser(ctx.state.user.id, {
      preferred_gender: pref,
    });
    await safeAnswerCb(ctx, `Preference set to ${formatGender(pref)}`);
    return safeEditOrReply(ctx, buildProfileMessage(ctx.state.user), profileKeyboard());
  });

  // Edit age
  bot.action('prof:edit:age', requireRegistered, async (ctx) => {
    await safeAnswerCb(ctx);
    ctx.state.user = await userService.setUserState(ctx.state.user.id, { step: 'edit_age' });
    return safeEditOrReply(
      ctx,
      `🎂 <b>Change Age</b>\n\nType your age (${MIN_AGE}–${MAX_AGE}), tap <b>Skip Age</b> to hide it, or tap <b>Cancel</b>:`,
      ageKeyboard('prof', false)
    );
  });

  bot.action('prof:age:skip', requireRegistered, async (ctx) => {
    ctx.state.user = await userService.updateUser(ctx.state.user.id, {
      age: null,
      state: {},
    });
    await safeAnswerCb(ctx, 'Age removed.');
    return safeEditOrReply(ctx, buildProfileMessage(ctx.state.user), profileKeyboard());
  });

  // Edit bio
  bot.action('prof:edit:bio', requireRegistered, async (ctx) => {
    await safeAnswerCb(ctx);
    ctx.state.user = await userService.setUserState(ctx.state.user.id, { step: 'edit_bio' });
    return safeEditOrReply(
      ctx,
      `📝 <b>Edit Bio</b>\n\nSend your new bio (max ${MAX_BIO_LENGTH} characters):`,
      bioKeyboard('prof', false)
    );
  });

  bot.action(/^prof:bio:(skip|clear)$/, requireRegistered, async (ctx) => {
    ctx.state.user = await userService.updateUser(ctx.state.user.id, {
      bio: null,
      state: {},
    });
    await safeAnswerCb(ctx, 'Bio cleared.');
    return safeEditOrReply(ctx, buildProfileMessage(ctx.state.user), profileKeyboard());
  });

  // Toggle notifications
  bot.action('prof:toggle:notif', requireRegistered, async (ctx) => {
    const nextVal = !ctx.state.user.notifications_enabled;
    ctx.state.user = await userService.updateUser(ctx.state.user.id, {
      notifications_enabled: nextVal,
    });
    await safeAnswerCb(ctx, nextVal ? 'Notifications enabled.' : 'Notifications muted.');
    return safeEditOrReply(
      ctx,
      buildSettingsMessage(ctx.state.user),
      settingsKeyboard(nextVal)
    );
  });

  // Manage blocked users
  bot.action('prof:blocks', requireRegistered, async (ctx) => {
    await safeAnswerCb(ctx);
    const blocked = await userService.getBlockedUsers(ctx.state.user.id);

    if (blocked.length === 0) {
      return safeEditOrReply(
        ctx,
        '🚫 <b>Blocked Users</b>\n\nYou have not blocked anyone.',
        Markup.inlineKeyboard([[Markup.button.callback('↩️ Back to Settings', 'prof:settings')]])
      );
    }

    const rows = blocked
      .filter((b) => b.blocked_user)
      .map((b) => [
        Markup.button.callback(
          `🔓 Unblock ${b.blocked_user.anon_id}`,
          `prof:unb:${b.blocked_id}`
        ),
      ]);
    rows.push([Markup.button.callback('↩️ Back to Settings', 'prof:settings')]);

    return safeEditOrReply(
      ctx,
      `🚫 <b>Blocked Users (${blocked.length})</b>\n\nTap any anonymous ID to unblock them:`,
      Markup.inlineKeyboard(rows)
    );
  });

  bot.action(/^prof:unb:([0-9a-f-]{36})$/i, requireRegistered, async (ctx) => {
    const blockedId = ctx.match[1];
    if (!isValidUUID(blockedId)) return safeAnswerCb(ctx, 'Invalid request.');

    await userService.unblockUser(ctx.state.user.id, blockedId);
    await safeAnswerCb(ctx, 'User unblocked.');

    const blocked = await userService.getBlockedUsers(ctx.state.user.id);
    const rows = blocked
      .filter((b) => b.blocked_user)
      .map((b) => [
        Markup.button.callback(
          `🔓 Unblock ${b.blocked_user.anon_id}`,
          `prof:unb:${b.blocked_id}`
        ),
      ]);
    rows.push([Markup.button.callback('↩️ Back to Settings', 'prof:settings')]);

    return safeEditOrReply(
      ctx,
      blocked.length > 0
        ? `🚫 <b>Blocked Users (${blocked.length})</b>\n\nTap any anonymous ID to unblock them:`
        : '🚫 <b>Blocked Users</b>\n\nYou have no blocked users remaining.',
      Markup.inlineKeyboard(rows)
    );
  });

  // Account Deletion flow
  bot.action('prof:del:ask', requireRegistered, async (ctx) => {
    await safeAnswerCb(ctx);
    return safeEditOrReply(
      ctx,
      [
        '🗑 <b>Delete Your Account?</b>',
        '',
        'This action is <b>permanent</b> and will:',
        '• Delete your student profile, university, gender, age, and bio',
        '• End any active conversation and remove you from the queue',
        '• Remove your block list and preferences',
        '• Retain only anonymized safety report audit records (with your identity removed)',
        '',
        'Are you sure you want to continue?',
      ].join('\n'),
      deleteAccountConfirmKeyboard()
    );
  });

  bot.action('prof:del:confirm', requireRegistered, async (ctx) => {
    const user = ctx.state.user;
    const result = await userService.deleteUserAccount(user.id);

    await safeAnswerCb(ctx, 'Account deleted.');
    await safeEditOrReply(
      ctx,
      '✅ <b>Your account and personal data have been permanently deleted.</b>\n\nIf you ever want to rejoin, send /start to create a new anonymous profile.'
    );
    await ctx.reply('Goodbye! 👋', Markup.removeKeyboard());

    if (result?.had_active_chat && result?.partner_telegram_id) {
      await safeSendMessage(
        ctx.telegram,
        Number(result.partner_telegram_id),
        '👋 <b>Your chat partner has ended the conversation.</b>\n\nTap <b>🔍 Find a Stranger</b> whenever you are ready to meet someone new!',
        mainMenuKeyboard()
      );
    }
  });
}

module.exports = {
  registerProfileHandlers,
  handleProfileText,
};