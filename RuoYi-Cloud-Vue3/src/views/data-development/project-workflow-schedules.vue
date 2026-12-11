<script setup lang="ts">
import BatchDelete from './batch-delete.vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { deleteSchedulerSchedule, getProjectSchedulerSchedules, releaseSchedulerSchedule,
  type SchedulerSchedule, type SchedulerWorkflow } from '@/api/portal/scheduler'
import { checkPermi } from '@/utils/permission'
import { BusinessError } from '@/utils/request'
import WorkflowScheduleDialog from './workflow-schedule-dialog.vue'

const props = defineProps<{ projectCode: string; active: boolean }>()
const rows = ref<SchedulerSchedule[]>([])
const selectedSchedules = shallowRef<SchedulerSchedule[]>([])
const selectedOnPage = computed(() => selectedSchedules.value.filter(row => rows.value.includes(row) && row.releaseState === 'OFFLINE'))
const total = ref(0)
const page = ref(1)
const pageSize = 20
const search = ref('')
const loading = ref(false)
const acting = ref(false)
const error = ref('')
const selected = ref<SchedulerWorkflow>()
const canManage = computed(() => checkPermi(['scheduler:workflow:schedule']))
let requestId = 0

async function load() {
  const id = ++requestId
  loading.value = true
  error.value = ''
  try {
    const result = await getProjectSchedulerSchedules(props.projectCode, {
      pageNo: page.value, pageSize, searchVal: search.value.trim() || undefined
    })
    if (id !== requestId) return
    rows.value = result.totalList
    total.value = result.total
  } catch (cause) {
    if (id !== requestId) return
    rows.value = []
    total.value = 0
    error.value = cause instanceof BusinessError ? cause.message : '无法读取工作流定时'
  } finally {
    if (id === requestId) loading.value = false
  }
}

function searchSchedules() {
  page.value = 1
  void load()
}

function changePage(value: number) {
  page.value = value
  void load()
}

function edit(row: SchedulerSchedule) {
  if (row.workflowDefinitionCode) {
    selected.value = { code: row.workflowDefinitionCode, name: row.workflowDefinitionName || row.workflowDefinitionCode }
  }
}

async function change(row: SchedulerSchedule, action: 'ONLINE' | 'OFFLINE' | 'DELETE') {
  if (!row.workflowDefinitionCode || acting.value) return
  const label = action === 'ONLINE' ? '定时上线' : action === 'OFFLINE' ? '定时下线' : '删除定时'
  const confirmed = await ElMessageBox.confirm(`确认对「${row.workflowDefinitionName}」执行${label}？`,
    label, { type: 'warning', confirmButtonText: `确认${label}`, cancelButtonText: '取消' }).then(() => true, () => false)
  if (!confirmed || acting.value) return
  acting.value = true
  try {
    if (action === 'DELETE') {
      await deleteSchedulerSchedule(props.projectCode, row.workflowDefinitionCode, row.id)
      if (rows.value.length === 1 && page.value > 1) page.value--
      ElMessage.success('定时已删除')
    } else {
      await releaseSchedulerSchedule(props.projectCode, row.workflowDefinitionCode, row.id, action)
      ElMessage.success(action === 'ONLINE' ? '定时已上线' : '定时已下线')
    }
  } catch (cause) {
    if (cause instanceof BusinessError) ElMessage.error(cause.message)
  } finally {
    await load()
    acting.value = false
  }
}

watch(() => props.active, active => {
  if (active) void load()
}, { immediate: true })
</script>

<template>
  <div class="schedule-toolbar">
    <el-input v-model="search" aria-label="定时工作流名称筛选" placeholder="搜索定时的工作流名称" clearable
      @keyup.enter="searchSchedules" @clear="searchSchedules" />
    <el-button @click="searchSchedules">查询定时</el-button>
    <el-button @click="load">刷新定时</el-button>
    <BatchDelete v-if="canManage" label="工作流定时" impact="所选定时配置将被永久删除。"
      :rows="selectedOnPage" :row-name="row => `${row.workflowDefinitionName}（#${row.id}）`" :remove="row => deleteSchedulerSchedule(props.projectCode, row.workflowDefinitionCode, row.id)"
      :disabled="loading || acting" @finished="load" />
  </div>
  <el-table v-loading="loading" :data="rows" row-key="id" @selection-change="selectedSchedules = $event">
    <el-table-column v-if="canManage" type="selection" width="48" :selectable="row => row.releaseState === 'OFFLINE'" />
    <el-table-column prop="id" label="#" width="76" />
    <el-table-column prop="workflowDefinitionName" label="工作流名称" min-width="206" show-overflow-tooltip />
    <el-table-column prop="startTime" label="开始时间" width="168" />
    <el-table-column prop="endTime" label="结束时间" width="168" />
    <el-table-column prop="crontab" label="Crontab" min-width="150" show-overflow-tooltip />
    <el-table-column label="失败策略" width="110">
      <template #default="{ row }">
        {{ row.failureStrategy === 'END' ? '结束' : row.failureStrategy === 'CONTINUE' ? '继续' : row.failureStrategy || '—' }}
      </template>
    </el-table-column>
    <el-table-column label="状态" width="92">
      <template #default="{ row }">
        <el-tag :type="row.releaseState === 'ONLINE' ? 'success' : 'info'">
          {{ row.releaseState === 'ONLINE' ? '上线' : row.releaseState === 'OFFLINE' ? '下线' : row.releaseState || '—' }}
        </el-tag>
      </template>
    </el-table-column>
    <el-table-column prop="workerGroup" label="Worker 分组" width="127" />
    <el-table-column prop="tenantCode" label="租户" width="110" />
    <el-table-column label="环境名称" width="120">
      <template #default="{ row }">{{ row.environmentName || '—' }}</template>
    </el-table-column>
    <el-table-column prop="createTime" label="创建时间" width="168" />
    <el-table-column prop="updateTime" label="更新时间" width="168" />
    <el-table-column v-if="canManage" label="操作" width="230" fixed="right">
      <template #default="{ row }">
        <el-button link type="primary" :disabled="acting" @click="edit(row)">编辑定时</el-button>
        <el-button link type="primary" :disabled="acting" @click="change(row, row.releaseState === 'ONLINE' ? 'OFFLINE' : 'ONLINE')">
          {{ row.releaseState === 'ONLINE' ? '定时下线' : '定时上线' }}
        </el-button>
        <el-button link type="danger" :disabled="acting || row.releaseState !== 'OFFLINE'"
          @click="change(row, 'DELETE')">删除定时</el-button>
      </template>
    </el-table-column>
    <template #empty><el-empty :description="error || '暂无工作流定时'" :image-size="72" /></template>
  </el-table>
  <el-pagination v-if="total > pageSize" :total="total" :page-size="pageSize" :current-page="page"
    layout="prev, pager, next" class="schedule-pagination" @current-change="changePage" />
  <WorkflowScheduleDialog v-if="selected" :key="selected.code" :project-code="projectCode" :workflow="selected"
    @changed="load" @close="selected = undefined" />
</template>

<style scoped>
.schedule-toolbar { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 12px; }
.schedule-toolbar .el-input { max-width: 250px; }
.schedule-pagination { justify-content: flex-end; margin-top: 12px; }
</style>
