<template>
  <a-dropdown placement="bottomRight">
    <div class="user-info">
      <a-avatar :size="28" :src="userAvatar" class="jl-user-avatar" :class="avatarToneClass">
        <template #icon>
          <span translate="no" data-no-translate>{{ avatarText }}</span>
        </template>
      </a-avatar>
      <span class="name">{{ userName }}</span>
    </div>
    <template #overlay>
      <a-menu @click="click">
        <a-menu-item key="userCenter" v-if="!hideHeaderRight">
          <AIcon type="UserOutlined" style="margin-right: 0.5rem;" />
          <span>{{ $t('components.User.635192-0') }}</span>
        </a-menu-item>
        <a-menu-item key="logout">
          <AIcon type="LogoutOutlined" style="margin-right: 0.5rem;" />
          <span>{{ $t('components.User.635192-1') }}</span>
        </a-menu-item>
      </a-menu>
    </template>
  </a-dropdown>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { jumpLogin } from '@jetlinks-web-core/router'
import { useUserStore } from '@jetlinks-web-core/store/user'
import { getToken } from '@jetlinks-web-core/utils/shared/storage'
import { logout } from '@jetlinks-web-core/api/login'
import { clearVerifyCache } from '@jetlinks-web-core/package'
import { getUserAvatarToneClass, resolveUserAvatarInitial } from '@jetlinks-web-core/utils/user-avatar'
import { getFileReadUrl } from '@jetlinks-web-core/services/file-address'

defineOptions({ name: 'HeaderUser' })

const props = defineProps({
  hideHeaderRight: {
    type: Boolean,
    default: false,
  },
})
const userStore = useUserStore()
const router = useRouter()
const click = (e: { key: string | number }) => {
  switch (e.key) {
    case 'userCenter':
      router.push('/account/center')
      return;
    case 'logout': {
      // 其他标签页已切换凭证且当前页尚未重载时，旧页面退出不得作用于新会话。
      if (typeof userStore.isCurrentSession === 'function' && !userStore.isCurrentSession()) {
        return
      }
      const logoutToken = getToken() || null
      logout().then((resp) => {
        if (resp.success) {
          clearVerifyCache()
          jumpLogin({ reason: 'logout', expiredToken: logoutToken })
        }
      })
      return;
    }
    default:
      return
  }
}

const userName = computed(() => {
  return userStore.userInfo.name
})
const userAvatar = computed(() => getFileReadUrl((userStore.userInfo as { avatar?: string })?.avatar))
const avatarText = computed(() => resolveUserAvatarInitial(userName.value || userStore.userInfo?.username))
const avatarToneClass = computed(() => getUserAvatarToneClass(userStore.userInfo?.id || userStore.userInfo?.username || userName.value))

</script>

<style scoped lang="less">
.user-info {
  cursor: pointer;

  .name {
    padding: 0 0.75rem;
  }
}</style>
