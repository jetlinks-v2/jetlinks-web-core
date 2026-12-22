<template>
  <div class="code-login">
    <Form
      ref="formRef"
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
          {{ loading && !!formState.code ? t('Login.loggingIn') : t('Login.loginButton') }}
        </Button>
      </FormItem>
    </Form>
  </div>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { Form, FormItem, Input, Button } from 'ant-design-vue'
import type { Rule } from 'ant-design-vue/es/form'
import i18n from '@jetlinks-web-core/locales'
import {
  resolveCodeLoginProvider,
  validateCodeIdentity,
  type CodeLoginProvider,
  type CodeProviderAvailability,
} from '../utils/identity'

const t = i18n.global.t

const props = withDefaults(
  defineProps<{
    loading?: boolean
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
  (e: 'submit', payload: { identity: string; code: string; provider: CodeLoginProvider }): void
  (e: 'sendCode', identity: string, provider: CodeLoginProvider): void
}>()

const formRef = ref()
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

const rules: Record<string, Rule[]> = {
  identity: [
    {
      validator: (_rule: any, value: string) => {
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
}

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

<style scoped lang="less">
.code-login {
  .login-prefix-icon {
    color: var(--shell-ink-muted, #8f959e);
  }

  .field-label-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 0.375rem;
  }

  .field-label {
    color: var(--shell-ink-2, #4e5969);
    font-size: 0.78125rem;
    font-weight: 500;
    line-height: 1.4;
  }

  .detected-provider-tag {
    display: inline-flex;
    align-items: center;
    height: 1.375rem;
    padding: 0 0.5rem;
    border-radius: 0.375rem;
    font-size: 0.6875rem;
    font-weight: 600;
    line-height: 1;
    white-space: nowrap;

    &.is-mobile {
      background: var(--shell-status-success-bg, #e8ffea);
      color: var(--shell-status-success-ink, #00803a);
    }

    &.is-email {
      background: var(--shell-status-info-bg, #e8f3ff);
      color: var(--shell-status-info-text, #0958d9);
    }
  }

  .code-input-group {
    display: flex;
    align-items: stretch;
    gap: 0.5rem;
    width: 100%;
  }

  .code-input {
    flex: 1 1 0;
    min-width: 0;

    :deep(input) {
      font-family: 'SF Mono', Menlo, Consolas, ui-monospace, monospace;
      font-variant-numeric: tabular-nums;
      letter-spacing: 0.08em;

      &::placeholder {
        font-family: -apple-system, 'PingFang SC', 'Microsoft YaHei', 'Helvetica Neue', Arial, sans-serif;
        letter-spacing: normal;
      }
    }
  }

  .code-btn {
    flex: none;
    min-width: 6.75rem;
    height: 2.75rem !important;
    padding: 0 0.875rem;
    border: 0 !important;
    border-radius: var(--shell-radius-inner, 0.75rem) !important;
    background: var(--shell-control-bg, #f2f3f5) !important;
    color: var(--shell-ink-1, #1f2329) !important;
    font-size: 0.8125rem !important;
    font-weight: 500;
    font-variant-numeric: tabular-nums;
    box-shadow: none !important;
    transition:
      background-color 150ms cubic-bezier(0.23, 1, 0.32, 1),
      color 150ms cubic-bezier(0.23, 1, 0.32, 1),
      transform 120ms cubic-bezier(0.23, 1, 0.32, 1);

    &:hover:not(:disabled) {
      background: var(--shell-control-hover, #e5e6eb) !important;
    }

    &:active:not(:disabled) {
      transform: scale(0.97);
    }

    &:disabled {
      background: var(--shell-btn-disabled-bg, #f2f3f5) !important;
      color: var(--shell-btn-disabled-ink, #c9cdd4) !important;
      cursor: not-allowed;
    }
  }

  .submit-form-item {
    margin-top: 0.25rem;
    margin-bottom: 0;
  }
}

@media (max-width: 48rem) {
  .code-login {
    .code-btn {
      min-width: 6rem;
      padding: 0 0.75rem;
    }
  }
}

@media (prefers-reduced-motion: reduce) {
  .code-login .code-btn {
    transition-duration: 0.01ms !important;
  }
}
</style>
