<template>
  <a-modal
      visible
      :title="$t('EditInfo.index.557023-0')"
      @ok="handleOk"
      :width="770"
      @cancel="emits('close')"
      :confirmLoading="loading"
      :zIndex="1100"
      :maskClosable='false'
  >
    <a-form :model="form" layout="vertical" ref="formRef">
      <a-row :gutter="24">
        <a-col :span="12">
          <a-form-item
              :label="$t('EditInfo.index.557023-1')"
              name="name"
              :rules="[
                            { required: true, message: $t('EditInfo.index.557023-2') },
                            { max: 64, message: $t('EditInfo.index.557023-3') },
                        ]"
          >
            <a-input
                v-model:value="form.name"
                :placeholder="$t('EditInfo.index.557023-4')"
            />
          </a-form-item>
        </a-col>
        <a-col :span="12">
          <a-form-item :label="$t('EditInfo.index.557023-5')">
            <a-input
                v-model:value="form.username"
                :placeholder="$t('EditInfo.index.557023-6')"
                disabled
            />
          </a-form-item>
        </a-col>
        <a-col :span="12">
          <a-form-item :label="$t('EditInfo.index.557023-7')">
            <a-input
                :value="membershipNames(form.roleList)"
                :placeholder="$t('EditInfo.index.557023-8')"
                disabled
            />
          </a-form-item>
        </a-col>
        <a-col :span="12">
          <a-form-item :label="$t('EditInfo.index.557023-9')">
            <a-input
                :value="membershipNames(form.orgList)"
                :placeholder="$t('EditInfo.index.557023-10')"
                disabled
            />
          </a-form-item>
        </a-col>
        <a-col :span="12" v-if="isNoCommunity">
          <a-form-item :label="$t('EditInfo.index.557023-18')">
            <a-input
                :value="membershipNames(form.positions)"
                :placeholder="$t('EditInfo.index.557023-19')"
                disabled
            />
          </a-form-item>
        </a-col>
        <a-col :span="12">
          <a-form-item
              :label="$t('EditInfo.index.557023-11')"
              name="telephone"
              :rules="[
                            {
                                pattern: /^1[3456789]\d{9}$/,
                                message: $t('EditInfo.index.557023-12'),
                            },
                        ]"
          >
            <a-input
                v-model:value="form.telephone"
                :placeholder="$t('EditInfo.index.557023-13')"
            />
          </a-form-item>
        </a-col>
        <a-col :span="12">
          <a-form-item
              :label="$t('EditInfo.index.557023-14')"
              name="email"
              :rules="[
                            {
                                type: 'email',
                                message: $t('EditInfo.index.557023-15'),
                            },
                        ]"
          >
            <a-input
                v-model:value="form.email"
                :placeholder="$t('EditInfo.index.557023-16')"
            />
          </a-form-item>
        </a-col>
      </a-row>
    </a-form>
  </a-modal>
</template>

<script setup lang="ts">
import {updateMeInfo_api} from '@jetlinks-web-core/api/account/center';
import {useUserStore} from '@jetlinks-web-core/store/user';
import {onlyMessage} from "@jetlinks-web/utils";
import {cloneDeep} from 'lodash-es';
import {useI18n} from 'vue-i18n';
import {isNoCommunity} from "@jetlinks-web-core/utils";
import {createAccountSessionGuard} from '../../sessionGuard';

const {t: $t} = useI18n();
const emits = defineEmits(['save', 'close']);
function membershipNames(items?: unknown[]) {
  if (!Array.isArray(items)) return ''
  return items.flatMap(item => item && typeof item === 'object' && 'name' in item && typeof item.name === 'string'
    ? [item.name] : []).join(',')
}
interface Profile {
  name?: string
  username?: string
  telephone?: string
  email?: string
  roleList?: unknown[]
  orgList?: unknown[]
  positions?: unknown[]
}
const props = defineProps<{ data?: Profile }>()
const user = useUserStore()
let disposed = false
onUnmounted(() => { disposed = true })
const loading = ref(false)
const form = ref(cloneDeep(props.data ?? {}))
const formRef = ref<any>();


const handleOk = () => {
  const session = createAccountSessionGuard(user, () => disposed)
  if (!session.isSessionValid()) return
  formRef.value?.validate().then(() => {
    if (!session.isSessionValid()) return
    loading.value = true;
    const req = session.expectedToken !== undefined
      ? updateMeInfo_api(form.value, { expectedToken: session.expectedToken })
      : updateMeInfo_api(form.value)
    req
        .then((resp) => {
          if (!session.isSessionValid()) return
          if (resp.status === 200) {
            onlyMessage($t('EditInfo.index.557023-17'), 'success');
            emits('save', form.value);
          }
        })
        .finally(() => (loading.value = false));
  });
};
</script>

<style scoped></style>
