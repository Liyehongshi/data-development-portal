<script setup lang="ts">
import { Download, Refresh } from '@element-plus/icons-vue'
import { ElMessage } from 'element-plus'
import {
  seatunnelApi,
  unwrapSeaTunnel,
  type SeaTunnelConnector,
  type SeaTunnelConnectorTask
} from '@/api/portal/seatunnel'
import { errorMessage } from '../utils'

const props = defineProps<{
  modelValue: boolean
  canInstall: boolean
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
}>()

const visible = computed({
  get: () => props.modelValue,
  set: (value: boolean) => emit('update:modelValue', value)
})
const loading = ref(false)
const connectors = ref<SeaTunnelConnector[]>([])
const tasks = ref<Record<string, SeaTunnelConnectorTask>>({})
const syncing = ref<Set<string>>(new Set())
const syncingAll = ref(false)

const summary = computed(() => {
  const installed = connectors.value.filter(item => item.status === 'INSTALLED').length
  const available = connectors.value.filter(item =>
    ['AVAILABLE', 'MISMATCH', 'FAILED'].includes(item.status)
  ).length
  return { installed, available, total: connectors.value.length }
})

function statusType(status: SeaTunnelConnector['status']) {
  if (status === 'INSTALLED') return 'success'
  if (status === 'MISMATCH' || status === 'FAILED') return 'danger'
  if (status === 'AVAILABLE') return 'warning'
  return 'info'
}

function statusLabel(status: SeaTunnelConnector['status']) {
  const labels = {
    INSTALLED: '已安装',
    MISMATCH: '摘要不匹配',
    AVAILABLE: '可同步',
    MISSING: '镜像缺失',
    FAILED: '检查失败'
  }
  return labels[status] || status
}

async function load() {
  loading.value = true
  try {
    connectors.value = unwrapSeaTunnel(await seatunnelApi.connectorCatalog())
  } catch (error) {
    ElMessage.error(errorMessage(error, 'Connector 目录加载失败'))
  } finally {
    loading.value = false
  }
}

function setSyncing(connectorId: string, value: boolean) {
  const next = new Set(syncing.value)
  if (value) next.add(connectorId)
  else next.delete(connectorId)
  syncing.value = next
}

async function waitForTask(taskId: string) {
  for (;;) {
    const task = unwrapSeaTunnel(await seatunnelApi.connectorTask(taskId))
    tasks.value = { ...tasks.value, [task.connectorId]: task }
    if (task.status === 'INSTALLED') return task
    if (task.status === 'FAILED') throw new Error(task.error || task.message)
    await new Promise(resolve => window.setTimeout(resolve, 1200))
  }
}

async function sync(connector: SeaTunnelConnector) {
  if (!props.canInstall || syncing.value.has(connector.id)) return
  setSyncing(connector.id, true)
  try {
    const action = unwrapSeaTunnel(await seatunnelApi.connectorSync(connector.id))
    if (action.taskId) await waitForTask(action.taskId)
    ElMessage.success(`${connector.name} 已同步`)
    await load()
  } catch (error) {
    ElMessage.error(errorMessage(error, `${connector.name} 同步失败`))
    await load()
  } finally {
    setSyncing(connector.id, false)
  }
}

async function syncMissing() {
  if (!props.canInstall || syncingAll.value) return
  syncingAll.value = true
  try {
    const actions = unwrapSeaTunnel(await seatunnelApi.connectorSyncMissing())
    for (const action of actions) {
      if (action.taskId) setSyncing(action.connector.id, true)
    }
    await Promise.all(actions.filter(item => item.taskId).map(async action => {
      try {
        await waitForTask(action.taskId!)
      } finally {
        setSyncing(action.connector.id, false)
      }
    }))
    ElMessage.success(actions.length ? '缺失 Connector 已同步' : '所有 Connector 均已安装')
    await load()
  } catch (error) {
    ElMessage.error(errorMessage(error, 'Connector 批量同步失败'))
    await load()
  } finally {
    syncingAll.value = false
  }
}

watch(() => props.modelValue, value => {
  if (value) void load()
})
</script>

<template>
  <el-dialog
    v-model="visible"
    title="SeaTunnel Connector"
    width="min(1080px, 96vw)"
    destroy-on-close
  >
    <div class="connector-toolbar">
      <div class="connector-summary">
        <span>已安装 {{ summary.installed }}</span>
        <span>可同步 {{ summary.available }}</span>
        <span>总计 {{ summary.total }}</span>
      </div>
      <div class="connector-actions">
        <el-button :icon="Refresh" :loading="loading" @click="load">刷新状态</el-button>
        <el-button
          v-if="canInstall"
          type="primary"
          :icon="Download"
          :loading="syncingAll"
          @click="syncMissing"
        >
          同步全部缺失
        </el-button>
      </div>
    </div>

    <el-alert
      title="只允许从 Catalog 固定的 SeaTunnel 3.1.0 官方 Maven 仓库下载并校验摘要；新版本文件会持久化，正在运行的 Engine 建议重启后使用。"
      type="info"
      :closable="false"
      class="connector-note"
    />

    <el-table v-loading="loading" :data="connectors" height="min(560px, 62vh)">
      <el-table-column prop="name" label="Connector" min-width="150">
        <template #default="{ row }">
          <div class="connector-name">{{ row.name }}</div>
          <span class="connector-muted">{{ row.artifact || row.fileName }}</span>
        </template>
      </el-table-column>
      <el-table-column prop="version" label="版本" width="90" />
      <el-table-column label="关联数据源" min-width="170">
        <template #default="{ row }">
          <span v-if="row.dataSourceTypes?.length">{{ row.dataSourceTypes.join(' / ') }}</span>
          <span v-else class="connector-muted">任务级 Connector</span>
        </template>
      </el-table-column>
      <el-table-column label="状态" width="130">
        <template #default="{ row }">
          <el-tag :type="statusType(row.status)" effect="plain">{{ statusLabel(row.status) }}</el-tag>
        </template>
      </el-table-column>
      <el-table-column label="同步进度" min-width="150">
        <template #default="{ row }">
          <el-progress
            v-if="tasks[row.id]"
            :percentage="tasks[row.id].progress"
            :status="tasks[row.id].status === 'FAILED' ? 'exception' : undefined"
          />
          <span v-else class="connector-muted">{{ row.description }}</span>
        </template>
      </el-table-column>
      <el-table-column label="操作" width="115" fixed="right">
        <template #default="{ row }">
          <el-button
            v-if="canInstall && row.downloadable && row.status !== 'INSTALLED'"
            link
            type="primary"
            :loading="syncing.has(row.id)"
            @click="sync(row)"
          >
            同步
          </el-button>
          <span v-else-if="row.status === 'INSTALLED'" class="connector-muted">已就绪</span>
          <span v-else class="connector-muted">镜像内置</span>
        </template>
      </el-table-column>
    </el-table>
  </el-dialog>
</template>

<style scoped>
.connector-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 12px;
}
.connector-summary,
.connector-actions {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}
.connector-summary {
  color: var(--el-text-color-secondary);
  font-size: 13px;
}
.connector-note {
  margin-bottom: 12px;
}
.connector-name {
  font-weight: 600;
}
.connector-muted {
  color: var(--el-text-color-secondary);
  font-size: 12px;
}
@media (max-width: 720px) {
  .connector-toolbar {
    align-items: flex-start;
    flex-direction: column;
  }
  .connector-actions {
    width: 100%;
  }
  .connector-actions :deep(.el-button) {
    flex: 1;
  }
}
</style>
