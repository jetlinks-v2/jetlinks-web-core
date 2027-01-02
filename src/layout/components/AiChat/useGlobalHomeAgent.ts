import { onBeforeUnmount, watch } from 'vue';
import { useRouter, type RouteLocationNormalizedLoaded } from 'vue-router';
import { useOrganizationScopeStore, useUserStore } from '@jetlinks-web-core/store';
import { useAIStore } from '@jetlinks-web-core/store/ai';
import { useMenuStore } from '@jetlinks-web-core/store/menu';
import {
  getProjectIdFromLocation,
  getProjectRuntimeConfig,
  isProjectRuntime,
  normalizeProjectRuntimePath,
} from '@jetlinks-web-core/utils/project-runtime';
import {
  collectHomeAgentVisibleMenus,
  createHomeAgentRuntime,
  HOME_AGENT_CAPABILITY_CHANGE_EVENT,
  HOME_AGENT_CLIENT_ID,
  type HomeAgentConversationMessageContext,
  type HomeAgentRuntime,
} from './homeAgentCapabilities';
import {
  createHomeAgentCapabilityLoaderTool,
  loadHomeAgentCapabilityProviders,
} from './routeCapabilityLoader';
import {
  createProjectBubbleParameters,
  createProjectGeneralAgentRuntime,
} from './projectGeneralAgentRuntime';
import { loadGeneralAgentExtensions } from './generalAgentExtensionLoader';
import { hasAgentConversationComponent, subscribeAgentConversationProviders } from './useAgentConversationComponent';
import {
  PROJECT_GENERAL_AGENT_CLIENT_ID,
  PROJECT_GENERAL_AGENT_SUBJECT_TYPE,
  type GeneralAgentRuntime,
} from './generalAgentRuntime';

import { resolveHomeAgentConversationContext } from './homeAgentConversationContext';

const normalizeMessageText = (value: unknown) => String(value || '').trim();

export const resolveProjectGlobalAgentScopeId = (
  runtimeProjectId: unknown,
  pathnameProjectId: unknown,
) => (
  normalizeMessageText(runtimeProjectId)
  || normalizeMessageText(pathnameProjectId)
);

export const shouldUseProjectGlobalAgent = (
  projectRuntime: boolean,
  projectId: unknown,
) => projectRuntime && !!normalizeMessageText(projectId);

const resolveRoutePageAgentClientId = (route: RouteLocationNormalizedLoaded) => {
  const meta = (route.meta || {}) as Record<string, any>;
  const config = meta.pageAgent || meta.aiAgent || {};
  return String(
    meta.pageAgentClientId
    || meta.aiAgentClientId
    || config.clientId
    || '',
  ).trim();
};

const resolveMessageContent = (message: Record<string, any>) => normalizeMessageText(
  message.content
  || message.text
  || message.payload?.content
  || message.payload?.text
  || message.payload?.message,
);

const isAiDialogueHubRoute = (route: RouteLocationNormalizedLoaded) => {
  const normalizedPath = normalizeProjectRuntimePath(route.path);
  const routeName = String(route.name || '').trim();
  return normalizedPath === '/ai-search-hub'
    || normalizedPath === '/ai-dialogue'
    || routeName === 'ai-search-hub'
    || routeName === 'AiDialogue';
};

const navigationOwner = () => {
  const user = useUserStore();
  const organization = useOrganizationScopeStore();
  const id = user.userInfo.id;
  const revision = organization.revision;
  return () => !!id && user.userInfo.id === id && user.isCurrentSession() && organization.revision === revision;
};

const useProjectGlobalAgent = (
  route: RouteLocationNormalizedLoaded,
  projectId: string,
) => {
  const router = useRouter();
  const aiStore = useAIStore();
  const menuStore = useMenuStore();
  let syncing = false;
  let syncTimer: number | undefined;
  let managedClientId = '';
  let preparedRouteClientId = '';
  let latestUserMessage: Record<string, any> | undefined;
  let activeRuntime: GeneralAgentRuntime | undefined;
  let unsubscribeRuntime: (() => void) | undefined;
  let disposed = false;

  const isHubRoute = () => isAiDialogueHubRoute(route);

  const releasePreparedRouteAgent = () => {
    if (!preparedRouteClientId) return;
    aiStore.releaseAgentConversation(preparedRouteClientId);
    preparedRouteClientId = '';
  };

  const prepareRouteAgent = () => {
    const clientId = resolveRoutePageAgentClientId(route);
    if (!clientId || clientId === PROJECT_GENERAL_AGENT_CLIENT_ID) {
      releasePreparedRouteAgent();
      return false;
    }
    if (preparedRouteClientId && preparedRouteClientId !== clientId) {
      releasePreparedRouteAgent();
    }
    if (aiStore.pendingClientId === clientId || aiStore.activeClientId === clientId) {
      preparedRouteClientId = clientId;
      return true;
    }
    aiStore.prepareAgentConversation(clientId);
    preparedRouteClientId = clientId;
    return true;
  };

  const recordConversationMessage = (message: Record<string, any>) => {
    if (message?.type !== 'user' && message?.type !== 'human') return;
    const content = resolveMessageContent(message);
    if (!content) return;
    latestUserMessage = resolveHomeAgentConversationContext(message, content, latestUserMessage);
  };

  const createRuntimeParameters = (runtime: GeneralAgentRuntime) => ({
    ...createProjectBubbleParameters(runtime),
    'builtinToolGroup.dataset.recordsOnly': true,
    clientTools: runtime.clientTools,
    clientToolsVersion: runtime.clientToolsVersion,
    skillBindings: runtime.skillBindings,
    projectId,
    scopeType: PROJECT_GENERAL_AGENT_SUBJECT_TYPE,
    scopeKey: projectId,
  });

  const applyRuntimeParameters = (runtime: GeneralAgentRuntime) => {
    if (runtime !== activeRuntime || aiStore.activeClientId !== PROJECT_GENERAL_AGENT_CLIENT_ID) return;
    aiStore.parameters = {
      ...aiStore.parameters,
      ...createRuntimeParameters(runtime),
    };
  };

  const buildRuntime = () => {
    if (activeRuntime) return activeRuntime;
    const runtime = createProjectGeneralAgentRuntime({
      isNavigationCurrent: navigationOwner(),
      route,
      router,
      projectId,
      menus: () => menuStore.siderMenus as Record<string, any>[],
      getLatestUserMessage: () => latestUserMessage,
      onConversationMessage: recordConversationMessage,
      onCapabilitiesLoaded: refreshParameters,
      onMenuOpened: () => {
        if (!disposed && aiStore.activeClientId === PROJECT_GENERAL_AGENT_CLIENT_ID && !hasOtherAgentActivity()) {
          aiStore.setDrawer(false);
        }
      },
    });
    activeRuntime = runtime;
    unsubscribeRuntime = runtime.subscribeClientTools(() => applyRuntimeParameters(runtime));
    return runtime;
  };

  const releaseManagedAgent = () => {
    if (!managedClientId) return;
    aiStore.releaseAgentConversation(managedClientId);
    managedClientId = '';
  };

  const hasOtherAgentActivity = () => (
    (!!aiStore.pendingClientId && aiStore.pendingClientId !== PROJECT_GENERAL_AGENT_CLIENT_ID)
    || (aiStore.showAiButton && aiStore.activeClientId !== PROJECT_GENERAL_AGENT_CLIENT_ID)
  );

  const refreshParameters = () => {
    if (resolveRoutePageAgentClientId(route) || aiStore.activeClientId !== PROJECT_GENERAL_AGENT_CLIENT_ID) return;
    if (!aiStore.agentList.length) return;
    const runtime = buildRuntime();
    runtime.refreshContext();
    applyRuntimeParameters(runtime);
  };

  const sync = async () => {
    if (disposed || !menuStore.initialized) return;
    if (!hasAgentConversationComponent('access')) {
      releasePreparedRouteAgent();
      releaseManagedAgent();
      return;
    }
    if (syncing) return;
    if (isHubRoute()) {
      releasePreparedRouteAgent();
      releaseManagedAgent();
      return;
    }

    // 页面专用助手由页面自身组装上下文；全局气泡只预留会话，避免覆盖专用参数。
    if (prepareRouteAgent()) {
      releaseManagedAgent();
      return;
    }

    if (aiStore.activeClientId === PROJECT_GENERAL_AGENT_CLIENT_ID && aiStore.agentList.length) {
      managedClientId = PROJECT_GENERAL_AGENT_CLIENT_ID;
      refreshParameters();
      return;
    }
    if (hasOtherAgentActivity()) return;

    syncing = true;
    try {
      await loadGeneralAgentExtensions({ loadAll: true });
      if (disposed || !menuStore.initialized || isHubRoute() || !hasAgentConversationComponent('access')) return;
      // 异步加载期间页面助手可能已经接管，查询前必须重新确认所有权，避免全局助手覆盖新 owner。
      if (prepareRouteAgent()) {
        releaseManagedAgent();
        return;
      }
      if (hasOtherAgentActivity()) return;
      const runtime = buildRuntime();
      runtime.refreshContext();
      managedClientId = PROJECT_GENERAL_AGENT_CLIENT_ID;
      await aiStore.queryAgent(PROJECT_GENERAL_AGENT_CLIENT_ID, createRuntimeParameters(runtime));
      if (disposed) return;
      managedClientId = aiStore.activeClientId === PROJECT_GENERAL_AGENT_CLIENT_ID
        ? PROJECT_GENERAL_AGENT_CLIENT_ID
        : '';
      if (managedClientId) applyRuntimeParameters(runtime);
    } finally {
      syncing = false;
    }
  };

  const scheduleSync = () => {
    if (syncTimer) window.clearTimeout(syncTimer);
    syncTimer = window.setTimeout(() => {
      syncTimer = undefined;
      void sync();
    }, 160);
  };

  watch(
    () => [route.fullPath, menuStore.initialized, menuStore.siderMenus, menuStore.siderMenus.length],
    scheduleSync,
    { immediate: true, flush: 'post' },
  );

  // A page can release its assistant without navigating (for example, closing an editor).
  watch(
    () => [aiStore.pendingClientId, aiStore.activeClientId],
    ([pending, active], previous) => {
      if (!pending && !active && previous?.some(client => client && client !== PROJECT_GENERAL_AGENT_CLIENT_ID)) {
        scheduleSync();
      }
    },
    { flush: 'post' },
  );

  const unsubscribeProviders = subscribeAgentConversationProviders(scheduleSync);
  window.addEventListener(HOME_AGENT_CAPABILITY_CHANGE_EVENT, scheduleSync);
  onBeforeUnmount(() => {
    disposed = true;
    unsubscribeProviders();
    if (syncTimer) window.clearTimeout(syncTimer);
    releasePreparedRouteAgent();
    releaseManagedAgent();
    unsubscribeRuntime?.();
    activeRuntime?.dispose();
    unsubscribeRuntime = undefined;
    activeRuntime = undefined;
    window.removeEventListener(HOME_AGENT_CAPABILITY_CHANGE_EVENT, scheduleSync);
  });
};

export const useGlobalHomeAgent = (route: RouteLocationNormalizedLoaded) => {
  const projectId = resolveProjectGlobalAgentScopeId(
    getProjectRuntimeConfig().projectCode,
    getProjectIdFromLocation(),
  );
  if (shouldUseProjectGlobalAgent(isProjectRuntime(), projectId)) {
    useProjectGlobalAgent(route, projectId);
    return;
  }

  const aiStore = useAIStore();
  const menuStore = useMenuStore();
  let syncing = false;
  let syncTimer: number | undefined;
  let preparedRouteClientId = '';
  let latestUserMessage: HomeAgentConversationMessageContext | undefined;
  let activeRuntime: HomeAgentRuntime | undefined;
  let unsubscribeRuntime: (() => void) | undefined;
  let disposed = false;

  const recordConversationMessage = (message: HomeAgentConversationMessageContext & Record<string, any>) => {
    const localUserMessage = message?.type === 'user'
      && (
        message?.headers?.origin === 'client'
        || normalizeMessageText(message.id).startsWith('local-user:')
      );
    if (!localUserMessage) {
      return;
    }
    const content = resolveMessageContent(message);
    if (!content) {
      return;
    }
    latestUserMessage = resolveHomeAgentConversationContext(message, content, latestUserMessage);
  };

  const createRuntimeParameters = (runtime: HomeAgentRuntime) => ({
    ...runtime.parameters,
    'builtinToolGroup.dataset.recordsOnly': true,
    'builtinToolGroup.json.enabled': false,
    'builtinToolGroup.media.enabled': false,
    'builtinToolGroup.validate.enabled': false,
    'builtinToolGroup.script.enabled': false,
    'builtinToolGroup.memory.enabled': false,
    clientTools: runtime.clientTools,
    clientToolsVersion: runtime.clientToolsVersion,
    skillBindings: runtime.skillBindings,
  });

  const applyRuntimeParameters = (runtime: HomeAgentRuntime) => {
    if (!isHomeAgentActive() || runtime !== activeRuntime) return;
    aiStore.parameters = {
      ...aiStore.parameters,
      ...createRuntimeParameters(runtime),
    };
  };

  const refreshHomeRuntime = () => {
    if (activeRuntime) {
      activeRuntime.refreshContext();
      return activeRuntime;
    }
    const runtime = createHomeAgentRuntime({
      isNavigationCurrent: navigationOwner(),
      currentView: () => String(route.name || route.path || ''),
      extraTools: () => [createHomeAgentCapabilityLoaderTool(refreshParameters)],
      getLatestUserMessage: () => latestUserMessage,
      onConversationMessage: recordConversationMessage,
      onMenuOpened: () => {
        if (!disposed && isHomeAgentActive() && !hasOtherAgentActivity()) aiStore.setDrawer(false);
      },
    });
    activeRuntime = runtime;
    unsubscribeRuntime = runtime.subscribeClientTools(() => applyRuntimeParameters(runtime));
    return runtime;
  };

  const isHomeAgentActive = () => aiStore.parameters?.subjectId === HOME_AGENT_CLIENT_ID;

  const hasOtherAgentActivity = () => (
    (!!aiStore.pendingClientId && aiStore.pendingClientId !== HOME_AGENT_CLIENT_ID)
    || (aiStore.showAiButton && !isHomeAgentActive())
  );

  const getRoutePageAgentClientId = () => {
    return resolveRoutePageAgentClientId(route);
  };

  const releasePreparedRouteAgent = () => {
    if (!preparedRouteClientId) return;
    aiStore.releaseAgentConversation(preparedRouteClientId);
    preparedRouteClientId = '';
  };

  const prepareRouteAgent = () => {
    const clientId = getRoutePageAgentClientId();
    if (!clientId || clientId === HOME_AGENT_CLIENT_ID) {
      releasePreparedRouteAgent();
      return false;
    }
    if (preparedRouteClientId && preparedRouteClientId !== clientId) {
      releasePreparedRouteAgent();
    }
    if (aiStore.pendingClientId === clientId || aiStore.activeClientId === clientId) {
      preparedRouteClientId = clientId;
      return true;
    }
    if (preparedRouteClientId !== clientId) {
      aiStore.prepareAgentConversation(clientId);
      preparedRouteClientId = clientId;
    }
    return true;
  };

  const refreshParameters = () => {
    if (!aiStore.agentList.length || !isHomeAgentActive()) return;

    applyRuntimeParameters(refreshHomeRuntime());
  };

  const sync = async () => {
    if (disposed || !menuStore.initialized) return;
    if (!hasAgentConversationComponent('access')) {
      releasePreparedRouteAgent();
      aiStore.releaseAgentConversation(HOME_AGENT_CLIENT_ID);
      return;
    }
    if (isAiDialogueHubRoute(route)) {
      releasePreparedRouteAgent();
      aiStore.releaseAgentConversation(HOME_AGENT_CLIENT_ID);
      return;
    }
    if (prepareRouteAgent()) return;
    if (syncing || hasOtherAgentActivity()) return;

    syncing = true;
    try {
      await loadHomeAgentCapabilityProviders({ loadAll: true, visibleMenus: collectHomeAgentVisibleMenus() });
      if (disposed || !menuStore.initialized || isAiDialogueHubRoute(route) || !hasAgentConversationComponent('access')) return;
      // 异步加载期间页面助手可能已经接管，查询前必须重新确认所有权，避免全局助手覆盖新 owner。
      if (prepareRouteAgent() || hasOtherAgentActivity()) return;
      if (isHomeAgentActive() && aiStore.agentList.length) {
        refreshParameters();
        return;
      }
      const runtime = refreshHomeRuntime();
      await aiStore.queryAgent(HOME_AGENT_CLIENT_ID, createRuntimeParameters(runtime));
      applyRuntimeParameters(runtime);
    } finally {
      syncing = false;
    }
  };

  const scheduleSync = () => {
    if (syncTimer) {
      window.clearTimeout(syncTimer);
    }
    syncTimer = window.setTimeout(() => {
      syncTimer = undefined;
      void sync();
    }, 160);
  };

  const handleCapabilityChange = () => {
    scheduleSync();
  };

  // Invalidate revoked bindings before another call can use the old menu snapshot.
  watch(
    [() => menuStore.siderMenus, () => menuStore.siderMenus.length],
    () => {
      if (activeRuntime) applyRuntimeParameters(refreshHomeRuntime());
      scheduleSync();
    },
    { flush: 'sync' },
  );

  watch(
    () => [route.fullPath, menuStore.initialized],
    scheduleSync,
    { immediate: true, flush: 'post' },
  );

  watch(
    () => [aiStore.pendingClientId, aiStore.activeClientId],
    ([pending, active], previous) => {
      if (!pending && !active && previous?.some(client => client && client !== HOME_AGENT_CLIENT_ID)) {
        scheduleSync();
      }
    },
    { flush: 'post' },
  );

  const unsubscribeProviders = subscribeAgentConversationProviders(scheduleSync);
  window.addEventListener(HOME_AGENT_CAPABILITY_CHANGE_EVENT, handleCapabilityChange);

  onBeforeUnmount(() => {
    disposed = true;
    unsubscribeProviders();
    if (syncTimer) {
      window.clearTimeout(syncTimer);
    }
    releasePreparedRouteAgent();
    aiStore.releaseAgentConversation(HOME_AGENT_CLIENT_ID);
    unsubscribeRuntime?.();
    activeRuntime?.dispose();
    unsubscribeRuntime = undefined;
    activeRuntime = undefined;
    window.removeEventListener(HOME_AGENT_CAPABILITY_CHANGE_EVENT, handleCapabilityChange);
  });
};
