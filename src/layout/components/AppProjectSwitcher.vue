<template>
  <a-dropdown
    v-if="visible"
    :open="open"
    placement="bottomRight"
    :trigger="['click']"
    overlay-class-name="app-project-switcher-overlay"
    @openChange="handleOpenChange"
  >
    <button
      type="button"
      class="app-project-switcher__trigger"
      :aria-label="triggerAriaLabel"
      :aria-expanded="open"
    >
      <span class="app-project-switcher__dot" aria-hidden="true" />
      <span class="app-project-switcher__project" :title="projectName">{{ projectName }}</span>
      <AIcon class="app-project-switcher__caret" type="DownOutlined" aria-hidden="true" />
    </button>

    <template #overlay>
      <div class="app-project-switcher__panel" role="menu">
        <a
          class="app-project-switcher__item app-project-switcher__item--back"
          :href="workbenchHref"
          role="menuitem"
          @click="handleBackToWorkbench"
        >
          <AIcon class="app-project-switcher__item-icon" type="ArrowLeftOutlined" aria-hidden="true" />
          <span class="app-project-switcher__item-label">
            {{ t('components.AppProjectSwitcher.returnToWorkbench') }}
          </span>
        </a>

        <template v-if="loading || loadError || showModuleList">
          <div class="app-project-switcher__divider" role="separator" />

          <div v-if="loading" class="app-project-switcher__state" role="status">
            <a-spin size="small" />
            <span>{{ t('components.AppProjectSwitcher.loadingModules') }}</span>
          </div>

          <div v-else-if="loadError" class="app-project-switcher__state app-project-switcher__state--error" role="alert">
            <span>{{ t('components.AppProjectSwitcher.loadFailed') }}</span>
            <button
              type="button"
              class="app-project-switcher__retry"
              @click.stop="loadAuthorizedModules(true)"
            >
              {{ t('components.AppProjectSwitcher.retry') }}
            </button>
          </div>

          <template v-else-if="showModuleList">
            <div class="app-project-switcher__section-title">
              {{ t('components.AppProjectSwitcher.otherModules') }}
            </div>
            <template v-for="item in moduleItems" :key="item.appId">
              <div
                v-if="item.isCurrent"
                class="app-project-switcher__item app-project-switcher__item--current"
                role="menuitem"
                aria-current="page"
              >
                <span class="app-project-switcher__item-label" :title="item.name">{{ item.name }}</span>
                <span class="app-project-switcher__badge">
                  {{ t('components.AppProjectSwitcher.current') }}
                </span>
              </div>
              <a
                v-else
                class="app-project-switcher__item"
                :href="item.href"
                target="_blank"
                rel="noopener noreferrer"
                role="menuitem"
                @click="open = false"
              >
                <span class="app-project-switcher__item-label" :title="item.name">{{ item.name }}</span>
                <AIcon class="app-project-switcher__ext" type="ExportOutlined" aria-hidden="true" />
              </a>
            </template>
          </template>
        </template>
      </div>
    </template>
  </a-dropdown>
</template>

<script setup lang="ts">
import { computed, onScopeDispose, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { AIcon } from '@jetlinks-web-core/components'
import { getOwnMenuThree, readOwnMenuTree } from '@jetlinks-web-core/api/system/menu'
import { useSystemStore } from '@jetlinks-web-core/store/system'
import {
  createModuleAppRuntimeHref,
  createProjectRuntimeHref,
  getApplicationRuntimeEntry,
  getProjectCodeFromLocation,
  getProjectIdFromLocation,
  navigateToProjectRuntime,
} from '@jetlinks-web-core/utils/project-runtime'
import { OWNER_KEY } from '@jetlinks-web-core/utils/consts'
import { isNewTabBusinessApp } from '@jetlinks-web-core/utils/businessAppMenu'
import {
  collectAuthorizedModuleAppIds,
  collectModuleFallbackNames,
  listSubscribedAppMetas,
  resolveProjectDisplayName,
  resolveSubscribedAppName,
} from '../runtime/subscribedModules'

defineOptions({ name: 'AppProjectSwitcher' })

const { t, te } = useI18n()
const systemStore = useSystemStore()

const entry = computed(() => getApplicationRuntimeEntry())
const visible = computed(() => entry.value.type === 'application' && entry.value.kind === 'module')
const currentAppId = computed(() => (visible.value ? entry.value.applicationId : ''))

const projectName = computed(() => resolveProjectDisplayName(
  systemStore.systemInfo?.front?.title,
  t('components.AppProjectSwitcher.defaultProject'),
))

const triggerAriaLabel = computed(() => (
  `${projectName.value} - ${t('components.AppProjectSwitcher.switchModule')}`
))

const workbenchHref = computed(() => createProjectRuntimeHref(
  getProjectCodeFromLocation() || getProjectIdFromLocation(),
  '/workbench',
))

const open = ref(false)
const loading = ref(false)
const loaded = ref(false)
const loadError = ref(false)
const authorizedAppIds = ref<string[]>([])
const fallbackNames = ref<Map<string, string>>(new Map())

let requestGeneration = 0
let requestController: AbortController | undefined

const cancelPendingRequest = () => {
  requestController?.abort()
  requestController = undefined
}

onScopeDispose(cancelPendingRequest)

const loadAuthorizedModules = async (force = false) => {
  if (!visible.value) return
  if (loaded.value && !force) return

  cancelPendingRequest()
  const controller = typeof AbortController === 'function' ? new AbortController() : undefined
  requestController = controller
  const generation = ++requestGeneration
  loading.value = true
  loadError.value = false

  try {
    const response = await getOwnMenuThree(
      {
        paging: false,
        terms: [{ column: 'owner', value: OWNER_KEY }],
        sorts: [{ name: 'sortIndex', order: 'asc' }],
      },
      false,
      controller ? { signal: controller.signal } : undefined,
    )
    if (generation !== requestGeneration) return
    const menus = readOwnMenuTree(response)
    authorizedAppIds.value = [...collectAuthorizedModuleAppIds(menus)]
      .filter(appId => appId === currentAppId.value || isNewTabBusinessApp(appId))
    fallbackNames.value = collectModuleFallbackNames(menus)
    loaded.value = true
  } catch (error) {
    if (generation !== requestGeneration || controller?.signal.aborted) return
    loadError.value = true
  } finally {
    if (generation === requestGeneration) {
      loading.value = false
      if (requestController === controller) requestController = undefined
    }
  }
}

const handleOpenChange = (nextOpen: boolean) => {
  open.value = nextOpen
  if (nextOpen) {
    void loadAuthorizedModules()
  }
}

const moduleItems = computed(() => {
  const authorizedSet = new Set(authorizedAppIds.value)
  const resolved = listSubscribedAppMetas()
    .filter(({ meta }) => authorizedSet.has(meta.appId))
    .map(({ meta }) => ({
      appId: meta.appId,
      name: resolveSubscribedAppName(meta, t, te),
      href: createModuleAppRuntimeHref(meta.appId),
      isCurrent: meta.appId === currentAppId.value,
    }))
  const knownIds = new Set(resolved.map(item => item.appId))
  for (const appId of authorizedAppIds.value) {
    if (!knownIds.has(appId)) {
      resolved.push({
        appId,
        name: fallbackNames.value.get(appId) || appId,
        href: createModuleAppRuntimeHref(appId),
        isCurrent: appId === currentAppId.value,
      })
    }
  }
  return resolved
})

// 若当前账号仅具备这 1 个模块权限，则只展示「返回项目工作台」，不展示冗余模块列表。
const showModuleList = computed(() => (
  loaded.value && moduleItems.value.some(item => !item.isCurrent)
))

const handleBackToWorkbench = (event: MouseEvent) => {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) {
    open.value = false
    return
  }
  event.preventDefault()
  open.value = false
  navigateToProjectRuntime('/workbench')
}
</script>

<style scoped lang="less">
.app-project-switcher__trigger {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  height: 2rem;
  max-width: 13rem;
  min-width: 0;
  flex: 0 1 auto;
  padding: 0 var(--space-3);
  border: 0;
  border-radius: var(--r-pill);
  background: var(--shell-control-bg);
  color: var(--shell-ink-1);
  font-size: var(--fs-13);
  font-weight: 500;
  line-height: 1.25;
  white-space: nowrap;
  cursor: pointer;
  transition:
    background-color var(--duration-fast) var(--ease-out),
    color var(--duration-fast) var(--ease-out);

  &:hover {
    background: var(--shell-control-hover);
  }

  &:focus-visible {
    outline: 2px solid var(--primary-color);
    outline-offset: 2px;
  }
}

.app-project-switcher__dot {
  flex: none;
  width: 0.4375rem;
  height: 0.4375rem;
  border-radius: var(--r-pill);
  background: var(--success);
}

.app-project-switcher__project {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.app-project-switcher__caret {
  flex: none;
  font-size: var(--fs-12);
  color: var(--text-color-secondary);
}
</style>

<style lang="less">
.app-project-switcher-overlay {
  .ant-dropdown-content {
    padding: 0;
  }

  .app-project-switcher__panel {
    display: flex;
    flex-direction: column;
    gap: 2px;
    width: 14.5rem;
    max-height: 22rem;
    padding: var(--space-2);
    overflow-y: auto;
    overscroll-behavior: contain;
    border: 1px solid var(--line);
    border-radius: var(--r-6);
    background: var(--bg);
    box-shadow: var(--shadow-shell-menu);
  }

  .app-project-switcher__item {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-2);
    min-height: 2.125rem;
    padding: 0 var(--space-3);
    border: 0;
    border-radius: var(--r-4);
    background: transparent;
    color: var(--text-color);
    font-size: var(--fs-13);
    font-weight: 500;
    text-decoration: none;
    cursor: pointer;
    transition:
      background-color var(--duration-fast) var(--ease-out),
      color var(--duration-fast) var(--ease-out);

    &:hover {
      background: var(--bg-hover);
      color: var(--primary-color);
    }

    &:focus-visible {
      outline: 2px solid var(--primary-color);
      outline-offset: -2px;
    }

    &--back {
      justify-content: flex-start;
    }

    &--current {
      background: var(--shell-surface-subtle);
      color: var(--primary-color);
      font-weight: 600;
      cursor: default;

      &:hover {
        background: var(--shell-surface-subtle);
        color: var(--primary-color);
      }
    }
  }

  .app-project-switcher__item-icon {
    flex: none;
    font-size: var(--fs-13);
    color: var(--text-color-secondary);
  }

  .app-project-switcher__item-label {
    flex: 1 1 auto;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .app-project-switcher__badge {
    flex: none;
    padding: 1px var(--space-2);
    border-radius: var(--r-pill);
    background: var(--primary-color-1);
    color: var(--primary-color);
    font-size: var(--fs-12);
    font-weight: 500;
    white-space: nowrap;
  }

  .app-project-switcher__ext {
    flex: none;
    font-size: var(--fs-12);
    color: var(--text-color-secondary);
  }

  .app-project-switcher__divider {
    height: 1px;
    margin: var(--space-1) var(--space-2);
    background: var(--line);
  }

  .app-project-switcher__section-title {
    padding: var(--space-1) var(--space-3);
    color: var(--text-color-secondary);
    font-size: var(--fs-12);
    font-weight: 500;
  }

  .app-project-switcher__state {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-2);
    padding: var(--space-2) var(--space-3);
    color: var(--text-color-secondary);
    font-size: var(--fs-12);

    &--error {
      border-radius: var(--r-3);
      background: var(--shell-status-error-bg);
      color: var(--shell-status-error-ink);
    }
  }

  .app-project-switcher__retry {
    flex: none;
    padding: 2px var(--space-2);
    border: 0;
    border-radius: var(--r-pill);
    background: var(--bg);
    color: var(--text-color);
    font-size: var(--fs-12);
    font-weight: 500;
    cursor: pointer;
    transition: background-color var(--duration-fast) var(--ease-out);

    &:hover {
      background: var(--shell-control-hover);
    }
  }
}
</style>
