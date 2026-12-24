<template>
  <FullPage class="error-404-page" :flex="true">
    <ContentPanel class="error-404-page__panel" fill>
      <div class="error-404-page__body">
        <CloudEmpty type="page" :description="t('Error404.description')">
          <p v-if="missingPath" class="error-404-page__path">
            <code>{{ missingPath }}</code>
          </p>
          <div class="error-404-page__actions">
            <a-button type="primary" @click="goWorkbench">
              {{ t(isProject || !isCloudTenant || menu.hasResponeMenu ? 'Error404.backToHome' : 'Error404.backToWorkbench') }}
            </a-button>
            <a-button @click="goBack">
              {{ t('Error404.goBack') }}
            </a-button>
          </div>
        </CloudEmpty>
      </div>
    </ContentPanel>
  </FullPage>
</template>

<script lang="ts" setup name="404Page">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import FullPage from '@jetlinks-web-core/layout/FullPage.vue'
import ContentPanel from '@jetlinks-web-core/components/ContentPanel/index.vue'
import CloudEmpty from '@jetlinks-web-core/components/CloudEmpty/index.vue'
import { useMenuStore } from '@jetlinks-web-core/store/menu'
import { isCloudTenantRuntime, isProjectRuntime } from '@jetlinks-web-core/utils/project-runtime'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const isProject = isProjectRuntime()
const isCloudTenant = isCloudTenantRuntime()
const menu = useMenuStore()
const missingPath = computed(() => route.fullPath || '')

const goWorkbench = () => {
  void router.push(isProject ? '/' : menu.defaultEntryPath || '/').catch(() => undefined)
}

const goBack = () => {
  if (window.history.length > 1) {
    router.back()
    return
  }
  goWorkbench()
}
</script>

<style scoped lang="less">
.error-404-page {
  min-height: 100vh;
  padding: var(--space-4);
}

.error-404-page__panel {
  flex: 1 1 auto;
}

.error-404-page__body {
  display: flex;
  min-height: 100%;
  align-items: center;
  justify-content: center;
  padding: var(--space-8) var(--space-4);
}

.error-404-page__path {
  margin: 0 0 var(--space-3);
  color: var(--ink-2);
  font-size: var(--fs-12);
}

.error-404-page__path code {
  padding: var(--space-1) var(--space-2);
  border: 1px solid var(--line);
  border-radius: var(--r-1);
  background: var(--bg-sunken);
  font-family: var(--font-mono);
}

.error-404-page__actions {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: var(--space-3);
  margin-top: var(--space-2);
}
</style>
