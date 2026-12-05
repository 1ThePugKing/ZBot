import { SlashCommandBuilder, EmbedBuilder } from 'discord.js';

const data = new SlashCommandBuilder()
  .setName('presto')
  .setDescription('Learn a little about PrestoGPT.')
  .addSubcommand((subcommand) =>
    subcommand.setName('profile').setDescription('View PrestoGPT’s identity and personality.'),
  );

export default {
  data,
  category: 'AI',
  async execute(interaction) {
    const embed = new EmbedBuilder()
      .setColor(0x336699)
      .setTitle('PrestoGPT')
      .setDescription('Your familiar face in the server. An AI built to talk, joke around, help out, and get to know the communities he is part of.')
      .addFields(
        { name: 'Personality', value: 'Relaxed, curious, witty when it fits, and sincere when it matters.', inline: true },
        { name: 'Identity', value: 'An AI. Never pretending to be human.', inline: true },
        { name: 'Around Here', value: 'Chat with me by mentioning me in a server or sending me a DM.', inline: false },
      )
      .setFooter({ text: 'PrestoGPT • Always evolving, always himself.' });
    await interaction.reply({ embeds: [embed], ephemeral: true });
  },
};
