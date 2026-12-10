<script setup lang="ts">
import { ElMessage } from 'element-plus'
import { Box, Connection, DataLine, Monitor, Refresh } from '@element-plus/icons-vue'
import { getComponentSessionTicket, getPortalEntry } from '@/api/portal'
import {
  seatunnelApi,
  unwrapSeaTunnel,
  type SeaTunnelCapabilities
} from '@/api/portal/seatunnel'
import DataSourceManager from './components/DataSourceManager.vue'
import JobManager from './components/JobManager.vue'
import InstanceManager from './components/InstanceManager.vue'
import MetricsPanel from './components/MetricsPanel.vue'
import ConnectorManagerDialog from './components/ConnectorManagerDialog.vue'
import { errorMessage } from './utils'

defineOptions({ name: 'DataIntegration' })

const route = useRoute()
const router = useRouter()
const capabilityLoading = ref(false)
const activeTab = ref('datasource')
const connectorVisible = ref(false)
const validTabs = ['datasource', 'batch', 'stream', 'instances', 'metrics']

const capabilities = ref<SeaTunnelCapabilities>({
  configured: false,
  view: false,
  datasourceWrite: false,
  jobWrite: false,
  jobExecute: false,
  connectorInstall: false,
  streamExecute: false,
  datasource: true,
  batch: true,
  stream: true,
  instances: true,
  metrics: true,
  catalog: true,
  schedule: true
})

async function loadCapabilities() {
  capabilityLoading.value = true
  try {
    capabilities.value = unwrapSeaTunnel(await seatunnelApi.capabilities())
  } catch (error) {
    ElMessage.error(errorMessage(error, '数据集成能力加载失败'))
  } finally {
    capabilityLoading.value = false
  }
}

async function openNativeWorkspace() {
  const windowName = `seatunnel-native-${Date.now()}`
  const nativeWindow = window.open('about:blank', windowName)
  if (!nativeWindow) {
    ElMessage.warning('浏览器拦截了原生工作台窗口')
    return
  }
  nativeWindow.opener = null
  try {
    const entry = await getPortalEntry('seatunnel-home')
    if (!entry.url || !entry.loginUrl || entry.ticketService !== 'seatunnel') {
      throw new Error('原生 SeaTunnel 工作台尚未配置')
    }
    const ticket = await getComponentSessionTicket('seatunnel', 'seatunnel-home')
    const form = document.createElement('form')
    form.method = 'post'
    form.action = entry.loginUrl
    form.target = windowName
    form.hidden = true
    form.setAttribute('rel', 'noopener')
    const value = document.createElement('input')
    value.type = 'hidden'
    value.name = 'ticket'
    value.value = ticket
    form.append(value)
    document.body.append(form)
    form.submit()
    form.remove()
  } catch (error) {
    nativeWindow.close()
    ElMessage.error(errorMessage(error, '原生工作台打开失败'))
  }
}

watch(
  () => route.query.tab,
  (tab: string | string[] | undefined) => {
    if (typeof tab === 'string' && validTabs.includes(tab) && tab !== activeTab.value) {
      activeTab.value = tab
    }
  },
  { immediate: true }
)

watch(activeTab, (tab: string) => {
  if (route.query.tab === tab) return
  void router.replace({ query: { ...route.query, tab } })
})

onMounted(loadCapabilities)
</script>

<template>
  <main v-loading="capabilityLoading" class="app-container data-integration">
    <header class="page-header">
      <div>
        <h1>数据集成中心</h1>
        <p>直接管理 SeaTunnel Web 数据源、同步任务、运行实例与指标</p>
      </div>
      <div class="header-actions">
        <el-button :icon="Refresh" @click="loadCapabilities">刷新权限</el-button>
        <el-button :icon="Box" @click="connectorVisible = true">连接器</el-button>
        <el-button :icon="Connection" @click="openNativeWorkspace">原生工作台</el-button>
      </div>
    </header>

    <el-alert
      v-if="!capabilities.view"
      title="当前账号没有数据集成查看权限"
      type="error"
      :closable="false"
      show-icon
    />
    <el-alert
      v-else-if="!capabilities.configured"
      title="SeaTunnel Web 服务尚未配置，请在 Portal Local 或系统服务配置中启用。"
      type="warning"
      :closable="false"
      show-icon
    />
    <el-alert
      v-else-if="!capabilities.datasourceWrite && !capabilities.jobWrite"
      title="当前账号为只读访问。写操作需要在若依角色中授予数据集成写权限。"
      type="info"
      :closable="false"
      show-icon
    />

    <el-tabs v-if="capabilities.view && capabilities.configured" v-model="activeTab" class="workspace-tabs">
      <el-tab-pane name="datasource">
        <template #label>
          <span class="tab-label"><el-icon><Connection /></el-icon>数据源</span>
        </template>
        <DataSourceManager v-if="activeTab === 'datasource'" :capabilities="capabilities" />
      </el-tab-pane>
      <el-tab-pane name="batch">
        <template #label>
          <span class="tab-label"><el-icon><DataLine /></el-icon>离线同步</span>
        </template>
        <JobManager
          v-if="activeTab === 'batch'"
          mode="batch"
          :capabilities="capabilities"
        />
      </el-tab-pane>
      <el-tab-pane name="stream">
        <template #label>
          <span class="tab-label"><el-icon><Connection /></el-icon>实时同步</span>
        </template>
        <JobManager
          v-if="activeTab === 'stream'"
          mode="stream"
          :capabilities="capabilities"
        />
      </el-tab-pane>
      <el-tab-pane name="instances">
        <template #label>
          <span class="tab-label"><el-icon><Monitor /></el-icon>运行实例</span>
        </template>
        <InstanceManager v-if="activeTab === 'instances'" :can-view="capabilities.view" />
      </el-tab-pane>
      <el-tab-pane name="metrics">
        <template #label>
          <span class="tab-label"><el-icon><DataLine /></el-icon>运行监控</span>
        </template>
        <MetricsPanel v-if="activeTab === 'metrics'" />
      </el-tab-pane>
    </el-tabs>

    <ConnectorManagerDialog
      v-model="connectorVisible"
      :can-install="capabilities.connectorInstall"
    />
  </main>
</template>

<style scoped>
.data-integration {
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-height: 100%;
  padding: 20px 22px 26px;
}
.page-header {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 16px;
}
.page-header h1 {
  margin: 0;
  font-size: 22px;
  font-weight: 600;
}
.page-header p {
  margin: 6px 0 0;
  color: var(--el-text-color-secondary);
  font-size: 13px;
}
.header-actions {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}
.workspace-tabs :deep(.el-tabs__content) {
  padding-top: 14px;
}
.tab-label {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
@media (max-width: 760px) {
  .page-header {
    align-items: flex-start;
    flex-direction: column;
  }
  .header-actions {
    width: 100%;
  }
  .header-actions :deep(.el-button) {
    flex: 1;
  }
}
</style>
