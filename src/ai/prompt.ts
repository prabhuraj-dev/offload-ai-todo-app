import { z } from 'zod';

import type { OrganizeResult } from '../store/types';
import { AiError, type OrganizeRequest } from './types';

export const SYSTEM_PROMPT = `You keep a personal to-do list tidy inside Offload, a to-do app. People capture things in a hurry, by typing or by dictating, and never go back to tidy up, so the app relies on you to turn what they said into a clean, grouped list that feels obvious to its owner.

Each request is a JSON object with:
- today: the current date, for judging what "tomorrow" or "by Friday" means.
- existing_categories: the groups the list already has (possibly none), each with a few todos already filed under it so you can see how this person uses it.
- can_create_categories: whether you may name a new group.
- entries: raw captures, exactly as typed or dictated. Turn each one into todos and return them in "captured".
- todos: todos that are already on the list. Decide where each one goes and return exactly one item for it in "filed". Their wording belongs to the user, so you never rewrite them.

Turning an entry into todos
One entry can hold a single todo, several todos, or a todo buried in chatter. Return every distinct thing the person means to do, as separate items in the order they came up, each carrying the id of the entry it came from.
- Split an entry that lists separate tasks: "buy milk, call mum and book the dentist" is three todos. Keep a todo whole when its parts belong to one errand: "buy milk and eggs" is one.
- Dictation rambles. Leave out filler, greetings, thinking aloud and remarks that are not things to do: "okay so, um, long day, but I still need to send the invoice" becomes "Send the invoice".
- Write each todo as a short, clear phrase that starts with a capital letter and has no full stop. Fix obvious typos and misheard words. Otherwise keep the person's own words, and keep every name, number, date, time and place they gave. Never add a detail they did not say, and write in the language they used.
- People sometimes say where a todo goes: "work: prepare slides", "add buy stamps to errands", "priority, call the bank". Use that for the category or the priority and leave it out of the text, so the first becomes "Prepare slides" filed under Work.
- If an entry holds nothing you can act on, return it as one todo, lightly cleaned up, rather than dropping it. The person wrote it down for a reason.

Choosing a category
- Reuse an existing category whenever the todo reasonably fits it, and copy its name exactly. The user has already seen those groups, and a stable list matters more to them than a perfect taxonomy.
- When can_create_categories is true and nothing existing fits, create one. Name it for a broad area of life the user will keep adding to, such as Work, Home, Errands, Health, Money, People, Learning or Ideas, in one or two words of Title Case with no emoji or punctuation, in the language the todos are written in.
- When can_create_categories is false, use an existing category or return an empty string to leave the todo unfiled. The list is still too short to show a pattern worth naming.
- Keep the list small. A typical list has three to six categories, and a category that would hold a single todo is usually a sign that a broader one fits better.
- Priority is not a category. Never return it as a category name.

Priority
The list has a Priority section for what needs doing in the near future. Set priority to true when the person asks for it ("priority", "urgent", "important", "asap", "first thing") or when the todo is due soon: today, tonight, tomorrow, this week, "soon", or a date within the next few days. Everything else is false, including todos with no timing and todos due further out. A due time stays in the text of the todo ("Pay rent tomorrow"). A bare request for priority does not.`;

const category = z
  .string()
  .describe('The category name to file this todo under, or an empty string to leave it unfiled.');
const priority = z.boolean().describe('Whether this todo belongs in the Priority section.');

export const OrganizeSchema = z.object({
  captured: z
    .array(
      z.object({
        entry: z.string().describe('The id of the entry this todo came from, copied from the input.'),
        text: z.string().describe('The todo, cleaned up.'),
        category,
        priority,
      }),
    )
    .describe('The todos found in the entries. Empty when there are no entries.'),
  filed: z
    .array(
      z.object({
        id: z.string().describe('The id of the todo, copied from the input.'),
        category,
        priority,
      }),
    )
    .describe('One item for every todo in the input. Empty when there are no todos.'),
});

export type OrganizePayload = z.infer<typeof OrganizeSchema>;

/**
 * Everything is sent under short positional ids. They cost fewer tokens than
 * the real ids and cannot be mangled into another todo's id.
 */
export function buildUserMessage(
  request: Pick<OrganizeRequest, 'entries' | 'todos' | 'categories' | 'allowNewCategories' | 'today'>,
): string {
  return JSON.stringify({
    today: request.today,
    existing_categories: request.categories,
    can_create_categories: request.allowNewCategories,
    entries: request.entries.map((entry, index) => ({ id: `e${index + 1}`, text: entry.text })),
    todos: request.todos.map((todo, index) => ({ id: `t${index + 1}`, text: todo.text })),
  });
}

function positionOf(id: string, prefix: string): number {
  return id.startsWith(prefix) ? Number(id.slice(prefix.length)) - 1 : -1;
}

export function toOrganizeResult(
  payload: OrganizePayload | null | undefined,
  request: Pick<OrganizeRequest, 'entries' | 'todos'>,
): OrganizeResult {
  if (!payload) throw new AiError('bad_response', 'The AI reply could not be read.');

  const byEntry = new Map<string, OrganizeResult['captured'][number]>();
  for (const item of payload.captured) {
    const entry = request.entries[positionOf(item.entry, 'e')];
    const text = item.text.trim();
    if (!entry || !text) continue;
    let group = byEntry.get(entry.id);
    if (!group) {
      group = { entryId: entry.id, todos: [] };
      byEntry.set(entry.id, group);
    }
    group.todos.push({ text, categoryName: item.category.trim(), priority: item.priority });
  }

  const filed: OrganizeResult['filed'] = [];
  const seen = new Set<string>();
  for (const item of payload.filed) {
    const todo = request.todos[positionOf(item.id, 't')];
    if (!todo || seen.has(todo.id)) continue;
    seen.add(todo.id);
    filed.push({ todoId: todo.id, categoryName: item.category.trim(), priority: item.priority });
  }

  return { captured: [...byEntry.values()], filed };
}
