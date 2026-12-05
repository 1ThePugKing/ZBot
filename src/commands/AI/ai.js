import { SlashCommandBuilder, PermissionFlagsBits, MessageFlags } from 'discord.js';
import { InteractionHelper } from '../../utils/interactionHelper.js';
import { extractGifDirective, searchGif, createSavedGifAttachment } from '../../services/gifService.js';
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
  addAiKnowledge,
  getAiKnowledge,
  removeAiKnowledge,
  clearAiKnowledge,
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
      )
      .addAttachmentOption((option) =>
        option
          .setName('image')
          .setDescription('Optional image or GIF to show PrestoGPT.')
          .setRequired(false),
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
      .setName('knowledge-add')
      .setDescription('Add information to this server’s AI knowledge base (Manage Server required).')
      .addStringOption((option) =>
        option
          .setName('title')
          .setDescription('A short label, such as Server Rules or Staff Team.')
          .setRequired(true)
          .setMaxLength(80),
      )
      .addStringOption((option) =>
        option
          .setName('content')
          .setDescription('The information PrestoGPT should know.')
          .setRequired(true)
          .setMaxLength(900),
      ),
  )
  .addSubcommand((subcommand) =>
    subcommand
      .setName('knowledge-list')
      .setDescription('View this server’s saved AI knowledge (Manage Server required).'),
  )
  .addSubcommand((subcommand) =>
    subcommand
      .setName('knowledge-remove')
      .setDescription('Remove an entry from this server’s AI knowledge base (Manage Server required).')
      .addIntegerOption((option) =>
        option
          .setName('number')
          .setDescription('The entry number shown by /ai knowledge-list.')
          .setRequired(true)
          .setMinValue(1)
          .setMaxValue(40),
      ),
  )
  .addSubcommand((subcommand) =>
    subcommand
      .setName('knowledge-clear')
      .setDescription('Clear this server’s entire AI knowledge base (Manage Server required).')
      .addBooleanOption((option) =>
        option
          .setName('confirm')
          .setDescription('Confirm that you want to delete every knowledge entry.')
          .setRequired(true),
      ),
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
        const image = interaction.options.getAttachment('image');
        const answer = await askPrestoGPT(client, interaction, prompt, image ? [image] : []);
        const { text: replyText, query: gifQuery } = extractGifDirective(answer);
        let gif = null;
        if (gifQuery) gif = await searchGif(gifQuery, client, interaction.guildId).catch(() => null);
        return InteractionHelper.safeEditReply(interaction, {
          content: replyText || (gif ? "Here's one." : 'PrestoGPT has no text response.'),
          embeds: gif?.url ? [{ image: { url: gif.url }, footer: { text: gif.source === 'custom' ? 'From PrestoGPT’s saved GIFs' : 'Powered by GIPHY' } }] : [],\n          files: gif?.data ? [createSavedGifAttachment(gif)] : [],
        });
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

    if (subcommand === 'knowledge-add') {
      const title = interaction.options.getString('title', true);
      const content = interaction.options.getString('content', true);
      const result = await addAiKnowledge(client, interaction.guildId, title, content);
      if (result.reason === 'duplicate') {
        return InteractionHelper.safeEditReply(interaction, {
          content: 'An entry with that title already exists. Remove the old entry first, or choose a different title.',
        });
      }
      if (result.reason === 'limit') {
        return InteractionHelper.safeEditReply(interaction, {
          content: 'This server’s knowledge base is full (40 entries). Remove an old entry with /ai knowledge-remove before adding another.',
        });
      }
      return InteractionHelper.safeEditReply(interaction, {
        content: `Added **${result.entries[result.entries.length - 1].title}** to the server knowledge base. (${result.entries.length}/40)`,
      });
    }

    if (subcommand === 'knowledge-list') {
      const entries = await getAiKnowledge(client, interaction.guildId);
      if (!entries.length) {
        return InteractionHelper.safeEditReply(interaction, {
          content: 'This server’s knowledge base is empty. Use /ai knowledge-add to teach PrestoGPT something.',
        });
      }
      const lines = entries.map((entry, index) => `**${index + 1}. ${entry.title}**\n${entry.content}`);
      let content = '';
      for (const line of lines) {
        if (content.length + line.length + 2 > 1750) {
          content += '\n…Some entries were omitted. Use /ai knowledge-remove with an entry number to manage the list.';
          break;
        }
        content += `${content ? '\n\n' : ''}${line}`;
      }
      return InteractionHelper.safeEditReply(interaction, {
        content: `**Server Knowledge (${entries.length}/40)**\n${content}`,
      });
    }

    if (subcommand === 'knowledge-remove') {
      const number = interaction.options.getInteger('number', true);
      const result = await removeAiKnowledge(client, interaction.guildId, number);
      return InteractionHelper.safeEditReply(interaction, {
        content: result.removed
          ? `Removed **${result.removedEntry.title}** from the server knowledge base.`
          : `Knowledge entry #${number} does not exist. Use /ai knowledge-list to see the current entries.`,
      });
    }

    if (subcommand === 'knowledge-clear') {
      const confirmed = interaction.options.getBoolean('confirm', true);
      if (!confirmed) {
        return InteractionHelper.safeEditReply(interaction, {
          content: 'Nothing was deleted. Run /ai knowledge-clear again with confirm set to True if you really want to clear it.',
        });
      }
      const count = await clearAiKnowledge(client, interaction.guildId);
      return InteractionHelper.safeEditReply(interaction, {
        content: `The server knowledge base has been cleared. Deleted ${count} entr${count === 1 ? 'y' : 'ies'}.`,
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
