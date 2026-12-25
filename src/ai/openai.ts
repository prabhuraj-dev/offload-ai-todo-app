import OpenAI from 'openai';
import { zodResponseFormat } from 'openai/helpers/zod';

import type { Assignment } from '../store/types';
import { AssignmentsSchema, buildUserMessage, SYSTEM_PROMPT, toAssignments } from './prompt';
import { AiError, type CategorizeRequest, type FetchLike } from './types';

export const OPENAI_MODEL = 'gpt-5.4-mini';

function createClient(apiKey: string, fetchImpl?: FetchLike) {
  return new OpenAI({
    apiKey,
    fetch: fetchImpl,
    timeout: 60_000,
    // Same reasoning as the Claude client: the user brings their own key.
    dangerouslyAllowBrowser: true,
  });
}

function toAiError(error: unknown): AiError {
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
  if (error instanceof OpenAI.APIError) {
    return new AiError('unknown', `OpenAI returned an error (${error.status ?? 'unknown'}).`);
  }
  return new AiError('unknown', 'Something went wrong while talking to OpenAI.');
}

export async function categorizeWithOpenAI(request: CategorizeRequest): Promise<Assignment[]> {
  const client = createClient(request.apiKey, request.fetch);
  try {
    const completion = await client.chat.completions.parse({
      model: OPENAI_MODEL,
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: buildUserMessage(request) },
      ],
      response_format: zodResponseFormat(AssignmentsSchema, 'assignments'),
    });
    const message = completion.choices[0]?.message;
    if (message?.refusal) throw new AiError('refused', 'OpenAI declined to sort this list.');
    return toAssignments(message?.parsed, request.todos);
  } catch (error) {
    throw toAiError(error);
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
