<template>
  <div class="password-login">
    <!-- 回车和按钮统一走原生 submit，由 Form 校验后触发 finish。 -->
    <Form
      :model="formState"
      :rules="rules"
      layout="vertical"
      @finish="handleFinish"
    >
      <FormItem name="username">
        <div class="field-label-row">
          <label class="field-label" for="login-account-input">{{ t('Login.accountLabel') }}</label>
        </div>
        <Input
          id="login-account-input"
          v-model:value="formState.username"
          :placeholder="t('Login.independentAccountPlaceholder')"
          allow-clear
          autocomplete="off"
          autocapitalize="off"
          autocorrect="off"
          spellcheck="false"
          name="login-account"
          data-lpignore="true"
          data-1p-ignore="true"
          class="login-field-input"
        >
          <template #prefix>
            <AIcon class="login-prefix-icon" type="UserOutlined" aria-hidden="true" />
          </template>
        </Input>
      </FormItem>

      <FormItem name="password">
        <div class="field-label-row">
          <label class="field-label" for="login-password-input">{{ t('Login.passwordLabel') }}</label>
          <button
            type="button"
            class="forgot-password"
            :aria-expanded="forgotHintOpen"
            @click="forgotHintOpen = !forgotHintOpen"
          >
            {{ t('Login.forgotPasswordLink') }}
          </button>
        </div>
        <InputPassword
          id="login-password-input"
          v-model:value="formState.password"
          :placeholder="t('Login.passwordPlaceholder')"
          allow-clear
          autocomplete="new-password"
          name="login-password"
          data-lpignore="true"
          data-1p-ignore="true"
          class="login-field-input"
          @keydown="handlePasswordKeyEvent"
          @keyup="handlePasswordKeyEvent"
          @blur="capsLockOn = false"
        >
          <template #prefix>
            <AIcon class="login-prefix-icon" type="LockOutlined" aria-hidden="true" />
          </template>
          <template v-if="capsLockOn" #suffix>
            <span class="caps-lock-pill">{{ t('Login.capsLockOn') }}</span>
          </template>
        </InputPassword>
      </FormItem>

      <!-- 就地恢复引导卡：不弹易消失的孤立 Toast，已开启验证码时提供一键切换入口。 -->
      <div v-if="forgotHintOpen" class="recovery-hint" role="note">
        <div class="recovery-hint__title">{{ t('Login.forgotPasswordTitle') }}</div>
        <div class="recovery-hint__body">{{ t('Login.forgotPasswordTip') }}</div>
        <div class="recovery-hint__actions">
          <button
            v-if="canSwitchToCode"
            type="button"
            class="recovery-hint__link"
            @click="handleSwitchToCode"
          >
            {{ t('Login.forgotPasswordCodeAction') }}
          </button>
          <button
            type="button"
            class="recovery-hint__dismiss"
            @click="forgotHintOpen = false"
          >
            {{ t('Login.collapseAction') }}
          </button>
        </div>
      </div>

      <!-- 图形验证码：独立双块同高排布，纯白容器与后端白底 130×30 PNG 无缝融合。 -->
      <FormItem v-if="image" name="verifyCode">
        <div class="field-label-row">
          <label class="field-label" for="login-verify-code-input">{{ t('Login.verifyCodeLabel') }}</label>
        </div>
        <div class="captcha-input-row">
          <Input
            id="login-verify-code-input"
            v-model:value="formState.verifyCode"
            :placeholder="t('Login.verifyCodePlaceholder')"
            allow-clear
            autocomplete="off"
            autocapitalize="off"
            autocorrect="off"
            inputmode="text"
            :maxlength="64"
            spellcheck="false"
            name="login-verify-code"
            data-lpignore="true"
            data-1p-ignore="true"
            class="login-field-input captcha-input-row__input"
          />
          <button
            type="button"
            class="captcha-image-button"
            :title="t('Login.refreshCaptchaAria')"
            :aria-label="t('Login.refreshCaptchaAria')"
            @click="getCode"
          >
            <img :src="image" alt="" class="captcha-image-button__img" />
            <span class="captcha-image-button__refresh" aria-hidden="true">{{ t('Login.refreshCaptcha') }}</span>
          </button>
        </div>
      </FormItem>

      <div class="form-actions">
        <Checkbox v-model:checked="formState.remember">{{ t('Login.rememberMe') }}</Checkbox>
      </div>

      <FormItem class="submit-form-item">
        <Button
          type="primary"
          html-type="submit"
          block
          size="large"
          :loading="loading"
          class="submit-button"
        >
          {{ loading ? t('Login.loggingIn') : t('Login.loginButton') }}
        </Button>
      </FormItem>
    </Form>
  </div>
</template>

<script setup lang="ts">
import { reactive, ref, watch } from 'vue'
import { Form, FormItem, Input, InputPassword, Checkbox, Button } from 'ant-design-vue'
import type { Rule } from 'ant-design-vue/es/form'
import i18n from '@jetlinks-web-core/locales'

const t = i18n.global.t

const props = withDefaults(
  defineProps<{
    loading?: boolean
    image?: string
    canSwitchToCode?: boolean
  }>(),
  {
    loading: false,
    image: undefined,
    canSwitchToCode: false,
  },
)

const emit = defineEmits<{
  (e: 'submit', values: Record<string, any>): void
  (e: 'getCode'): void
  (e: 'switchCode'): void
}>()

const capsLockOn = ref(false)
const forgotHintOpen = ref(false)

const formState = reactive({
  username: '',
  password: '',
  remember: true,
  verifyCode: undefined as string | undefined,
})

const rules: Record<string, Rule[]> = {
  username: [{ required: true, message: t('Login.accountRequired'), trigger: 'blur' }],
  password: [{ required: true, message: t('Login.passwordRequired'), trigger: 'blur' }],
  verifyCode: [{ required: true, message: t('Login.verifyCodeRequired'), trigger: 'blur' }],
}

const handlePasswordKeyEvent = (event: KeyboardEvent) => {
  if (typeof event.getModifierState === 'function') {
    capsLockOn.value = event.getModifierState('CapsLock')
  }
}

const handleFinish = () => {
  emit('submit', { ...formState })
}

const getCode = () => {
  emit('getCode')
}

const handleSwitchToCode = () => {
  forgotHintOpen.value = false
  emit('switchCode')
}

watch(() => props.image, () => {
  formState.verifyCode = undefined
})
</script>

<style scoped lang="less">
.password-login {
  .login-prefix-icon {
    color: var(--shell-ink-muted, #8f959e);
  }

  .field-label-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    margin-bottom: 0.375rem;
  }

  .field-label {
    color: var(--shell-ink-2, #4e5969);
    font-size: 0.78125rem;
    font-weight: 500;
    line-height: 1.4;
  }

  .forgot-password {
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--jet-theme-primary, #1677ff);
    font-size: 0.78125rem;
    font-weight: 500;
    line-height: 1.4;
    cursor: pointer;
    white-space: nowrap;
    transition: color 140ms cubic-bezier(0.23, 1, 0.32, 1);

    &:hover {
      color: var(--jet-theme-primary-hover, #4096ff);
    }

    &:focus-visible {
      outline: 2px solid var(--jet-theme-primary, #1677ff);
      outline-offset: 2px;
      border-radius: 4px;
    }
  }

  .caps-lock-pill {
    display: inline-flex;
    align-items: center;
    height: 1.25rem;
    padding: 0 0.375rem;
    margin-right: 0.25rem;
    border-radius: 0.375rem;
    background: var(--shell-status-warning-bg, #fff7e8);
    color: var(--shell-status-warning-ink, #b25900);
    font-size: 0.6875rem;
    font-weight: 600;
    line-height: 1;
  }

  .recovery-hint {
    margin: -0.25rem 0 1rem;
    padding: 0.75rem 0.875rem;
    border-radius: 0.75rem;
    background: var(--shell-surface-subtle, #f7f8fa);
    color: var(--shell-ink-2, #4e5969);
    font-size: 0.75rem;
    line-height: 1.55;
  }

  .recovery-hint__title {
    color: var(--shell-ink-1, #1f2329);
    font-weight: 600;
    margin-bottom: 0.125rem;
  }

  .recovery-hint__actions {
    display: flex;
    align-items: center;
    gap: 0.875rem;
    margin-top: 0.5rem;
  }

  .recovery-hint__link,
  .recovery-hint__dismiss {
    padding: 0;
    border: 0;
    background: transparent;
    font-size: 0.75rem;
    font-weight: 500;
    cursor: pointer;
  }

  .recovery-hint__link {
    color: var(--jet-theme-primary, #1677ff);

    &:hover {
      color: var(--jet-theme-primary-hover, #4096ff);
    }
  }

  .recovery-hint__dismiss {
    color: var(--shell-ink-muted, #8f959e);

    &:hover {
      color: var(--shell-ink-1, #1f2329);
    }
  }

  .captcha-input-row {
    display: flex;
    align-items: stretch;
    gap: 0.5rem;
    width: 100%;
  }

  .captcha-input-row__input {
    flex: 1 1 0;
    min-width: 0;

    :deep(input) {
      font-family: 'SF Mono', Menlo, Consolas, ui-monospace, monospace;
      font-variant-numeric: tabular-nums;
      letter-spacing: 0.06em;

      &::placeholder {
        font-family: -apple-system, 'PingFang SC', 'Microsoft YaHei', 'Helvetica Neue', Arial, sans-serif;
        letter-spacing: normal;
      }
    }
  }

  .captcha-image-button {
    position: relative;
    flex: none;
    width: 8rem;
    height: 2.75rem;
    padding: 0.25rem 0.375rem;
    border: 1px solid var(--shell-divider, #eff0f1);
    border-radius: var(--shell-radius-inner, 0.75rem);
    background: #ffffff;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    overflow: hidden;
    cursor: pointer;
    transition:
      border-color 150ms cubic-bezier(0.23, 1, 0.32, 1),
      transform 120ms cubic-bezier(0.23, 1, 0.32, 1);

    &:hover {
      border-color: var(--shell-control-border, #e5e6eb);
    }

    &:active {
      transform: scale(0.97);
    }

    &:focus-visible {
      outline: 2px solid var(--jet-theme-primary, #1677ff);
      outline-offset: 2px;
    }
  }

  .captcha-image-button__img {
    display: block;
    max-width: 100%;
    height: 1.875rem;
    object-fit: contain;
  }

  .captcha-image-button__refresh {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    background: rgb(255 255 255 / 0.88);
    color: var(--shell-btn-primary-bg, #282342);
    font-size: 0.75rem;
    font-weight: 500;
    opacity: 0;
    transition: opacity 140ms cubic-bezier(0.23, 1, 0.32, 1);
  }

  .captcha-image-button:hover .captcha-image-button__refresh {
    opacity: 1;
  }

  .form-actions {
    display: flex;
    align-items: center;
    margin: -0.125rem 0 1rem;

    :deep(.ant-checkbox-wrapper) {
      color: var(--shell-ink-2, #4e5969);
      font-size: 0.8125rem;
      line-height: 1.5;
    }
  }

  .submit-form-item {
    margin-bottom: 0;
  }
}

@media (max-width: 48rem) {
  .password-login {
    .captcha-image-button {
      width: 7.25rem;
    }
  }
}

@media (prefers-reduced-motion: reduce) {
  .password-login {
    .forgot-password,
    .captcha-image-button,
    .captcha-image-button__refresh {
      transition-duration: 0.01ms !important;
    }
  }
}
</style>
