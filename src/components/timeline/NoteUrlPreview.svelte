<script lang="ts">
  import { loadPreview } from '$lib/api/urlPreview';

  let { instance, link }: { instance: string; link: string } = $props();
  const result = $derived(loadPreview(instance, link));
  const host = $derived(new URL(link).host);
</script>

{#await result then summary}
  {#if summary}
    <a href={link} target="_blank" rel="noopener noreferrer"
      class="mt-1.5 block rounded border border-base-300 px-2.5 py-2 hover:bg-base-200">
      <span class="block truncate text-base-content/60">{host}</span>
      {#if summary.title}<strong class="line-clamp-2 break-words">{summary.title}</strong>{/if}
      {#if summary.description}<span class="line-clamp-2 break-words">{summary.description}</span>{/if}
    </a>
  {/if}
{/await}
