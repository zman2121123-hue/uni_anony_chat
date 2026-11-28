'use strict';

const config = require('../../config/env');
const { cbBtn, inlineMenu } = require('../../utils/ui');

function paywallKeyboard() {
  const { priceEtb, durationDays } = config.subscription;
  return inlineMenu([
    [cbBtn(`💎 Unlock Filters — ${priceEtb} Birr / ${durationDays} Days`, 'sub:start', 'success')],
    [cbBtn('🔍 Use Free Random Match Instead', 'sub:free', 'primary')],
  ]);
}

function paymentMethodKeyboard() {
  return inlineMenu([
    [cbBtn('📱 Pay with Telebirr', 'sub:m:telebirr', 'primary')],
    [cbBtn('🏦 Pay with CBE Transfer', 'sub:m:cbe', 'primary')],
    [cbBtn('↩️ Cancel', 'sub:cancel')],
  ]);
}

function cancelReceiptKeyboard() {
  return inlineMenu([
    [cbBtn('⬅️ Change Payment Method', 'sub:start')],
    [cbBtn('❌ Cancel', 'sub:cancel', 'danger')],
  ]);
}

function adminPaymentReviewKeyboard(paymentId) {
  return inlineMenu([
    [
      cbBtn('✅ Approve (30 Days)', `adm:pay:ok:${paymentId}`, 'success'),
      cbBtn('❌ Reject', `adm:pay:no:${paymentId}`, 'danger'),
    ],
  ]);
}

module.exports = {
  paywallKeyboard,
  paymentMethodKeyboard,
  cancelReceiptKeyboard,
  adminPaymentReviewKeyboard,
};