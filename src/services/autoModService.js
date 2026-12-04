import { PermissionFlagsBits } from 'discord.js';
import { getGuildConfig, updateGuildConfig } from './config/guildConfig.js';
import { logger } from '../utils/logger.js';

const DEFAULTS = {
  enabled: false,
  inviteFilter: true,
  spamFilter: true,
  capsFilter: false,
  mentionFilter: true,
  maxMentions: 5,
  spamCount: 5,
  spamWindowMs: 7000,
  punishment: 'timeout',
  logChannelId: null,
  raidMode: false,
  raidAccountAgeDays: 7,
};

const recentMessages = new Map();
const joinWindows = new Map();

export async function getAutoModConfig(client, guildId) {
  const guildConfig = await getGuildConfig(client, guildId);
  return { ...DEFAULTS, ...(guildConfig.automod || {}) };
}

export async function updateAutoModConfig(client, guildId, updates) {
  const current = await getAutoModConfig(client, guildId);
  const next = { ...current, ...updates };
  await updateGuildConfig(client, guildId, { automod: next });
  return next;
}

export async function inspectMessage(message, client) {
  if (!message.guild || message.author.bot || !message.member) return false;
  const config = await getAutoModConfig(client, message.guild.id);
  if (!config.enabled) return false;

  const member = message.member;
  if (member.permissions.has(PermissionFlagsBits.Administrator) ||
      member.permissions.has(PermissionFlagsBits.ManageMessages) ||
      member.permissions.has(PermissionFlagsBits.ManageGuild)) return false;

  const content = message.content || '';
  const now = Date.now();
  const key = `${message.guild.id}:${message.author.id}`;
  const history = (recentMessages.get(key) || []).filter(item => now - item.time < config.spamWindowMs);
  history.push({ time: now, content: content.toLowerCase().trim() });
  recentMessages.set(key, history);

  let reason = null;
  if (config.inviteFilter && /(?:https?:\/\/)?(?:www\.)?(?:discord\.gg|discord(?:app)?\.com\/invite)\/[\w-]+/i.test(content)) {
    reason = 'Discord invite links are not allowed';
  } else if (config.mentionFilter && message.mentions.users.size > config.maxMentions) {
    reason = `Mass mentioning (${message.mentions.users.size} mentions)`;
  } else if (config.spamFilter && (history.length >= config.spamCount || (history.length >= 3 && history.slice(-3).every(item => item.content && item.content === history[history.length - 1].content)))) {
    reason = 'Message spam';
  } else if (config.capsFilter && content.length >= 12) {
    const letters = content.replace(/[^a-z]/gi, '');
    const upper = letters.replace(/[^A-Z]/g, '').length;
    if (letters.length >= 12 && upper / letters.length >= 0.75) reason = 'Excessive capital letters';
  }

  if (!reason) return false;

  await message.delete().catch(() => {});
  if (config.punishment === 'timeout' && member.moderatable) {
    await member.timeout(5 * 60 * 1000, `AutoMod: ${reason}`).catch(error => logger.warn('AutoMod timeout failed:', error.message));
  }

  const logChannel = config.logChannelId ? message.guild.channels.cache.get(config.logChannelId) : null;
  if (logChannel?.isTextBased()) {
    await logChannel.send({
      content: `**AutoMod action**\nUser: <@${message.author.id}>\nChannel: <#${message.channel.id}>\nReason: ${reason}\nAction: ${config.punishment === 'timeout' ? '5-minute timeout (if permitted)' : 'Message deleted'}`,
      allowedMentions: { users: [], roles: [], parse: [] },
    }).catch(() => {});
  }
  return true;
}

export async function inspectNewMember(member, client) {
  const config = await getAutoModConfig(client, member.guild.id);
  if (!config.raidMode) return false;

  const now = Date.now();
  const recent = (joinWindows.get(member.guild.id) || []).filter(time => now - time < 10000);
  recent.push(now);
  joinWindows.set(member.guild.id, recent);

  const accountAge = now - member.user.createdTimestamp;
  const ageLimit = config.raidAccountAgeDays * 24 * 60 * 60 * 1000;
  if (recent.length >= 8 && accountAge < ageLimit && member.moderatable) {
    await member.timeout(10 * 60 * 1000, 'Anti-raid: newly created account joined during a join spike').catch(error => {
      logger.warn('Anti-raid timeout failed:', error.message);
    });
    return true;
  }
  return false;
}
