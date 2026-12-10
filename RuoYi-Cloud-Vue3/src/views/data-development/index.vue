<script setup lang="ts">
import { ElMessage } from 'element-plus'
import { Refresh, Search } from '@element-plus/icons-vue'
import {
  getSchedulerProjects,
  getSchedulerWorkflowInstances,
  type SchedulerProject,
  type SchedulerWorkflowInstance
} from '@/api/portal/scheduler'

defineOptions({ name: 'DataDevelopment' })

const projects = ref<SchedulerProject[]>([])
const projectTotal = ref(0)
const projectPage = ref(1)
const projectPageSize = ref(20)
const projectSearch = ref('')
const loadingProjects = ref(false)

const selectedProject = ref<SchedulerProject>()
const instances = ref<SchedulerWorkflowInstance[]>([])
const instanceTotal = ref(0)
const instancePage = ref(1)
const instancePageSize = ref(20)
const loadingInstances = ref(false)

const stateLabels: Record<string, string> = {
  SUCCESS: '成功',
  FAILURE: '失败',
  RUNNING_EXECUTION: '运行中',
  STOP: '已停止',
  PAUSE: '已暂停',
  SUBMITTED_SUCCESS: '已提交',
  SERIAL_WAIT: '等待运行',
  READY_PAUSE: '准备暂停',
  READY_STOP: '准备停止',
  NEED_FAULT_TOLERANCE: '待容错'
}

function stateType(state: string): 'success' | 'danger' | 'primary' | 'info' {
  if (state === 'SUCCESS') return 'success'
  if (state === 'FAILURE' || state === 'NEED_FAULT_TOLERANCE') return 'danger'
  if (state === 'RUNNING_EXECUTION') return 'primary'
  return 'info'
}

function searchProjects() {
  projectPage.value = 1
  void loadProjects()
}

async function loadProjects() {
  loadingProjects.value = true
  try {
    const page = await getSchedulerProjects({
      pageNo: projectPage.value,
      pageSize: projectPageSize.value,
      searchVal: projectSearch.value.trim() || undefined
    })
    projects.value = page.totalList || []
    projectTotal.value = page.total || 0
  } catch {
    ElMessage.error('DolphinScheduler 项目列表加载失败')
  } finally {
    loadingProjects.value = false
  }
}

async function loadInstances() {
  if (!selectedProject.value?.code) return
  loadingInstances.value = true
  try {
    const page = await getSchedulerWorkflowInstances(selectedProject.value.code, {
      pageNo: instancePage.value,
      pageSize: instancePageSize.value
    })
    instances.value = page.totalList || []
    instanceTotal.value = page.total || 0
  } catch {
    ElMessage.error('工作流实例加载失败')
  } finally {
    loadingInstances.value = false
  }
}

function chooseProject(project: SchedulerProject) {
  selectedProject.value = project
  instancePage.value = 1
  void loadInstances()
}

function changeProjectPage(page: number) {
  projectPage.value = page
  void loadProjects()
}

function changeInstancePage(page: number) {
  instancePage.value = page
  void loadInstances()
}

function openNativeWorkbench() {
  window.open('http://127.0.0.1:11246/dolphinscheduler/ui/projects/list', '_blank', 'noopener,noreferrer')
}

onMounted(loadProjects)
</script>

<template>
  <main class="app-container data-development">
    <header class="page-header">
      <div>
        <h1>工作流开发</h1>
        <p>项目、工作流与运行实例</p>
      </div>
      <div class="header-actions">
        <el-button :icon="Refresh" @click="loadProjects">刷新</el-button>
        <el-button type="primary" plain @click="openNativeWorkbench">原生工作台</el-button>
      </div>
    </header>

    <section class="toolbar" aria-label="项目筛选">
      <el-input
        v-model="projectSearch"
        clearable
        placeholder="搜索项目名称"
        :prefix-icon="Search"
        class="search"
        @keyup.enter="searchProjects"
        @clear="searchProjects"
      />
      <el-button type="primary" @click="searchProjects">查询</el-button>
    </section>

    <section class="panel" aria-labelledby="projects-title">
      <div class="panel-title">
        <h2 id="projects-title">项目</h2>
        <span>{{ projectTotal }} 个</span>
      </div>
      <el-table
        v-loading="loadingProjects"
        :data="projects"
        row-key="id"
        highlight-current-row
        @row-click="chooseProject"
      >
        <el-table-column prop="name" label="项目名称" min-width="180" show-overflow-tooltip />
        <el-table-column prop="userName" label="负责人" width="140" show-overflow-tooltip />
        <el-table-column prop="description" label="描述" min-width="220" show-overflow-tooltip />
        <el-table-column prop="defCount" label="工作流" width="90" />
        <el-table-column prop="instRunningCount" label="运行中" width="90" />
        <el-table-column prop="updateTime" label="更新时间" width="180" show-overflow-tooltip />
        <el-table-column label="操作" width="90" fixed="right">
          <template #default="{ row }">
            <el-button link type="primary" @click.stop="chooseProject(row)">进入</el-button>
          </template>
        </el-table-column>
        <template #empty>
          <el-empty description="暂无项目" :image-size="72" />
        </template>
      </el-table>
      <el-pagination
        v-if="projectTotal > projectPageSize"
        v-model:current-page="projectPage"
        :page-size="projectPageSize"
        :total="projectTotal"
        layout="prev, pager, next"
        class="pagination"
        @current-change="changeProjectPage"
      />
    </section>

    <section v-if="selectedProject" class="panel" aria-labelledby="instances-title">
      <div class="panel-title">
        <h2 id="instances-title">{{ selectedProject.name }} · 运行实例</h2>
        <span>{{ instanceTotal }} 条</span>
      </div>
      <el-table v-loading="loadingInstances" :data="instances" row-key="id">
        <el-table-column prop="name" label="实例名称" min-width="220" show-overflow-tooltip />
        <el-table-column label="状态" width="110">
          <template #default="{ row }">
            <el-tag :type="stateType(row.state)" effect="plain">
              {{ stateLabels[row.state] || row.state || '未知' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="startTime" label="开始时间" width="180" show-overflow-tooltip />
        <el-table-column prop="endTime" label="结束时间" width="180" show-overflow-tooltip />
        <el-table-column prop="duration" label="耗时" width="120" />
        <el-table-column prop="executorName" label="执行人" width="140" show-overflow-tooltip />
        <template #empty>
          <el-empty description="暂无运行实例" :image-size="72" />
        </template>
      </el-table>
      <el-pagination
        v-if="instanceTotal > instancePageSize"
        v-model:current-page="instancePage"
        :page-size="instancePageSize"
        :total="instanceTotal"
        layout="prev, pager, next"
        class="pagination"
        @current-change="changeInstancePage"
      />
    </section>
  </main>
</template>

<style scoped>
.data-development {
  display: flex;
  flex-direction: column;
  gap: 18px;
  min-height: 100%;
  padding: 22px;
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

.header-actions,
.toolbar {
  display: flex;
  align-items: center;
  gap: 10px;
}

.toolbar {
  padding: 12px 14px;
  background: var(--el-fill-color-lighter);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
}

.search {
  max-width: 320px;
}

.panel {
  min-width: 0;
}

.panel-title {
  display: flex;
  align-items: baseline;
  gap: 10px;
  margin-bottom: 10px;
}

.panel-title h2 {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
}

.panel-title span {
  color: var(--el-text-color-secondary);
  font-size: 13px;
}

.pagination {
  justify-content: flex-end;
  margin-top: 12px;
}

:deep(.el-table__row) {
  cursor: pointer;
}
</style>
