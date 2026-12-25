import OpenAI from 'openai';
import { zodResponseFormat } from 'openai/helpers/zod';

import type { AiModel, OrganizeResult } from '../store/types';
import { buildUserMessage, OrganizeSchema, SYSTEM_PROMPT, toOrganizeResult } from './prompt';
import { AiError, defaultModels, type FetchLike, type OrganizeRequest } from './types';

function createClient(apiKey: string, fetchImpl?: FetchLike) {
  return new OpenAI({
    apiKey,
    fetch: fetchImpl,
    timeout: 60_000,
    // Same reasoning as the Claude client: the user brings their own key.
    dangerouslyAllowBrowser: true,
  });
}

function toAiError(error: unknown, model?: AiModel): AiError {
  if (error instanceof AiError) return error;
  if (error instanceof OpenAI.AuthenticationError || error instanceof OpenAI.PermissionDeniedError) {
    return new AiError('auth', 'OpenAI did not accept that API key.');
  }
  if (error instanceof OpenAI.RateLimitError) {
    return new AiError('rate_limit', 'OpenAI is rate limiting this key. Try again in a moment.');
  }
  if (error instanceof OpenAI.APIConnectionError) {
    return new AiError('network', 'Could not reach OpenAI. Check your connection.');
  }
  // The request itself was turned down: the picked model is gone or cannot do this job.
  if (model && (error instanceof OpenAI.NotFoundError || error instanceof OpenAI.BadRequestError)) {
    return new AiError('model', `${model.name} cannot sort todos. Pick another model in Settings.`);
  }
  if (error instanceof OpenAI.APIError) {
    return new AiError('unknown', `OpenAI returned an error (${error.status ?? 'unknown'}).`);
  }
  return new AiError('unknown', 'Something went wrong while talking to OpenAI.');
}

export async function organizeWithOpenAI(request: OrganizeRequest): Promise<OrganizeResult> {
  const client = createClient(request.apiKey, request.fetch);
  const model = request.model ?? defaultModels.openai;
  try {
    const completion = await client.chat.completions.parse({
      model: model.id,
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: buildUserMessage(request) },
      ],
      response_format: zodResponseFormat(OrganizeSchema, 'organized_todos'),
    });
    const message = completion.choices[0]?.message;
    if (message?.refusal) throw new AiError('refused', 'OpenAI declined to sort this list.');
    return toOrganizeResult(message?.parsed, request);
  } catch (error) {
    throw toAiError(error, model);
  }
}

export async function verifyOpenAIKey(apiKey: string, fetchImpl?: FetchLike): Promise<void> {
  const client = createClient(apiKey, fetchImpl);
  try {
    await client.models.list();
  } catch (error) {
    throw toAiError(error);
  }
}

const TEXT_MODEL = /^(gpt-\d|o\d)/;
/**
 * OpenAI lists every model the key can reach, with no hint of what each can do.
 * Leave out the ones that are not for text, the ones too old for structured
 * output, and dated snapshots that only repeat a model already in the list.
 */
const NOT_FOR_SORTING =
  /audio|realtime|tts|transcribe|whisper|image|embedding|moderation|search|instruct|codex|computer-use|deep-research|preview|^gpt-3|^gpt-4(-|$)|^o1-mini|-\d{4}-\d{2}-\d{2}$|-\d{4}$/;

export function isOpenAISortingModel(id: string): boolean {
  return TEXT_MODEL.test(id) && !NOT_FOR_SORTING.test(id);
}

/** The models this key can use for sorting, newest first. */
export async function listOpenAIModels(apiKey: string, fetchImpl?: FetchLike): Promise<AiModel[]> {
  const client = createClient(apiKey, fetchImpl);
  try {
    const found: { id: string; created: number }[] = [];
    for await (const model of client.models.list()) {
      if (isOpenAISortingModel(model.id)) found.push({ id: model.id, created: model.created });
    }
    found.sort((a, b) => b.created - a.created || a.id.localeCompare(b.id));
    return found.map(({ id }) => ({ id, name: id }));
  } catch (error) {
    throw toAiError(error);
  }
}
