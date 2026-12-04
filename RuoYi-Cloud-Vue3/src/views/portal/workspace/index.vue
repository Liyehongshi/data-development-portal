<script setup lang="ts">
import { useRoute } from 'vue-router'
import type { EmbeddedDashboard } from '@superset-ui/embedded-sdk'
import { getGuestToken, getPortalEntry, type PortalEntry } from '@/api/portal'

const route = useRoute()
const entry = ref<PortalEntry>()
const reportHost = ref<HTMLElement>()
const loading = ref(false)
const failed = ref(false)
const frameVersion = ref(0)
let generation = 0
let dashboard: EmbeddedDashboard | undefined
let loginWindow: Window | null = null
const loginChannel = new BroadcastChannel('data-portal:component-session')

async function load() {
  const attempt = ++generation
  dashboard?.unmount()
  dashboard = undefined
  entry.value = undefined
  failed.value = false
  loading.value = true
  const target = route.query.target
  const instance = route.query.instance
  if (typeof target !== 'string' || !/^[a-z][a-z0-9-]{0,63}$/.test(target)) {
    loading.value = false
    return
  }
  try {
    const destination = await getPortalEntry(target, typeof instance === 'string' && /^\d{1,10}$/.test(instance) ? instance : undefined)
    if (attempt !== generation) return
    entry.value = destination
    if (destination.mode === 'report' && destination.origin && destination.dashboardId) {
      const { embedDashboard } = await import('@superset-ui/embedded-sdk')
      await nextTick()
      if (attempt !== generation || !reportHost.value) return
      const embedded = await embedDashboard({
        id: destination.dashboardId,
        supersetDomain: destination.origin,
        mountPoint: reportHost.value,
        fetchGuestToken: () => getGuestToken(target),
        dashboardUiConfig: { hideTitle: true },
        iframeTitle: String(route.meta.title || '分析报表')
      })
      if (attempt === generation) dashboard = embedded
      else embedded.unmount()
    }
  } catch {
    if (attempt === generation) failed.value = true
  } finally {
    if (attempt === generation) loading.value = false
  }
}

function launchLogin() {
  if (entry.value?.loginUrl) {
    loginWindow = window.open(entry.value.loginUrl, 'data-component-login', 'popup,width=960,height=780')
  }
}

loginChannel.onmessage = event => {
  if (loginWindow && event.data === entry.value?.origin) {
    loginWindow.close()
    loginWindow = null
    frameVersion.value++
  }
}

watch(() => [route.query.target, route.query.instance], load, { immediate: true })
onUnmounted(() => {
  generation++
  dashboard?.unmount()
  loginChannel.close()
})
</script>

<template>
  <section class="app-container workspace" v-loading="loading">
    <header class="workspace-header">
      <h1>{{ route.meta.title }}</h1>
      <div v-if="entry?.url" class="workspace-actions">
        <el-button v-if="entry.loginUrl" @click="launchLogin">连接组件会话</el-button>
        <el-button @click="frameVersion++">刷新页面</el-button>
      </div>
    </header>
    <el-result v-if="failed" icon="warning" title="工作台暂时不可用" sub-title="请检查当前账号的权限和组件配置。">
      <template #extra><el-button type="primary" @click="load">重试</el-button></template>
    </el-result>
    <el-empty v-else-if="!loading && (!entry || entry.mode === 'unconfigured')" description="该入口尚未配置" />
    <iframe v-else-if="entry?.mode === 'frame' && entry.url" :key="frameVersion" :src="entry.url"
      :title="String(route.meta.title || '组件工作台')" class="workspace-frame" />
    <div v-else-if="entry?.mode === 'report'" ref="reportHost" class="report-host" />
  </section>
</template>

<style scoped>
.workspace { min-height: 360px; }
.workspace-header { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 12px; margin-bottom: 12px; }
.workspace-header h1 { font-size: 18px; margin: 0; }
.workspace-frame, .report-host { display: block; width: 100%; min-height: 560px; height: calc(100dvh - 166px); border: 1px solid var(--el-border-color); border-radius: 6px; background: var(--el-bg-color); }
.report-host :deep(iframe) { width: 100%; height: 100%; border: 0; }
</style>
