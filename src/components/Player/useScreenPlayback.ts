import { useFullscreen } from '@vueuse/core'
import { deleteSearchHistory, getSearchHistory, saveSearchHistory } from '@jetlinks-web-core/api/comm'
import { onlyMessage } from '@jetlinks-web-core/utils/comm'
import { useI18n } from 'vue-i18n'
import { ref, watch, watchEffect } from 'vue'

type Player = {
  id?: string
  url?: string
  channelId?: string
  key: string
  show: boolean
}

export interface ScreenProps {
  url?: string
  id?: string
  channelId: string
  className?: string
  historyHandle?: (deviceId: string, channelId: string) => string
  /**
   *
   * @param id 当前选中播发视频ID
   * @param type 当前操作动作
   */
  onMouseDown?: (deviceId: string, channelId: string, type: string) => void
  /**
   *
   * @param id 当前选中播发视频ID
   * @param type 当前操作动作
   */
  onMouseUp?: (deviceId: string, channelId: string, type: string) => void
  showScreen?: boolean
}

/** 协调分屏播放、历史记录和全屏退出。 */
export function useScreenPlayback(props: Readonly<ScreenProps>) {
  const { t: $t } = useI18n()

  const DEFAULT_SAVE_CODE = 'screen-save'

  // 分屏数量 1/4/9/0
  const screen = ref(1)
  // 视频窗口
  const players = ref<Player[]>([])
  // 当前选中的窗口
  const playerActive = ref(0)
  // 历史记录
  const historyList = ref<any[]>([])
  // 展示保存浮窗
  const visible = ref(false)
  const loading = ref(false)
  // 保存表单
  const formRef = ref()
  const formData = ref({
    name: ''
  })

  // 全屏元素
  const fullscreenRef = ref(null)
  const { isFullscreen, toggle } = useFullscreen(fullscreenRef)

  /**
   * 刷新视频
   * @param id
   * @param channelId
   * @param url
   * @param index
   */
  const reloadPlayer = (id: string, channelId: string, url: string, index: number) => {
    const olPlayers = [...players.value]
    olPlayers[index] = {
      id: '',
      channelId: '',
      url: '',
      key: olPlayers[index].key,
      show: true
    }
    const newPlayer = {
      id,
      url,
      channelId,
      key: olPlayers[index].key,
      show: true
    }
    players.value = [...olPlayers]
    setTimeout(() => {
      olPlayers[index] = newPlayer
      players.value = [...olPlayers]
    }, 1000)
  }

  /**
   * 视频链接变化, 更新播放内容
   * @param id
   * @param channelId
   * @param url
   */
  const replaceVideo = (id: string, channelId: string, url: string) => {
    const olPlayers = [...players.value]
    const newPlayer = {
      id,
      url,
      channelId,
      key: olPlayers[playerActive.value].key,
      show: true
    }

    if (olPlayers[playerActive.value].url === url) {
      // 刷新视频
      reloadPlayer(id, channelId, url, playerActive.value)
    } else {
      olPlayers[playerActive.value] = newPlayer
      players.value = olPlayers
    }
    if (playerActive.value === screen.value - 1) {
      // 当前位置为分屏最后一位
      playerActive.value = 0
    } else {
      playerActive.value += 1
    }
  }

  /**
   * 点击分屏历史记录
   * @param item
   */
  const handleHistory = (item: any) => {
    if (props.historyHandle) {
      const log = JSON.parse(item.content || '{}')
      screen.value = log.screen
      const oldPlayers = [...players.value]

      players.value = oldPlayers.map((oldPlayer, index) => {
        oldPlayer.show = false
        if (index < log.screen) {
          const { deviceId, channelId } = log.players[index]
          return {
            ...oldPlayer,
            id: deviceId,
            channelId: deviceId,
            url: deviceId ? props.historyHandle!(deviceId, channelId) : '',
            show: true
          }
        }
        return oldPlayer
      })
    }
  }

  /**
   * 获取历史分屏
   */
  const getHistory = async () => {
    const res = await getSearchHistory(DEFAULT_SAVE_CODE)
    if (res.success) {
      historyList.value = res.result
    }
  }

  /**
   * 删除历史分屏
   * @param id
   */
  const deleteHistory = (id: string) => {
    const response = deleteSearchHistory(DEFAULT_SAVE_CODE, id)
    response.then((res: { success: boolean }) => {
      if (res.success) {
        getHistory()
        visible.value = false
      }
    })
    return response
  }

  /**
   * 保存分屏
   */
  const saveHistory = async () => {
    formRef.value
      .validate()
      .then(async () => {
        const param = {
          name: formData.value.name,
          content: JSON.stringify({
            screen: screen.value,
            players: players.value.map((item: any) => ({
              deviceId: item.id,
              channelId: item.channelId
            }))
          })
        }
        loading.value = true
        const res = await saveSearchHistory(param, DEFAULT_SAVE_CODE)
        loading.value = false
        if (res.success) {
          visible.value = false
          getHistory()
          onlyMessage($t('Player.ScreenPlayer.521467-12'))
          formRef.value.resetFields()
        } else {
          onlyMessage($t('Player.ScreenPlayer.521467-13'), 'error')
        }
      })
      .catch((err: any) => {
        console.log(err)
      })
  }

  /**
   * 初始化
   */
  const mediaInit = () => {
    const newArr = []
    for (let i = 0; i < 9; i++) {
      newArr.push({
        id: '',
        channelId: '',
        url: '',
        key: 'time_' + new Date().getTime() + i,
        show: i === 0
      })
    }
    players.value = newArr
  }

  /**
   * 改变分屏数量
   * @param e
   */
  const handleScreenChange = (e: any) => {
    if (e.target.value) {
      screenChange(e.target.value)
    } else {
      // 全屏操作
      toggle()
    }
  }
  const screenChange = (index: number) => {
    players.value = players.value.map((m: any, i: number) => ({
      id: '',
      channelId: '',
      url: '',
      updateTime: 0,
      key: m.key,
      show: i < index
    }))
    playerActive.value = 0
    screen.value = index

    // if (screen.value === 4) {
    //     screenWidth.value = '21.875rem';
    //     screenHeight.value = '125rem';
    // }
  }

  /**
   * 刷新
   * @param e
   * @param item
   * @param index
   */
  const handleRefresh = (e: any, item: any, index: number) => {
    e.stopPropagation()
    if (item.url) {
      reloadPlayer(item.id!, item.channelId!, item.url!, index)
    }
  }

  /**
   * 点击控制按钮
   * @param type 控制类型
   */
  const handleMouseDown = (type: string) => {
    const { id, channelId } = players.value[playerActive.value]
    if (id && channelId && props.onMouseDown) {
      props.onMouseDown(id, channelId, type)
    }
  }
  const handleMouseUp = (type: string) => {
    const { id, channelId } = players.value[playerActive.value]
    if (id && channelId && props.onMouseUp) {
      props.onMouseUp(id, channelId, type)
    }
  }

  watch(
    () => props.url,
    (val) => {
      if (val && props.id) {
        replaceVideo(props.id, props.channelId, val)
      }
    }
  )

  watchEffect(() => {
    if (props.showScreen !== false) {
      getHistory()
    }
    mediaInit()
  })
  const exposed = {
    replaceVideo
  }

  return {
    $t,
    screen,
    players,
    playerActive,
    historyList,
    visible,
    loading,
    formRef,
    formData,
    fullscreenRef,
    isFullscreen,
    handleHistory,
    deleteHistory,
    saveHistory,
    handleScreenChange,
    handleRefresh,
    handleMouseDown,
    handleMouseUp,
    exposed
  }
}
