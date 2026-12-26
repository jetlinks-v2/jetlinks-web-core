<template>
  <div class="code-login">
    <Form
      :model="formState"
      :rules="rules"
      layout="vertical"
      @finish="handleFinish"
    >
      <FormItem name="identity" validate-first>
        <div class="field-label-row">
          <label class="field-label" for="login-identity-input">{{ identityLabel }}</label>
        </div>
        <Input
          id="login-identity-input"
          v-model:value="formState.identity"
          :placeholder="placeholder"
          :inputmode="inputMode"
          allow-clear
          autocomplete="off"
          autocapitalize="off"
          autocorrect="off"
          spellcheck="false"
          name="login-identity"
          data-lpignore="true"
          data-1p-ignore="true"
          class="login-field-input"
        >
          <template #prefix>
            <AIcon class="login-prefix-icon" :type="prefixIcon" aria-hidden="true" />
          </template>
          <template v-if="showDetectedTag && detectedProvider" #suffix>
            <span
              class="detected-provider-tag"
              :class="detectedProvider === 'mobile' ? 'is-mobile' : 'is-email'"
            >
              {{ detectedProvider === 'mobile' ? t('Login.mobileMethod') : t('Login.emailMethod') }}
            </span>
          </template>
        </Input>
      </FormItem>

      <FormItem name="code">
        <div class="field-label-row">
          <label class="field-label" for="login-code-input">{{ t('Login.codeLabel') }}</label>
        </div>
        <div class="code-input-group">
          <Input
            id="login-code-input"
            v-model:value="formState.code"
            :placeholder="t('Login.verifyCodePlaceholder')"
            allow-clear
            autocomplete="one-time-code"
            autocapitalize="off"
            autocorrect="off"
            inputmode="numeric"
            spellcheck="false"
            name="login-code"
            data-lpignore="true"
            data-1p-ignore="true"
            class="login-field-input code-input"
          >
            <template #prefix>
              <AIcon class="login-prefix-icon" type="SafetyOutlined" aria-hidden="true" />
            </template>
          </Input>
          <Button
            size="large"
            class="code-btn"
            :disabled="countdown > 0 || !detectedProvider"
            :loading="loading && !formState.code"
            @click="handleSendCode"
          >
            {{ countdown > 0 ? `${countdown}s` : t('Login.getCode') }}
          </Button>
        </div>
      </FormItem>

      <FormItem class="submit-form-item">
        <Button
          type="primary"
          html-type="submit"
          block
          size="large"
          :loading="loading && !!formState.code"
          class="submit-button"
        >
          {{ loading && !!formState.code ? t('Login.loggingIn') : submitText || t('Login.loginButton') }}
        </Button>
      </FormItem>
    </Form>
  </div>
</template>

<script setup lang="ts">
import { computed, reactive } from 'vue'
import { Form, FormItem, Input, Button } from 'ant-design-vue'
import type { Rule } from 'ant-design-vue/es/form'
import i18n from '@jetlinks-web-core/locales'
import {
  resolveCodeLoginProvider,
  validateCodeIdentity,
  type CodeLoginProvider,
  type CodeLoginValues,
  type CodeProviderAvailability,
} from '../utils/identity'

const t = i18n.global.t

const props = withDefaults(
  defineProps<{
    loading?: boolean
    submitText?: string
    countdown?: number
    providers?: CodeProviderAvailability
    /** 兼容历史只传单一 type 的调用方。 */
    type?: CodeLoginProvider
  }>(),
  {
    loading: false,
    countdown: 0,
    providers: undefined,
    type: undefined,
  },
)

const emit = defineEmits<{
  (e: 'submit', payload: CodeLoginValues): void
  (e: 'sendCode', identity: string, provider: CodeLoginProvider): void
}>()

const formState = reactive({
  identity: '',
  code: '',
})

const availability = computed<CodeProviderAvailability>(() => {
  if (props.providers) {
    return props.providers
  }
  if (props.type === 'email') {
    return { mobile: false, email: true }
  }
  return { mobile: true, email: false }
})

const showDetectedTag = computed(() => availability.value.mobile && availability.value.email)
const detectedProvider = computed(() => resolveCodeLoginProvider(formState.identity, availability.value))

const identityLabel = computed(() => {
  if (availability.value.mobile && availability.value.email) return t('Login.identityLabel')
  if (availability.value.mobile) return t('Login.mobileMethod')
  return t('Login.emailMethod')
})

const placeholder = computed(() => {
  if (availability.value.mobile && availability.value.email) return t('Login.identityPlaceholder')
  if (availability.value.mobile) return t('Login.mobilePlaceholder')
  return t('Login.emailPlaceholder')
})

const prefixIcon = computed(() => {
  if (detectedProvider.value === 'email' || (!availability.value.mobile && availability.value.email)) {
    return 'MailOutlined'
  }
  return 'MobileOutlined'
})

const inputMode = computed(() => {
  if (availability.value.mobile && availability.value.email) return 'text'
  return availability.value.mobile ? 'numeric' : 'email'
})

const resolveRequiredMessage = () => {
  if (availability.value.mobile && availability.value.email) return t('Login.identityRequired')
  return availability.value.mobile ? t('Login.mobileRequired') : t('Login.emailRequired')
}

const resolveInvalidMessage = () => {
  if (availability.value.mobile && availability.value.email) return t('Login.identityInvalid')
  return availability.value.mobile ? t('Login.mobileInvalid') : t('Login.emailInvalid')
}

const rules = computed<Record<string, Rule[]>>(() => ({
  identity: [
    {
      validator: (_rule, value: string) => {
        const result = validateCodeIdentity(value, availability.value)
        if (result.valid) {
          return Promise.resolve()
        }
        return Promise.reject(result.reason === 'empty' ? resolveRequiredMessage() : resolveInvalidMessage())
      },
      trigger: 'blur',
    },
  ],
  code: [{ required: true, message: t('Login.verifyCodeRequired'), trigger: 'blur' }],
}))

const handleSendCode = () => {
  const identity = formState.identity.trim()
  const provider = resolveCodeLoginProvider(identity, availability.value)
  if (!identity || !provider) {
    return
  }
  emit('sendCode', identity, provider)
}

const handleFinish = () => {
  const identity = formState.identity.trim()
  const provider = resolveCodeLoginProvider(identity, availability.value)
  if (!provider) {
    return
  }
  emit('submit', {
    identity,
    code: formState.code.trim(),
    provider,
  })
}
</script>

<style scoped lang="less" src="./CodeLogin.less"></style>
