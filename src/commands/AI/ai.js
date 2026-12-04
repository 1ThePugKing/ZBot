import { SlashCommandBuilder, PermissionFlagsBits, MessageFlags } from 'discord.js';
import { InteractionHelper } from '../../utils/interactionHelper.js';
import {
  askPrestoGPT,
  clearAiConversation,
  clearAiServerInstructions,
  isAiConfigured,
  setAiServerInstructions,
  setAiPersonality,
  addAiMemory,
  getAiMemories,
  forgetAiMemory,
  clearAiMemories,
} from '../../services/aiService.js';

const data = new SlashCommandBuilder()
  .setName('ai')
  .setDescription('Chat privately with PrestoGPT.')
  .addSubcommand((subcommand) =>
    subcommand
      .setName('chat')
      .setDescription('Ask PrestoGPT a question.')
      .addStringOption((option) =>
        option
          .setName('prompt')
          .setDescription('What would you like to ask?')
          .setRequired(true)
          .setMaxLength(1800),
      ),
  )
  .addSubcommand((subcommand) =>
    subcommand
      .setName('reset')
      .setDescription('Clear your private AI conversation history.'),
  )
  .addSubcommand((subcommand) =>
    subcommand
      .setName('configure')
      .setDescription('Set server-wide AI instructions (Manage Server required).')
      .addStringOption((option) =>
        option
          .setName('instructions')
          .setDescription('Personality, server facts, rules, or other guidance for the AI.')
          .setRequired(true)
          .setMaxLength(1800),
      ),
  )
  .addSubcommand((subcommand) =>
    subcommand
      .setName('clear-config')
      .setDescription('Remove server-wide AI instructions (Manage Server required).'),
  )
  .addSubcommand((subcommand) =>
    subcommand
      .setName('remember')
      .setDescription('Save a private fact for PrestoGPT to remember about you.')
      .addStringOption((option) =>
        option
          .setName('fact')
          .setDescription('A useful detail you want PrestoGPT to remember.')
          .setRequired(true)
          .setMaxLength(180),
      ),
  )
  .addSubcommand((subcommand) =>
    subcommand
      .setName('memories')
      .setDescription('View the private memories you have saved.'),
  )
  .addSubcommand((subcommand) =>
    subcommand
      .setName('forget')
      .setDescription('Remove one of your saved memories.')
      .addIntegerOption((option) =>
        option
          .setName('number')
          .setDescription('The memory number shown by /ai memories.')
          .setRequired(true)
          .setMinValue(1)
          .setMaxValue(20),
      ),
  )
  .addSubcommand((subcommand) =>
    subcommand
      .setName('clear-memory')
      .setDescription('Delete all of your saved PrestoGPT memories.'),
  )
  .addSubcommand((subcommand) =>
    subcommand
      .setName('personality')
      .setDescription('Choose PrestoGPT’s personality for this server (Manage Server required).')
      .addStringOption((option) =>
        option
          .setName('preset')
          .setDescription('The personality PrestoGPT should use.')
          .setRequired(true)
          .addChoices(
            { name: 'Presto (Default)', value: 'presto' },
            { name: 'Balanced', value: 'balanced' },
            { name: 'Friendly', value: 'friendly' },
            { name: 'Professional', value: 'professional' },
            { name: 'Witty', value: 'witty' },
            { name: 'Concise', value: 'concise' },
            { name: 'Roleplay', value: 'roleplay' },
          ),
      ),
  );

export default {
  data,
  category: 'AI',

  async execute(interaction, config, client) {
    await InteractionHelper.safeDefer(interaction, { flags: MessageFlags.Ephemeral });

    if (!interaction.guildId) {
      return InteractionHelper.safeEditReply(interaction, {
        content: 'PrestoGPT AI is currently available inside servers, not direct messages.',
      });
    }

    const subcommand = interaction.options.getSubcommand();

    if (subcommand === 'chat') {
      if (!isAiConfigured()) {
        return InteractionHelper.safeEditReply(interaction, {
          content: 'PrestoGPT AI is not configured yet. The bot owner needs to add the AI_API_KEY environment variable in Railway.',
        });
      }

      try {
        const prompt = interaction.options.getString('prompt', true);
        const answer = await askPrestoGPT(client, interaction, prompt);
        return InteractionHelper.safeEditReply(interaction, { content: answer });
      } catch (error) {
        const message = error.code === 'AI_COOLDOWN'
          ? error.message
          : error.code === 'AI_PROVIDER_UNAVAILABLE' || error.code === 'AI_PROVIDER_ERROR'
            ? error.message
            : 'I could not complete that request. Please try again shortly.';
        return InteractionHelper.safeEditReply(interaction, { content: message });
      }
    }

    if (subcommand === 'reset') {
      await clearAiConversation(client, interaction.guildId, interaction.user.id);
      return InteractionHelper.safeEditReply(interaction, {
        content: 'Your PrestoGPT conversation history has been cleared.',
      });
    }

    if (subcommand === 'remember') {
      const fact = interaction.options.getString('fact', true);
      const result = await addAiMemory(client, interaction.guildId, interaction.user.id, fact);
      if (result.reason === 'duplicate') {
        return InteractionHelper.safeEditReply(interaction, { content: 'I already have that saved.' });
      }
      if (result.reason === 'limit') {
        return InteractionHelper.safeEditReply(interaction, { content: 'Your memory list is full (20 items). Remove one with /ai forget or clear it with /ai clear-memory.' });
      }
      return InteractionHelper.safeEditReply(interaction, {
        content: `Saved to your private PrestoGPT memories. I can now use it in future chats. (${result.memories.length}/20)`,
      });
    }

    if (subcommand === 'memories') {
      const memories = await getAiMemories(client, interaction.guildId, interaction.user.id);
      const fullList = memories.map((memory, index) => `**${index + 1}.** ${memory}`).join('\n');
      const content = memories.length
        ? (fullList.length > 1750 ? `${fullList.slice(0, 1747)}…` : fullList)
        : 'You have no saved memories yet. Use /ai remember to save something.';
      return InteractionHelper.safeEditReply(interaction, {
        content: `**Your private PrestoGPT memories**\n${content}`,
      });
    }

    if (subcommand === 'forget') {
      const number = interaction.options.getInteger('number', true);
      const result = await forgetAiMemory(client, interaction.guildId, interaction.user.id, number);
      return InteractionHelper.safeEditReply(interaction, {
        content: result.removed
          ? `Memory #${number} has been removed.`
          : `Memory #${number} does not exist. Use /ai memories to see your list.`,
      });
    }

    if (subcommand === 'clear-memory') {
      await clearAiMemories(client, interaction.guildId, interaction.user.id);
      return InteractionHelper.safeEditReply(interaction, {
        content: 'All of your saved PrestoGPT memories have been deleted.',
      });
    }

    if (!interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild)) {
      return InteractionHelper.safeEditReply(interaction, {
        content: 'You need the **Manage Server** permission to change AI server settings.',
      });
    }

    if (subcommand === 'personality') {
      const personality = interaction.options.getString('preset', true);
      await setAiPersonality(client, interaction.guildId, personality);
      const labels = {
        presto: 'Presto (Default)',
        balanced: 'Balanced',
        friendly: 'Friendly',
        professional: 'Professional',
        witty: 'Witty',
        concise: 'Concise',
        roleplay: 'Roleplay',
      };
      return InteractionHelper.safeEditReply(interaction, {
        content: `PrestoGPT’s server personality is now **${labels[personality]}**. New replies will use this style.`,
      });
    }

    if (subcommand === 'configure') {
      const instructions = interaction.options.getString('instructions', true).trim();
      await setAiServerInstructions(client, interaction.guildId, instructions);
      return InteractionHelper.safeEditReply(interaction, {
        content: 'Server AI instructions saved. PrestoGPT will use them in future conversations.',
      });
    }

    if (subcommand === 'clear-config') {
      await clearAiServerInstructions(client, interaction.guildId);
      return InteractionHelper.safeEditReply(interaction, {
        content: 'Server AI instructions have been cleared.',
      });
    }
  },
};
