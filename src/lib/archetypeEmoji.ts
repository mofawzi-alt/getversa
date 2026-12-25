// Emoji for a shared taste story: the identity's own emoji travels with the story.
export function resolveTasteStoryEmoji(content: any): string {
  return content?.archetype_emoji || '💎';
}
