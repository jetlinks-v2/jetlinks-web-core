<template>
      <j-page-container>
        <router-view>
        123123123
        <j-permission-button
          type="primary"
          @click="mapClick"
        >
          组件
        </j-permission-button>
          <a-button @click="deviceList">
            查询
          </a-button>

          <a-select style="width: 12.5rem" :options="list" />

        <permission-button
          type="primary"
          :tooltip="{
            title: '测试'
          }"
        >
          <template #button>
            button
          </template>
        </permission-button>
          <div style="padding: 0.75rem;background-color: #fff;margin-top: 1rem">
            <component v-if="_component" :is="_component" data="12312321"> 12312</component>
            <RemoteComponent
              remoteName="authentication-manager-ui"
              componentName="Calendar"
              :componentProps="{
                data: '这是一段文字'
              }"
            />
          </div>
        </router-view>
      </j-page-container>
</template>

<script setup lang="ts">
import { useRouter } from 'vue-router'
import { moduleRegistry } from '@jetlinks-web-core/utils/module-registry'

defineOptions({ name: 'Demo' })

const router = useRouter()
type ProductListRequest = (query: Record<string, unknown>) => Promise<{ success: boolean; result: { id: string; name: string }[] }>
const list = ref<{ label: string; value: string }[]>([])
const _component = ref()

const deviceList = async () => {
  const listRequest = moduleRegistry.getResourceItem<ProductListRequest>('device-manager-ui', 'apis', 'productNoPage')
  if (!listRequest) return
  const resp = await listRequest({})
  if (resp.success) {
    list.value = resp.result.map(item => ({ label: item.name, value: item.id }))
  }
}

const mapClick = async (e: any) => {
  console.log( )
  _component.value = moduleRegistry.getResourceItem('authentication-manager-ui', 'components', 'Calendar')
}
</script>

<style scoped></style>
