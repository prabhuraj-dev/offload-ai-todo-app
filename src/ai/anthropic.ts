import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';

import type { Assignment } from '../store/types';
import { AssignmentsSchema, buildUserMessage, SYSTEM_PROMPT, toAssignments } from './prompt';
import { AiError, type CategorizeRequest, type FetchLike } from './types';

export const ANTHROPIC_MODEL = 'claude-opus-5-5';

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

function toAiError(error: unknown): AiError {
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
  if (error instanceof Anthropic.APIError) {
    return new AiError('unknown', `Claude returned an error (${error.status ?? 'unknown'}).`);
  }
  return new AiError('unknown', 'Something went wrong while talking to Claude.');
}

export async function categorizeWithAnthropic(request: CategorizeRequest): Promise<Assignment[]> {
  const client = createClient(request.apiKey, request.fetch);
  try {
    const response = await client.beta.messages.parse({
      model: ANTHROPIC_MODEL,
      max_tokens: 16000,
      // If the model declines a list on policy grounds, let the API retry on
      // its default fallback instead of leaving the user's todos unfiled.
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      // Filing todos is routine classification: low effort keeps it quick.
      output_config: { effort: 'low', format: betaZodOutputFormat(AssignmentsSchema) },
      system: SYSTEM_PROMPT,
      messages: [{ role: 'user', content: buildUserMessage(request) }],
    });
    if (response.stop_reason === 'refusal') {
      throw new AiError('refused', 'Claude declined to sort this list.');
    }
    if (response.stop_reason === 'max_tokens') {
      throw new AiError('bad_response', 'The list was too long to sort in one go.');
    }
    return toAssignments(response.parsed_output, request.todos);
  } catch (error) {
    throw toAiError(error);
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
