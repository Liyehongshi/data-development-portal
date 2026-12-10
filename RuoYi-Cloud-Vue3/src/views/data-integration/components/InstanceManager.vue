<script setup lang="ts">
import { ElMessage } from 'element-plus'
import { Refresh, Search, View } from '@element-plus/icons-vue'
import {
  seatunnelApi,
  unwrapSeaTunnel,
  unwrapSeaTunnelPage,
  type SeaTunnelInstance
} from '@/api/portal/seatunnel'
import { errorMessage, formatStatus, statusType } from '../utils'

defineProps<{
  canView: boolean
}>()

const loading = ref(false)
const list = ref<SeaTunnelInstance[]>([])
const total = ref(0)
const currentPage = ref(1)
const pageSize = ref(20)
const autoRefresh = ref(true)
const detailVisible = ref(false)
const selected = ref<SeaTunnelInstance>()
const logText = ref('')
const logLoading = ref(false)
let timer: ReturnType<typeof setInterval> | undefined

const query = reactive({
  keyword: '',
  jobStatus: ''
})

const statusOptions = [
  'INITIALIZING',
  'CREATED',
  'PENDING',
  'SCHEDULED',
  'RUNNING',
  'FAILING',
  'FAILED',
  'CANCELING',
  'CANCELED',
  'FINISHED',
  'UNKNOWABLE'
]

async function load(silent = false) {
  if (!silent) loading.value = true
  try {
    const page = unwrapSeaTunnelPage(
      await seatunnelApi.instancesPage({
        pageNo: currentPage.value,
        pageSize: pageSize.value,
        keyword: query.keyword.trim() || undefined,
        jobStatus: query.jobStatus || undefined
      })
    )
    list.value = page.bizData || []
    total.value = page.pagination?.total || 0
    if (selected.value) {
      const next = list.value.find(
        (item: SeaTunnelInstance) => item.id === selected.value?.id
      )
      if (next) selected.value = next
    }
  } catch (error) {
    if (!silent) ElMessage.error(errorMessage(error, '运行实例加载失败'))
  } finally {
    if (!silent) loading.value = false
  }
}

function search() {
  currentPage.value = 1
  void load()
}

async function openDetail(row: SeaTunnelInstance) {
  detailVisible.value = true
  selected.value = row
  logText.value = ''
  logLoading.value = true
  try {
    const [detail, log] = await Promise.all([
      seatunnelApi.instanceDetail(row.id),
      seatunnelApi.instanceLog(row.id)
    ])
    selected.value = unwrapSeaTunnel(detail)
    logText.value = unwrapSeaTunnel(log)
  } catch (error) {
    ElMessage.error(errorMessage(error, '实例详情或日志加载失败'))
  } finally {
    logLoading.value = false
  }
}

function startTimer() {
  stopTimer()
  if (!autoRefresh.value) return
  timer = setInterval(() => void load(true), 5000)
}

function stopTimer() {
  if (timer) clearInterval(timer)
  timer = undefined
}

watch(autoRefresh, startTimer)

onMounted(() => {
  void load()
  startTimer()
})

onUnmounted(stopTimer)
</script>

<template>
  <section class="manager">
    <header class="toolbar">
      <el-input
        v-model="query.keyword"
        clearable
        placeholder="实例或任务名称"
        :prefix-icon="Search"
        class="search"
        @keyup.enter="search"
        @clear="search"
      />
      <el-select v-model="query.jobStatus" clearable placeholder="运行状态" class="select" @change="search">
        <el-option
          v-for="status in statusOptions"
          :key="status"
          :label="formatStatus(status)"
          :value="status"
        />
      </el-select>
      <el-button :icon="Search" @click="search">查询</el-button>
      <el-button :icon="Refresh" @click="() => load()">刷新</el-button>
      <el-switch v-model="autoRefresh" inline-prompt active-text="自动" inactive-text="手动" />
    </header>

    <el-table v-loading="loading" :data="list" row-key="id" border>
      <el-table-column prop="id" label="实例编号" min-width="190" show-overflow-tooltip />
      <el-table-column prop="jobName" label="任务" min-width="190" show-overflow-tooltip />
      <el-table-column prop="jobStatus" label="状态" width="120">
        <template #default="{ row }">
          <el-tag :type="statusType(row.jobStatus)" effect="plain">
            {{ formatStatus(row.jobStatus) }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column prop="runMode" label="触发" width="90" />
      <el-table-column prop="startTime" label="开始时间" width="180" show-overflow-tooltip />
      <el-table-column prop="endTime" label="结束时间" width="180" show-overflow-tooltip />
      <el-table-column prop="readRowCount" label="读取行数" width="100" />
      <el-table-column prop="writeRowCount" label="写入行数" width="100" />
      <el-table-column prop="recordDelay" label="延迟(ms)" width="100" />
      <el-table-column prop="errorMessage" label="错误" min-width="180" show-overflow-tooltip />
      <el-table-column label="操作" width="90" fixed="right">
        <template #default="{ row }">
          <el-button link type="primary" :icon="View" @click="openDetail(row)">详情</el-button>
        </template>
      </el-table-column>
      <template #empty>
        <el-empty description="暂无运行实例" :image-size="76" />
      </template>
    </el-table>

    <el-pagination
      v-if="total > pageSize"
      v-model:current-page="currentPage"
      v-model:page-size="pageSize"
      :total="total"
      layout="total, prev, pager, next"
      class="pagination"
      @current-change="() => load()"
    />

    <el-drawer v-model="detailVisible" title="运行实例详情" size="min(980px, 94vw)">
      <template v-if="selected">
        <el-descriptions :column="2" border>
          <el-descriptions-item label="实例编号">{{ selected.id }}</el-descriptions-item>
          <el-descriptions-item label="状态">{{ formatStatus(selected.jobStatus) }}</el-descriptions-item>
          <el-descriptions-item label="任务">{{ selected.jobName }}</el-descriptions-item>
          <el-descriptions-item label="引擎任务">{{ selected.jobEngineId || '-' }}</el-descriptions-item>
          <el-descriptions-item label="开始时间">{{ selected.startTime || '-' }}</el-descriptions-item>
          <el-descriptions-item label="结束时间">{{ selected.endTime || '-' }}</el-descriptions-item>
          <el-descriptions-item label="读取/写入">{{ selected.readRowCount || 0 }} / {{ selected.writeRowCount || 0 }}</el-descriptions-item>
          <el-descriptions-item label="读取/写入 QPS">{{ selected.readQps || 0 }} / {{ selected.writeQps || 0 }}</el-descriptions-item>
        </el-descriptions>

        <el-alert
          v-if="selected.errorMessage"
          :title="selected.errorMessage"
          type="error"
          :closable="false"
          class="error-alert"
        />

        <el-tabs class="detail-tabs">
          <el-tab-pane label="运行日志">
            <el-input
              v-model="logText"
              v-loading="logLoading"
              type="textarea"
              :rows="22"
              readonly
              class="code"
            />
          </el-tab-pane>
          <el-tab-pane label="HOCON">
            <el-input v-model="selected.jobConfig" type="textarea" :rows="22" readonly class="code" />
          </el-tab-pane>
        </el-tabs>
      </template>
    </el-drawer>
  </section>
</template>

<style scoped>
.manager {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.toolbar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
  padding: 12px 14px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
  background: var(--el-fill-color-lighter);
}
.search {
  width: 260px;
}
.select {
  width: 150px;
}
.pagination {
  justify-content: flex-end;
}
.error-alert {
  margin-top: 14px;
}
.detail-tabs {
  margin-top: 14px;
}
.code :deep(textarea) {
  font-family: 'SFMono-Regular', Consolas, monospace;
  font-size: 12px;
  line-height: 1.6;
}
</style>
