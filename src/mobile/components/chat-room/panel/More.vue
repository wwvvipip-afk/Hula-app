<template>
  <div class="h-15rem w-full">
    <van-swipe class="h-full" :loop="false" :show-indicators="true" indicator-color="#999">
      <van-swipe-item v-for="(page, pageIndex) in pages" :key="pageIndex">
        <div class="px-15px pt-15px pb-30px grid grid-cols-4 gap-3 auto-rows-18">
          <div
            @click="handleClickIcon(item)"
            v-for="item in page"
            :key="item.id"
            class="flex flex-col gap-8px items-center justify-center rounded-2 relative">
            <svg
              v-if="item.label !== '文件' && item.label !== '相册' && item.label !== '拍摄' && item.isShow()"
              class="h-24px w-24px iconpark-icon">
              <use :href="`#${item.icon}`"></use>
            </svg>
            
            <div v-if="item.showRedDot" class="absolute top-0 right-2 w-2 h-2 bg-red-500 rounded-full border border-white"></div>

            <van-uploader
              v-if="item.label === '文件' && item.isShow()"
              accept="*/*"
              multiple
              :after-read="afterReadFile">
              <svg class="h-24px w-24px iconpark-icon">
                <use :href="`#${item.icon}`"></use>
              </svg>
              <svg
                v-if="item.showArrow"
                :class="[
                  'h-15px w-15px iconpark-icon transition-transform duration-300',
                  item.isRotate ? 'rotate' : ''
                ]">
                <use href="#down" />
              </svg>
            </van-uploader>

            <van-uploader
              v-if="item.label === '相册' && item.isShow()"
              accept="image/*"
              multiple
              :after-read="afterReadImage">
              <svg class="h-24px w-24px iconpark-icon">
                <use :href="`#${item.icon}`"></use>
              </svg>
              <svg
                v-if="item.showArrow"
                :class="[
                  'h-15px w-15px iconpark-icon transition-transform duration-300',
                  item.isRotate ? 'rotate' : ''
                ]">
                <use href="#down" />
              </svg>
            </van-uploader>

            <van-uploader
              v-if="item.label === '拍摄' && item.isShow()"
              accept="image/*"
              capture="camera"
              multiple
              :after-read="afterReadImage">
              <svg class="h-24px w-24px iconpark-icon">
                <use :href="`#${item.icon}`"></use>
              </svg>
              <svg
                v-if="item.showArrow"
                :class="[
                  'h-15px w-15px iconpark-icon transition-transform duration-300',
                  item.isRotate ? 'rotate' : ''
                ]">
                <use href="#down" />
              </svg>
            </van-uploader>

            <div class="text-10px" v-if="item.isShow()">
              {{ item.label }}
            </div>
          </div>
        </div>
      </van-swipe-item>
    </van-swipe>

    <van-popup v-model:show="pickRtcCall" position="bottom">
      <div class="flex flex-col items-center justify-center">
        <div class="w-full text-center py-3" @click="startCall(CallTypeEnum.VIDEO)">视频通话</div>
        <div class="w-full text-center py-3" @click="startCall(CallTypeEnum.AUDIO)">语音通话</div>
        <div class="w-full text-center py-3">取消</div>
      </div>
    </van-popup>
  </div>
</template>

<script setup lang="ts">
import { CallTypeEnum, RoomTypeEnum } from '@/enums'
import { UploaderFileListItem } from 'vant'
import { useGlobalStore } from '@/stores/global'
import { useMitt } from '@/hooks/useMitt'

import { useCallStore } from '@/stores/call'

const globalStore = useGlobalStore()
const callStore = useCallStore()

const isGroup = computed(() => globalStore.currentSession?.type === RoomTypeEnum.GROUP)

const pickRtcCall = ref(false)
// ==== 展开面板 ====
const options = ref([
  { label: '相册', icon: 'pic', showArrow: false, isRotate: true, onClick: () => {}, isShow: () => true },
  { label: '拍摄', icon: 'camera', showArrow: true, isRotate: false, onClick: () => {}, isShow: () => true },
  {
    label: '视频通话',
    icon: 'video-two',
    showArrow: true,
    isRotate: false,
    onClick: () => {
      startCall(CallTypeEnum.VIDEO)
    },
    isShow: () => true
  },
  { label: '红包', icon: 'red-envelopes', showArrow: true, isRotate: false, onClick: () => {}, isShow: () => true },
  { label: '礼物', icon: 'gift', showArrow: true, isRotate: false, showRedDot: false, onClick: () => {}, isShow: () => true },
  { label: '转账', icon: 'transaction-order', showArrow: true, isRotate: false, onClick: () => {}, isShow: () => true },
  { label: '位置', icon: 'local-two', showArrow: true, isRotate: false, onClick: () => {}, isShow: () => true }
])

// 将数据分页，每页8个（2行4列）
const pages = computed(() => {
  const pageSize = 8
  const result: any[][] = []
  for (let i = 0; i < options.value.length; i += pageSize) {
    result.push(options.value.slice(i, i + pageSize))
  }
  return result
})

const handleClickIcon = (item: any) => {
  item.onClick()
}

const startCall = (callType: CallTypeEnum) => {
  if (isGroup.value) {
    // 群聊调用逻辑
    pickRtcCall.value = false
    handleGroupCall(callType)
  } else {
    // 私聊调用逻辑
    const currentSession = globalStore.currentSession
    if (!currentSession?.detailId) {
      pickRtcCall.value = false
      return
    }
    
    callStore.startCall({
      remoteUserId: currentSession.detailId,
      roomId: globalStore.currentSessionRoomId,
      callType: callType,
      isReceiver: false,
      isGroup: false
    })
    pickRtcCall.value = false
  }
}

// 处理群聊通话发起
const handleGroupCall = (callType: CallTypeEnum) => {
  // 这里需要触发一个事件，让父组件（MobileChatMain）打开成员选择器
  // 或者直接使用 useMitt 发送全局事件
  // 使用 MittEnum.MOBILE_OPEN_GROUP_CALL_SELECTOR (假设我们需要新建这个事件)
  // 暂时使用一个现有的事件或者新建一个
  useMitt.emit('mobile-open-group-call-selector', callType)
}

const emit = defineEmits<(e: 'sendFiles', files: File[]) => void>()

const selectedFiles = ref<File[]>([])

const uploadFileList = ref<
  {
    url: string
    status: 'uploading' | 'failed' | 'done'
    message: string
  }[]
>([])

const afterReadFile = (fileList: UploaderFileListItem | UploaderFileListItem[]) => {
  const imageTypes = ['image/jpeg', 'image/png', 'image/gif']
  const files = Array.isArray(fileList) ? fileList : [fileList]

  console.log('选择的文件：', files)

  for (const file of files) {
    const rawFile = file.file

    if (!rawFile) {
      console.log('文件不存在:', file)
      continue
    }

    // ✅ 只保留非图片文件
    if (imageTypes.includes(rawFile.type)) {
      console.log('已过滤图片文件:', file)
      continue
    }

    selectedFiles.value.push(rawFile)
    uploadFileList.value.push({
      url: file.url as string,
      status: 'done',
      message: '待上传（非图片）'
    })

    console.log('已选择文件：', file)
  }

  if (selectedFiles.value.length > 0) {
    emit('sendFiles', [...selectedFiles.value])
    selectedFiles.value = []
    uploadFileList.value = []
  }
}

const afterReadImage = (fileList: UploaderFileListItem | UploaderFileListItem[]) => {
  const validTypes = ['image/jpeg', 'image/png', 'image/gif']
  const files = Array.isArray(fileList) ? fileList : [fileList]

  console.log('选择的文件：', files)

  for (const file of files) {
    const rawFile = file.file

    if (!rawFile) {
      console.log('文件不存在:', file)
      continue
    }

    if (!validTypes.includes(rawFile.type)) {
      console.log('已过滤非图片文件:', file)
      if (!Array.isArray(fileList)) {
        window.$message.warning('只能选择图片哦~')
      }
      continue
    }

    selectedFiles.value.push(rawFile)
    uploadFileList.value.push({
      url: file.url as string,
      status: 'done',
      message: '待上传'
    })

    console.log('已添加文件：', file)
  }

  if (selectedFiles.value.length > 0) {
    emit('sendFiles', [...selectedFiles.value])
    selectedFiles.value = []
    uploadFileList.value = []
  }
}
</script>

<style scoped></style>
