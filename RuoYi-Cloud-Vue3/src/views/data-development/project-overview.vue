<script setup lang="ts">
import { getProjectOverview, type ProjectOverview } from '@/api/portal/scheduler-project'
import { BusinessError } from '@/utils/request'

const props = defineProps<{ projectCode: string; active: boolean }>()
const overview = ref<ProjectOverview>()
const dates = ref<string[] | null>(null)
const loading = ref(false)
const error = ref('')
const sections = [
  { key: 'workflows', title: '工作流实例统计', dimension: '状态' },
  { key: 'tasks', title: '任务实例统计', dimension: '状态' },
  { key: 'definitions', title: '工作流定义统计', dimension: '创建用户' }
] as const
const labels: Record<string, string> = {
  SUCCESS: '成功', FAILURE: '失败', RUNNING_EXECUTION: '运行中', PAUSE: '已暂停',
  STOP: '已停止', KILL: '已终止', SUBMITTED_SUCCESS: '已提交', FORCED_SUCCESS: '强制成功'
}

async function load() {
  if (loading.value) return
  loading.value = true
  error.value = ''
  try {
    overview.value = await getProjectOverview(props.projectCode, {
      startDate: dates.value?.[0], endDate: dates.value?.[1]
    })
  } catch (cause) {
    error.value = cause instanceof BusinessError ? cause.message : '无法读取项目概览'
  } finally {
    loading.value = false
  }
}
watch(() => props.active, active => { if (active) void load() }, { immediate: true })
</script>

<template>
  <div v-loading="loading">
    <el-descriptions v-if="overview" :column="2">
      <el-descriptions-item label="项目负责人">{{ overview.project.userName || '—' }}</el-descriptions-item>
      <el-descriptions-item label="创建时间">{{ overview.project.createTime || '—' }}</el-descriptions-item>
      <el-descriptions-item label="项目描述" :span="2">{{ overview.project.description || '—' }}</el-descriptions-item>
    </el-descriptions>
    <div class="overview-toolbar">
      <el-date-picker v-model="dates" type="datetimerange" value-format="YYYY-MM-DD HH:mm:ss"
        start-placeholder="统计开始时间" end-placeholder="统计结束时间" :disabled="loading" />
      <el-button :loading="loading" @click="load">查询统计</el-button>
    </div>
    <el-alert v-if="error" type="error" :title="error" :closable="false" />
    <div v-if="overview && !error" class="overview-grid">
      <el-card v-for="section in sections" :key="section.key" shadow="never">
        <template #header>{{ section.title }}</template>
        <el-table :data="overview[section.key]" empty-text="暂无统计">
          <el-table-column :label="section.dimension" min-width="120">
            <template #default="{ row }">{{ row.userName || labels[row.state] || row.state || '—' }}</template>
          </el-table-column>
          <el-table-column prop="count" label="数量" width="90" align="right" />
        </el-table>
      </el-card>
    </div>
  </div>
</template>

<style scoped>
.overview-toolbar { display: flex; flex-wrap: wrap; gap: 8px; margin: 12px 0; }
.overview-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 250px), 1fr)); gap: 12px; }
</style>
