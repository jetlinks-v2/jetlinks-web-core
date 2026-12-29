<script setup lang="ts">
import { computed, defineAsyncComponent, defineComponent, useSlots } from 'vue'
import { useRoute } from 'vue-router'
import FullPage from '@jetlinks-web-core/layout/FullPage.vue'
import ProjectSecondaryMenu from '@jetlinks-web-core/layout/components/ProjectSecondaryMenu.vue'
import { useMenuStore } from '@jetlinks-web-core/store/menu'
import BasicInfo from './components/BasicInfo.vue'
import { useCenter, type AccountCenterTab } from './useCenter'

defineOptions({ name: 'Center' })
const props = defineProps<{ embedded?: boolean; hideNavigation?: boolean; extensionTab?: AccountCenterTab }>()

const menu = useMenuStore()
const fullPageProps = { transparentBackground: true, fixed: false, padding: 0, margin: '0' }

const slots = useSlots()
const StationMessage = defineAsyncComponent(() => import('./components/StationMessage/index.vue'))
const Subscribe = defineAsyncComponent({
  loader: () => import('./components/Subscribe/index.vue'),
  suspensible: !slots['loading-subscriptions'],
  loadingComponent: slots['loading-subscriptions'] && defineComponent({ setup: () => () => slots['loading-subscriptions']?.() }),
  delay: 0,
})
const PersonalToken = defineAsyncComponent({
  loader: () => import('./components/PersonalToken/index.vue'),
  suspensible: !slots['loading-tokens-page'],
  loadingComponent: slots['loading-tokens-page'] && defineComponent({ setup: () => () => slots['loading-tokens-page']?.() }),
  delay: 0,
})
const ContactDialog = defineAsyncComponent(() => import('./components/ContactDialog/index.vue'))
const HomeView = defineAsyncComponent(() => import('./components/HomeView/index.vue'))
const EditPassword = defineAsyncComponent(() => import('./components/EditPassword/index.vue'))

const {
  activeKey, activeTitle, frameworkItems, hasFrameworkNavigation,
  profile, loading, loadError, contactVerificationState, contactTarget, confirmedContactValue,
  accountInfoVisible, homeViewVisible, editPasswordVisible,
  selectContent, loadAccount, openAccountInfo, closeAccountInfo,
} = useCenter(() => props.extensionTab, { hideNavigation: props.hideNavigation })

const route = useRoute()
const hasVisibleFrameworkNav = computed(() => hasFrameworkNavigation && route.query?.layout !== 'false')

</script>

<template>
  <j-page-container :pure="embedded">
    <component
      :is="embedded ? 'div' : FullPage"
      v-bind="embedded ? {} : fullPageProps"
      class="personal-center"
      :class="{ 'personal-center--embedded': embedded }"
    >
      <ProjectSecondaryMenu
        v-if="!hideNavigation && !hasFrameworkNavigation"
        :items="frameworkItems"
        :selected-key="activeKey"
        tab-position="top"
        @select="selectContent"
      />
      <div
        class="personal-center__content"
        :class="{
          'personal-center__content--summary': activeKey === 'BasicInfo' || activeKey === 'PersonalToken',
          'personal-center__content--full': activeKey === 'StationMessage',
          'personal-center__content--stretch': activeKey === 'Subscribe',
        }"
      >
        <PageHeader
          v-if="!hasVisibleFrameworkNav && ((!embedded && activeKey === 'BasicInfo') || activeKey === 'Subscribe')"
          variant="plain"
          :class="{ 'personal-center__basic-header': activeKey === 'BasicInfo' }"
          :title="activeKey === 'Subscribe' ? $t('PersonalCenter.notificationReceivingMethods') : (activeTitle || '')"
        />
        <a-alert
          v-if="menu.isProjectAccountHome && activeKey === 'BasicInfo'"
          type="info"
          show-icon
          :message="$t('AccountCenter.noProjectMenus')"
        />
        <a-alert v-if="loadError && activeKey === 'BasicInfo'" type="warning" show-icon :message="$t('AccountCenter.loadError')">
          <template #action><a-button type="link" @click="loadAccount">{{ $t('AccountCenter.retry') }}</a-button></template>
        </a-alert>
        <slot v-if="loading && activeKey === 'BasicInfo'" name="loading-profile"><a-spin /></slot>
        <BasicInfo v-else-if="activeKey === 'BasicInfo'" :profile="profile" @edit="openAccountInfo" @password="editPasswordVisible = true" @notification-settings="selectContent('Subscribe')" />
        <PersonalToken v-else-if="activeKey === 'PersonalToken'" :hide-header="hasVisibleFrameworkNav">
          <template v-if="$slots['loading-tokens']" #loading><slot name="loading-tokens" /></template>
        </PersonalToken>
        <StationMessage v-else-if="activeKey === 'StationMessage'" :inline-tabs="embedded" @notification-settings="selectContent('Subscribe')" />
        <Subscribe v-else-if="activeKey === 'Subscribe'" :can-edit-profile="profile.canEdit" @edit-contact="openAccountInfo">
          <template v-if="$slots['loading-subscriptions']" #loading><slot name="loading-subscriptions" /></template>
        </Subscribe>
        <template v-else-if="extensionTab && activeKey === extensionTab.key">
          <slot name="extension-tab" />
        </template>
      </div>
    </component>
    <ContactDialog
      v-if="accountInfoVisible"
      :key="contactTarget"
      v-model:confirmed-value="confirmedContactValue"
      :provider="contactTarget === 'phone-section' ? 'mobile' : 'email'"
      :verification-state="contactVerificationState"
      @close="closeAccountInfo"
      @notification-settings="selectContent('Subscribe')"
      @retry-verification="loadAccount"
    />
    <a-modal v-if="homeViewVisible" open :title="$t('center.data.756829-2')" width="64rem" :footer="null" @cancel="homeViewVisible = false">
      <HomeView />
    </a-modal>
    <EditPassword v-if="editPasswordVisible" :type="profile.passwordByIdentity" @close="editPasswordVisible = false" />
  </j-page-container>
</template>

<style lang="less" src="./centerLayout.less"></style>
