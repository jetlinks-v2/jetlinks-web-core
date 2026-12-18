<!-- 分屏组件 -->
<template>
    <div class="live-player-warp">
        <div class="live-player-content">
            <!-- 工具栏 -->
            <div class="player-screen-tool" v-if="showScreen">
                <a-radio-group
                    :value="screen"
                    button-style="solid"
                    @change="handleScreenChange"
                >
                    <a-radio-button :value="1">{{ $t('Player.ScreenPlayer.521467-0') }}</a-radio-button>
                    <a-radio-button :value="4">{{ $t('Player.ScreenPlayer.521467-1') }}</a-radio-button>
                    <a-radio-button :value="9">{{ $t('Player.ScreenPlayer.521467-2') }}</a-radio-button>
                    <a-radio-button :value="0">{{ $t('Player.ScreenPlayer.521467-3') }}</a-radio-button>
                </a-radio-group>
                <div class="screen-tool-save">
                    <a-space>
                        <a-tooltip :title="$t('Player.ScreenPlayer.521467-4')">
                            <AIcon type="QuestionCircleOutlined" />
                        </a-tooltip>
                        <a-popover
                            v-model:open="visible"
                            trigger="click"
                            :title="$t('Player.ScreenPlayer.521467-5')"
                        >
                            <template #content>
                                <a-form
                                    ref="formRef"
                                    :model="formData"
                                    layout="vertical"
                                >
                                    <a-form-item
                                        name="name"
                                        :rules="[
                                            {
                                                required: true,
                                                message: $t('Player.ScreenPlayer.521467-6'),
                                            },
                                            {
                                                max: 64,
                                                message: $t('Player.ScreenPlayer.521467-7'),
                                            },
                                        ]"
                                    >
                                        <a-textarea
                                            v-model:value="formData.name"
                                        />
                                    </a-form-item>
                                    <a-button
                                        type="primary"
                                        @click="saveHistory"
                                        :loading="loading"
                                        style="width: 100%; margin-top: 1rem"
                                    >
                                        {{ $t('Player.ScreenPlayer.521467-8') }}
                                    </a-button>
                                </a-form>
                            </template>
                            <a-dropdown-button
                                type="primary"
                                @click="visible = true"
                            >
                                {{ $t('Player.ScreenPlayer.521467-8') }}
                                <template #overlay>
                                    <a-menu>
                                        <CloudEmpty
                                            v-if="!historyList.length"
                                            :description="$t('Player.ScreenPlayer.521467-9')"
                                        />
                                        <a-menu-item
                                            v-for="(item, index) in historyList"
                                            :key="`his${index}`"
                                            @click="handleHistory(item)"
                                        >
                                            <a-space>
                                                <span>{{ item.name }}</span>
                                                <j-permission-button
                                                    type="text"
                                                    :popConfirm="{
                                                    title: $t('Player.ScreenPlayer.521467-10'),
                                                    onConfirm: (e: any) => {
                                                        e?.stopPropagation();
                                                        deleteHistory(item.key);
                                                    }
                                                }"
                                                >
                                                    <AIcon
                                                        type="DeleteOutlined"
                                                    />
                                                </j-permission-button>
                                            </a-space>
                                        </a-menu-item>
                                    </a-menu>
                                </template>
                            </a-dropdown-button>
                        </a-popover>
                    </a-space>
                </div>
            </div>
            <!-- 播放器 -->
            <div class="player-body">
                <div
                    ref="fullscreenRef"
                    class="player-screen"
                    :class="`screen-${screen}`"
                >
                    <template v-for="(item, index) in players" :key="item.key">
                        <div
                            class="player-screen-item"
                            :class="{
                                active:
                                    showScreen &&
                                    playerActive === index &&
                                    !isFullscreen,
                                'full-screen': isFullscreen,
                            }"
                            :style="{ display: item.show ? 'block' : 'none' }"
                            @click="playerActive = index"
                        >
                            <div
                                class="media-btn-refresh refreshBtn"
                                :style="{
                                    display: item.url ? 'block' : 'none',
                                }"
                                @click="handleRefresh($event, item, index)"
                            >
                                {{ $t('Player.ScreenPlayer.521467-11') }}
                            </div>
                            <LivePlayer :live="true" :url="item.url" autoplay />
                        </div>
                    </template>
                </div>
            </div>
            <!-- 控制器 -->
        </div>
        <MediaTool @onMouseDown="handleMouseDown" @onMouseUp="handleMouseUp" />
    </div>
</template>

<script setup lang="ts">
import LivePlayer from './index.vue'
import MediaTool from './mediaTool.vue'
import { useScreenPlayback, type ScreenProps } from './useScreenPlayback'

const props = defineProps<ScreenProps>();
const {
  $t, screen, players, playerActive, historyList, visible, loading, formRef, formData, fullscreenRef,
  isFullscreen, handleHistory, deleteHistory, saveHistory, handleScreenChange, handleRefresh,
  handleMouseDown, handleMouseUp, exposed
} = useScreenPlayback(props)
defineExpose(exposed)
</script>

<style scoped>
.live-player-warp {
  display: flex;
  height: 100%;
}
.live-player-warp .live-player-content {
  display: flex;
  flex: 1;
  flex-direction: column;
}
.live-player-warp .live-player-content .player-screen-tool {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: var(--space-5);
}
.live-player-warp .live-player-content .player-screen-tool .ant-radio-button-wrapper {
  height: auto;
  padding: 0.25rem 1.25rem;
}
.live-player-warp .live-player-content .player-body {
  flex: 1;
}
.live-player-warp .live-player-content .player-body .player-screen {
  position: relative;
  display: grid;
  box-sizing: border-box;
  height: 100%;
}
.live-player-warp .live-player-content .player-body .player-screen.screen-1 {
  grid-template-columns: 1fr;
}
.live-player-warp .live-player-content .player-body .player-screen.screen-4 {
  grid-template-rows: 1fr 1fr;
  grid-template-columns: 1fr 1fr;
}
.live-player-warp .live-player-content .player-body .player-screen.screen-9 {
  grid-template-rows: 1fr 1fr 1fr;
  grid-template-columns: 1fr 1fr 1fr;
}
.live-player-warp .live-player-content .player-body .player-screen.screen-4,
.live-player-warp .live-player-content .player-body .player-screen.screen-9 {
  grid-gap: 0.75rem;
}
.live-player-warp .live-player-content .player-body .player-screen .active {
  position: relative;
}
.live-player-warp .live-player-content .player-body .player-screen .active::after {
  content: '';
  position: absolute;
  width: 100%;
  height: 100%;
  top: 0;
  left: 0;
  z-index: 99;
  border: 0.125rem solid red;
  pointer-events: none;
}
.live-player-warp .live-player-content .player-body .player-screen .full-screen {
  border: 1px solid var(--bg);
}
.live-player-warp .live-player-content .player-body .player-screen .player-screen-item {
  position: relative;
}
.live-player-warp .live-player-content .player-body .player-screen .player-screen-item .media-btn-refresh {
  position: absolute;
  top: 0.25rem;
  right: 0.25rem;
  z-index: 2;
  padding: 0.125rem 0.25rem;
  font-size: var(--fs-12);
  background-color: var(--line-strong);
  border-radius: 0.125rem;
  cursor: pointer;
}
.live-player-warp .live-player-content .player-body .player-screen .player-screen-item .media-btn-refresh:hover {
  background-color: var(--line);
}
.live-player-warp .live-player-content .player-body .player-screen .player-screen-item .media-btn-refresh:active {
  background-color: var(--ink-4);
}
:deep(.live-player-stretch-btn) {
  display: none;
}
:deep(.vjs-icon-spinner) {
  display: none;
}
.refreshBtn {
  opacity: 0;
}
.refreshBtn:hover {
  opacity: 1;
}</style>
