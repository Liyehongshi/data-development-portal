<script setup lang="ts">
import { useRouter } from 'vue-router'
import { Connection, DataAnalysis, Refresh, Timer } from '@element-plus/icons-vue'
import useUserStore from '@/store/modules/user'
import { getRecentRuns, type RecentRuns } from '@/api/portal'

defineOptions({ name: 'Index' })

const router = useRouter()
const user = useUserStore()
const result = ref<RecentRuns>()
const loading = ref(false)
const labels: Record<string, string> = {
  SUCCESS: '成功', FAILURE: '失败', RUNNING_EXECUTION: '运行中', STOP: '已停止', PAUSE: '已暂停',
  SUBMITTED_SUCCESS: '已提交', SERIAL_WAIT: '等待运行'
}
const workspaceLinks = [
  { label: '项目管理', path: '/workflow/projects', target: 'scheduler-projects', icon: Connection },
  { label: '资产搜索', path: '/assets/search', target: 'metadata-search', icon: DataAnalysis },
  { label: 'Superset 工作台', path: '/reports/workspace', target: 'report-workspace', icon: DataAnalysis }
]
const links = computed(() => workspaceLinks.filter(item =>
  user.permissions.includes('*:*:*') || user.permissions.includes('portal:entry:' + item.target)
).filter(item => router.resolve(item.path).matched.some(record => record.path === item.path)))
const statusMessage = computed(() => {
  switch (result.value?.status) {
    case 'forbidden': return '当前角色没有工作流运行记录的查看权限'
    case 'unconfigured': return '工作流服务尚未配置'
    case 'unavailable': return '工作流服务暂时不可用'
    case 'ready': return '当前项目还没有运行记录'
    default: return ''
  }
})
const completed = computed(() => result.value?.runs.filter(run => run.state === 'SUCCESS').length ?? 0)
const failed = computed(() => result.value?.runs.filter(run => run.state === 'FAILURE').length ?? 0)

async function load() {
  loading.value = true
  try {
    result.value = await getRecentRuns()
  } catch {
    result.value = { status: 'unavailable', runs: [] }
  } finally {
    loading.value = false
  }
}

function openRun(id: number) {
  router.push({ path: '/workflow/runs', query: { target: 'scheduler-runs', instance: id } })
}

onMounted(load)
</script>

<template>
  <main class="app-container portal-home">
    <section class="overview">
      <h1>数据开发工作台</h1>
      <div class="workspace-links" v-if="links.length">
        <router-link v-for="item in links" :key="item.target" :to="{ path: item.path, query: { target: item.target } }">
          <el-icon><component :is="item.icon" /></el-icon>{{ item.label }}
        </router-link>
      </div>
    </section>

    <section class="runs" aria-labelledby="recent-runs">
      <header class="runs-header">
        <div class="runs-title"><el-icon><Timer /></el-icon><h2 id="recent-runs">近期工作流</h2></div>
        <el-button :icon="Refresh" :loading="loading" @click="load">刷新</el-button>
      </header>
      <div v-if="result?.runs.length" class="run-stats">
        <div><span>本页实例</span><strong>{{ result.runs.length }}</strong></div>
        <div><span>成功</span><strong class="success">{{ completed }}</strong></div>
        <div><span>失败</span><strong class="danger">{{ failed }}</strong></div>
      </div>
      <div v-loading="loading" class="runs-content">
        <el-table v-if="result?.runs.length" :data="result.runs" row-key="id">
          <el-table-column prop="name" label="运行实例" min-width="220" show-overflow-tooltip />
          <el-table-column label="状态" width="120">
            <template #default="{ row }">
              <el-tag :type="row.state === 'SUCCESS' ? 'success' : row.state === 'FAILURE' ? 'danger' : 'info'">
                {{ labels[row.state] || row.state || '未知' }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column prop="startTime" label="开始时间" min-width="175" />
          <el-table-column prop="endTime" label="结束时间" min-width="175" />
          <el-table-column prop="duration" label="耗时" min-width="120" />
          <el-table-column label="详情" width="95">
            <template #default="{ row }">
              <el-button type="primary" link @click="openRun(row.id)">查看</el-button>
            </template>
          </el-table-column>
        </el-table>
        <el-empty v-else-if="!loading" :description="statusMessage" :image-size="76" />
      </div>
    </section>
  </main>
</template>

<style scoped>
.portal-home { display: grid; gap: 24px; }
.overview { padding: clamp(18px, 3vw, 36px); border-radius: 8px; background: var(--el-color-primary-light-9); border: 1px solid var(--el-color-primary-light-7); }
.overview h1 { margin: 0; font-size: clamp(22px, 3vw, 31px); line-height: 1.35; }
.workspace-links { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 22px; }
.workspace-links a { display: inline-flex; align-items: center; gap: 8px; padding: 9px 13px; border-radius: 6px; border: 1px solid var(--el-color-primary-light-7); background: var(--el-bg-color); color: var(--el-color-primary); font-size: 14px; }
.workspace-links a:hover { border-color: var(--el-color-primary); }
.runs { border: 1px solid var(--el-border-color-light); border-radius: 8px; overflow: hidden; }
.runs-header { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 16px 18px; }
.runs-title { display: flex; align-items: center; gap: 8px; }
.runs-title h2 { font-size: 17px; margin: 0; }
.run-stats { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); margin: 2px 18px 18px; gap: 12px; }
.run-stats div { display: flex; flex-direction: column; gap: 8px; padding: 12px 14px; border-radius: 6px; background: var(--el-fill-color-light); }
.run-stats span { color: var(--el-text-color-secondary); font-size: 13px; }
.run-stats strong { font-size: 23px; }
.success { color: var(--el-color-success); }
.danger { color: var(--el-color-danger); }
.runs-content { min-height: 190px; }
</style>
