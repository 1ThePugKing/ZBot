import {
  AudioPlayerStatus,
  createAudioPlayer,
  createAudioResource,
  EndBehaviorType,
  entersState,
  joinVoiceChannel,
  VoiceConnectionStatus,
  StreamType,
} from '@discordjs/voice';
import { Readable } from 'node:stream';
import OpusScript from 'opusscript';
import { askPrestoGPT, isAiConfigured } from './aiService.js';
import { logger } from '../utils/logger.js';

const sessions = new Map();
const MAX_UTTERANCE_MS = 9000;
const MIN_PCM_BYTES = 48000 * 2 * 2 * 0.35;
const STT_MODEL = process.env.AI_STT_MODEL || 'whisper-large-v3-turbo';
const TTS_MODEL = process.env.AI_TTS_MODEL || 'canopylabs/orpheus-v1-english';
const TTS_VOICE = process.env.AI_TTS_VOICE || 'autumn';

function makeWav(pcm) {
  const header = Buffer.alloc(44);
  const channels = 2;
  const sampleRate = 48000;
  const bitsPerSample = 16;
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * channels * bitsPerSample / 8, 28);
  header.writeUInt16LE(channels * bitsPerSample / 8, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36);
  header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
}

async function transcribe(pcm, apiKey, baseUrl) {
  const wav = makeWav(pcm);
  const form = new FormData();
  form.append('file', new Blob([wav], { type: 'audio/wav' }), 'voice.wav');
  form.append('model', STT_MODEL);
  form.append('response_format', 'json');
  const response = await fetch(`${baseUrl}/audio/transcriptions`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}` },
    body: form,
    signal: AbortSignal.timeout(30000),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload?.error?.message || `Speech recognition failed (${response.status}).`);
  return String(payload.text || '').trim();
}

async function synthesize(text, apiKey, baseUrl) {
  const response = await fetch(`${baseUrl}/audio/speech`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: TTS_MODEL,
      voice: TTS_VOICE,
      input: String(text).slice(0, 700),
      response_format: 'wav',
    }),
    signal: AbortSignal.timeout(45000),
  });
  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    throw new Error(payload?.error?.message || `Speech generation failed (${response.status}).`);
  }
  return Buffer.from(await response.arrayBuffer());
}

async function captureSpeech(session, userId) {
  const opusStream = session.connection.receiver.subscribe(userId, {
    end: { behavior: EndBehaviorType.AfterSilence, duration: 900 },
  });
  const decoder = new OpusScript(48000, 2, OpusScript.Application.VOIP);
  const chunks = [];
  let totalBytes = 0;
  const startedAt = Date.now();
  try {
    for await (const packet of opusStream) {
      if (Date.now() - startedAt > MAX_UTTERANCE_MS) break;
      try {
        const decoded = decoder.decode(packet);
        chunks.push(decoded);
        totalBytes += decoded.length;
      } catch {
        // A damaged Opus frame should not discard the rest of the utterance.
      }
    }
  } finally {
    opusStream.destroy();
    decoder.delete();
  }
  if (totalBytes < MIN_PCM_BYTES) return null;
  return Buffer.concat(chunks, totalBytes);
}

async function enqueueSpeech(session, text, apiKey, baseUrl) {
  session.queue = session.queue.then(async () => {
    if (session.closed) return;
    const audio = await synthesize(text, apiKey, baseUrl);
    if (session.closed) return;
    const pcm = audio.length > 44 && audio.toString('ascii', 0, 4) === 'RIFF' ? audio.subarray(44) : audio;
    const resource = createAudioResource(Readable.from([pcm]), { inputType: StreamType.Raw, inlineVolume: false });
    session.player.play(resource);
    await new Promise((resolve) => {
      const done = (status) => {
        if (status === AudioPlayerStatus.Idle) {
          session.player.off('stateChange', onState);
          resolve();
        }
      };
      const onState = (_oldState, newState) => done(newState.status);
      session.player.on('stateChange', onState);
    });
  }).catch((error) => logger.warn('PrestoGPT voice output failed:', error.message));
  return session.queue;
}

async function handleSpeaker(session, userId) {
  if (session.closed || session.player.state.status !== AudioPlayerStatus.Idle || session.activeUsers.has(userId) || userId === session.guild.client.user.id) return;
  session.activeUsers.add(userId);
  try {
    const member = await session.guild.members.fetch(userId).catch(() => null);
    if (!member || member.user.bot) return;
    const pcm = await captureSpeech(session, userId);
    if (!pcm || session.closed) return;
    const { apiKey, baseUrl } = {
      apiKey: process.env.AI_API_KEY?.trim(),
      baseUrl: (process.env.AI_BASE_URL || 'https://api.openai.com/v1').trim().replace(/\/+$/, ''),
    };
    if (!apiKey) return;
    const transcript = await transcribe(pcm, apiKey, baseUrl);
    if (!transcript || transcript.length < 2) return;
    const context = {
      guildId: session.guild.id,
      guild: session.guild,
      channel: session.channel,
      user: member.user,
      member,
    };
    const answer = await askPrestoGPT(session.client, context, transcript);
    const spoken = answer.replace(/\[\[GIF:[\s\S]*?\]\]/gi, '').replace(/https?:\/\/\S+/g, 'link').trim();
    if (!spoken || session.closed) return;
    if (session.channel.isTextBased()) {
      await session.channel.send({
        content: `**${member.displayName}:** ${transcript.slice(0, 500)}\n**PrestoGPT:** ${spoken.slice(0, 1200)}`,
        allowedMentions: { parse: [] },
      }).catch(() => {});
    }
    await enqueueSpeech(session, spoken, apiKey, baseUrl);
  } catch (error) {
    if (error.code !== 'AI_COOLDOWN') logger.warn('PrestoGPT voice conversation error:', error.message);
  } finally {
    session.activeUsers.delete(userId);
  }
}

export async function joinVoiceAi(client, member) {
  if (!isAiConfigured()) throw new Error('AI_API_KEY is not configured.');
  const channel = member.voice?.channel;
  if (!channel || !channel.isVoiceBased()) throw new Error('Join a voice channel first.');
  const existing = sessions.get(channel.guild.id);
  if (existing) {
    if (existing.channel.id === channel.id) return existing;
    await stopVoiceAi(channel.guild.id);
  }

  const permissions = channel.permissionsFor(channel.guild.members.me);
  if (!permissions?.has(['Connect', 'Speak', 'ViewChannel'])) {
    throw new Error('I need permission to view, connect to, and speak in that voice channel.');
  }
  const connection = joinVoiceChannel({
    channelId: channel.id,
    guildId: channel.guild.id,
    adapterCreator: channel.guild.voiceAdapterCreator,
    selfDeaf: false,
    selfMute: false,
  });
  await entersState(connection, VoiceConnectionStatus.Ready, 20000);
  const player = createAudioPlayer();
  connection.subscribe(player);
  player.on('error', (error) => logger.warn('PrestoGPT voice player error:', error.message));
  const session = {
    client,
    guild: channel.guild,
    channel,
    connection,
    player,
    queue: Promise.resolve(),
    activeUsers: new Set(),
    closed: false,
  };
  sessions.set(channel.guild.id, session);
  connection.receiver.speaking.on('start', (userId) => {
    handleSpeaker(session, userId).catch((error) => logger.warn('Voice speaker handler failed:', error.message));
  });
  connection.on(VoiceConnectionStatus.Disconnected, () => {
    if (!session.closed) stopVoiceAi(channel.guild.id);
  });
  return session;
}

export async function stopVoiceAi(guildId) {
  const session = sessions.get(guildId);
  if (!session) return false;
  session.closed = true;
  session.player.stop(true);
  session.connection.destroy();
  sessions.delete(guildId);
  return true;
}

export async function stopAllVoiceAiSessions() {
  await Promise.all([...sessions.keys()].map((guildId) => stopVoiceAi(guildId)));
}

export function getVoiceAiSession(guildId) {
  return sessions.get(guildId) || null;
}
