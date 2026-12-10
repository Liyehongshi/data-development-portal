<script setup lang="ts">
import { ElMessage } from 'element-plus'
import { Refresh, View } from '@element-plus/icons-vue'
import {
  seatunnelApi,
  unwrapSeaTunnel,
  unwrapSeaTunnelPage,
  type SeaTunnelInstance,
  type SeaTunnelJob
} from '@/api/portal/seatunnel'
import { errorMessage, formatStatus, statusType } from '../utils'

const props = defineProps<{
  modelValue: boolean
  job?: SeaTunnelJob
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
}>()

const visible = computed({
  get: () => props.modelValue,
  set: (value: boolean) => emit('update:modelValue', value)
})
const loading = ref(false)
const instances = ref<SeaTunnelInstance[]>([])
const total = ref(0)
const currentPage = ref(1)
const pageSize = ref(20)
const statusFilter = ref('')
const detailVisible = ref(false)
const detail = ref<SeaTunnelInstance>()
const logText = ref('')
const logLoading = ref(false)

async function load() {
  if (!props.job?.id) return
  loading.value = true
  try {
    const page = unwrapSeaTunnelPage(
      await seatunnelApi.instancesPage({
        pageNo: currentPage.value,
        pageSize: pageSize.value,
        jobDefinitionId: props.job.id,
        jobStatus: statusFilter.value || undefined
      })
    )
    instances.value = page.bizData || []
    total.value = page.pagination?.total || 0
  } catch (error) {
    ElMessage.error(errorMessage(error, '任务运行历史加载失败'))
  } finally {
    loading.value = false
  }
}

function search() {
  currentPage.value = 1
  void load()
}

async function openDetail(row: SeaTunnelInstance) {
  detailVisible.value = true
  detail.value = row
  logText.value = ''
  logLoading.value = true
  try {
    const [instance, log] = await Promise.all([
      seatunnelApi.instanceDetail(row.id),
      seatunnelApi.instanceLog(row.id)
    ])
    detail.value = unwrapSeaTunnel(instance)
    logText.value = unwrapSeaTunnel(log)
  } catch (error) {
    ElMessage.error(errorMessage(error, '实例详情或日志加载失败'))
  } finally {
    logLoading.value = false
  }
}

watch(
  () => [props.modelValue, props.job?.id] as const,
  ([open, jobId]: readonly [boolean, string | undefined]) => {
    if (open && jobId) {
      currentPage.value = 1
      void load()
    }
  }
)
</script>

<template>
  <el-drawer v-model="visible" :title="`运行历史：${job?.jobName || ''}`" size="min(1080px, 96vw)">
    <div class="history-toolbar">
      <el-select v-model="statusFilter" clearable placeholder="运行状态" class="status" @change="search">
        <el-option
          v-for="status in ['PENDING', 'SCHEDULED', 'RUNNING', 'FINISHED', 'FAILED', 'CANCELED']"
          :key="status"
          :label="formatStatus(status)"
          :value="status"
        />
      </el-select>
      <el-button :icon="Refresh" @click="load">刷新</el-button>
      <span class="muted">仅显示当前任务定义产生的实例</span>
    </div>

    <el-table v-loading="loading" :data="instances" row-key="id" border>
      <el-table-column prop="id" label="实例编号" min-width="190" show-overflow-tooltip />
      <el-table-column prop="jobStatus" label="状态" width="120">
        <template #default="{ row }">
          <el-tag :type="statusType(row.jobStatus)" effect="plain">
            {{ formatStatus(row.jobStatus) }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column prop="runMode" label="触发方式" width="100" />
      <el-table-column prop="startTime" label="开始时间" width="180" show-overflow-tooltip />
      <el-table-column prop="endTime" label="结束时间" width="180" show-overflow-tooltip />
      <el-table-column prop="readRowCount" label="读取" width="90" />
      <el-table-column prop="writeRowCount" label="写入" width="90" />
      <el-table-column prop="errorMessage" label="错误" min-width="180" show-overflow-tooltip />
      <el-table-column label="操作" width="90" fixed="right">
        <template #default="{ row }">
          <el-button link type="primary" :icon="View" @click="openDetail(row)">详情</el-button>
        </template>
      </el-table-column>
      <template #empty>
        <el-empty description="暂无运行历史" :image-size="72" />
      </template>
    </el-table>

    <el-pagination
      v-if="total > pageSize"
      v-model:current-page="currentPage"
      v-model:page-size="pageSize"
      :total="total"
      layout="total, prev, pager, next"
      class="pagination"
      @current-change="load"
    />

    <el-drawer v-model="detailVisible" title="实例详情" size="min(960px, 94vw)" append-to-body>
      <template v-if="detail">
        <el-descriptions :column="2" border>
          <el-descriptions-item label="实例编号">{{ detail.id }}</el-descriptions-item>
          <el-descriptions-item label="状态">{{ formatStatus(detail.jobStatus) }}</el-descriptions-item>
          <el-descriptions-item label="Engine 作业">{{ detail.jobEngineId || '-' }}</el-descriptions-item>
          <el-descriptions-item label="触发方式">{{ detail.runMode || '-' }}</el-descriptions-item>
          <el-descriptions-item label="开始时间">{{ detail.startTime || '-' }}</el-descriptions-item>
          <el-descriptions-item label="结束时间">{{ detail.endTime || '-' }}</el-descriptions-item>
          <el-descriptions-item label="读取 / 写入">
            {{ detail.readRowCount || 0 }} / {{ detail.writeRowCount || 0 }}
          </el-descriptions-item>
          <el-descriptions-item label="读取 / 写入 QPS">
            {{ detail.readQps || 0 }} / {{ detail.writeQps || 0 }}
          </el-descriptions-item>
        </el-descriptions>
        <el-alert v-if="detail.errorMessage" :title="detail.errorMessage" type="error" :closable="false" class="error" />
        <el-tabs class="detail-tabs">
          <el-tab-pane label="运行日志">
            <el-input v-model="logText" v-loading="logLoading" type="textarea" :rows="22" readonly />
          </el-tab-pane>
          <el-tab-pane label="HOCON">
            <el-input v-model="detail.jobConfig" type="textarea" :rows="22" readonly />
          </el-tab-pane>
        </el-tabs>
      </template>
    </el-drawer>
  </el-drawer>
</template>

<style scoped>
.history-toolbar {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 12px;
}

.status {
  width: 150px;
}

.muted {
  color: var(--el-text-color-secondary);
  font-size: 12px;
}

.pagination {
  justify-content: flex-end;
  margin-top: 14px;
}

.error {
  margin-top: 14px;
}

.detail-tabs {
  margin-top: 14px;
}
</style>
