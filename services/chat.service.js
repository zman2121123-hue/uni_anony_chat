'use strict';

const { supabase } = require('../config/supabase');
const { isValidUUID } = require('../utils/helpers');

async function getActiveConversation(userId) {
  if (!isValidUUID(userId)) return null;

  const { data: participant, error: partErr } = await supabase
    .from('active_chat_participants')
    .select('conversation_id')
    .eq('user_id', userId)
    .maybeSingle();

  if (partErr) throw partErr;
  if (!participant) return null;

  const { data: conv, error: convErr } = await supabase
    .from('conversations')
    .select(`
      id,
      user1_id,
      user2_id,
      status,
      started_at,
      message_count,
      user1:users!conversations_user1_id_fkey(
        id, telegram_id, anon_id, gender, age, bio,
        university:universities!users_university_id_fkey(id, name)
      ),
      user2:users!conversations_user2_id_fkey(
        id, telegram_id, anon_id, gender, age, bio,
        university:universities!users_university_id_fkey(id, name)
      )
    `)
    .eq('id', participant.conversation_id)
    .eq('status', 'active')
    .maybeSingle();

  if (convErr) throw convErr;
  if (!conv) return null;

  const partner = conv.user1_id === userId ? conv.user2 : conv.user1;
  return {
    id: conv.id,
    status: conv.status,
    started_at: conv.started_at,
    message_count: conv.message_count,
    partner,
  };
}

async function endConversation(userId, reason = 'user_ended') {
  if (!isValidUUID(userId)) throw new Error('Invalid user ID.');
  const { data, error } = await supabase.rpc('end_conversation', {
    p_user_id: userId,
    p_reason: reason,
  });

  if (error) throw error;
  return data;
}

async function recordMessageMetadata(conversationId, senderId, messageType) {
  const { error } = await supabase.rpc('record_message_metadata', {
    p_conversation_id: conversationId,
    p_sender_id: senderId,
    p_message_type: messageType,
  });

  if (error) throw error;
}

async function getRecentPartners(userId, limit = 5) {
  if (!isValidUUID(userId)) return [];

  const { data, error } = await supabase
    .from('conversations')
    .select(`
      id,
      user1_id,
      user2_id,
      status,
      started_at,
      ended_at,
      user1:users!conversations_user1_id_fkey(id, anon_id),
      user2:users!conversations_user2_id_fkey(id, anon_id)
    `)
    .or(`user1_id.eq.${userId},user2_id.eq.${userId}`)
    .eq('status', 'ended')
    .order('ended_at', { ascending: false })
    .limit(limit);

  if (error) throw error;

  return (data || [])
    .map((conv) => {
      const partner = conv.user1_id === userId ? conv.user2 : conv.user1;
      if (!partner) return null;
      return {
        conversationId: conv.id,
        partnerId: partner.id,
        partnerAnonId: partner.anon_id,
        endedAt: conv.ended_at || conv.started_at,
      };
    })
    .filter(Boolean);
}

async function getConversationPartnerForUser(conversationId, userId) {
  if (!isValidUUID(conversationId) || !isValidUUID(userId)) return null;

  const { data, error } = await supabase
    .from('conversations')
    .select('id, user1_id, user2_id, status')
    .eq('id', conversationId)
    .maybeSingle();

  if (error) throw error;
  if (!data) return null;

  if (data.user1_id === userId) {
    return { conversationId: data.id, partnerId: data.user2_id, status: data.status };
  }
  if (data.user2_id === userId) {
    return { conversationId: data.id, partnerId: data.user1_id, status: data.status };
  }
  return null;
}

module.exports = {
  getActiveConversation,
  endConversation,
  recordMessageMetadata,
  getRecentPartners,
  getConversationPartnerForUser,
};