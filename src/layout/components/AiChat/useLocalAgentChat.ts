import { defineStore } from 'pinia';
import { onScopeDispose, shallowRef, type Component } from 'vue';

export interface LocalAgentChatView {
  owner: symbol;
  id: number;
  component: Component;
  props: Record<string, unknown>;
}

// The host and federated business modules share Pinia, not an imported module singleton.
export const useLocalAgentChatStore = defineStore('local-agent-chat', () => {
  const view = shallowRef<LocalAgentChatView>();
  let revision = 0;
  function open(owner: symbol, component: Component, props: Record<string, unknown>) {
    view.value = { owner, id: ++revision, component, props };
  }
  function close(owner?: symbol) {
    if (!owner || view.value?.owner === owner) view.value = undefined;
  }
  return { view, open, close };
});

/** The existing global drawer renders this transient view without changing the deployed agent session. */
export function useLocalAgentChat() {
  const store = useLocalAgentChatStore();
  const owner = Symbol('local-agent-chat');
  onScopeDispose(() => store.close(owner));
  return {
    openLocalChat: (component: Component, props: Record<string, unknown>) => store.open(owner, component, props),
  };
}
