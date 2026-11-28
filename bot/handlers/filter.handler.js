'use strict';

const userService = require('../../services/user.service');
const universityService = require('../../services/university.service');
const subscriptionService = require('../../services/subscription.service');
const { requireRegistered } = require('../middleware/auth.middleware');
const { showSubscriptionPaywall } = require('./subscription.handler');
const {
  filterMenuKeyboard,
  filterGenderKeyboard,
  filterUniversityListKeyboard,
  filterMoreUniversitiesKeyboard,
} = require('../keyboards/filter.keyboard');
const { MENU_BUTTONS } = require('../../utils/constants');
const {
  escapeHtml,
  formatGender,
  isValidUUID,
  safeAnswerCb,
  safeEditOrReply,
} = require('../../utils/helpers');

function buildFilterSummary(user) {
  const genderLabel = formatGender(user.filter_gender || 'everyone');
  const uniLabel = user.filter_university?.name
    ? escapeHtml(user.filter_university.name)
    : 'Any University';

  return [
    '🎯 <b>Advanced Matching Filters</b>',
    '',
    'Combine gender and university preferences to find the exact type of student you want to chat with:',
    '',
    `• <b>Gender Filter:</b> ${genderLabel}`,
    `• <b>University Filter:</b> ${uniLabel}`,
    '',
    '<i>Note: Matches require mutual compatibility with the other student’s preferences.</i>',
  ].join('\n');
}

async function requireSubscription(ctx, next) {
  if (!subscriptionService.hasActiveSubscription(ctx.state.user)) {
    await safeAnswerCb(ctx);
    return showSubscriptionPaywall(ctx);
  }
  return next();
}

async function showFilterMenu(ctx) {
  const user = ctx.state.user;
  return safeEditOrReply(ctx, buildFilterSummary(user), filterMenuKeyboard(user));
}

async function handleFilterText(ctx) {
  const user = ctx.state.user;
  if (user.state?.step !== 'filter_uni_search') return false;

  const query = ctx.message?.text?.trim();
  if (!query) {
    await ctx.reply('Please type part of the university name to search, or send /cancel.');
    return true;
  }

  const results = await universityService.searchUniversities(query, 8);
  ctx.state.user = await userService.clearUserState(user.id);

  if (results.length === 0) {
    const popular = await universityService.getPopularUniversities();
    await ctx.reply(
      `No university matched "<b>${escapeHtml(query)}</b>". Here are available universities:`,
      {
        parse_mode: 'HTML',
        ...filterUniversityListKeyboard(popular, user.filter_university_id, {
          showMore: true,
        }),
      }
    );
    return true;
  }

  await ctx.reply(
    `🔍 Select a university filter for "<b>${escapeHtml(query)}</b>":`,
    {
      parse_mode: 'HTML',
      ...filterUniversityListKeyboard(results, user.filter_university_id, {
        showMore: false,
      }),
    }
  );
  return true;
}

function registerFilterHandlers(bot) {
  bot.hears(
    MENU_BUTTONS.FIND_BY_FILTER,
    requireRegistered,
    requireSubscription,
    async (ctx) => {
      const user = ctx.state.user;
      if (user.state && Object.keys(user.state).length > 0) {
        ctx.state.user = await userService.clearUserState(user.id);
      }
      return ctx.reply(buildFilterSummary(user), {
        parse_mode: 'HTML',
        ...filterMenuKeyboard(user),
      });
    }
  );

  bot.action('flt:open', requireRegistered, requireSubscription, async (ctx) => {
    await safeAnswerCb(ctx);
    return showFilterMenu(ctx);
  });

  bot.action('flt:gender', requireRegistered, requireSubscription, async (ctx) => {
    await safeAnswerCb(ctx);
    const user = ctx.state.user;
    return safeEditOrReply(
      ctx,
      '👤 <b>Filter by Gender</b>\n\nChoose who you want to match with:',
      filterGenderKeyboard(user.filter_gender || 'everyone')
    );
  });

  bot.action(
    /^flt:setg:(everyone|male|female)$/,
    requireRegistered,
    requireSubscription,
    async (ctx) => {
      const gender = ctx.match[1];
      ctx.state.user = await userService.updateUser(ctx.state.user.id, {
        filter_gender: gender,
      });
      await safeAnswerCb(ctx, `Gender filter set to ${formatGender(gender)}`);
      return showFilterMenu(ctx);
    }
  );

  bot.action('flt:uni', requireRegistered, requireSubscription, async (ctx) => {
    await safeAnswerCb(ctx);
    const universities = await universityService.getPopularUniversities();
    return safeEditOrReply(
      ctx,
      '🏫 <b>Filter by University</b>\n\nSelect a university or tap <b>Search University by Name</b>:',
      filterUniversityListKeyboard(universities, ctx.state.user.filter_university_id, {
        showMore: true,
      })
    );
  });

  bot.action(
    /^flt:uni:more:(\d+)$/,
    requireRegistered,
    requireSubscription,
    async (ctx) => {
      await safeAnswerCb(ctx);
      const page = Number.parseInt(ctx.match[1], 10);
      const { universities, hasMore } =
        await universityService.getOtherUniversities(page, 6);

      return safeEditOrReply(
        ctx,
        universities.length > 0
          ? `📋 <b>More Universities (Page ${page + 1})</b>\n\nTap a university to filter matches:`
          : '📋 <b>More Universities</b>\n\nNo additional universities registered yet.',
        filterMoreUniversitiesKeyboard(
          universities,
          ctx.state.user.filter_university_id,
          { page, hasMore }
        )
      );
    }
  );

  bot.action('flt:uni:search', requireRegistered, requireSubscription, async (ctx) => {
    await safeAnswerCb(ctx);
    ctx.state.user = await userService.setUserState(ctx.state.user.id, {
      step: 'filter_uni_search',
    });
    return safeEditOrReply(
      ctx,
      '🔍 <b>Search University Filter</b>\n\nType the name (or part of the name) of the university you want to filter by:'
    );
  });

  bot.action('flt:setu:any', requireRegistered, requireSubscription, async (ctx) => {
    ctx.state.user = await userService.updateUser(ctx.state.user.id, {
      filter_university_id: null,
    });
    await safeAnswerCb(ctx, 'University filter set to Any University');
    return showFilterMenu(ctx);
  });

  bot.action(
    /^flt:setu:([0-9a-f-]{36})$/i,
    requireRegistered,
    requireSubscription,
    async (ctx) => {
      const uniId = ctx.match[1];
      if (!isValidUUID(uniId)) return safeAnswerCb(ctx, 'Invalid selection.');

      const uni = await universityService.getUniversityById(uniId);
      if (!uni) return safeAnswerCb(ctx, 'University not found.', true);

      ctx.state.user = await userService.updateUser(ctx.state.user.id, {
        filter_university_id: uni.id,
      });
      await safeAnswerCb(ctx, `Filter set to ${uni.name}`);
      return showFilterMenu(ctx);
    }
  );

  bot.action('flt:reset', requireRegistered, requireSubscription, async (ctx) => {
    ctx.state.user = await userService.updateUser(ctx.state.user.id, {
      filter_gender: 'everyone',
      filter_university_id: null,
    });
    await safeAnswerCb(ctx, 'Filters reset to Everyone / Any University');
    return showFilterMenu(ctx);
  });
}

module.exports = {
  registerFilterHandlers,
  showFilterMenu,
  handleFilterText,
};