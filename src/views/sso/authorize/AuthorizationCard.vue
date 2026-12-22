<template>
  <main class="authorization-page">
    <section class="authorization-card" aria-labelledby="authorization-title">
      <header>
        <img :src="system.layout.logo || logo" alt="" />
        <span>{{ system.layout.title || 'JetLinks' }}</span>
      </header>
      <h1 id="authorization-title">{{ title }}</h1>
      <slot />
    </section>
  </main>
</template>

<script setup lang="ts">
import logo from '@jetlinks-web-core/assets/bindPage/jetlinksLogo.png'
import { useSystemStore } from '@jetlinks-web-core/store/system'

defineProps<{ title: string }>()
const system = useSystemStore()
</script>

<style scoped lang="less">
.authorization-page {
  display: grid;
  place-items: center;
  box-sizing: border-box;
  min-height: 100vh;
  min-height: 100dvh;
  padding: var(--space-5);
  background: var(--jet-theme-bg-layout);
}

.authorization-card {
  box-sizing: border-box;
  width: min(100%, 32rem);
  min-width: 0;
  padding: clamp(var(--space-5), 5vw, var(--space-10));
  border: 1px solid var(--jet-theme-border-secondary);
  border-radius: var(--r-5);
  background: var(--jet-theme-bg-container);
  box-shadow: var(--shadow-pop);
  overflow-wrap: anywhere;

  header {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    font-size: var(--fs-16);
    font-weight: 600;
    color: var(--jet-theme-text);

    img { width: 2rem; height: 2rem; object-fit: contain; }
  }

  h1 {
    margin: var(--space-6) 0 var(--space-4);
    font-size: var(--fs-24);
    font-weight: 600;
    color: var(--jet-theme-text-title);
  }
}
</style>
