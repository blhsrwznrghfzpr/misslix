import type { entities } from 'misskey-js';
import type { UnicodeEmojiEntry } from './unicodeEmojiData';

type EmojiDetailed = entities.EmojiDetailed;

/** Return the best matching tier, preserving instance order within each tier. */
export function searchCustomEmojis(query: string, emojis: EmojiDetailed[]): EmojiDetailed[] {
  const terms = query.toLowerCase().replace(/:/g, '').trim().split(/\s+/);
  if (!terms[0]) return [];

  const buckets: EmojiDetailed[][] = Array.from({ length: 7 }, () => []);
  for (const emoji of emojis) {
    const name = emoji.name.toLowerCase();
    const aliases = (emoji.aliases ?? []).map(alias => alias.toLowerCase());
    const category = (emoji.category ?? '').toLowerCase();
    const term = terms[0];
    let rank: number;
    if (terms.length > 1) {
      const fields = [name, ...aliases];
      const missing = terms.filter(word => !fields.some(field => field.includes(word)));
      if (!missing.every(word => category.includes(word))) continue;
      rank = missing.length ? 6 : 0;
    } else if (name === term) rank = 0;
    else if (aliases.includes(term)) rank = 1;
    else if (name.startsWith(term)) rank = 2;
    else if (aliases.some(alias => alias.startsWith(term))) rank = 3;
    else if (name.includes(term)) rank = 4;
    else if (aliases.some(alias => alias.includes(term))) rank = 5;
    else if (category.includes(term)) rank = 6;
    else continue;
    buckets[rank].push(emoji);
  }

  const seen = new Set<string>();
  return buckets.flat().filter(emoji => {
    if (seen.has(emoji.name)) return false;
    seen.add(emoji.name);
    return true;
  });
}

/**
 * Unicode絵文字を検索する。
 * 名前・スラッグで部分一致し、完全一致を先頭に移動してから limit 件を返す。
 * スライスを完全一致の移動後に行うことで、文字数の少ない絵文字も確実にヒットする。
 */
export function searchUnicodeEmojis(
  query: string,
  emojis: UnicodeEmojiEntry[],
  limit = 50,
): UnicodeEmojiEntry[] {
  const q = query.trim().toLowerCase();
  if (q.length === 0) return [];

  const filtered = emojis.filter((e) => e.name.includes(q) || e.slug.includes(q));

  // 完全一致（名前またはスラッグ）をスライス前に先頭へ移動
  const exactIndex = filtered.findIndex((e) => e.name === q || e.slug === q);
  if (exactIndex > 0) {
    const [exact] = filtered.splice(exactIndex, 1);
    filtered.unshift(exact);
  }

  return filtered.slice(0, limit);
}
