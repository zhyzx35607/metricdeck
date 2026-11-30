<script setup lang="ts">
defineProps<{ title: string; detail?: string }>()
</script>
<template>
  <article class="advanced-frame">
    <header><h2>{{ title }}</h2><slot name="controls" /></header>
    <slot />
    <output aria-live="polite">{{ detail || 'Focus or select a mark to inspect it' }}</output>
  </article>
</template>
<style>
.advanced-frame { height:100%; display:grid; grid-template-rows:auto minmax(0,1fr) auto; padding:16px; gap:8px; border:1px solid var(--border-panel); border-radius:14px; background:var(--bg-panel); overflow:hidden; }
.advanced-frame header { display:flex; gap:12px; align-items:center; justify-content:space-between; }
.advanced-frame h2 { margin:0; font-size:16px; }
.advanced-frame svg { width:100%; height:100%; min-height:0; }
.advanced-frame text { fill:var(--text-primary); font:12px system-ui; pointer-events:none; }
.advanced-frame output { color:var(--text-secondary); font:12px ui-monospace,monospace; min-height:1.2em; }
.advanced-frame .mark { cursor:pointer; outline:none; }
.advanced-frame .mark:focus-visible { filter:drop-shadow(0 0 4px var(--accent-primary)); }
.advanced-frame .dimmed { opacity:.18; }
</style>
