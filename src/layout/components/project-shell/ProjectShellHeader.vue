<template>
  <header
    class="project-shell-header"
    :class="{ 'is-scrolled': shell.scrolled }"
  >
    <div class="project-shell-header__left">
      <button
        v-if="shell.narrow"
        type="button"
        class="project-shell-header__menu-trigger"
        :aria-label="$t('projectShell.openMenu')"
        :aria-expanded="!shell.collapsed"
        @click="emit('toggle-mobile-menu')"
      >
        <AIcon type="MenuUnfoldOutlined" aria-hidden="true" />
      </button>

      <HeaderContextTabs
        :context="context"
        @select="emit('select-tab', $event)"
        @back="emit('back')"
      />

      <div class="project-shell-header__left-ext">
        <RegistryComponent pageCode="layout" code="layout" @click="emit('layout-registry-click')" />
      </div>
    </div>

    <div class="project-shell-header__right right-content">
      <RegistryComponent pageCode="layout" code="headerRight">
        <AppProjectSwitcher key="project-switcher" />
        <template v-if="!shell.hideHeaderRight">
          <Resource v-if="shell.showResources" key="resource" />
          <Org key="org" />
          <Language key="Language" />
          <Notice key="notice" />
        </template>
      </RegistryComponent>
    </div>
  </header>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { AIcon } from '@jetlinks-web/components'
import RegistryComponent from '../../../components/RegisterComponents'
import AppProjectSwitcher from '../AppProjectSwitcher.vue'
import Language from '../Language.vue'
import Notice from '../Notice.vue'
import Org from '../Org.vue'
import Resource from '../Resource.vue'
import HeaderContextTabs from './HeaderContextTabs.vue'
import type { ProjectTopbarContext, ProjectTopbarTab } from '../../hooks/useProjectShellNavigation'

export interface ProjectShellHeaderState {
  narrow: boolean
  collapsed: boolean
  scrolled: boolean
  hideHeaderRight: boolean
  showResources: boolean
}

defineOptions({ name: 'ProjectShellHeader' })

defineProps<{
  context: ProjectTopbarContext
  shell: ProjectShellHeaderState
}>()

const emit = defineEmits<{
  (event: 'select-tab', tab: ProjectTopbarTab): void
  (event: 'back'): void
  (event: 'toggle-mobile-menu'): void
  (event: 'layout-registry-click'): void
}>()

const { t: $t } = useI18n()
</script>
