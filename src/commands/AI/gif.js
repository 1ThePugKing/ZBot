import { SlashCommandBuilder, PermissionFlagsBits, MessageFlags } from 'discord.js';
import { InteractionHelper } from '../../utils/interactionHelper.js';
import { getCustomGifs, removeCustomGif, saveCustomGif } from '../../services/gifService.js';

const data = new SlashCommandBuilder()
  .setName('gif')
  .setDescription('Manage PrestoGPT’s saved GIF collection.')
  .addSubcommand((subcommand) =>
    subcommand
      .setName('save')
      .setDescription('Save a Discord GIF for PrestoGPT to use.')
      .addStringOption((option) =>
        option.setName('name').setDescription('A short name for this GIF.').setRequired(true).setMaxLength(50),
      )
      .addStringOption((option) =>
        option.setName('url').setDescription('The Discord attachment URL of the GIF.').setRequired(true).setMaxLength(1000),
      )
      .addStringOption((option) =>
        option.setName('keywords').setDescription('Words that help PrestoGPT choose this GIF.').setRequired(false).setMaxLength(100),
      ),
  )
  .addSubcommand((subcommand) =>
    subcommand.setName('list').setDescription('View the GIFs saved for PrestoGPT.'),
  )
  .addSubcommand((subcommand) =>
    subcommand
      .setName('remove')
      .setDescription('Remove a GIF from PrestoGPT’s collection.')
      .addIntegerOption((option) =>
        option.setName('number').setDescription('The number shown by /gif list.').setRequired(true).setMinValue(1).setMaxValue(10),
      ),
  );

export default {
  data,
  category: 'AI',

  async execute(interaction, config, client) {
    await InteractionHelper.safeDefer(interaction, { flags: MessageFlags.Ephemeral });
    if (!interaction.guildId) {
      return InteractionHelper.safeEditReply(interaction, { content: 'The saved GIF collection is only available inside servers.' });
    }

    const subcommand = interaction.options.getSubcommand();
    if (subcommand === 'list') {
      const gifs = await getCustomGifs(client, interaction.guildId);
      const content = gifs.length
        ? gifs.map((gif, index) => `**${index + 1}. ${gif.name}** · ${gif.keywords}`).join('\\n')
        : 'No GIFs have been saved yet. Use /gif save to add one.';
      return InteractionHelper.safeEditReply(interaction, { content: `**PrestoGPT GIF Collection (${gifs.length}/10)**\\n${content}` });
    }

    if (!interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild)) {
      return InteractionHelper.safeEditReply(interaction, { content: 'You need the **Manage Server** permission to change the saved GIF collection.' });
    }

    if (subcommand === 'save') {
      try {
        const result = await saveCustomGif(
          client,
          interaction.guildId,
          interaction.options.getString('url', true),
          interaction.options.getString('name', true),
          interaction.options.getString('keywords') || '',
        );
        return InteractionHelper.safeEditReply(interaction, {
          content: `Saved **${result.name}** to PrestoGPT’s GIF collection. (${result.count}/10) He can now use it when it fits the conversation.`,
        });
      } catch (error) {
        return InteractionHelper.safeEditReply(interaction, { content: error.message });
      }
    }

    if (subcommand === 'remove') {
      const number = interaction.options.getInteger('number', true);
      const removed = await removeCustomGif(client, interaction.guildId, number);
      return InteractionHelper.safeEditReply(interaction, {
        content: removed ? `Removed **${removed.name}** from PrestoGPT’s GIF collection.` : 'That GIF number does not exist. Use /gif list to check the collection.',
      });
    }
  },
};
