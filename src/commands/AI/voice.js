import { SlashCommandBuilder, MessageFlags } from 'discord.js';
import { joinVoiceAi, stopVoiceAi, getVoiceAiSession } from '../../services/voiceAiService.js';

const data = new SlashCommandBuilder()
  .setName('voice')
  .setDescription('Talk with PrestoGPT in a voice channel.')
  .addSubcommand((subcommand) => subcommand.setName('join').setDescription('Invite PrestoGPT to your current voice channel.'))
  .addSubcommand((subcommand) => subcommand.setName('leave').setDescription('Ask PrestoGPT to leave the voice channel.'))
  .addSubcommand((subcommand) => subcommand.setName('status').setDescription('Check whether PrestoGPT is listening in this server.'));

export default {
  data,
  category: 'AI',
  async execute(interaction, _config, client) {
    if (!interaction.guild || !interaction.guildId) {
      return interaction.reply({ content: 'Voice conversations are available inside servers.', flags: MessageFlags.Ephemeral });
    }
    const action = interaction.options.getSubcommand();
    const session = getVoiceAiSession(interaction.guildId);

    if (action === 'status') {
      return interaction.reply({
        content: session
          ? "I'm in <#" + session.channel.id + "> and listening for people who speak. Audio is processed for replies and isn't saved as a recording."
          : 'I am not currently in a voice channel in this server.',
        flags: MessageFlags.Ephemeral,
      });
    }

    if (action === 'leave') {
      if (!session) return interaction.reply({ content: 'I am not in a voice channel right now.', flags: MessageFlags.Ephemeral });
      const member = await interaction.guild.members.fetch(interaction.user.id);
      const inSameChannel = member.voice?.channelId === session.channel.id;
      const canManage = interaction.memberPermissions?.has('ManageGuild');
      if (!inSameChannel && !canManage) {
        return interaction.reply({ content: 'Join my voice channel or have Manage Server permission to ask me to leave.', flags: MessageFlags.Ephemeral });
      }
      await stopVoiceAi(interaction.guildId);
      return interaction.reply({ content: 'I have left the voice channel.', flags: MessageFlags.Ephemeral });
    }

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    try {
      const member = await interaction.guild.members.fetch(interaction.user.id);
      const joined = await joinVoiceAi(client, member);
      await interaction.editReply({
        content: "I'm in **" + joined.channel.name + "**. I can hear speech and respond out loud. Everyone in the channel should know that voice chat is active. I don't save audio recordings.",
      });
      if (joined.channel.isTextBased()) {
        await joined.channel.send('PrestoGPT is now in this voice channel and listening for conversation. Voice audio is processed to generate replies; audio recordings are not saved. Use `/voice leave` to end the session.').catch(() => {});
      }
    } catch (error) {
      await interaction.editReply({ content: error.message || 'I could not join that voice channel.' }).catch(() => {});
    }
  },
};
