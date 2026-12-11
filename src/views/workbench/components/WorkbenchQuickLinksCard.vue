<template>
  <div v-if="links.length" class="wb-quick" :style="{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }">
    <button
      v-for="item in visibleLinks"
      :key="item.path"
      type="button"
      class="wb-quick__item"
      :title="item.title"
      @click="navigate(item.path, item.appCode)"
    >
      <span class="wb-quick__icon" aria-hidden="true">
        <AIcon :type="item.icon || 'LinkOutlined'" />
      </span>
      <span class="wb-quick__title">{{ item.title }}</span>
    </button>
  </div>
  <div v-else class="wb-card-empty">
    <span>{{ $t('projectWorkbench.cards.quick.empty') }}</span>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useRouter, type RouteRecordRaw } from 'vue-router'
import { storeToRefs } from 'pinia'
import { useI18n } from 'vue-i18n'
import { AIcon } from '@jetlinks-web/components'
import { useMenuAppStore } from '@jetlinks-web-core/store/menuApp'

defineOptions({ name: 'WorkbenchQuickLinksCard' })

const props = withDefaults(defineProps<{
  wide?: boolean
}>(), {
  wide: true,
})

const { t: $t } = useI18n()
const router = useRouter()
const menuAppStore = useMenuAppStore()
const { apps } = storeToRefs(menuAppStore)

interface QuickLinkItem {
  title: string
  path: string
  icon?: string
  appCode: string
}

const collectLeafMenus = (
  menus: RouteRecordRaw[],
  appCode: string,
  out: QuickLinkItem[],
  seen: Set<string>,
) => {
  for (const menu of menus) {
    if (out.length >= 12) return
    if (menu.children?.length) {
      collectLeafMenus(menu.children, appCode, out, seen)
      continue
    }
    const path = typeof menu.path === 'string' ? menu.path : ''
    const title = String(menu.meta?.title || menu.name || '')
    if (!path || !title || seen.has(path)) continue
    seen.add(path)
    out.push({
      title,
      path,
      icon: typeof menu.meta?.icon === 'string' ? menu.meta.icon : undefined,
      appCode,
    })
  }
}

const links = computed<QuickLinkItem[]>(() => {
  const out: QuickLinkItem[] = []
  const seen = new Set<string>()
  for (const app of apps.value) {
    collectLeafMenus(app.menus, app.code, out, seen)
    if (out.length >= 12) break
  }
  return out
})

const columns = computed(() => (props.wide ? 3 : 1))
const visibleLinks = computed(() => links.value.slice(0, props.wide ? 6 : 2))

const navigate = (path: string, appCode: string) => {
  menuAppStore.setPreferredAppCode(appCode)
  void router.push(path)
}
</script>
