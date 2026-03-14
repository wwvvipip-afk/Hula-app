<template>
  <div v-if="callStore.isCalling" class="mobile-global-call z-9999">
    <!-- 全屏通话窗口 -->
    <div
      v-show="!callStore.isMinimized"
      class="fixed inset-0 bg-black transition-all duration-300 ease-in-out"
      :class="{ 'opacity-0 pointer-events-none': callStore.isMinimized }">
      <!-- 顶部最小化按钮 -->
      <div
        class="absolute top-4 right-4 z-50 p-2 bg-black/20 rounded-full cursor-pointer hover:bg-black/40 text-white"
        :style="{ top: topOffset }"
        @click="callStore.minimize()">
        <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" />
        </svg>
      </div>

      <CallWindow
        :room-id="callStore.roomId"
        :remote-user-id="callStore.remoteUserId"
        :call-type="callStore.callType"
        :is-receiver="callStore.isReceiver"
        :is-group="callStore.isGroup" 
        :invite-uids="callStore.uidList"/>
    </div>

    <!-- 悬浮窗 (最小化时显示) -->
    <div
      v-show="callStore.isMinimized"
      ref="floatWindowRef"
      class="fixed w-72px h-72px rounded-16px overflow-hidden shadow-2xl z-9999 touch-none"
      :style="floatStyle"
      @touchstart.stop="handleTouchStart"
      @touchmove.stop.prevent="handleTouchMove"
      @touchend.stop="handleTouchEnd"
      @click="callStore.maximize()">
      
      <!-- 悬浮窗内容 -->
      <div class="w-full h-full relative bg-gray-900 border-2 border-white/20">
        <!-- 如果是视频通话，这里其实应该显示对方视频画面，但为了简化，先显示头像 -->
        <!-- 进阶优化：可以将 CallWindow 中的 remoteStream 传出来显示在这里 -->
        <img :src="avatarUrl" class="w-full h-full object-cover" />
        
        <!-- 状态指示器 -->
        <div class="absolute bottom-0 inset-x-0 h-1/3 bg-gradient-to-t from-black/80 to-transparent flex items-end justify-center pb-1">
             <div class="w-2 h-2 rounded-full bg-green-500 animate-pulse"></div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useCallStore } from '@/stores/call'
import CallWindow from '@/views/callWindow/index.vue'
import { useMobileStore } from '@/stores/mobile'
import { AvatarUtils } from '@/utils/AvatarUtils'
import { useGroupStore } from '@/stores/group'

const callStore = useCallStore()
const mobileStore = useMobileStore()
const groupStore = useGroupStore()

const floatWindowRef = ref<HTMLElement | null>(null)

// 拖拽相关状态
const position = ref({ x: window.innerWidth - 88, y: 100 })
const isDragging = ref(false)
const startPos = ref({ x: 0, y: 0 })
const startFloatPos = ref({ x: 0, y: 0 })

const topOffset = computed(() => {
  return `${Math.max(mobileStore.safeArea.top, 20)}px`
})

const avatarUrl = computed(() => {
    // 尝试从 Store 或 GroupStore 获取头像
    if (callStore.isGroup) {
        // 群聊显示群头像或者默认头像
        return AvatarUtils.getAvatarUrl('')
    } else {
        const user = groupStore.getUserInfo(callStore.remoteUserId)
        return AvatarUtils.getAvatarUrl(user?.avatar || '')
    }
})

const floatStyle = computed(() => ({
  left: `${position.value.x}px`,
  top: `${position.value.y}px`,
  transition: isDragging.value ? 'none' : 'all 0.3s cubic-bezier(0.25, 0.8, 0.25, 1)'
}))

// 触摸事件处理
const handleTouchStart = (e: TouchEvent) => {
  isDragging.value = false
  const touch = e.touches[0]
  startPos.value = { x: touch.clientX, y: touch.clientY }
  startFloatPos.value = { ...position.value }
}

const handleTouchMove = (e: TouchEvent) => {
  const touch = e.touches[0]
  const deltaX = touch.clientX - startPos.value.x
  const deltaY = touch.clientY - startPos.value.y
  
  // 只有移动超过一定距离才算是拖拽，避免点击误触
  if (Math.abs(deltaX) > 5 || Math.abs(deltaY) > 5) {
      isDragging.value = true
  }

  if (isDragging.value) {
      position.value = {
        x: startFloatPos.value.x + deltaX,
        y: startFloatPos.value.y + deltaY
      }
  }
}

const handleTouchEnd = () => {
  if (!isDragging.value) return // 点击事件由 @click 处理

  // 吸附边缘逻辑
  const screenWidth = window.innerWidth
  const screenHeight = window.innerHeight
  const margin = 16
  const width = 72
  const height = 72
  
  let targetX = position.value.x
  let targetY = position.value.y

  // X轴吸附
  if (targetX + width / 2 < screenWidth / 2) {
    targetX = margin
  } else {
    targetX = screenWidth - width - margin
  }

  // Y轴限制
  if (targetY < margin + mobileStore.safeArea.top) {
    targetY = margin + mobileStore.safeArea.top
  } else if (targetY > screenHeight - height - margin - mobileStore.safeArea.bottom) {
    targetY = screenHeight - height - margin - mobileStore.safeArea.bottom
  }

  position.value = { x: targetX, y: targetY }
  isDragging.value = false
}

</script>

<style scoped>
.mobile-global-call {
    /* 确保层级最高 */
    position: relative;
}
</style>
