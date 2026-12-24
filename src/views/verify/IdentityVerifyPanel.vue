<template>
  <div class="identity-verify">
    <!-- 加载中：避免短暂闪现未绑定空态 -->
    <div v-if="loadingIdentities" class="identity-verify__loading" aria-busy="true">
      <Skeleton active :title="{ width: '48%' }" :paragraph="{ rows: 3, width: ['100%', '100%', '72%'] }" />
    </div>

    <!-- 加载失败：明确提示并允许就地重试 -->
    <div v-else-if="loadError" class="identity-verify__state">
      <Alert
        type="error"
        show-icon
        :message="t('verify.loadIdentityFailed')"
      >
        <template #action>
          <Button type="link" size="small" @click="emit('retry-load')">
            {{ t('verify.retry') }}
          </Button>
        </template>
      </Alert>
    </div>

    <!-- 无可用身份方式：使用项目统一 CloudEmpty -->
    <div v-else-if="isEmpty" class="identity-verify__empty">
      <CloudEmpty
        type="compact"
        :heading="t('verify.noIdentity')"
        :description="t('verify.noIdentityDesc')"
      >
        <Button
          type="primary"
          @click="emit('bind-identity')"
          @mousedown.stop
          @mouseup.stop
        >
          {{ t('verify.goToBindIdentity') }}
        </Button>
      </CloudEmpty>
    </div>

    <!-- 身份验证主表单 -->
    <template v-else>
      <p class="identity-verify__desc">
        {{ t('verify.identityDesc') }}
      </p>

      <Alert
        v-if="feedbackError"
        type="error"
        show-icon
        role="alert"
        :message="feedbackError"
        class="identity-verify__alert"
      />

      <Form
        ref="formRef"
        class="identity-verify__form"
        layout="vertical"
        :model="formState"
        :rules="formRules"
      >
        <FormItem :label="t('verify.identityLabel')" name="identityId" :required="hasMultipleIdentities">
          <Select
            v-if="hasMultipleIdentities"
            :value="formState.identityId"
            :placeholder="t('verify.identityPlaceholder')"
            :disabled="busy"
            :options="identityOptions"
            :field-names="{ label: 'identityLabel', value: 'id' }"
            @change="onSelectIdentity"
          >
            <template #option="{ isEmail, isMobile, identityLabel }">
              <span class="identity-verify__option">
                <MailOutlined v-if="isEmail" class="identity-verify__option-icon" aria-hidden="true" />
                <MobileOutlined v-else-if="isMobile" class="identity-verify__option-icon" aria-hidden="true" />
                <span class="identity-verify__option-text">{{ identityLabel }}</span>
              </span>
            </template>
          </Select>

          <div
            v-else-if="selectedIdentity"
            class="identity-verify__static-method"
            :title="selectedIdentity.identityLabel"
          >
            <MailOutlined
              v-if="selectedIdentity.isEmail"
              class="identity-verify__option-icon"
              aria-hidden="true"
            />
            <MobileOutlined
              v-else-if="selectedIdentity.isMobile"
              class="identity-verify__option-icon"
              aria-hidden="true"
            />
            <span class="identity-verify__option-text">{{ selectedIdentity.identityLabel }}</span>
          </div>
        </FormItem>

        <FormItem
          v-if="isMobileProvider"
          :label="t('verify.phoneLabel')"
          name="identityValue"
          validate-first
        >
          <Input
            v-model:value="formState.identityValue"
            name="verify-phone"
            type="tel"
            inputmode="numeric"
            autocomplete="tel"
            :spellcheck="false"
            :placeholder="t('verify.phonePlaceholder')"
            :aria-label="t('verify.phoneLabel')"
            :maxlength="11"
            :disabled="busy"
            allow-clear
            @update:value="emit('phone-input')"
            @keyup.enter="onPhoneEnter"
          />
        </FormItem>

        <FormItem
          :label="t('verify.codeLabel')"
          name="code"
          class="identity-verify__code-item"
        >
          <div class="identity-verify__code-row">
            <Input
              ref="codeInputRef"
              v-model:value="formState.code"
              class="identity-verify__code-input"
              name="verify-code"
              inputmode="numeric"
              autocomplete="one-time-code"
              :spellcheck="false"
              :placeholder="t('verify.codePlaceholder')"
              :aria-label="t('verify.codeLabel')"
              :maxlength="16"
              :disabled="codeInputDisabled"
              allow-clear
              @update:value="emit('code-input')"
              @keyup.enter="emit('submit')"
            />
            <Button
              class="identity-verify__send-btn"
              :class="{ 'identity-verify__send-btn--countdown': countdown > 0 }"
              :loading="sendingCode"
              :disabled="!canSendCode"
              @click="emit('send-code')"
            >
              {{ sendButtonText }}
            </Button>
          </div>

          <div class="identity-verify__hint" aria-live="polite">
            <span v-if="phoneChangedAfterSend" class="identity-verify__hint-warn">
              <ExclamationCircleFilled aria-hidden="true" />
              <span>{{ t('verify.phoneChangedHint') }}</span>
            </span>
            <span v-else-if="sentTargetDisplay" class="identity-verify__hint-sent">
              <CheckCircleFilled aria-hidden="true" />
              <span>{{ t('verify.codeSentTo', { target: sentTargetDisplay }) }}</span>
            </span>
          </div>
        </FormItem>
      </Form>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  CheckCircleFilled,
  ExclamationCircleFilled,
  MailOutlined,
  MobileOutlined,
} from '@ant-design/icons-vue'
import { Alert, Button, Form, FormItem, Input, Select, Skeleton } from 'ant-design-vue'
import type { FormInstance, Rule } from 'ant-design-vue/es/form'
import CloudEmpty from '@jetlinks-web-core/components/CloudEmpty/index.vue'
import i18n from '@jetlinks-web-core/locales'
import {
  isValidMobileNumber,
  type IdentityVerifyFormState,
  type IdentityVerifyOption,
} from './useIdentityVerify'

const { t } = i18n.global

const props = defineProps<{
  loadingIdentities: boolean
  loadError: boolean
  isEmpty: boolean
  identityOptions: IdentityVerifyOption[]
  selectedIdentity: IdentityVerifyOption | null
  hasMultipleIdentities: boolean
  isMobileProvider: boolean
  formState: IdentityVerifyFormState
  sendingCode: boolean
  busy: boolean
  countdown: number
  codeInputDisabled: boolean
  canSendCode: boolean
  sendButtonText: string
  sentTargetDisplay: string
  phoneChangedAfterSend: boolean
  feedbackError: string
}>()

const emit = defineEmits<{
  'retry-load': []
  'bind-identity': []
  'identity-change': [id: string]
  'phone-input': []
  'code-input': []
  'send-code': []
  submit: []
}>()

const formRef = ref<FormInstance>()
const codeInputRef = ref<{ focus?: () => void; select?: () => void }>()

const formRules = computed<Record<string, Rule[]>>(() => ({
  identityId: [{ required: true, message: t('verify.identityRequired') }],
  identityValue: props.isMobileProvider
    ? [
        { required: true, message: t('verify.phoneRequired'), trigger: 'blur' },
        {
          validator: (_rule: Rule, value: string) => {
            if (!value?.trim()) return Promise.resolve()
            if (!isValidMobileNumber(value)) {
              return Promise.reject(t('verify.phoneInvalid'))
            }
            return Promise.resolve()
          },
          trigger: 'blur',
        },
      ]
    : [],
  code: [{ required: true, message: t('verify.codeRequired') }],
}))

function onSelectIdentity(value: unknown) {
  if (typeof value === 'string') {
    formRef.value?.clearValidate()
    emit('identity-change', value)
  }
}

function onPhoneEnter() {
  if (props.canSendCode) {
    emit('send-code')
  }
}

function focusCodeInput(selectAll = false) {
  codeInputRef.value?.focus?.()
  if (selectAll) {
    codeInputRef.value?.select?.()
  }
}

async function validateForm(): Promise<boolean> {
  if (!formRef.value) return true
  try {
    await formRef.value.validate()
    return true
  } catch {
    return false
  }
}

defineExpose({
  focusCodeInput,
  validateForm,
})
</script>

<style scoped lang="less" src="./identity-verify.less" />
