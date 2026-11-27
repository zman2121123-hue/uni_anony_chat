'use strict';

const reportService = require('../../services/report.service');
const chatService = require('../../services/chat.service');
const userService = require('../../services/user.service');
const { requireRegistered } = require('../middleware/auth.middleware');
const {
  reportCategoryKeyboard,
  reportSkipDescKeyboard,
  postReportActionKeyboard,
} = require('../keyboards/chat.keyboard');
const { REPORT_CATEGORIES, MAX_REPORT_DESC_LENGTH } = require('../../utils/constants');
const { isValidUUID, safeAnswerCb, safeEditOrReply } = require('../../utils/helpers');

async function startReportFlow(ctx, conversationId, reportedUserId) {
  ctx.state.user = await userService.setUserState(ctx.state.user.id, {
    step: 'report_category',
    data: { conversationId, reportedUserId },
  });

  return safeEditOrReply(
    ctx,
    '⚠️ <b>Report User</b>\n\nPlease select the reason for your report. Our moderation team reviews reports while protecting user privacy:',
    reportCategoryKeyboard()
  );
}

async function finalizeReport(ctx, description) {
  const user = ctx.state.user;
  const reportData = user.state?.data;

  if (!reportData || !reportData.reportedUserId || !reportData.category) {
    ctx.state.user = await userService.clearUserState(user.id);
    return ctx.reply('Report session expired. Please try again.');
  }

  // Re-verify user participated in this conversation before saving
  if (reportData.conversationId) {
    const participation = await chatService.getConversationPartnerForUser(
      reportData.conversationId,
      user.id
    );
    if (!participation || participation.partnerId !== reportData.reportedUserId) {
      ctx.state.user = await userService.clearUserState(user.id);
      return ctx.reply('Unable to verify conversation for this report.');
    }
  }

  await reportService.createReport({
    reporterId: user.id,
    reportedUserId: reportData.reportedUserId,
    conversationId: reportData.conversationId,
    category: reportData.category,
    description,
  });

  ctx.state.user = await userService.clearUserState(user.id);

  const activeChat = await chatService.getActiveConversation(user.id);
  const isReportingActivePartner =
    activeChat && activeChat.id === reportData.conversationId;

  const extra = postReportActionKeyboard(
    reportData.conversationId,
    Boolean(isReportingActivePartner)
  );

  return ctx.reply(
    '✅ <b>Report Submitted.</b>\n\nThank you for helping keep the university community safe. Moderators will review this report.',
    { parse_mode: 'HTML', ...(extra || {}) }
  );
}

async function handleReportText(ctx) {
  const user = ctx.state.user;
  if (user.state?.step !== 'report_description') return false;

  const text = ctx.message?.text?.trim();
  if (!text) {
    await ctx.reply('Please send a text description or tap <b>Submit Without Description</b>.', {
      parse_mode: 'HTML',
      ...reportSkipDescKeyboard(),
    });
    return true;
  }

  if (text.length > MAX_REPORT_DESC_LENGTH) {
    await ctx.reply(
      `Description is too long (${text.length}/${MAX_REPORT_DESC_LENGTH} characters). Please shorten it.`
    );
    return true;
  }

  await finalizeReport(ctx, text);
  return true;
}

function registerReportHandlers(bot) {
  // Start report for a recent ended conversation
  bot.action(/^rep:rec:([0-9a-f-]{36})$/i, requireRegistered, async (ctx) => {
    await safeAnswerCb(ctx);
    const convId = ctx.match[1];
    if (!isValidUUID(convId)) return;

    const participation = await chatService.getConversationPartnerForUser(
      convId,
      ctx.state.user.id
    );
    if (!participation) {
      return ctx.reply('Conversation not found.');
    }

    return startReportFlow(ctx, convId, participation.partnerId);
  });

  // Select report category
  bot.action(/^rep:cat:(ib|har|spm|im)$/, requireRegistered, async (ctx) => {
    await safeAnswerCb(ctx);
    const code = ctx.match[1];
    const catInfo = REPORT_CATEGORIES[code];
    const currentData = ctx.state.user.state?.data;

    if (!catInfo || !currentData?.reportedUserId) {
      return safeEditOrReply(ctx, 'Report session expired. Please start again.');
    }

    ctx.state.user = await userService.setUserState(ctx.state.user.id, {
      step: 'report_description',
      data: {
        ...currentData,
        category: catInfo.key,
      },
    });

    return safeEditOrReply(
      ctx,
      `⚠️ <b>Category:</b> ${catInfo.label}\n\nOptionally type a brief description of what happened (max ${MAX_REPORT_DESC_LENGTH} characters), or tap <b>Submit Without Description</b>:`,
      reportSkipDescKeyboard()
    );
  });

  bot.action('rep:submit:skip', requireRegistered, async (ctx) => {
    await safeAnswerCb(ctx, 'Submitting report...');
    await safeEditOrReply(ctx, '⏳ Submitting report...');
    return finalizeReport(ctx, null);
  });

  bot.action('rep:cancel', requireRegistered, async (ctx) => {
    await safeAnswerCb(ctx, 'Report cancelled.');
    ctx.state.user = await userService.clearUserState(ctx.state.user.id);
    return safeEditOrReply(ctx, '↩️ Report cancelled.');
  });
}

module.exports = {
  registerReportHandlers,
  startReportFlow,
  handleReportText,
};