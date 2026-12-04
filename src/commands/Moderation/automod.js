import { SlashCommandBuilder, PermissionFlagsBits, ChannelType, MessageFlags } from 'discord.js';
import { InteractionHelper } from '../../utils/interactionHelper.js';
import { getAutoModConfig, updateAutoModConfig } from '../../services/autoModService.js';

const data = new SlashCommandBuilder()
  .setName('automod')
  .setDescription('Configure automatic moderation and raid protection.')
  .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
  .addSubcommand(sub => sub.setName('status').setDescription('View this server’s AutoMod settings.'))
  .addSubcommand(sub => sub.setName('configure')
    .setDescription('Configure AutoMod filters and punishments.')
    .addBooleanOption(o => o.setName('enabled').setDescription('Turn AutoMod on or off.').setRequired(true))
    .addBooleanOption(o => o.setName('invites').setDescription('Block Discord invite links.').setRequired(true))
    .addBooleanOption(o => o.setName('spam').setDescription('Detect rapid and repeated messages.').setRequired(true))
    .addBooleanOption(o => o.setName('caps').setDescription('Detect excessive capital letters.').setRequired(true))
    .addBooleanOption(o => o.setName('mentions').setDescription('Detect mass mentions.').setRequired(true))
    .addIntegerOption(o => o.setName('max-mentions').setDescription('Maximum allowed user mentions (1-20).').setMinValue(1).setMaxValue(20))
    .addStringOption(o => o.setName('punishment').setDescription('Action when a filter triggers.').addChoices(
      { name: 'Delete message', value: 'delete' },
      { name: 'Delete + 5-minute timeout', value: 'timeout' },
    )))
  .addSubcommand(sub => sub.setName('log-channel').setDescription('Set the channel for AutoMod action logs.')
    .addChannelOption(o => o.setName('channel').setDescription('Text channel for AutoMod logs.').addChannelTypes(ChannelType.GuildText).setRequired(true)))
  .addSubcommand(sub => sub.setName('raid-mode').setDescription('Enable or disable cautious anti-raid protection.')
    .addBooleanOption(o => o.setName('enabled').setDescription('Enable detection of join spikes involving new accounts.').setRequired(true)));

export default {
  data,
  category: 'Moderation',
  async execute(interaction, config, client) {
    await InteractionHelper.safeDefer(interaction, { flags: MessageFlags.Ephemeral });
    const sub = interaction.options.getSubcommand();
    if (sub === 'status') {
      const c = await getAutoModConfig(client, interaction.guildId);
      return InteractionHelper.safeEditReply(interaction, { content:
        `**AutoMod:** ${c.enabled ? 'Enabled' : 'Disabled'}\n**Invite filter:** ${c.inviteFilter ? 'On' : 'Off'}\n**Spam filter:** ${c.spamFilter ? 'On' : 'Off'}\n**Caps filter:** ${c.capsFilter ? 'On' : 'Off'}\n**Mention filter:** ${c.mentionFilter ? `On (max ${c.maxMentions})` : 'Off'}\n**Punishment:** ${c.punishment}\n**Log channel:** ${c.logChannelId ? `<#${c.logChannelId}>` : 'Not set'}\n**Raid mode:** ${c.raidMode ? 'Enabled' : 'Disabled'}`
      });
    }
    if (sub === 'configure') {
      const c = await updateAutoModConfig(client, interaction.guildId, {
        enabled: interaction.options.getBoolean('enabled', true),
        inviteFilter: interaction.options.getBoolean('invites', true),
        spamFilter: interaction.options.getBoolean('spam', true),
        capsFilter: interaction.options.getBoolean('caps', true),
        mentionFilter: interaction.options.getBoolean('mentions', true),
        maxMentions: interaction.options.getInteger('max-mentions') ?? 5,
        punishment: interaction.options.getString('punishment') ?? 'timeout',
      });
      return InteractionHelper.safeEditReply(interaction, { content: `AutoMod settings saved. AutoMod is **${c.enabled ? 'enabled' : 'disabled'}**.` });
    }
    if (sub === 'log-channel') {
      const channel = interaction.options.getChannel('channel', true);
      await updateAutoModConfig(client, interaction.guildId, { logChannelId: channel.id });
      return InteractionHelper.safeEditReply(interaction, { content: `AutoMod logs will be sent to ${channel}.` });
    }
    if (sub === 'raid-mode') {
      const enabled = interaction.options.getBoolean('enabled', true);
      await updateAutoModConfig(client, interaction.guildId, { raidMode: enabled });
      return InteractionHelper.safeEditReply(interaction, { content: `Anti-raid mode is now **${enabled ? 'enabled' : 'disabled'}**. When enabled, accounts younger than 7 days may be timed out during a join spike.` });
    }
  },
};
