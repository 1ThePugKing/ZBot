import { Events } from 'discord.js';
import { logger } from '../utils/logger.js';
import { inspectMessage } from '../services/autoModService.js';
import { getLevelingConfig, getUserLevelData } from '../services/leveling/leveling.js';
import { addXp } from '../services/leveling/xpSystem.js';
import { checkRateLimit } from '../utils/rateLimiter.js';
import { parsePrefixCommand } from '../utils/prefixParser.js';
import { supportsPrefixExecution, executePrefixCommand, resolvePrefixAccessKey } from '../utils/messageAdapter.js';
import { resolveCommandAlias, resolveSubcommandAlias } from '../config/commands/commandAliases.js';
import { getPrefixRestriction } from '../config/commands/prefixRestrictions.js';
import { getGuildConfig } from '../services/config/guildConfig.js';
import { getCommandPrefix, getBotMessage, isBotOwner, isCommandCategoryEnabled, isMaintenanceMode } from '../config/bot.js';
import { enforceAbuseProtection, formatCooldownDuration } from '../utils/abuseProtection.js';
import { createEmbed } from '../utils/embeds.js';
import { isCommandEnabled } from '../services/commandAccessService.js';
import { askPrestoGPT, isAiConfigured } from '../services/aiService.js';
import { extractGifDirective, searchGif, createSavedGifAttachment } from '../services/gifService.js';
import {
  getCountingGameConfig,
  saveCountingGameConfig,
  isValidCountingMessage,
  recordCorrectCount,
} from '../services/countingGameService.js';

const MESSAGE_XP_RATE_LIMIT_ATTEMPTS = 12;
const MESSAGE_XP_RATE_LIMIT_WINDOW_MS = 10000;

export default {
  name: Events.MessageCreate,
  async execute(message, client) {
    try {
      if (message.author.bot) return;

      if (!message.guild) {
        await handleDirectMessage(message, client);
        return;
      }

      logger.debug(`Message received from ${message.author.tag}: ${message.content}`);

      const autoModProcessed = await inspectMessage(message, client);
      if (autoModProcessed) return;

      const mentionProcessed = await handleBotMention(message, client);
      if (mentionProcessed) return;

      const countingProcessed = await handleCountingGame(message, client);
      if (countingProcessed) {
        return;
      }

      await handlePrefixCommand(message, client);

      await handleLeveling(message, client);
    } catch (error) {
      logger.error('Error in messageCreate event:', error);
    }
  }
};


async function handleDirectMessage(message, client) {
  if (!message.channel?.isDMBased?.() || message.author.bot || !message.content?.trim() && !message.attachments.size) return;
  if (!isAiConfigured()) {
    await message.reply("I'm not connected to my AI provider right now. Try again later.").catch(() => {});
    return;
  }

  const content = message.content.trim();
  if (/^(?:!reset|reset conversation|forget this conversation)$/i.test(content)) {
    await client.db.delete(`guild:dm:ai:conversation:${message.author.id}`);
    await message.reply("Fresh page. I've cleared our DM conversation history.").catch(() => {});
    return;
  }
  if (/^!forget$/i.test(content)) {
    await Promise.all([
      client.db.delete(`guild:dm:ai:conversation:${message.author.id}`),
      client.db.delete(`guild:dm:ai:memory:${message.author.id}`),
      client.db.delete(`user:${message.author.id}:ai:evolution`),
    ]);
    await message.reply("I've cleared our DM history and the private memories saved from our DMs.").catch(() => {});
    return;
  }

  const attachments = [...message.attachments.values()]
    .filter((item) => item.contentType?.startsWith('image/'))
    .slice(0, 3);
  try {
    await message.channel.sendTyping().catch(() => {});
    const context = {
      guildId: null,
      guild: null,
      channel: message.channel,
      user: message.author,
      member: null,
    };
    const prompt = content || 'Please describe the image I sent.';
    const answer = await askPrestoGPT(client, context, prompt, attachments);
    const { text: replyText, query: gifQuery } = extractGifDirective(answer);
    let gif = null;
    if (gifQuery) gif = await searchGif(gifQuery, client, null).catch(() => null);
    await message.reply({
      content: replyText || (gif ? "Here's one." : "I couldn't put together a reply just now."),
      embeds: gif?.url ? [{ image: { url: gif.url }, footer: { text: 'Powered by GIPHY' } }] : [],
      allowedMentions: { repliedUser: false },
    });
  } catch (error) {
    const reply = error.code === 'AI_COOLDOWN'
      ? error.message
      : "I hit a snag. Give me a moment and try again.";
    await message.reply({ content: reply, allowedMentions: { repliedUser: false } }).catch(() => {});
    if (error.code !== 'AI_COOLDOWN') logger.warn('Error handling PrestoGPT DM:', error.message);
  }
}

async function handleBotMention(message, client) {
  const botId = client.user?.id;
  if (!botId || !message.mentions.users.has(botId)) return false;

  const prompt = message.content
    .replace(new RegExp(`<@!?${botId}>`, 'g'), '')
    .trim();
  const visualAttachments = [
    ...message.attachments.values(),
    ...message.embeds.flatMap((embed) => [embed.image, embed.thumbnail].filter(Boolean).map((image) => ({
      url: image.url,
      contentType: 'image/png',
      size: 0,
    }))),
  ].filter((item) => item && typeof item.url === 'string');

  if (!prompt && !visualAttachments.length) {
    await message.reply({
      content: "Hey! What's up?",
      allowedMentions: { repliedUser: false },
    }).catch((error) => logger.warn('Could not reply to bot mention:', error.message));
    return true;
  }

  if (!isAiConfigured()) {
    await message.reply({
      content: "I'd love to answer, but my AI isn't configured right now.",
      allowedMentions: { repliedUser: false },
    }).catch(() => {});
    return true;
  }

  try {
    await message.channel.sendTyping().catch(() => {});
    const context = {
      guildId: message.guild.id,
      guild: message.guild,
      channel: message.channel,
      user: message.author,
      member: message.member,
    };
    const visualPrompt = prompt || 'Please describe the image or GIF I attached.';
    const answer = await askPrestoGPT(client, context, visualPrompt, visualAttachments);
    const { text: replyText, query: gifQuery } = extractGifDirective(answer);
    let gif = null;

    if (gifQuery) {
      try {
        gif = await searchGif(gifQuery, client, message.guild.id);
      } catch (error) {
        logger.warn('Could not search GIPHY for PrestoGPT reply:', error.message);
      }
    }

    await message.reply({
      content: replyText || (gif ? "Here's one." : "I couldn't put together a reply just now."),
      embeds: gif?.url ? [{
        image: { url: gif.url },
        footer: { text: gif.source === 'custom' ? 'From PrestoGPT’s saved GIFs' : 'Powered by GIPHY' },
      }] : [],
      files: gif?.data ? [createSavedGifAttachment(gif)] : [],
      allowedMentions: { repliedUser: false },
    });
  } catch (error) {
    const reply = error.code === 'AI_COOLDOWN'
      ? error.message
      : 'I hit a snag trying to answer that. Give me another try in a moment.';
    await message.reply({
      content: reply,
      allowedMentions: { repliedUser: false },
    }).catch(() => {});
    if (error.code !== 'AI_COOLDOWN') {
      logger.warn('Error handling bot mention chat:', error.message);
    }
  }

  return true;
}

async function handlePrefixCommand(message, client) {
  try {
    const guildConfig = await getGuildConfig(client, message.guild.id);
    const prefix = guildConfig?.prefix || getCommandPrefix();
    const parsed = parsePrefixCommand(message.content, prefix);
    
    if (!parsed) {
      return; 
    }

    let { commandName, args } = parsed;
    const musicPrefixShortcut = commandName.toLowerCase();
    const MUSIC_PREFIX_SHORTCUTS = new Set(['leave', 'pause', 'resume', 'skip', 'stop', 'volume']);
    if (MUSIC_PREFIX_SHORTCUTS.has(musicPrefixShortcut)) {
      commandName = 'music';
      args = [musicPrefixShortcut, ...args];
    }

    logger.info(`Prefix command detected: ${commandName}, args: ${args.join(', ')}`);

    const resolvedCommandName = resolveCommandAlias(commandName);
    logger.info(`Resolved command name: ${resolvedCommandName}`);
    const command = client.commands.get(resolvedCommandName);

    if (!command) {
      logger.warn(`Command not found: ${resolvedCommandName}`);
      return; 
    }

    if (isMaintenanceMode() && !isBotOwner(message.author.id)) {
      await message.channel.send({
        embeds: [createEmbed({
          title: 'Maintenance Mode',
          description: getBotMessage('maintenanceMode'),
          color: 'warning',
        })],
      }).catch(() => {});
      return;
    }

    if (!isCommandCategoryEnabled(command.category)) {
      await message.channel.send({
        embeds: [createEmbed({
          title: 'Feature Disabled',
          description: getBotMessage('commandDisabled'),
          color: 'error',
        })],
      }).catch(() => {});
      return;
    }

    const restriction = getPrefixRestriction(command, args, resolveSubcommandAlias);
    if (!supportsPrefixExecution(command) || restriction.blocked) {
      if (restriction.blocked && restriction.reason) {
        const embed = createEmbed({
          title: 'Slash Command Only',
          description: `${restriction.reason}\nUse \`/${resolvedCommandName}\` instead.`,
          color: 'info',
        });
        await message.channel.send({ embeds: [embed] }).catch(() => {});
      }
      return;
    }

    if (!(await isCommandEnabled(client, message.guild.id, resolvePrefixAccessKey(command.data, args), command.category))) {
      const embed = createEmbed({
        title: 'Command Disabled',
        description: 'This command has been disabled for this server.',
        color: 'error',
      });
      await message.channel.send({ embeds: [embed] }).catch(() => {});
      return;
    }

    const mockInteractionForProtection = {
      guildId: message.guild.id,
      user: message.author,
    };
    const abuseProtection = await enforceAbuseProtection(
      mockInteractionForProtection,
      command,
      resolvedCommandName,
    );
    if (!abuseProtection.allowed) {
      const formattedCooldown = formatCooldownDuration(abuseProtection.remainingMs);
      const embed = createEmbed({
        title: 'Command Cooldown',
        description: `This command is on cooldown. Please wait ${formattedCooldown} before trying again.`,
        color: 'error',
      });
      await message.channel.send({ embeds: [embed] }).catch(() => {});
      return;
    }

    logger.info(`Executing prefix command: ${prefix}${commandName} (resolved to ${resolvedCommandName}) by ${message.author.tag}`);
    
    await executePrefixCommand(command, message, args, client, prefix, guildConfig);
  } catch (error) {
    logger.error('Error handling prefix command:', error);
  }
}

async function handleCountingGame(message, client) {
  try {
    const config = await getCountingGameConfig(client, message.guild.id);
    if (!config.enabled || !config.channelId || message.channel.id !== config.channelId) {
      return false;
    }

    const content = message.content.trim();
    const validCount = isValidCountingMessage(content, config);
    const invalidAttempt = !validCount || message.author.id === config.lastUserId;

    if (invalidAttempt) {
      await message.delete().catch(() => {});
      await saveCountingGameConfig(client, message.guild.id, {
        ...config,
        nextNumber: 1,
        lastUserId: null,
        currentStreak: 0,
      });

      const failureMessage = await message.channel.send(`❌ Count broken by <@${message.author.id}>. The sequence has been reset to **1**.`);
      setTimeout(() => {
        failureMessage.delete().catch(() => {});
      }, 10000);

      return true;
    }

    await recordCorrectCount(client, message.guild.id, message.author.id);
    return true;
  } catch (error) {
    logger.error('Error handling counting game:', error);
    return false;
  }
}

async function handleLeveling(message, client) {
  try {
    const rateLimitKey = `xp-event:${message.guild.id}:${message.author.id}`;
    const canProcess = await checkRateLimit(rateLimitKey, MESSAGE_XP_RATE_LIMIT_ATTEMPTS, MESSAGE_XP_RATE_LIMIT_WINDOW_MS);
    if (!canProcess) {
      return;
    }

    const levelingConfig = await getLevelingConfig(client, message.guild.id);
    
    if (!levelingConfig?.enabled) {
      return;
    }

    if (levelingConfig.ignoredChannels?.includes(message.channel.id)) {
      return;
    }

    if (levelingConfig.ignoredRoles?.length > 0) {
      const member = await message.guild.members.fetch(message.author.id).catch(() => {
        return null;
      });
      if (member && member.roles.cache.some(role => levelingConfig.ignoredRoles.includes(role.id))) {
        return;
      }
    }

    if (levelingConfig.blacklistedUsers?.includes(message.author.id)) {
      return;
    }

    if (!message.content || message.content.trim().length === 0) {
      return;
    }

    const userData = await getUserLevelData(client, message.guild.id, message.author.id);

    const cooldownTime = levelingConfig.xpCooldown || 60;
    const now = Date.now();
    const timeSinceLastMessage = now - (userData.lastMessage || 0);

    if (timeSinceLastMessage < cooldownTime * 1000) {
      return;
    }

    const minXP = levelingConfig.xpRange?.min || levelingConfig.xpPerMessage?.min || 15;
    const maxXP = levelingConfig.xpRange?.max || levelingConfig.xpPerMessage?.max || 25;

    const safeMinXP = Math.max(1, minXP);
    const safeMaxXP = Math.max(safeMinXP, maxXP);

    const xpToGive = Math.floor(Math.random() * (safeMaxXP - safeMinXP + 1)) + safeMinXP;

    let finalXP = xpToGive;
    if (levelingConfig.xpMultiplier && levelingConfig.xpMultiplier > 1) {
      finalXP = Math.floor(finalXP * levelingConfig.xpMultiplier);
    }

    const result = await addXp(client, message.guild, message.member, finalXP);

    if (result?.leveledUp) {
      logger.info(
        `${message.author.tag} leveled up to level ${result.level} in ${message.guild.name}`
      );
    }
  } catch (error) {
    logger.error('Error handling leveling for message:', error);
  }
}