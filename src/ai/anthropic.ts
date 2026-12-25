import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';

import type { AiModel, OrganizeResult } from '../store/types';
import { buildUserMessage, OrganizeSchema, SYSTEM_PROMPT, toOrganizeResult } from './prompt';
import { AiError, defaultModels, type FetchLike, type OrganizeRequest } from './types';

/**
 * Models that can hand a declined request to another model on the server. On
 * any other model a declined list is reported, and the todos stay as typed.
 */
const SERVER_FALLBACK_MODELS = new Set([
  'claude-fable-5-2',
  'claude-fable-5-1',
  'claude-opus-5-5',
  'claude-opus-5',
  'claude-sonnet-5-5',
]);

function createClient(apiKey: string, fetchImpl?: FetchLike) {
  return new Anthropic({
    apiKey,
    fetch: fetchImpl,
    timeout: 60_000,
    // The key belongs to the person holding the phone and never leaves their
    // device except to reach Anthropic, so there is no server to hide it behind.
    dangerouslyAllowBrowser: true,
  });
}

function toAiError(error: unknown, model?: AiModel): AiError {
  if (error instanceof AiError) return error;
  if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) {
    return new AiError('auth', 'Claude did not accept that API key.');
  }
  if (error instanceof Anthropic.RateLimitError) {
    return new AiError('rate_limit', 'Claude is rate limiting this key. Try again in a moment.');
  }
  if (error instanceof Anthropic.APIConnectionError) {
    return new AiError('network', 'Could not reach Claude. Check your connection.');
  }
  // The request itself was turned down: the picked model is gone or cannot do this job.
  if (model && (error instanceof Anthropic.NotFoundError || error instanceof Anthropic.BadRequestError)) {
    return new AiError('model', `${model.name} cannot sort todos. Pick another model in Settings.`);
  }
  if (error instanceof Anthropic.APIError) {
    return new AiError('unknown', `Claude returned an error (${error.status ?? 'unknown'}).`);
  }
  return new AiError('unknown', 'Something went wrong while talking to Claude.');
}

export async function organizeWithAnthropic(request: OrganizeRequest): Promise<OrganizeResult> {
  const client = createClient(request.apiKey, request.fetch);
  const model = request.model ?? defaultModels.anthropic;
  const format = betaZodOutputFormat(OrganizeSchema);
  try {
    const response = await client.beta.messages.parse({
      model: model.id,
      max_tokens: 16000,
      // If the model declines a list on policy grounds, let the API retry on
      // its default fallback instead of leaving the user's todos untouched.
      ...(SERVER_FALLBACK_MODELS.has(model.id)
        ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const }
        : null),
      // Tidying and filing todos is routine work: low effort keeps it quick.
      output_config: model.supportsEffort ? { effort: 'low', format } : { format },
      system: SYSTEM_PROMPT,
      messages: [{ role: 'user', content: buildUserMessage(request) }],
    });
    if (response.stop_reason === 'refusal') {
      throw new AiError('refused', 'Claude declined to sort this list.');
    }
    if (response.stop_reason === 'max_tokens') {
      throw new AiError('bad_response', 'The list was too long to sort in one go.');
    }
    return toOrganizeResult(response.parsed_output, request);
  } catch (error) {
    throw toAiError(error, model);
  }
}

export async function verifyAnthropicKey(apiKey: string, fetchImpl?: FetchLike): Promise<void> {
  const client = createClient(apiKey, fetchImpl);
  try {
    // Listing models is free and proves the key works without spending tokens.
    await client.models.list({ limit: 1 });
  } catch (error) {
    throw toAiError(error);
  }
}

/** The models this key can use for sorting, newest first, as the API lists them. */
export async function listAnthropicModels(apiKey: string, fetchImpl?: FetchLike): Promise<AiModel[]> {
  const client = createClient(apiKey, fetchImpl);
  try {
    const all: AiModel[] = [];
    const structured: AiModel[] = [];
    for await (const info of client.models.list({ limit: 100 })) {
      const model: AiModel = {
        id: info.id,
        name: info.display_name || info.id,
        supportsEffort: info.capabilities?.effort?.low?.supported === true,
      };
      all.push(model);
      // Sorting depends on structured output, so models without it are left out.
      if (info.capabilities?.structured_outputs?.supported) structured.push(model);
    }
    // If the API reports no capabilities at all, offer everything rather than nothing.
    return structured.length > 0 ? structured : all;
  } catch (error) {
    throw toAiError(error);
  }
}
