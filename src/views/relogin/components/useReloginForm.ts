import { computed, onBeforeUnmount, reactive, ref, toRaw, watch } from 'vue'
import { TOKEN_KEY } from '@jetlinks-web/constants'
import { useRequest } from '@jetlinks-web/hooks'
import { captchaConfig, codeUrl, encryptionConfig, getInitSet, login } from '@jetlinks-web-core/api/login'
import { useUserStore } from '@jetlinks-web-core/store'
import { initPackages } from '@jetlinks-web-core/package'
import i18n from '@jetlinks-web-core/locales'
import { demoteLocalLogoutEntry } from '@jetlinks-web-core/router/login-session'
import { resetSessionStores } from '@jetlinks-web-core/router/startup'
import {
  completeLoginNavigation,
  recordSameAccountReloginToken,
} from '@jetlinks-web-core/router/login-transition'
import {
  createSsoAttemptId,
  getApplicationSsoLoginUrl,
  markNonScanRootToken,
  resolveSsoPopupToken,
  startSsoPopupLogin,
  type SsoPopupLoginHandle,
} from '@jetlinks-web-core/utils/application-sso'
import { getProjectIdFromPathname } from '@jetlinks-web-core/utils/project-path'
import { createCurrentRuntimeHref } from '@jetlinks-web-core/utils/project-runtime'
import { getProjectStorageKey, isProjectStorageEnabled } from '@jetlinks-web-core/utils/project-storage'
import { encrypt } from '@jetlinks-web-core/utils/shared/encrypt'
import { onlyMessage } from '@jetlinks-web-core/utils/shared/feedback'
import { getToken, LocalStore, setToken } from '@jetlinks-web-core/utils/shared/storage'

type CaptchaSettings = { enabled?: boolean; loginWithVerify?: boolean; type?: string }
type EncryptionSettings = { encrypt?: { enabled: boolean; publicKey: string; id: string } }
type ReloginCredentials = {
  username: string; password: string; expires: number; remember: boolean
  verifyCode?: string; verifyKey?: string; encryptId?: string; 'captcha-id'?: string
}
type ReloginProps = {
  type: string
  sessionBound?: boolean
  expectedToken?: string
  expectedUserId?: string
}
type ReloginEvents = {
  (event: 'submit'): void
  (event: 'switch-account'): void
  (event: 'cancel'): void
  (event: 'update:loading', loading: boolean): void
}

const navigateAndReloadIfSameDocument = (targetHref: string) => {
  const { location, history } = window
  const target = new URL(targetHref, location.origin)
  // 仅改变 hash 不会重建文档；换账号或 SSO 续登后必须完整重建运行态，同时保留私有化部署路径。
  if (
    target.origin === location.origin &&
    target.pathname === location.pathname &&
    target.search === location.search &&
    typeof history?.replaceState === 'function' &&
    typeof location.reload === 'function'
  ) {
    history.replaceState(null, '', target.href)
    location.reload()
    return
  }
  location.href = targetHref
}

/** 登录弹窗的验证码、加密和会话恢复；输入表单通过原生 submit 统一触发校验。 */
export function useReloginForm(props: ReloginProps, emit: ReloginEvents) {
  const BASE_API_PATH = import.meta.env.VITE_APP_BASE_API
  const $t = i18n.global.t
  const moreVisible = ref(false);
  const userStore = useUserStore();

  // 弹窗挂载时仅依据当前有效 User Store 会话快照固定原失效凭证与原账号身份；
  // 禁止读取共享 LocalStore('userId')，且当 openRelogin 已显式绑定快照（sessionBound=true）时保持未知身份不被二次补齐。
  const capturedInitialToken = getToken() || undefined
  const storeUserId = typeof userStore.userInfo?.id === 'string' && userStore.userInfo.id.trim()
    ? userStore.userInfo.id.trim()
    : undefined
  const capturedInitialUserId = (
    typeof userStore.isCurrentSession === 'function' && userStore.isCurrentSession()
      ? storeUserId
      : undefined
  )

  const getExpectedToken = () => (
    props.sessionBound ? props.expectedToken : (props.expectedToken ?? capturedInitialToken)
  )
  const getExpectedUserId = () => (
    props.sessionBound ? props.expectedUserId : (props.expectedUserId ?? capturedInitialUserId)
  )

  const isOriginalReloginSessionIntact = () => {
    if (props.type !== 'relogin') return true
    const expected = getExpectedToken()
    const current = getToken() || undefined
    // 续登弹窗必须仍归属于打开时的原失效凭证；无论缺失、被清空还是已切换为新会话，原续登都已失效。
    return Boolean(expected) && current === expected
  }

  const formData = reactive<ReloginCredentials>({
    username: "",
    password: "",
    expires: 3600000,
    remember: false,
    verifyCode: undefined,
    verifyKey: undefined,
    encryptId: undefined,
    'captcha-id': undefined
  });

  let timer: ReturnType<typeof setTimeout> | null = null;
  let unmounted = false;
  let activeSsoPopup: SsoPopupLoginHandle | null = null;
  const { data: encryption, run: reloadEncryption } = useRequest<EncryptionSettings, EncryptionSettings>(
    encryptionConfig,
    {
      onSuccess() {
        if (unmounted) return
        if (timer) {
          window.clearTimeout(timer);
          timer = null;
        }

        timer = setTimeout(
          () => {
            reloadEncryption();
          },
          3 * 60 * 1000,
        );
      },
    },
  );

  const getVerifyCode = (record?: CaptchaSettings) => {
    const _config = config.value || record;
    if (_config && _config.enabled && !_config.loginWithVerify && _config.type === 'image') {
      getCode();
    }
  }

  const { data: config } = useRequest(captchaConfig, {
    onSuccess(resp) {
      if (unmounted) return resp.result
      getVerifyCode(resp.result)

      return resp.result;
    },
  });

  const { data: url, run: getCode } = useRequest(codeUrl, {
    immediate: false,
    onSuccess(resp) {
      if (unmounted) return
      if (config.value && resp.result?.key) {
        formData.verifyKey = resp.result?.key;
      }
    },
  });

  const { loading, run } = useRequest(login, {
    immediate: false,
    async onSuccess(res) {
      if (unmounted || !res?.success || !res.result?.token) {
        return
      }
      // 续登期间若原始会话被清空、缺失或已切换到其他会话，放弃迟到结果并关闭旧弹窗，防止覆盖新会话或错放旧队列。
      if (!isOriginalReloginSessionIntact()) {
        emit('cancel')
        return
      }
      const previousToken = getExpectedToken()
      const nextToken = res.result.token
      const originUserId = getExpectedUserId()
      const projectId = isProjectStorageEnabled() && typeof getProjectIdFromPathname === 'function'
        ? getProjectIdFromPathname()
        : ''
      // 仅当明确确认原等待队列的账号身份与新登录一致时才原地重放；无法确认身份时一律按换号拒绝旧队列。
      const isSameAccount = Boolean(originUserId) && originUserId === res.result.userId
      if (props.type === 'relogin' && isSameAccount) {
        recordSameAccountReloginToken(previousToken, nextToken)
      }
      if (!projectId) markNonScanRootToken(nextToken)
      setToken(nextToken);
      demoteLocalLogoutEntry();
      completeLoginNavigation();
      // 同账号续登直接关闭弹窗，必须同步 User Store 的会话凭证快照，避免其他标签页任意 storage 事件误触发重载。
      userStore.syncSessionToken?.();
      if (props.type === 'relogin') {
        // 处理websocket
        initPackages()
        if (isSameAccount) {
          emit('submit')
          return
        } else {
          // 重登录换账号时必须清掉上一账号的会话态，并先结束旧账号刷新队列与弹窗，防止旧请求在新账号下重放。
          resetSessionStores()
          onlyMessage($t("login.right.419974-8"))
          emit('switch-account')
        }
      }
      try {
        await userStore.getUserInfo();
        if (getToken() !== nextToken) return
        localStorage.removeItem('pFrom') // 清掉来源地址
        if (userStore.isSuperAdmin) {
          const initResp = await getInitSet();
          if (getToken() !== nextToken) return
          if (initResp.success && !initResp.result?.length) {
            navigateAndReloadIfSameDocument(createCurrentRuntimeHref('/init-home'));
            return;
          }
        }
        navigateAndReloadIfSameDocument(createCurrentRuntimeHref('/'));
      } catch {
        if (getToken() === nextToken) {
          navigateAndReloadIfSameDocument(createCurrentRuntimeHref('/'));
        }
      }
    },
    onWarn: () => {
      if (unmounted) return
      formData.verifyCode = undefined;
      getVerifyCode()
      if (encryption.value?.encrypt?.enabled) {
        reloadEncryption();
      }
    },
  });

  const showCode = computed(() => {
    return !!url?.value?.base64 && config.value.enabled && !config.value.loginWithVerify;
  });

  const submit = (data: Pick<ReloginCredentials, "password">) => {
    if (loading.value || unmounted) return
    if (!isOriginalReloginSessionIntact()) {
      emit('cancel')
      return
    }
    const _formData = { ...toRaw(formData) };
    if (encryption.value?.encrypt?.enabled) {
      const _encrypt = encryption.value?.encrypt;
      const encryptedPassword = encrypt(data.password, _encrypt.publicKey);
      if (typeof encryptedPassword === 'string') {
        _formData.password = encryptedPassword;
      }
      _formData.encryptId = _encrypt.id;
    }

    run(_formData);
  };

  const handleClickOther = (item: { id: string }) => {
    if (!item?.id || unmounted) return
    if (!isOriginalReloginSessionIntact()) {
      emit('cancel')
      return
    }
    activeSsoPopup?.stop()
    activeSsoPopup = null

    const attemptId = createSsoAttemptId()
    const projectId = isProjectStorageEnabled() && typeof getProjectIdFromPathname === 'function'
      ? getProjectIdFromPathname()
      : ''
    const entryStorageKey = projectId ? getProjectStorageKey(projectId) : undefined
    const initialEntryToken = getToken() || ''
    const initialGatewayToken = String(LocalStore.get(TOKEN_KEY) || '')
    const callbackPath = `/sso/authorize/${encodeURIComponent(item.id)}?authorized=1&ssoAttempt=${encodeURIComponent(attemptId)}`
    const callbackUrl = new URL(createCurrentRuntimeHref(callbackPath), window.location.origin).href

    LocalStore.set("onLogin", "no");
    activeSsoPopup = startSsoPopupLogin({
      url: getApplicationSsoLoginUrl(BASE_API_PATH, item.id, { redirect: callbackUrl }),
      attemptId,
      gatewayTokenKey: TOKEN_KEY,
      entryStorageKey,
      onSuccess: (payload) => {
        activeSsoPopup = null
        if (unmounted) return
        if (!isOriginalReloginSessionIntact()) {
          emit('cancel')
          return
        }
        const token = resolveSsoPopupToken(payload, { initialEntryToken, initialGatewayToken })
        if (!token) return
        if (!projectId) markNonScanRootToken(token)
        setToken(token)
        demoteLocalLogoutEntry()
        completeLoginNavigation()
        userStore.syncSessionToken?.()
        if (props.type === 'relogin') {
          resetSessionStores()
          emit('switch-account')
        }
        navigateAndReloadIfSameDocument(createCurrentRuntimeHref('/'))
      },
      onCancel: () => {
        activeSsoPopup = null
      },
    })
  };

  watch(
    () => loading.value,
    () => {
      emit("update:loading", loading.value);
    },
  );

  onBeforeUnmount(() => {
    unmounted = true
    if (timer) clearTimeout(timer)
    activeSsoPopup?.stop()
    activeSsoPopup = null
  })
  return { moreVisible, formData, loading, url, showCode, getVerifyCode, submit, handleClickOther }
}
