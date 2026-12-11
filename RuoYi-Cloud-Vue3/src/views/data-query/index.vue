<template>
  <div class="doris-workbench app-container">
    <header class="workbench-header">
      <h1>SQL 工作台</h1>
      <el-button v-hasPermi="['portal:entry:doris-console']" :loading="openingNative" @click="openNativeConsole">
        原生控制台
      </el-button>
    </header>

    <div class="workspace">
      <aside class="directory" aria-label="库表目录">
        <div class="directory-header">
          <h2>库表目录</h2>
          <el-button text type="primary" :disabled="loading" @click="reloadDirectory">刷新</el-button>
        </div>
        <div class="selectors" v-loading="loading">
          <el-select v-model="catalog" placeholder="选择 Catalog" aria-label="Catalog" @change="selectCatalog">
            <el-option v-for="name in catalogs" :key="name" :label="name" :value="name" />
          </el-select>
          <el-select v-model="database" placeholder="选择数据库" aria-label="数据库" filterable @change="selectDatabase">
            <el-option v-for="name in databases" :key="name" :label="name" :value="name" />
          </el-select>
        </div>
        <el-alert v-if="directoryError" :title="directoryError" type="error" :closable="false" show-icon />
        <el-input v-if="tables.length" v-model="filter" placeholder="搜索表或视图" clearable aria-label="搜索表或视图" />
        <ul v-if="visibleTables.length" class="table-list">
          <li v-for="name in visibleTables" :key="name">
            <button :class="{ active: table === name }" :aria-pressed="table === name" @click="selectTable(name)">
              {{ name }}
            </button>
          </li>
        </ul>
        <p v-else-if="!loading && !directoryError" class="muted">{{ database ? '暂无匹配的可见库表' : '选择数据库以浏览库表' }}</p>
      </aside>

      <main class="editor-pane">
        <div class="toolbar">
          <h2>SQL 编辑器</h2>
          <el-button v-if="table" size="small" @click="insertTable">插入表名</el-button>
          <span class="shortcut">Ctrl / ⌘ + Enter</span>
          <div class="spacer" />
          <el-button :disabled="!canRun || running" @click="execute('explain')">EXPLAIN</el-button>
          <el-button type="primary" :loading="running" :disabled="!canRun" @click="execute('query')">运行 SQL</el-button>
        </div>
        <DorisSqlEditor ref="editor" :suggestions="suggestions" @run="execute('query', $event)" @changed="sql = $event" />
        <el-tabs v-model="tab" class="results-tabs">
          <el-tab-pane label="查询结果" name="query">
            <el-alert v-if="queryError" :title="queryError" type="error" :closable="false" show-icon />
            <DorisResultTable v-else-if="queryResult" :result="queryResult" />
            <p v-else class="muted">{{ running ? '正在执行 SQL…' : '运行 SQL 或 EXPLAIN 后查看结果' }}</p>
          </el-tab-pane>
          <el-tab-pane label="字段结构" name="columns">
            <el-alert v-if="tableError" :title="tableError" type="error" :closable="false" show-icon />
            <el-table v-else-if="table" :data="fields" v-loading="loadingColumns" size="small" border empty-text="暂无字段">
              <el-table-column prop="name" label="字段" />
              <el-table-column prop="type" label="类型" />
              <el-table-column label="可为空">
                <template #default="{ row }">{{ row.nullable ? '是' : '否' }}</template>
              </el-table-column>
            </el-table>
            <p v-else class="muted">选择库表以查看字段</p>
          </el-tab-pane>
          <el-tab-pane label="数据预览" name="preview">
            <el-alert v-if="previewError" :title="previewError" type="error" :closable="false" show-icon />
            <DorisResultTable v-else-if="previewResult" :result="previewResult" />
            <p v-else class="muted">{{ loadingPreview ? '正在加载预览…' : '选择库表以预览数据' }}</p>
          </el-tab-pane>
        </el-tabs>
      </main>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { getComponentSessionTicket, getPortalEntry } from '@/api/portal'
import DorisSqlEditor from './DorisSqlEditor.vue'
import DorisResultTable from './DorisResultTable.vue'
import { BusinessError } from '@/utils/request'
import useUserStore from '@/store/modules/user'
import { quoteSqlIdentifier } from './sql'
import {
  dorisCatalogs, dorisColumns, dorisDatabases, dorisPreview, dorisQuery, dorisTables,
  type DorisField, type DorisResult
} from '@/api/portal/doris'

const editor = ref<InstanceType<typeof DorisSqlEditor>>()
const user = useUserStore()
const openingNative = ref(false)
const catalog = ref('')
const database = ref('')
const table = ref('')
const filter = ref('')
const catalogs = ref<string[]>([])
const databases = ref<string[]>([])
const tables = ref<string[]>([])
const fields = ref<DorisField[]>([])
const sql = ref('')
const tab = ref('query')
const loading = ref(false)
const loadingColumns = ref(false)
const loadingPreview = ref(false)
const running = ref(false)
const directoryError = ref('')
const tableError = ref('')
const previewError = ref('')
const queryError = ref('')
const previewResult = ref<DorisResult>()
const queryResult = ref<DorisResult>()
let directoryRequest = 0
let tableRequest = 0
let queryContext = 0
let previewRequest = 0

const visibleTables = computed(() => tables.value.filter(name => name.toLowerCase().includes(filter.value.trim().toLowerCase())))
const suggestions = computed(() => [catalog.value, database.value, ...tables.value, ...fields.value.map(field => field.name)].filter(Boolean))
const canRun = computed(() => user.permissions.some(value => value === '*:*:*' || value === 'doris:workbench:execute')
  && Boolean(catalog.value && database.value && sql.value.trim()))

function reason(error: unknown) {
  return error instanceof Error ? error.message : String(error)
}

async function openNativeConsole() {
  if (openingNative.value) return
  const consoleWindow = window.open('about:blank', '_blank')
  if (!consoleWindow) {
    ElMessage.warning('浏览器拦截了 Doris 控制台窗口')
    return
  }
  consoleWindow.opener = null
  openingNative.value = true
  try {
    const target = 'doris-console'
    const entry = await getPortalEntry(target)
    if (!entry.loginUrl || entry.ticketService !== 'doris') throw new Error('Doris 原生控制台尚未配置')
    const ticket = await getComponentSessionTicket('doris', target)
    if (consoleWindow.closed) return

    const popup = consoleWindow.document
    const form = popup.createElement('form')
    const value = popup.createElement('input')
    form.method = 'post'
    form.action = entry.loginUrl
    value.type = 'hidden'
    value.name = 'ticket'
    value.value = ticket
    form.append(value)
    popup.body.append(form)
    form.submit()
  } catch (error) {
    consoleWindow.close()
    ElMessage.error(reason(error))
  } finally {
    openingNative.value = false
  }
}

function clearTable() {
  tableRequest++
  previewRequest++
  table.value = ''
  fields.value = []
  previewResult.value = undefined
  tableError.value = ''
  previewError.value = ''
  loadingColumns.value = false
  loadingPreview.value = false
}

function clearDatabase() {
  queryContext++
  queryResult.value = undefined
  queryError.value = ''
  tables.value = []
  filter.value = ''
  clearTable()
}

function handleAccessError(error: unknown) {
  if (!(error instanceof BusinessError) || ![401, 403].includes(error.code ?? 0)) return
  catalogs.value = []
  databases.value = []
  catalog.value = ''
  database.value = ''
  directoryRequest++
  loading.value = false
  clearDatabase()
  directoryError.value = reason(error)
}

async function checkWorkbenchAccess(error: unknown, isCurrent: () => boolean) {
  if (!(error instanceof BusinessError) || error.code !== 403) {
    handleAccessError(error)
    return
  }
  try {
    await dorisCatalogs()
  } catch (accessError) {
    if (isCurrent()) handleAccessError(accessError)
  }
}

async function reloadDirectory() {
  const current = ++directoryRequest
  const previous = catalog.value
  clearDatabase()
  catalog.value = ''
  database.value = ''
  catalogs.value = []
  databases.value = []
  loading.value = true
  directoryError.value = ''
  try {
    const items = await dorisCatalogs()
    if (current !== directoryRequest) return
    catalogs.value = items
    const next = items.includes(previous) ? previous : items.find(name => name === 'internal') ?? items[0]
    if (next) {
      catalog.value = next
      await selectCatalog()
    }
  } catch (error) {
    if (current === directoryRequest) directoryError.value = reason(error)
  } finally {
    if (current === directoryRequest) loading.value = false
  }
}

async function selectCatalog() {
  const current = ++directoryRequest
  clearDatabase()
  database.value = ''
  databases.value = []
  directoryError.value = ''
  loading.value = true
  try {
    const items = await dorisDatabases(catalog.value)
    if (current === directoryRequest) databases.value = items
  } catch (error) {
    if (current === directoryRequest) {
      directoryError.value = reason(error)
      await checkWorkbenchAccess(error, () => current === directoryRequest)
    }
  } finally {
    if (current === directoryRequest) loading.value = false
  }
}

async function selectDatabase() {
  const current = ++directoryRequest
  clearDatabase()
  directoryError.value = ''
  loading.value = true
  try {
    const items = await dorisTables({ catalog: catalog.value, database: database.value })
    if (current === directoryRequest) tables.value = items
  } catch (error) {
    if (current === directoryRequest) {
      directoryError.value = reason(error)
      await checkWorkbenchAccess(error, () => current === directoryRequest)
    }
  } finally {
    if (current === directoryRequest) loading.value = false
  }
}

const tableContext = () => ({ catalog: catalog.value, database: database.value, table: table.value })

async function selectTable(name: string) {
  clearTable()
  const current = tableRequest
  table.value = name
  tab.value = 'columns'
  loadingColumns.value = true
  try {
    const items = await dorisColumns(tableContext())
    if (current === tableRequest) fields.value = items
  } catch (error) {
    if (current === tableRequest) {
      tableError.value = reason(error)
      await checkWorkbenchAccess(error, () => current === tableRequest)
    }
  } finally {
    if (current === tableRequest) loadingColumns.value = false
  }
}

watch(tab, async next => {
  if (next !== 'preview' || !table.value || previewResult.value || loadingPreview.value) return
  const current = ++previewRequest
  loadingPreview.value = true
  previewError.value = ''
  try {
    const data = await dorisPreview(tableContext())
    if (current === previewRequest) previewResult.value = data
  } catch (error) {
    if (current === previewRequest) {
      previewError.value = reason(error)
      await checkWorkbenchAccess(error, () => current === previewRequest)
    }
  } finally {
    if (current === previewRequest) loadingPreview.value = false
  }
})

function insertTable() {
  editor.value?.insert(quoteSqlIdentifier(table.value))
}

async function execute(mode: 'query' | 'explain', selected = editor.value?.getSql() ?? '') {
  if (running.value || !canRun.value || !selected.trim()) return
  const current = queryContext
  tab.value = 'query'
  queryResult.value = undefined
  queryError.value = ''
  running.value = true
  try {
    const data = await dorisQuery({ catalog: catalog.value, database: database.value, sql: selected, mode })
    if (current === queryContext) queryResult.value = data
  } catch (error) {
    if (current === queryContext) {
      queryError.value = reason(error)
      await checkWorkbenchAccess(error, () => current === queryContext)
    }
  } finally {
    running.value = false
  }
}

onMounted(reloadDirectory)
onBeforeUnmount(() => { directoryRequest++; queryContext++; clearTable() })
</script>

<style scoped>
.workbench-header, .directory-header, .toolbar { display: flex; align-items: center; gap: 10px; }
.workbench-header, .directory-header { justify-content: space-between; }
.workbench-header { margin-bottom: 14px; }
h1, h2 { margin: 0; color: var(--el-text-color-primary); }
h1 { font-size: 22px; font-weight: 650; }
h2 { font-size: 14px; font-weight: 650; }
.workspace { display: grid; grid-template-columns: minmax(200px, 245px) minmax(0, 1fr); gap: 14px; }
.directory, .editor-pane {
  min-width: 0; padding: 14px; background: var(--el-bg-color);
  border: 1px solid var(--el-border-color-light); border-radius: 8px;
}
.selectors { display: grid; gap: 8px; margin: 12px 0; }
.table-list { list-style: none; padding: 0; margin: 8px 0 0; max-height: 53vh; overflow: auto; }
.table-list button {
  background: transparent; border: 0; width: 100%; text-align: left; padding: 8px 10px; border-radius: 5px;
  color: var(--el-text-color-regular); cursor: pointer; overflow-wrap: anywhere;
}
.table-list button:hover, .table-list .active { background: var(--el-color-primary-light-9); color: var(--el-color-primary); }
.toolbar { flex-wrap: wrap; margin-bottom: 10px; }
.toolbar .spacer { flex: 1; }
.muted, .shortcut { color: var(--el-text-color-secondary); font-size: 13px; }
.results-tabs { margin-top: 10px; }
@media (max-width: 780px) {
  .workspace { grid-template-columns: minmax(0, 1fr); }
  .table-list { max-height: 24vh; }
}
</style>
