<template>
    <a-modal visible @cancel="emit('close')" :closable="false">
        <div style="padding: 1.875rem;">
            <div style="display: flex; padding-bottom: 1.5rem; margin-bottom: 1.5rem; border-bottom: 1px solid #E4E7F6">
                <a-avatar :size="100" :src="getFileReadUrl(userInfo.avatar)"></a-avatar>
                <div style="margin-left: 1.5rem;  max-width: 17.5rem;" >
                    <div class="name"><j-ellipsis>{{ userInfo.name }}</j-ellipsis></div>
                    <div class="subTitle"><j-ellipsis>{{ $t('Detail.index.153077-0') }} {{ userInfo?.username }}</j-ellipsis></div>
                    <!-- <div class="subTitle">账号ID: {{ userInfo?.id }}</div> -->
                </div>
            </div>
            <a-descriptions
                :column="1"
                :labelStyle="{
                    color: 'rgba(0, 0, 0, 0.6)',
                    maxWidth: '7.5rem',
                    whiteSpace: 'nowrap'
                }"
                :contentStyle="{
                    color: '#333333',
                }"
            >
                <a-descriptions-item :label="$t('Detail.index.153077-1')">
                    <j-ellipsis :lineClamp="2">
                        {{ role }}
                    </j-ellipsis>
                </a-descriptions-item>
                <a-descriptions-item :label="$t('Detail.index.153077-2')">
                    <j-ellipsis :lineClamp="2">
                        {{ org }}
                    </j-ellipsis>
                </a-descriptions-item>
                <a-descriptions-item :label="$t('Detail.index.153077-8')" v-if="isNoCommunity">
                  <j-ellipsis :lineClamp="2">
                    {{ pos }}
                  </j-ellipsis>
                </a-descriptions-item>
                <a-descriptions-item :label="$t('Detail.index.153077-3')">
                    <j-ellipsis :lineClamp="2">
                        {{ userInfo?.telephone }}
                    </j-ellipsis>
                </a-descriptions-item>
                <a-descriptions-item :label="$t('Detail.index.153077-4')">
                    <j-ellipsis :lineClamp="2">
                        {{ userInfo?.email }}
                    </j-ellipsis>
                </a-descriptions-item>
            </a-descriptions>
        </div>
        <template #footer>
            <a-button type="primary" @click="emit('close')">{{ $t('Detail.index.153077-5') }}</a-button>
        </template>
    </a-modal>
</template>

<script lang="ts" setup>
import { getFileReadUrl } from '@jetlinks-web-core/services/file-address';
import { useUserStore } from '@jetlinks-web-core/store/user'
import { useI18n } from 'vue-i18n';
import {isNoCommunity} from "@jetlinks-web-core/utils";

const { t: $t } = useI18n();
const { userInfo } = useUserStore();
const emit = defineEmits(['close', 'save']);

const role = computed(() => {
    const _role = userInfo?.roleList.map((item: any) => item?.name).join(';');
    return _role || $t('Detail.index.153077-6');
});

const org = computed(() => {
    const _role = userInfo?.orgList.map((item: any) => item?.name).join(';');
    return _role || $t('Detail.index.153077-7');
});

const pos = computed(() => {
  const _role = (userInfo?.positions || [])?.map((item: any) => item?.name).join(';');
  return _role || $t('Detail.index.153077-9');
});
</script>

<style lang="less" scoped>
.name {
    color: #1D2129;
    font-weight: 500;
    font-size: var(--fs-26);
    margin: 0.9375rem 0 0.625rem 0;
}

.subTitle {
    color: rgba(0, 0, 0, 0.6);
}</style>
