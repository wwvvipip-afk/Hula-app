import { defineStore } from 'pinia'
import { CallTypeEnum } from '@/enums'

interface CallState {
  isCalling: boolean
  isMinimized: boolean
  roomId: string
  remoteUserId: string
  callType: CallTypeEnum
  isReceiver: boolean
  isGroup: boolean
  uidList: string[]
  // 对方信息（用于最小化时显示）
  remoteAvatar: string
  remoteName: string
}

export const useCallStore = defineStore('call', {
  state: (): CallState => ({
    isCalling: false,
    isMinimized: false,
    roomId: '',
    remoteUserId: '',
    callType: CallTypeEnum.AUDIO,
    isReceiver: false,
    isGroup: false,
    uidList: [],
    remoteAvatar: '',
    remoteName: ''
  }),

  actions: {
    startCall(params: {
      roomId: string
      remoteUserId: string
      callType: CallTypeEnum
      isReceiver: boolean
      isGroup: boolean
      uidList?: string[]
      remoteAvatar?: string
      remoteName?: string
    }) {
      this.isCalling = true
      this.isMinimized = false
      this.roomId = params.roomId
      this.remoteUserId = params.remoteUserId
      this.callType = params.callType
      this.isReceiver = params.isReceiver
      this.isGroup = params.isGroup
      this.uidList = params.uidList || []
      this.remoteAvatar = params.remoteAvatar || ''
      this.remoteName = params.remoteName || ''
    },

    endCall() {
      this.isCalling = false
      this.isMinimized = false
      this.roomId = ''
      this.remoteUserId = ''
      this.uidList = []
    },

    minimize() {
      this.isMinimized = true
    },

    maximize() {
      this.isMinimized = false
    },
    
    toggleMinimize() {
        this.isMinimized = !this.isMinimized
    }
  }
})
