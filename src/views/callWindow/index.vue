<template>
  <!-- 通知样式窗口 (接收方且未接听) -->
  <div
    v-if="isReceiver && !isCallAccepted"
    class="w-360px h-full bg-white dark:bg-gray-800 flex-y-center px-12px select-none">
    <!-- 用户头像 -->
    <div class="relative mr-12px">
      <n-avatar
        :size="56"
        :src="avatarSrc"
        :color="themes.content === ThemeEnum.DARK ? '' : '#fff'"
        :fallback-src="themes.content === ThemeEnum.DARK ? '/logoL.png' : '/logoD.png'"
        class="rounded-12px shadow-md" />
      <!-- 通话类型指示器 -->
      <div class="absolute -bottom-2px -right-2px w-20px h-20px rounded-full bg-blue-500 flex-center shadow-lg">
        <svg class="size-14px color-#fff">
          <use :href="callType === CallTypeEnum.VIDEO ? '#video-one' : '#phone-telephone'"></use>
        </svg>
      </div>
    </div>

    <!-- 用户信息和状态 -->
    <div class="flex-1 min-w-0">
      <div class="text-15px font-semibold text-gray-900 dark:text-white mb-12px truncate">
        {{ remoteUserInfo?.name || t('message.call_window.unknown_user') }}
      </div>
      <div class="text-12px text-gray-500 dark:text-gray-400 flex items-center">
        <div class="w-6px h-6px rounded-full bg-#13987f mr-6px animate-pulse"></div>
        {{ t('message.call_window.incoming') }} ·
        {{
          callType === CallTypeEnum.VIDEO ? t('message.call_window.video_call') : t('message.call_window.voice_call')
        }}
      </div>
    </div>

    <!-- 操作按钮 -->
    <div class="flex gap-16px mr-8">
      <!-- 拒绝按钮 -->
      <div
        @click="hangUp(CallResponseStatus.REJECTED)"
        class="size-40px rounded-full bg-#d5304f hover:bg-#d5304f flex-center cursor-pointer shadow-lg">
        <svg class="color-#fff size-20px">
          <use href="#PhoneHangup"></use>
        </svg>
      </div>
      <!-- 接听按钮 -->
      <div
        @click="acceptCall"
        class="size-40px rounded-full bg-#13987f hover:bg-#13987f flex-center cursor-pointer shadow-lg">
        <svg class="color-#fff size-20px">
          <use href="#phone-telephone-entity"></use>
        </svg>
      </div>
    </div>
  </div>

  <!-- 正常通话窗口 -->
  <div v-else data-tauri-drag-region class="h-full flex flex-col select-none relative bg-#161616">
    <!-- 背景羽化模糊层 -->
    <div
      :style="{
        backgroundImage: `url(${avatarSrc})`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        backgroundRepeat: 'no-repeat'
      }"
      class="absolute inset-0 blur-xl opacity-40"></div>
    <!-- 深色遮罩 -->
    <div class="absolute inset-0 bg-black/20"></div>

    <!-- 窗口控制栏 -->
    <ActionBar
      v-if="!isMobileDevice"
      ref="actionBarRef"
      class="relative z-10"
      :top-win-label="WebviewWindow.getCurrent().label"
      :shrink="false" />

    <!-- 主要内容区域 -->
    <div
      :class="[
        'relative z-10 flex flex-col min-h-0 flex-1',
        isMobileDevice ? 'p-0' : 'px-8px pt-6px',
        !isMobileDevice || callType !== CallTypeEnum.VIDEO ? 'items-center justify-center' : ''
      ]">
      <!-- 视频通话时显示视频 (只有在双方都开启视频时才显示) -->
      <div
        v-if="callType === CallTypeEnum.VIDEO && localStream && (isVideoEnabled || hasRemoteVideo || (isGroup && remoteStreams.size > 0))"
        class="w-full flex-1 relative min-h-0 overflow-hidden">
        
        <!-- 群组多人通话网格布局 -->
        <div v-if="isGroup" class="flex w-full h-full relative">
          <!-- 视频网格区域 -->
          <div class="flex-1 h-full p-8px grid gap-8px overflow-y-auto" :class="gridClass">
            <!-- 本地视频 -->
            <div class="relative rounded-8px overflow-hidden bg-black border-2 border-gray-700">
              <video
                ref="localVideoRef"
                autoplay
                playsinline
                muted
                class="w-full h-full scale-x-[-1] object-cover"></video>
              <div class="absolute bottom-8px left-8px px-8px py-2px bg-black/50 rounded text-12px text-white">
                {{ t('message.call_window.me') }} ({{ isVideoEnabled ? 'On' : 'Off' }})
              </div>
            </div>
            
            <!-- 远程视频流 -->
            <div 
              v-for="[uid, stream] in remoteStreams" 
              :key="uid"
              class="relative rounded-8px overflow-hidden bg-black border-2 border-gray-700">
              <video
                :ref="(el) => setRemoteVideoRef(el, uid, stream)"
                autoplay
                playsinline
                class="w-full h-full object-cover"></video>
              <div class="absolute bottom-8px left-8px px-8px py-2px bg-black/50 rounded text-12px text-white">
                {{ groupStore.getUserInfo(uid)?.name || uid }}
              </div>
            </div>
          </div>

          <!-- 侧边栏：邀请成员 (仿QQ布局) -->
          <div class="w-200px bg-#1e1e1e flex flex-col border-l border-gray-700">
            <div class="p-10px text-white text-14px font-bold border-b border-gray-700 bg-black/20">
              成员列表 ({{ remoteStreams.size + 1 }})
            </div>
            <div class="flex-1 overflow-y-auto custom-scrollbar">
              <!-- 自己 -->
              <div class="flex items-center gap-8px p-10px hover:bg-white/10 transition-colors cursor-default">
                <n-avatar :size="32" :src="AvatarUtils.getAvatarUrl(userStore.userInfo?.avatar || '')" round />
                <span class="text-white text-12px truncate flex-1">{{ userStore.userInfo?.name || '我' }}</span>
                <span class="text-10px text-green-400">在线</span>
              </div>
              <!-- 其他通话中成员 -->
              <div v-for="[uid, _] in remoteStreams" :key="uid" class="flex items-center gap-8px p-10px hover:bg-white/10 transition-colors cursor-default">
                <n-avatar :size="32" :src="AvatarUtils.getAvatarUrl(groupStore.getUserInfo(uid)?.avatar || '')" round />
                <span class="text-white text-12px truncate flex-1">{{ groupStore.getUserInfo(uid)?.name || uid }}</span>
                <span class="text-10px text-green-400">通话中</span>
              </div>
            </div>
            <!-- 邀请按钮 -->
            <div class="p-10px border-t border-gray-700 bg-black/20">
              <n-button block type="primary" size="small" @click="showInviteModal = true">
                <template #icon>
                  <n-icon><svg><use href="#plus"></use></svg></n-icon>
                </template>
                邀请成员
              </n-button>
            </div>
          </div>
        </div>

        <!-- 1-on-1 通话布局 (保持原样) -->
        <template v-else>
          <div
            v-if="!isMobileDevice && connectionStatus !== RTCCallStatus.ACCEPT"
            class="absolute inset-0 flex-center z-20">
            <div class="rounded-full bg-black/60 px-20px py-8px text-16px text-white">
              {{ callStatusText }}
            </div>
          </div>
          <!-- 主视频 -->
          <video
            ref="mainVideoRef"
            autoplay
            playsinline
            :class="[
              'w-full h-full scale-x-[-1] bg-black object-cover',
              isMobileDevice ? 'rounded-none' : 'rounded-8px'
            ]"></video>

          <!-- 画中画视频 -->
          <div :class="isMobileDevice ? 'top-100px' : 'top-12px'" class="absolute right-8px group z-30">
            <video
              ref="pipVideoRef"
              autoplay
              playsinline
              :class="pipVideoSizeClass"
              class="scale-x-[-1] rounded-8px bg-black object-cover border-2 border-white cursor-pointer"
              @click="toggleVideoLayout"></video>
            <!-- 切换提示 -->
            <div
              class="absolute inset-0 flex-center opacity-0 group-hover:opacity-100 transition-opacity bg-black bg-opacity-30 rounded-8px pointer-events-none">
              <svg class="text-#fff size-20px">
                <use href="#switch"></use>
              </svg>
            </div>
          </div>
        </template>

        <!-- 底部控制按钮悬浮层（仅移动端） -->
        <div
          v-if="isMobileDevice"
          class="absolute inset-x-0 bottom-0 z-50 px-24px pb-24px pointer-events-none"
          :style="{
            background: 'linear-gradient(180deg, rgba(15, 15, 15, 0) 0%, rgba(15, 15, 15, 0.88) 100%)',
            paddingBottom: 'calc(24px + env(safe-area-inset-bottom))'
          }">
          <!-- 通话时长 -->
          <div v-if="connectionStatus === RTCCallStatus.ACCEPT" class="pb-16px text-center pointer-events-none">
            <div class="inline-block rounded-full bg-black/50 px-16px py-6px text-14px text-#fff">
              {{ formattedCallDuration }}
            </div>
          </div>

          <div class="flex-center gap-24px pointer-events-auto">
            <!-- 静音按钮 -->
            <div class="flex-center">
              <div
                @click="toggleMute"
                class="size-44px rounded-full flex-center cursor-pointer"
                :class="!isMuted ? 'bg-gray-600 hover:bg-gray-500' : 'bg-#d5304f60 hover:bg-#d5304f80'">
                <svg class="size-16px color-#fff">
                  <use :href="!isMuted ? '#voice' : '#voice-off'"></use>
                </svg>
              </div>
            </div>

            <!-- 扬声器按钮 -->
            <div class="flex-center">
              <div
                @click="toggleSpeaker"
                class="size-44px rounded-full flex-center cursor-pointer"
                :class="isSpeakerOn ? 'bg-gray-600 hover:bg-gray-500' : 'bg-#d5304f60 hover:bg-#d5304f80'">
                <svg class="size-16px color-#fff">
                  <use :href="isSpeakerOn ? '#volume-notice' : '#volume-mute'"></use>
                </svg>
              </div>
            </div>

            <!-- 摄像头翻转按钮（仅移动端视频通话显示） -->
            <div v-if="callType === CallTypeEnum.VIDEO" class="flex-center">
              <div
                @click="switchCameraFacing"
                class="size-44px rounded-full flex-center cursor-pointer bg-gray-600 hover:bg-gray-500">
                <svg class="size-16px color-#fff">
                  <use href="#refresh"></use>
                </svg>
              </div>
            </div>

            <!-- 摄像头按钮 -->
            <div class="flex-center">
              <div
                @click="toggleVideo"
                class="size-44px rounded-full flex-center cursor-pointer"
                :class="isVideoEnabled ? 'bg-gray-600 hover:bg-gray-500' : 'bg-#d5304f60 hover:bg-#d5304f80'">
                <svg class="size-16px color-#fff">
                  <use :href="isVideoEnabled ? '#video-one' : '#monitor-off'"></use>
                </svg>
              </div>
            </div>

            <!-- 挂断按钮 -->
            <div class="flex-center">
              <div
                @click="hangUp()"
                class="size-44px rounded-full bg-red-600 hover:bg-red-700 flex-center cursor-pointer pointer-events-auto">
                <svg class="size-20px color-#fff">
                  <use href="#PhoneHangup"></use>
                </svg>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- 语音通话或其他状态时显示头像 -->
      <div
        v-else
        :class="['mb-24px flex flex-col items-center', shouldCenterPreparingAvatar ? 'absolute-center' : 'relative']">
        <n-avatar
          :size="140"
          :src="avatarSrc"
          :color="themes.content === ThemeEnum.DARK ? '' : '#fff'"
          :fallback-src="themes.content === ThemeEnum.DARK ? '/logoL.png' : '/logoD.png'"
          class="rounded-22px mb-16px" />

        <!-- 用户名 -->
        <div class="text-20px font-medium text-white mb-8px text-center">
          {{ remoteUserInfo?.name }}
        </div>

        <!-- 状态文本 -->
        <div class="text-14px text-gray-300 text-center">
          {{ callStatusText }}
        </div>
      </div>

      <!-- 通话时长 -->
      <div
        v-if="connectionStatus === RTCCallStatus.ACCEPT && (!isMobileDevice || callType !== CallTypeEnum.VIDEO)"
        class="inline-block rounded-full bg-black/50 px-16px py-6px text-16px text-gray-300 my-12px text-center">
        {{ formattedCallDuration }}
      </div>
    </div>

    <!-- 底部控制按钮（视频通话-桌面端） -->
    <div v-if="callType === CallTypeEnum.VIDEO && !isMobileDevice" class="relative z-10">
      <div class="py-14px flex-center gap-32px">
        <!-- 静音按钮 -->
        <div class="flex-col-x-center gap-8px w-80px">
          <div
            @click="toggleMute"
            class="size-44px rounded-full flex-center cursor-pointer"
            :class="!isMuted ? 'bg-gray-600 hover:bg-gray-500' : 'bg-#d5304f60 hover:bg-#d5304f80'">
            <svg class="size-16px color-#fff">
              <use :href="!isMuted ? '#voice' : '#voice-off'"></use>
            </svg>
          </div>
          <div class="text-12px text-gray-400 text-center">
            {{ !isMuted ? t('message.call_window.mic_on') : t('message.call_window.mic_off') }}
          </div>
        </div>

        <!-- 扬声器按钮 -->
        <div class="flex-col-x-center gap-8px w-80px">
          <div
            @click="toggleSpeaker"
            class="size-44px rounded-full flex-center cursor-pointer"
            :class="isSpeakerOn ? 'bg-gray-600 hover:bg-gray-500' : 'bg-#d5304f60 hover:bg-#d5304f80'">
            <svg class="size-16px color-#fff">
              <use :href="isSpeakerOn ? '#volume-notice' : '#volume-mute'"></use>
            </svg>
          </div>
          <div class="text-12px text-gray-400 text-center">
            {{ isSpeakerOn ? t('message.call_window.speaker_on') : t('message.call_window.speaker_off') }}
          </div>
        </div>

        <!-- 摄像头按钮 -->
        <div class="flex-col-x-center gap-8px w-80px">
          <div
            @click="toggleVideo"
            class="size-44px rounded-full flex-center cursor-pointer"
            :class="isVideoEnabled ? 'bg-gray-600 hover:bg-gray-500' : 'bg-#d5304f60 hover:bg-#d5304f80'">
            <svg class="size-16px color-#fff">
              <use :href="isVideoEnabled ? '#video-one' : '#monitor-off'"></use>
            </svg>
          </div>
          <div class="text-12px text-gray-400 text-center">
            {{ isVideoEnabled ? t('message.call_window.camera_disable') : t('message.call_window.camera_enable') }}
          </div>
        </div>

        <!-- 挂断按钮 -->
        <div class="flex-col-x-center gap-8px w-80px">
          <div
            @click="hangUp()"
            class="size-44px rounded-full bg-#d5304f60 hover:bg-#d5304f80 flex-center cursor-pointer">
            <svg class="size-16px color-#fff">
              <use href="#PhoneHangup"></use>
            </svg>
          </div>
          <div class="text-12px text-gray-400 text-center">{{ t('message.call_window.hangup') }}</div>
        </div>
      </div>
    </div>

    <!-- 底部控制按钮（语音通话） -->
    <div v-if="callType !== CallTypeEnum.VIDEO" class="relative z-10">
      <div :class="isMobileDevice ? 'pb-120px' : 'pb-30px'" class="flex-col-x-center">
        <!-- 上排按钮：静音、扬声器、摄像头 -->
        <div class="flex-center gap-40px mb-32px">
          <!-- 静音按钮 -->
          <div class="flex-col-x-center gap-8px w-80px">
            <div
              @click="toggleMute"
              class="size-44px rounded-full flex-center cursor-pointer"
              :class="!isMuted ? 'bg-gray-600 hover:bg-gray-500' : 'bg-#d5304f60 hover:bg-#d5304f80'">
              <svg class="size-16px color-#fff">
                <use :href="!isMuted ? '#voice' : '#voice-off'"></use>
              </svg>
            </div>
            <div v-if="!isMobileDevice" class="text-12px text-gray-400 text-center">
              {{ !isMuted ? t('message.call_window.mic_on') : t('message.call_window.mic_off') }}
            </div>
          </div>

          <!-- 扬声器按钮 -->
          <div class="flex-col-x-center gap-8px w-80px">
            <div
              @click="toggleSpeaker"
              class="size-44px rounded-full flex-center cursor-pointer"
              :class="isSpeakerOn ? 'bg-gray-600 hover:bg-gray-500' : 'bg-#d5304f60 hover:bg-#d5304f80'">
              <svg class="size-16px color-#fff">
                <use :href="isSpeakerOn ? '#volume-notice' : '#volume-mute'"></use>
              </svg>
            </div>
            <div v-if="!isMobileDevice" class="text-12px text-gray-400 text-center">
              {{ isSpeakerOn ? t('message.call_window.speaker_on') : t('message.call_window.speaker_off') }}
            </div>
          </div>
        </div>

        <!-- 下排按钮：挂断 -->
        <div class="flex-x-center">
          <div
            @click="hangUp()"
            class="size-66px rounded-full bg-#d5304f60 hover:bg-#d5304f80 flex-center cursor-pointer">
            <svg class="size-24px color-#fff">
              <use href="#PhoneHangup"></use>
            </svg>
          </div>
        </div>
      </div>
    </div>
  </div>

  <audio ref="remoteAudioRef" autoplay playsinline style="display: none"></audio>
  <UserSelector
    v-model:show="showInviteModal"
    title="邀请成员加入通话"
    :room-id="roomId"
    @confirm="handleInviteConfirm"
    @close="showInviteModal = false" />
</template>

<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { LogicalPosition, LogicalSize, PhysicalPosition, PhysicalSize } from '@tauri-apps/api/dpi'
import { WebviewWindow } from '@tauri-apps/api/webviewWindow'
import { primaryMonitor } from '@tauri-apps/api/window'
import { info } from '@tauri-apps/plugin-log'
import { useRoute } from 'vue-router'
import type ActionBar from '@/components/windows/ActionBar.vue'
import { CallTypeEnum, RTCCallStatus, ThemeEnum } from '@/enums'
import { useWebRtc } from '@/hooks/useWebRtc'
import { useSettingStore } from '@/stores/setting'
import { AvatarUtils } from '@/utils/AvatarUtils'
import { isDesktop, isMac, isMobile, isWindows } from '@/utils/PlatformConstants'
import { invokeSilently } from '@/utils/TauriInvokeHandler'
import router from '@/router'
import { useGroupStore } from '@/stores/group'
import { CallResponseStatus, WsRequestMsgType } from '@/services/wsType'
import { useI18n } from 'vue-i18n'
import rustWebSocketClient from '@/services/webSocketRust'
import UserSelector from '@/components/common/UserSelector.vue'

import { useUserStore } from '@/stores/user'

const { t } = useI18n()
const userStore = useUserStore()
const settingStore = useSettingStore()
const { themes } = storeToRefs(settingStore)
const route = useRoute()

const props = defineProps<{
  roomId?: string
  remoteUserId?: string
  callType?: CallTypeEnum
  isReceiver?: boolean
  isGroup?: boolean
  inviteUids?: string[] | string // Can be array (from store) or string (from query)
}>()

const resolveCallType = (value?: string | null): CallTypeEnum => {
  const numeric = Number(value)
  return numeric === CallTypeEnum.VIDEO ? CallTypeEnum.VIDEO : CallTypeEnum.AUDIO
}

const remoteUserId = props.remoteUserId || (route.query.remoteUserId as string) || ''
const roomId = props.roomId || (route.query.roomId as string) || ''
const callType = props.callType !== undefined ? props.callType : resolveCallType(route.query.callType as string | null)
// 是否是接受方，true 代表接受方
const isReceiver = props.isReceiver !== undefined ? props.isReceiver : route.query.isIncoming === 'true'
const shouldAutoAccept = isReceiver && route.query.autoAccept === '1'
const isGroup = props.isGroup !== undefined ? props.isGroup : route.query.isGroup === '1'
const isMobileDevice = isMobile()

// Parse inviteUids
let parsedUidList: string[] = []
if (props.inviteUids) {
    if (Array.isArray(props.inviteUids)) {
        parsedUidList = props.inviteUids
    } else if (typeof props.inviteUids === 'string') {
        try {
            parsedUidList = JSON.parse(props.inviteUids)
        } catch (e) {
            console.error('Failed to parse inviteUids:', e)
        }
    }
} else if (route.query.inviteUids) {
    try {
        parsedUidList = JSON.parse(route.query.inviteUids as string)
    } catch (e) {
        console.error('Failed to parse route inviteUids:', e)
    }
}

if ((!roomId || (!remoteUserId && !isGroup)) && isMobileDevice) {
  // Only redirect if NOT using global component (i.e. if routed)
  if (route.path === '/mobile/rtcCall') {
     router.replace('/mobile/message')
  }
}
const {
  localStream,
  remoteStream,
  remoteStreams, // Add this
  handleCallResponse,
  callDuration,
  connectionStatus,
  sendRtcCall2VideoCallResponse,
  toggleMute: toggleMuteWebRtc,
  toggleVideo: toggleVideoWebRtc,
  switchCameraFacing,
  isVideoEnabled,
  pauseBell,
  playBell,
  stopBell,
  startBell
} = useWebRtc(roomId, remoteUserId, callType, isReceiver, isGroup, parsedUidList)
const remoteAudioRef = ref<HTMLAudioElement>()
const isMuted = ref(false)
const isSpeakerOn = ref(true)
// 视频通话时默认开启视频，语音通话时默认关闭
const isVideoOn = ref(callType === CallTypeEnum.VIDEO)
const groupStore = useGroupStore()
// 获取远程用户信息
const remoteUserInfo = groupStore.getUserInfo(remoteUserId)!
// 视频元素引用
const mainVideoRef = ref<HTMLVideoElement>()
const pipVideoRef = ref<HTMLVideoElement>()
const localVideoRef = ref<HTMLVideoElement>()
const remoteVideoRefs = new Map<string, HTMLVideoElement>()

// ActionBar 组件引用
const actionBarRef = useTemplateRef<typeof ActionBar>('actionBarRef')

// 网格布局类名
const gridClass = computed(() => {
  const total = remoteStreams.size + 1
  if (total <= 1) return 'grid-cols-1'
  if (total <= 2) return 'grid-cols-2'
  if (total <= 4) return 'grid-cols-2 grid-rows-2'
  return 'grid-cols-3 grid-rows-2'
})

// 设置远程视频引用
const setRemoteVideoRef = (el: any, uid: string, stream: MediaStream) => {
  if (el) {
    remoteVideoRefs.set(uid, el as HTMLVideoElement)
    el.srcObject = stream
  }
}

// 监听本地流变化，设置本地视频
watch(localStream, (newStream) => {
  if (localVideoRef.value && newStream) {
    localVideoRef.value.srcObject = newStream
  }
}, { immediate: true })
// 视频布局状态：false=远程视频主画面，true=本地视频主画面
const isLocalVideoMain = ref(true)
// 通话接听状态
const isCallAccepted = ref(!isReceiver)

const createSize = (width: number, height: number) => {
  const size = isWindows() ? new LogicalSize(width, height) : new PhysicalSize(width, height)
  return size
}

const hangUp = (status: CallResponseStatus = CallResponseStatus.DROPPED) => {
  // 立即停止铃声
  stopBell()
  
  // 如果使用了 CallStore，则调用 Store 的 endCall
  // 但是这里我们还在 CallWindow 内部，可以通过 emit 或者直接调用 store
  // 为了解耦，这里主要处理路由回退
  
  if (isMobileDevice) {
    if (router.currentRoute.value.path === '/mobile/rtcCall') {
      if (window.history.length > 1) {
        router.back()
      } else {
        router.replace('/mobile/message')
      }
    } else {
      // 全局组件模式，无需路由回退，父组件会销毁此组件
      // 但我们需要通知父组件或 Store
      // 由于 useWebRtc 内部会处理信令，我们只需要确保 UI 响应
    }
  }
  handleCallResponse(status)
}

const avatarSrc = computed(() => AvatarUtils.getAvatarUrl(remoteUserInfo.avatar as string))

const callStatusText = computed(() => {
  switch (connectionStatus.value) {
    case RTCCallStatus.CALLING:
      return t('message.call_window.status.calling')
    case RTCCallStatus.ACCEPT:
      return t('message.call_window.status.ongoing')
    case RTCCallStatus.END:
      return t('message.call_window.status.ended')
    default:
      return t('message.call_window.status.preparing')
  }
})

// 格式化通话时长
const formattedCallDuration = computed(() => {
  const duration = callDuration.value
  const hours = Math.floor(duration / 3600)
  const minutes = Math.floor((duration % 3600) / 60)
  const seconds = duration % 60

  if (hours > 0) {
    return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`
  } else {
    return `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`
  }
})

// 检测远程流是否有视频轨道且启用
const hasRemoteVideo = computed(() => {
  if (!remoteStream.value) return false
  const videoTracks = remoteStream.value.getVideoTracks()
  return videoTracks.length > 0 && videoTracks.some((track) => track.enabled)
})

// 检测本地视频是否启用
const hasLocalVideo = computed(() => {
  return isVideoEnabled.value && !!localStream.value
})

// 获取窗口最大化状态
const isWindowMaximized = computed(() => {
  return actionBarRef.value?.windowMaximized
})

const pipVideoSizeClass = computed(() => {
  if (!isMobileDevice) {
    return isWindowMaximized.value ? 'w-320px h-190px' : 'w-120px h-90px'
  }
  return 'w-140px h-160px'
})

// 是否显示准备中的头像
const shouldCenterPreparingAvatar = computed(() => {
  if (!isMobileDevice) {
    return false
  }

  if (!connectionStatus.value) {
    return true
  }

  return connectionStatus.value !== RTCCallStatus.END && connectionStatus.value !== RTCCallStatus.ERROR
})

// 视频流分配工具函数
const assignVideoStreams = async () => {
  await nextTick()

  if (!hasLocalVideo.value && !hasRemoteVideo.value) {
    // 双方都没有视频，清空所有视频元素
    clearVideoElements()
    return
  }

  if (hasLocalVideo.value && hasRemoteVideo.value) {
    // 双方都有视频，按布局分配
    assignDualVideoStreams()
  } else if (hasLocalVideo.value) {
    // 只有本地视频
    assignSingleVideoStream(localStream.value, true)
  } else if (hasRemoteVideo.value) {
    // 只有远程视频
    assignSingleVideoStream(remoteStream.value, false)
  }
}

// 清空视频元素
const clearVideoElements = () => {
  if (mainVideoRef.value) mainVideoRef.value.srcObject = null
  if (pipVideoRef.value) pipVideoRef.value.srcObject = null
}

// 分配双视频流
const assignDualVideoStreams = () => {
  if (isLocalVideoMain.value) {
    // 本地视频作为主视频
    setVideoElement(mainVideoRef.value, localStream.value, true)
    setVideoElement(pipVideoRef.value, remoteStream.value)
  } else {
    // 远程视频作为主视频
    setVideoElement(mainVideoRef.value, remoteStream.value)
    setVideoElement(pipVideoRef.value, localStream.value, true)
  }
}

// 分配单视频流
const assignSingleVideoStream = (stream: MediaStream | null, isMuted: boolean) => {
  setVideoElement(mainVideoRef.value, stream, isMuted)
  setVideoElement(pipVideoRef.value, null, isMuted)
}

// 设置视频元素
const setVideoElement = (
  videoElement: HTMLVideoElement | undefined,
  stream: MediaStream | null,
  isMuted: boolean = false
) => {
  if (!videoElement) return

  videoElement.srcObject = stream
  videoElement.muted = isMuted

  // 设置完成后统一更新音频状态
  if (stream) {
    nextTick(() => updateRemoteVideoAudio())
  }
}

const toggleMute = () => {
  isMuted.value = !isMuted.value
  toggleMuteWebRtc()
}

// 更新所有远程视频元素的音频状态
const updateRemoteVideoAudio = () => {
  const shouldMute = !isSpeakerOn.value
  info(`updateRemoteVideoAudio, shouldMute: ${shouldMute}`)

  // 更新专用的音频元素
  if (remoteAudioRef.value && remoteStream.value) {
    remoteAudioRef.value.srcObject = remoteStream.value
    remoteAudioRef.value.muted = shouldMute
  }

  // 检查主视频是否是远程流
  if (mainVideoRef.value && mainVideoRef.value.srcObject === remoteStream.value) {
    mainVideoRef.value.muted = shouldMute
  }

  // 检查画中画视频是否是远程流
  if (pipVideoRef.value && pipVideoRef.value.srcObject === remoteStream.value) {
    pipVideoRef.value.muted = shouldMute
  }
}

const toggleSpeaker = () => {
  isSpeakerOn.value = !isSpeakerOn.value
  updateRemoteVideoAudio()
  console.log('切换扬声器状态:', isSpeakerOn.value, '远程视频静音:', !isSpeakerOn.value)

  if (connectionStatus.value === RTCCallStatus.CALLING && !isSpeakerOn.value) {
    pauseBell()
  } else if (connectionStatus.value === RTCCallStatus.CALLING && isSpeakerOn.value) {
    playBell()
  }
}

const toggleVideo = async () => {
  try {
    // 调用WebRTC层面的视频开关
    await toggleVideoWebRtc()

    // 同步UI状态
    isVideoOn.value = isVideoEnabled.value

    // 重新分配视频流
    await assignVideoStreams()
  } catch (error) {
    console.error('切换视频失败:', error)
  }
}

// 切换视频布局
const toggleVideoLayout = async () => {
  isLocalVideoMain.value = !isLocalVideoMain.value
  // 重新分配视频流
  await assignVideoStreams()
}

// 接听通话
const acceptCall = async () => {
  // 立即停止铃声
  stopBell()
  isCallAccepted.value = true
  // 调用接听响应函数
  sendRtcCall2VideoCallResponse(1)

  // 调整窗口大小为正常通话大小
  try {
    const currentWindow = WebviewWindow.getCurrent()
    const isVideo = callType === CallTypeEnum.VIDEO
    await currentWindow.setSize(createSize(isVideo ? 850 : 500, isVideo ? 580 : 650))
    await currentWindow.center()

    // 取消窗口置顶
    await currentWindow.setAlwaysOnTop(false)

    // 恢复标题栏按钮显示
    if (isMac()) {
      await invokeSilently('show_title_bar_buttons', { windowLabel: currentWindow.label })
    }

    // 确保窗口获得焦点
    try {
      await currentWindow.setFocus()
    } catch (error) {
      console.warn('Failed to set window focus after accepting call:', error)
    }
  } catch (error) {
    console.error('Failed to resize window after accepting call:', error)
  }
}

// 监听视频状态变化，自动更新视频显示
watch([hasLocalVideo, hasRemoteVideo, localStream, remoteStream], assignVideoStreams, { deep: true })

// 监听远程流变化，自动设置音频
watch(
  remoteStream,
  (newStream) => {
    if (remoteAudioRef.value && newStream) {
      remoteAudioRef.value.srcObject = newStream
      remoteAudioRef.value.muted = !isSpeakerOn.value
    }
  },
  { immediate: true }
)

// 同步初始视频状态
watch(
  isVideoEnabled,
  (newVal) => {
    isVideoOn.value = newVal
  },
  { immediate: true }
)

// 生命周期
onMounted(async () => {
  if (isMobileDevice) {
    if (isReceiver && !isCallAccepted.value && !shouldAutoAccept) {
      startBell()
    }

    if (shouldAutoAccept && isReceiver && !isCallAccepted.value) {
      await nextTick()
      await acceptCall()
    }
    return
  }

  const currentWindow = WebviewWindow.getCurrent()

  // 监听窗口关闭事件，确保关闭窗口时挂断通话
  const unlistenCloseRequested = await currentWindow.onCloseRequested(async (_event) => {
    try {
      // 如果是通话状态，先发送挂断消息
      if (connectionStatus.value === RTCCallStatus.CALLING || connectionStatus.value === RTCCallStatus.ACCEPT) {
        await sendRtcCall2VideoCallResponse(CallResponseStatus.DROPPED)
        unlistenCloseRequested()
      }
    } catch (error) {
      console.error('发送挂断消息失败:', error)
    }
  })

  if (isDesktop()) {
    if (isReceiver && !isCallAccepted.value) {
      // 接收方立即开始播放铃声
      startBell()

      // 设置来电通知窗口的正确大小和位置
      await currentWindow.setSize(createSize(360, 90))

      // 隐藏标题栏和设置窗口不可移动
      if (isMac()) {
        await invokeSilently('hide_title_bar_buttons', { windowLabel: currentWindow.label, hideCloseButton: true })
      }

      // 获取屏幕尺寸并定位
      const monitor = await primaryMonitor()
      if (monitor) {
        const margin = 20
        const taskbarHeight = 40

        let screenWidth: number
        let screenHeight: number
        let x: number
        let y: number

        if (isWindows()) {
          // Windows使用逻辑像素进行计算，窗口在右下角
          screenWidth = monitor.size.width / (monitor.scaleFactor || 1)
          screenHeight = monitor.size.height / (monitor.scaleFactor || 1)
          x = Math.max(0, screenWidth - 360 - margin)
          y = Math.max(0, screenHeight - 90 - margin - taskbarHeight)
          await currentWindow.setPosition(new LogicalPosition(x, y))
        } else {
          // Mac使用物理像素进行计算，窗口在右上角
          screenWidth = monitor.size.width
          screenHeight = monitor.size.height
          x = Math.max(0, screenWidth - 360 - margin)
          y = margin
          await currentWindow.setPosition(new PhysicalPosition(x, y))
        }
      } else {
        // 如果无法获取主显示器信息，使用屏幕右下角的估算位置
        await currentWindow.setPosition(new LogicalPosition(800, 600))
      }
      await currentWindow.setAlwaysOnTop(true)
    } else {
      // 正常通话窗口设置
      await currentWindow.center()
      await currentWindow.setAlwaysOnTop(false)

      // 确保标题栏按钮显示（非来电通知状态）
      if (isMac()) {
        await invokeSilently('show_title_bar_buttons', { windowLabel: currentWindow.label })
      }
    }

    // 确保窗口显示
    await currentWindow.show()
    await currentWindow.setFocus()
  }
})

const showInviteModal = ref(false)

const handleInviteConfirm = async (selectedUids: string[]) => {
  try {
    const isVideo = callType === CallTypeEnum.VIDEO
    await rustWebSocketClient.sendMessage({
      type: WsRequestMsgType.VIDEO_CALL_REQUEST,
      data: {
        roomId: roomId,
        targetUid: undefined,
        uidList: selectedUids,
        isVideo: isVideo
      }
    })
    window.$message?.success(`已发送邀请给 ${selectedUids.length} 位成员`)
  } catch (e) {
    console.error('邀请失败', e)
  }
  showInviteModal.value = false
}

defineExpose({
  hangUp
})
</script>

<style scoped>
.animate-pulse {
  animation: pulse 2s cubic-bezier(0.4, 0, 0.6, 1) infinite;
}

@keyframes pulse {
  0%,
  100% {
    opacity: 1;
  }

  50% {
    opacity: 0.5;
  }
}
</style>
