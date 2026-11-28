'use strict';

const { Markup } = require('telegraf');
const adminService = require('../../services/admin.service');
const reportService = require('../../services/report.service');
const universityService = require('../../services/university.service');
const userService = require('../../services/user.service');
const { requireAdmin } = require('../middleware/auth.middleware');
const { mainMenuKeyboard } = require('../keyboards/main.keyboard');
const {
  escapeHtml,
  formatGender,
  formatReportCategory,
  formatRelativeTime,
  isValidUUID,
  truncate,
  safeAnswerCb,
  safeEditOrReply,
  safeSendMessage,
} = require('../../utils/helpers');

function adminHomeKeyboard() {
  return Markup.inlineKeyboard([
    [Markup.button.callback('📊 Platform Statistics', 'adm:stats')],
    [Markup.button.callback('💳 Pending Payments (70 ETB)', 'adm:pays:0')],
    [Markup.button.callback('🚩 Pending Reports', 'adm:reps:pending:0')],
    [Markup.button.callback('🔎 Lookup User (Ban / Unban)', 'adm:lookup')],
    [Markup.button.callback('🏫 Manage Universities', 'adm:unis:0')],
  ]);
}

function buildAdminHomeText() {
  return [
    '🛡 <b>Admin Control Panel</b>',
    '',
    '<i>Privacy Safeguard: Private student conversations are not stored or accessible here. Moderation relies strictly on report metadata and registration info.</i>',
    '',
    'Select an administrative tool:',
  ].join('\n');
}

async function renderStats(ctx) {
  const s = await adminService.getDashboardStats();

  const genderLines = Object.entries(s.gender_stats || {}).map(
    ([g, cnt]) => `  • ${formatGender(g)}: <b>${cnt}</b>`
  );

  const uniLines = (s.university_stats || [])
    .slice(0, 10)
    .map((u, idx) => `  ${idx + 1}. ${escapeHtml(u.name)}: <b>${u.count}</b>`);

  const dailyLines = (s.daily_registrations || []).map(
    (d) => `  • ${d.day}: <b>${d.count}</b>`
  );

  const text = [
    '📊 <b>Platform Statistics</b>',
    '',
    `👥 <b>Total Accounts:</b> ${s.total_users}`,
    `✅ <b>Registered Students:</b> ${s.registered_users}`,
    `🚫 <b>Banned Users:</b> ${s.banned_users}`,
    `💬 <b>Active Conversations:</b> ${s.active_conversations}`,
    `🔍 <b>Currently Searching:</b> ${s.searching_users}`,
    `🚩 <b>Pending Reports:</b> ${s.pending_reports}`,
    '',
    '<b>Gender Breakdown:</b>',
    ...(genderLines.length ? genderLines : ['  • No data yet']),
    '',
    '<b>Top Universities:</b>',
    ...(uniLines.length ? uniLines : ['  • No data yet']),
    '',
    '<b>Daily Registrations (Last 7 Days):</b>',
    ...(dailyLines.length ? dailyLines : ['  • No data yet']),
  ].join('\n');

  return safeEditOrReply(
    ctx,
    text,
    Markup.inlineKeyboard([
      [Markup.button.callback('🔄 Refresh Stats', 'adm:stats')],
      [Markup.button.callback('⬅️ Back to Admin Home', 'adm:home')],
    ])
  );
}

async function renderReportsPage(ctx, status = 'pending', page = 0) {
  const pageSize = 5;
  const { reports, total } = await reportService.getReports({ status, page, pageSize });

  const lines = [
    `🚩 <b>Reports (${escapeHtml(status.toUpperCase())}) — Total: ${total}</b>`,
    '',
  ];

  const rows = [];
  if (reports.length === 0) {
    lines.push('No reports found in this category.');
  } else {
    for (const rep of reports) {
      const targetAnon = rep.reported?.anon_id || 'Deleted User';
      lines.push(
        `• <b>${escapeHtml(targetAnon)}</b> — ${formatReportCategory(rep.category)} (${formatRelativeTime(rep.created_at)})`
      );
      rows.push([
        Markup.button.callback(
          `Review: ${targetAnon} • ${formatReportCategory(rep.category)}`,
          `adm:rep:${rep.id}`
        ),
      ]);
    }
  }

  const navRow = [];
  if (page > 0) {
    navRow.push(Markup.button.callback('⬅️ Prev', `adm:reps:${status}:${page - 1}`));
  }
  if ((page + 1) * pageSize < total) {
    navRow.push(Markup.button.callback('Next ➡️', `adm:reps:${status}:${page + 1}`));
  }
  if (navRow.length) rows.push(navRow);

  rows.push([
    Markup.button.callback('Pending', 'adm:reps:pending:0'),
    Markup.button.callback('All Reports', 'adm:reps:all:0'),
  ]);
  rows.push([Markup.button.callback('⬅️ Admin Home', 'adm:home')]);

  return safeEditOrReply(ctx, lines.join('\n'), Markup.inlineKeyboard(rows));
}

async function renderReportDetail(ctx, reportId) {
  const rep = await reportService.getReportById(reportId);
  if (!rep) {
    return safeEditOrReply(ctx, 'Report not found.', adminHomeKeyboard());
  }

  const target = rep.reported;
  const reporterAnon = rep.reporter?.anon_id || 'Deleted User';

  const text = [
    '🚩 <b>Report Review</b>',
    '',
    `<b>Status:</b> ${escapeHtml(rep.status.toUpperCase())}`,
    `<b>Category:</b> ${formatReportCategory(rep.category)}`,
    `<b>Submitted:</b> ${formatRelativeTime(rep.created_at)}`,
    `<b>Reporter:</b> <code>${escapeHtml(reporterAnon)}</code>`,
    `<b>Reported User:</b> <code>${escapeHtml(target?.anon_id || 'Deleted User')}</code>`,
    target
      ? `<b>University:</b> ${escapeHtml(target.university?.name || 'Not set')}\n<b>Gender:</b> ${formatGender(target.gender)}\n<b>Currently Banned:</b> ${target.is_banned ? 'YES' : 'No'}`
      : '<i>Reported user account was deleted.</i>',
    '',
    `<b>User Description:</b>\n${rep.description ? escapeHtml(rep.description) : '<i>None provided</i>'}`,
  ].join('\n');

  const rows = [];
  if (target && !target.is_banned) {
    rows.push([Markup.button.callback('🚫 Ban Reported User & Close', `adm:rban:${rep.id}`)]);
  }
  rows.push([
    Markup.button.callback('✅ Mark Reviewed', `adm:rrev:${rep.id}`),
    Markup.button.callback('🗑 Dismiss', `adm:rdis:${rep.id}`),
  ]);
  rows.push([Markup.button.callback('⬅️ Back to Reports', 'adm:reps:pending:0')]);

  return safeEditOrReply(ctx, text, Markup.inlineKeyboard(rows));
}

async function renderUserLookupCard(ctx, targetUser) {
  const reportCount = await adminService.getUserReportCount(targetUser.id);
  const text = [
    '🔎 <b>User Registration Record</b>',
    '',
    `🆔 <b>Anon ID:</b> <code>${escapeHtml(targetUser.anon_id)}</code>`,
    `📱 <b>Telegram ID:</b> <code>${targetUser.telegram_id}</code>`,
    `🏫 <b>University:</b> ${escapeHtml(targetUser.university?.name || 'Not set')}`,
    `👤 <b>Gender:</b> ${formatGender(targetUser.gender)}`,
    `🎂 <b>Age:</b> ${targetUser.age || 'Not set'}`,
    `🤝 <b>Pref Gender:</b> ${formatGender(targetUser.preferred_gender)}`,
    `📝 <b>Bio:</b> ${targetUser.bio ? escapeHtml(targetUser.bio) : 'None'}`,
    `✅ <b>Registered:</b> ${targetUser.registration_complete ? 'Yes' : 'No'}`,
    `🚩 <b>Reports Against User:</b> ${reportCount}`,
    `🚫 <b>Status:</b> ${targetUser.is_banned ? `BANNED (${escapeHtml(targetUser.ban_reason || 'No reason')})` : 'Active'}`,
    `🕒 <b>Joined:</b> ${new Date(targetUser.created_at).toISOString().slice(0, 10)}`,
  ].join('\n');

  const rows = [];
  if (targetUser.is_banned) {
    rows.push([Markup.button.callback('✅ Unban User', `adm:unban:${targetUser.id}`)]);
  } else {
    rows.push([Markup.button.callback('🚫 Ban User', `adm:ban:${targetUser.id}`)]);
  }
  rows.push([Markup.button.callback('⬅️ Admin Home', 'adm:home')]);

  return safeEditOrReply(ctx, text, Markup.inlineKeyboard(rows));
}

async function renderUniversitiesPage(ctx, page = 0) {
  const pageSize = 8;
  const { universities, total } = await universityService.listAllUniversities(page, pageSize);

  const lines = [
    `🏫 <b>Manage Universities (Total: ${total})</b>`,
    '',
    'Tap a university to toggle Verified status, or delete unverified entries:',
  ];

  const rows = universities.map((uni) => [
    Markup.button.callback(
      `${uni.is_verified ? '✅' : '⏳'} ${truncate(uni.name, 30)}`,
      `adm:uv:${uni.id}`
    ),
    Markup.button.callback('🗑', `adm:ud:${uni.id}`),
  ]);

  const navRow = [];
  if (page > 0) navRow.push(Markup.button.callback('⬅️ Prev', `adm:unis:${page - 1}`));
  if ((page + 1) * pageSize < total) {
    navRow.push(Markup.button.callback('Next ➡️', `adm:unis:${page + 1}`));
  }
  if (navRow.length) rows.push(navRow);

  rows.push([Markup.button.callback('➕ Add Verified University', 'adm:uadd')]);
  rows.push([Markup.button.callback('⬅️ Admin Home', 'adm:home')]);

  return safeEditOrReply(ctx, lines.join('\n'), Markup.inlineKeyboard(rows));
}

async function handleAdminText(ctx) {
  if (!ctx.state.isAdmin) return false;
  const user = ctx.state.user;
  const step = user.state?.step;
  const text = ctx.message?.text?.trim();

  if (!text) return false;

  if (step === 'admin_lookup_user') {
    ctx.state.user = await userService.clearUserState(user.id);
    const target = await adminService.lookupUser(text);
    if (!target) {
      await ctx.reply(
        `No user found matching "<code>${escapeHtml(text)}</code>".`,
        { parse_mode: 'HTML', ...adminHomeKeyboard() }
      );
      return true;
    }
    await renderUserLookupCard(ctx, target);
    return true;
  }

  if (step === 'admin_ban_reason') {
    const targetUserId = user.state?.data?.targetUserId;
    ctx.state.user = await userService.clearUserState(user.id);
    if (!isValidUUID(targetUserId)) {
      await ctx.reply('Invalid ban target.');
      return true;
    }

    const { user: bannedUser, partnerTelegramId } = await adminService.banUser(
      targetUserId,
      ctx.from.id,
      text
    );

    if (partnerTelegramId) {
      await safeSendMessage(
        ctx.telegram,
        partnerTelegramId,
        '👋 <b>Your chat partner disconnected and the chat has ended.</b>',
        mainMenuKeyboard()
      );
    }

    await safeSendMessage(
      ctx.telegram,
      bannedUser.telegram_id,
      `🚫 Your account has been suspended by moderation.\n<b>Reason:</b> ${escapeHtml(text)}`
    );

    await ctx.reply(
      `🚫 Banned <code>${escapeHtml(bannedUser.anon_id)}</code>.`,
      { parse_mode: 'HTML', ...adminHomeKeyboard() }
    );
    return true;
  }

  if (step === 'admin_add_uni') {
    ctx.state.user = await userService.clearUserState(user.id);
    const { university, created } = await universityService.findOrCreateUniversity(text, true);
    if (!created && !university.is_verified) {
      await universityService.setUniversityVerified(university.id, true);
    }

    await adminService.logAdminAction({
      adminTelegramId: ctx.from.id,
      actionType: 'add_university',
      details: { universityId: university.id, name: university.name },
    });

    await ctx.reply(
      `✅ Verified university saved: <b>${escapeHtml(university.name)}</b>`,
      { parse_mode: 'HTML', ...adminHomeKeyboard() }
    );
    return true;
  }

  return false;
}

function registerAdminHandlers(bot) {
  bot.command('admin', requireAdmin, async (ctx) => {
    return ctx.reply(buildAdminHomeText(), {
      parse_mode: 'HTML',
      ...adminHomeKeyboard(),
    });
  });

  bot.command('stats', requireAdmin, async (ctx) => {
    return renderStats(ctx);
  });

  bot.action('adm:home', requireAdmin, async (ctx) => {
    await safeAnswerCb(ctx);
    ctx.state.user = await userService.clearUserState(ctx.state.user.id);
    return safeEditOrReply(ctx, buildAdminHomeText(), adminHomeKeyboard());
  });

  bot.action('adm:stats', requireAdmin, async (ctx) => {
    await safeAnswerCb(ctx);
    return renderStats(ctx);
  });

  bot.action(/^adm:reps:(pending|all):(\d+)$/, requireAdmin, async (ctx) => {
    await safeAnswerCb(ctx);
    const status = ctx.match[1];
    const page = Number.parseInt(ctx.match[2], 10);
    return renderReportsPage(ctx, status, page);
  });

  bot.action(/^adm:rep:([0-9a-f-]{36})$/i, requireAdmin, async (ctx) => {
    await safeAnswerCb(ctx);
    return renderReportDetail(ctx, ctx.match[1]);
  });

  bot.action(/^adm:rrev:([0-9a-f-]{36})$/i, requireAdmin, async (ctx) => {
    const reportId = ctx.match[1];
    await reportService.updateReportStatus(reportId, 'reviewed', ctx.from.id);
    await adminService.logAdminAction({
      adminTelegramId: ctx.from.id,
      actionType: 'review_report',
      targetReportId: reportId,
    });
    await safeAnswerCb(ctx, 'Report marked reviewed.');
    return renderReportsPage(ctx, 'pending', 0);
  });

  bot.action(/^adm:rdis:([0-9a-f-]{36})$/i, requireAdmin, async (ctx) => {
    const reportId = ctx.match[1];
    await reportService.updateReportStatus(reportId, 'dismissed', ctx.from.id);
    await adminService.logAdminAction({
      adminTelegramId: ctx.from.id,
      actionType: 'dismiss_report',
      targetReportId: reportId,
    });
    await safeAnswerCb(ctx, 'Report dismissed.');
    return renderReportsPage(ctx, 'pending', 0);
  });

  bot.action(/^adm:rban:([0-9a-f-]{36})$/i, requireAdmin, async (ctx) => {
    const reportId = ctx.match[1];
    const rep = await reportService.getReportById(reportId);
    if (!rep || !rep.reported?.id) {
      return safeAnswerCb(ctx, 'Reported user no longer exists.', true);
    }

    const reason = `Moderation action (${formatReportCategory(rep.category)})`;
    const { user: bannedUser, partnerTelegramId } = await adminService.banUser(
      rep.reported.id,
      ctx.from.id,
      reason
    );

    await reportService.updateReportStatus(reportId, 'action_taken', ctx.from.id, reason);

    if (partnerTelegramId) {
      await safeSendMessage(
        ctx.telegram,
        partnerTelegramId,
        '👋 <b>Your chat partner disconnected and the chat has ended.</b>',
        mainMenuKeyboard()
      );
    }

    await safeSendMessage(
      ctx.telegram,
      bannedUser.telegram_id,
      `🚫 Your account has been suspended due to a confirmed community guidelines violation (${escapeHtml(formatReportCategory(rep.category))}).`
    );

    await safeAnswerCb(ctx, `Banned ${bannedUser.anon_id}.`, true);
    return renderReportsPage(ctx, 'pending', 0);
  });

  bot.action('adm:lookup', requireAdmin, async (ctx) => {
    await safeAnswerCb(ctx);
    ctx.state.user = await userService.setUserState(ctx.state.user.id, {
      step: 'admin_lookup_user',
    });
    return safeEditOrReply(
      ctx,
      '🔎 <b>Lookup User</b>\n\nSend the student’s <b>Anonymous ID</b> (e.g., <code>STU-A1B2C3D4</code>) or numeric <b>Telegram ID</b> (or send /cancel):'
    );
  });

  bot.action(/^adm:ban:([0-9a-f-]{36})$/i, requireAdmin, async (ctx) => {
    await safeAnswerCb(ctx);
    const targetUserId = ctx.match[1];
    ctx.state.user = await userService.setUserState(ctx.state.user.id, {
      step: 'admin_ban_reason',
      data: { targetUserId },
    });
    return safeEditOrReply(
      ctx,
      '🚫 <b>Ban User</b>\n\nType the ban reason to confirm suspension (or send /cancel):'
    );
  });

  bot.action(/^adm:unban:([0-9a-f-]{36})$/i, requireAdmin, async (ctx) => {
    const targetUserId = ctx.match[1];
    const unbanned = await adminService.unbanUser(targetUserId, ctx.from.id);
    await safeSendMessage(
      ctx.telegram,
      unbanned.telegram_id,
      '✅ Your account suspension has been lifted. You may resume using the platform.'
    );
    await safeAnswerCb(ctx, `Unbanned ${unbanned.anon_id}.`, true);
    return renderUserLookupCard(ctx, unbanned);
  });

  bot.action(/^adm:unis:(\d+)$/, requireAdmin, async (ctx) => {
    await safeAnswerCb(ctx);
    return renderUniversitiesPage(ctx, Number.parseInt(ctx.match[1], 10));
  });

  bot.action('adm:uadd', requireAdmin, async (ctx) => {
    await safeAnswerCb(ctx);
    ctx.state.user = await userService.setUserState(ctx.state.user.id, {
      step: 'admin_add_uni',
    });
    return safeEditOrReply(
      ctx,
      '➕ <b>Add Verified University</b>\n\nType the official university name (or send /cancel):'
    );
  });

  bot.action(/^adm:uv:([0-9a-f-]{36})$/i, requireAdmin, async (ctx) => {
    const uniId = ctx.match[1];
    const uni = await universityService.getUniversityById(uniId);
    if (!uni) return safeAnswerCb(ctx, 'University not found.', true);

    const updated = await universityService.setUniversityVerified(uni.id, !uni.is_verified);
    await adminService.logAdminAction({
      adminTelegramId: ctx.from.id,
      actionType: updated.is_verified ? 'verify_university' : 'unverify_university',
      details: { universityId: updated.id, name: updated.name },
    });
    await safeAnswerCb(
      ctx,
      `${updated.name}: ${updated.is_verified ? 'Verified' : 'Unverified'}`
    );
    return renderUniversitiesPage(ctx, 0);
  });

  bot.action(/^adm:ud:([0-9a-f-]{36})$/i, requireAdmin, async (ctx) => {
    const uniId = ctx.match[1];
    const uni = await universityService.getUniversityById(uniId);
    if (!uni) return safeAnswerCb(ctx, 'University not found.', true);

    await universityService.deleteUniversity(uniId);
    await adminService.logAdminAction({
      adminTelegramId: ctx.from.id,
      actionType: 'delete_university',
      details: { universityId: uniId, name: uni.name },
    });
    await safeAnswerCb(ctx, `Deleted ${uni.name}`);
    return renderUniversitiesPage(ctx, 0);
  });
}

module.exports = {
  registerAdminHandlers,
  handleAdminText,
};