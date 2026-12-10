<script setup lang="ts">
import { ElMessage, ElMessageBox } from 'element-plus'
import { Edit, Plus, Refresh, Search, View } from '@element-plus/icons-vue'
import {
  seatunnelApi,
  unwrapSeaTunnel,
  unwrapSeaTunnelPage,
  type SeaTunnelCapabilities,
  type SeaTunnelDataSource,
  type SeaTunnelFormField,
  type SeaTunnelPluginConfig
} from '@/api/portal/seatunnel'
import {
  connectorIdForDbType,
  connectorMeta,
  dbTypeOptions,
  errorMessage,
  formatStatus,
  parseJson,
  statusType
} from '../utils'
import CatalogDrawer from './CatalogDrawer.vue'
import KafkaReaderDialog from './KafkaReaderDialog.vue'

const props = defineProps<{
  capabilities: SeaTunnelCapabilities
}>()

const formRef = ref()
const loading = ref(false)
const saving = ref(false)
const testing = ref(false)
const pluginLoading = ref(false)
const pluginInstalling = ref(false)
const dialogVisible = ref(false)
const editingId = ref<string>()
const pluginConfig = ref<SeaTunnelPluginConfig>()
const pluginError = ref('')
const catalogVisible = ref(false)
const kafkaVisible = ref(false)
const currentSource = ref<SeaTunnelDataSource>()

const list = ref<SeaTunnelDataSource[]>([])
const total = ref(0)
const currentPage = ref(1)
const pageSize = ref(20)
const selectedRows = ref<SeaTunnelDataSource[]>([])

const query = reactive({
  dbName: '',
  dbType: '',
  environment: ''
})

const editor = reactive({
  dbName: '',
  dbType: 'MYSQL',
  environment: 'DEVELOP',
  remark: '',
  config: {} as Record<string, any>
})

const environments = [
  { label: '开发', value: 'DEVELOP' },
  { label: '测试', value: 'TEST' },
  { label: '生产', value: 'PROD' }
]
const activeMeta = computed(() => connectorMeta(editor.dbType))
const isRedisCluster = computed(
  () => editor.dbType === 'REDIS' && String(editor.config.mode || '').toUpperCase() === 'CLUSTER'
)

async function load() {
  loading.value = true
  try {
    const page = unwrapSeaTunnelPage(
      await seatunnelApi.dataSourcePage({
        pageNo: currentPage.value,
        pageSize: pageSize.value,
        dbName: query.dbName.trim() || undefined,
        dbType: query.dbType || undefined,
        environment: query.environment || undefined
      })
    )
    list.value = page.bizData || []
    total.value = page.pagination?.total || 0
  } catch (error) {
    ElMessage.error(errorMessage(error, '数据源列表加载失败'))
  } finally {
    loading.value = false
  }
}

function search() {
  currentPage.value = 1
  void load()
}

function resetEditor() {
  editingId.value = undefined
  editor.dbName = ''
  editor.dbType = 'MYSQL'
  editor.environment = 'DEVELOP'
  editor.remark = ''
  editor.config = {}
  pluginConfig.value = undefined
  pluginError.value = ''
  formRef.value?.clearValidate()
}

async function loadPluginConfig() {
  pluginLoading.value = true
  pluginError.value = ''
  try {
    await ensureConnectorAvailable()
    const config = unwrapSeaTunnel(await seatunnelApi.pluginConfig(editor.dbType))
    pluginConfig.value = config
    const allowed = new Set((config.formFields || []).map(field => field.key))
    for (const key of Object.keys(editor.config)) {
      if (!allowed.has(key) && key !== 'type') delete editor.config[key]
    }
    for (const field of config.formFields || []) {
      if (editor.config[field.key] === undefined && field.defaultValue !== undefined) {
        editor.config[field.key] = field.defaultValue
      }
    }
  } catch (error) {
    pluginConfig.value = undefined
    pluginError.value = errorMessage(error, '插件配置加载失败')
  } finally {
    pluginLoading.value = false
  }
}

function onDbTypeChange() {
  editor.config = {}
  pluginConfig.value = undefined
  void loadPluginConfig()
}

async function ensureConnectorAvailable() {
  if (!props.capabilities.connectorInstall) return
  const connectorId = connectorIdForDbType(editor.dbType)
  const action = unwrapSeaTunnel(await seatunnelApi.connectorEnsure(connectorId))
  if (!action.taskId || action.status === 'INSTALLED') return
  ElMessage.info(`正在同步 ${action.connector.name} Connector`)
  for (;;) {
    const task = unwrapSeaTunnel(await seatunnelApi.connectorTask(action.taskId))
    if (task.status === 'INSTALLED') {
      ElMessage.success(`${action.connector.name} Connector 已就绪`)
      return
    }
    if (task.status === 'FAILED') {
      throw new Error(task.error || task.message || 'Connector 同步失败')
    }
    await new Promise(resolve => window.setTimeout(resolve, 1200))
  }
}

async function openCreate() {
  resetEditor()
  dialogVisible.value = true
  await loadPluginConfig()
}

async function openEdit(row: SeaTunnelDataSource) {
  resetEditor()
  dialogVisible.value = true
  editingId.value = row.id
  try {
    const detail = unwrapSeaTunnel(await seatunnelApi.dataSourceDetail(row.id))
    editor.dbName = detail.dbName
    editor.dbType = detail.dbType
    editor.environment = detail.environment || 'DEVELOP'
    editor.remark = detail.remark || ''
    editor.config = parseJson<Record<string, any>>(
      detail.originalJson || detail.connectionParams,
      {}
    ) || {}
    await loadPluginConfig()
  } catch (error) {
    ElMessage.error(errorMessage(error, '数据源详情加载失败'))
  }
}

function formRules(field: SeaTunnelFormField) {
  const rules: Record<string, unknown>[] = (field.rules || []).map(rule => {
    const item: Record<string, unknown> = { message: rule.message || `${field.label}格式不正确` }
    if (rule.required) item.required = true
    if (rule.pattern) {
      try {
        item.pattern = new RegExp(rule.pattern)
      } catch {
        item.pattern = rule.pattern
      }
    }
    if (rule.min !== undefined && rule.min !== null) item.min = rule.min
    if (rule.max !== undefined && rule.max !== null) item.max = rule.max
    return item
  })
  if (editor.dbType === 'REDIS') {
    if (field.key === 'host' && !isRedisCluster.value && !rules.some(rule => rule.required)) {
      rules.push({ required: true, message: 'SINGLE 模式请输入 Redis 主机地址' })
    }
    if (field.key === 'nodes' && isRedisCluster.value && !rules.some(rule => rule.required)) {
      rules.push({ required: true, message: 'CLUSTER 模式请输入至少一个 host:port 节点' })
    }
  }
  return rules
}

function fieldVisible(field: SeaTunnelFormField) {
  if (editor.dbType !== 'REDIS') return true
  if (field.key === 'nodes') return isRedisCluster.value
  if (['host', 'port', 'dbNum'].includes(field.key)) return !isRedisCluster.value
  return true
}

function fieldDisabled(field: SeaTunnelFormField) {
  if (editor.dbType !== 'REDIS') return false
  return field.key === 'user' || field.key === 'auth'
    ? false
    : isRedisCluster.value && ['host', 'port', 'dbNum'].includes(field.key)
}

function fieldPlaceholder(field: SeaTunnelFormField) {
  if (field.placeholder) return field.placeholder
  const placeholders: Record<string, string> = {
    host: 'localhost 或数据库域名',
    port: editor.dbType === 'MYSQL'
      ? '3306'
      : editor.dbType === 'PGSQL'
        ? '5432'
        : editor.dbType === 'ORACLE'
          ? '1521'
          : ['DORIS', 'STARROCKS'].includes(editor.dbType)
            ? '9030'
            : editor.dbType === 'CLICKHOUSE'
              ? '8123'
              : editor.dbType === 'SQLSERVER'
                ? '1433'
                : '',
    database: '数据库名称',
    user: '数据库用户名',
    password: '数据库密码',
    driverLocation: 'jdbc-drivers 目录下的驱动文件名',
    other: 'useSSL=false\nallowPublicKeyRetrieval=true'
  }
  return placeholders[field.key] || ''
}

function fieldHint(field: SeaTunnelFormField) {
  if (editor.dbType === 'KAFKA') {
    if (field.key === 'bootstrapServers') return '多个 Broker 使用英文逗号分隔，例如 kafka:9092,broker2:9092。'
    if (field.key === 'securityProtocol') return '当前版本只开放 PLAINTEXT 和 SSL；SSL 使用 Web 与 Engine 的 JVM TrustStore。'
    if (field.key === 'topic') return '这里保存默认 Topic，生成任务时会带入，任务中选择其他 Topic 仍可覆盖。'
    if (field.key === 'consumerGroup') return '消费组用于区分不同同步任务；建议每个任务使用独立的消费组。'
    if (field.key === 'startMode') return 'group_offsets 从消费组已提交位点继续，earliest/latest 从最早或最新位点开始。'
    if (field.key === 'format') return 'JSON 适合结构化消息，Text 适合纯文本或由上游负责编码的消息。'
    if (field.key === 'commitOnCheckpoint') return '开启后只在 SeaTunnel Checkpoint 成功后提交消费位点。'
  }
  if (editor.dbType === 'MONGO' && field.key === 'uri') {
    return '认证参数可写入 URI，例如 authSource=admin；副本集可加 replicaSet=rs0。'
  }
  if (editor.dbType === 'REDIS' && field.key === 'mode') {
    return 'SINGLE 连接单节点；CLUSTER 使用下方节点列表，连接测试不会读写业务 key。'
  }
  if (editor.dbType === 'MYSQL' && field.key === 'other') {
    return '每行填写 key=value；Doris 通过 MySQL 协议接入时端口填写 FE 的 9030。'
  }
  return ''
}

function customFieldText(key: string) {
  const value = editor.config[key]
  if (Array.isArray(value)) {
    return value
      .filter((item: any) => item && item.key !== undefined)
      .map((item: any) => `${item.key}=${item.value ?? ''}`)
      .join('\n')
  }
  if (value && typeof value === 'object') return JSON.stringify(value, null, 2)
  return value === undefined || value === null ? '' : String(value)
}

function updateCustomField(key: string, value: string) {
  editor.config[key] = value
    .split(/\r?\n/)
    .map(line => line.trim())
    .filter(Boolean)
    .map(line => {
      const separator = line.indexOf('=')
      return separator > 0
        ? { key: line.slice(0, separator).trim(), value: line.slice(separator + 1).trim() }
        : { key: line, value: '' }
    })
}

function connectionParams() {
  return JSON.stringify({ ...editor.config, type: editor.dbType })
}

async function save() {
  const valid = await formRef.value?.validate().catch(() => false)
  if (!valid) return
  saving.value = true
  try {
    const payload = {
      dbName: editor.dbName.trim(),
      dbType: editor.dbType,
      environment: editor.environment,
      connectionParams: connectionParams(),
      remark: editor.remark
    }
    if (editingId.value) {
      unwrapSeaTunnel(await seatunnelApi.dataSourceUpdate(editingId.value, payload))
      ElMessage.success('数据源已更新')
    } else {
      unwrapSeaTunnel(await seatunnelApi.dataSourceCreate(payload))
      ElMessage.success('数据源已创建')
    }
    dialogVisible.value = false
    await load()
  } catch (error) {
    ElMessage.error(errorMessage(error, '数据源保存失败'))
  } finally {
    saving.value = false
  }
}

async function testCurrent() {
  const valid = await formRef.value?.validate().catch(() => false)
  if (!valid) return
  testing.value = true
  try {
    const connected = unwrapSeaTunnel(
      await seatunnelApi.dataSourceTestParams({ connJson: connectionParams() })
    )
    if (connected) ElMessage.success('连接测试通过')
    else ElMessage.error('连接测试未通过')
  } catch (error) {
    ElMessage.error(errorMessage(error, '连接测试失败'))
  } finally {
    testing.value = false
  }
}

async function testRow(row: SeaTunnelDataSource) {
  try {
    const connected = unwrapSeaTunnel(await seatunnelApi.dataSourceTest(row.id))
    if (connected) ElMessage.success('连接测试通过')
    else ElMessage.error('连接测试未通过')
    await load()
  } catch (error) {
    ElMessage.error(errorMessage(error, '连接测试失败'))
  }
}

async function removeRow(row: SeaTunnelDataSource) {
  try {
    await ElMessageBox.confirm(
      `确认删除数据源“${row.dbName}”？删除后无法恢复。`,
      '删除数据源',
      { type: 'warning' }
    )
    unwrapSeaTunnel(await seatunnelApi.dataSourceDelete(row.id))
    ElMessage.success('数据源已删除')
    await load()
  } catch (error) {
    if (error === 'cancel' || error === 'close') return
    ElMessage.error(errorMessage(error, '数据源删除失败'))
  }
}

async function batchTest() {
  if (!selectedRows.value.length) return
  try {
    unwrapSeaTunnel(
      await seatunnelApi.dataSourceBatchTest(
        selectedRows.value.map((row: SeaTunnelDataSource) => row.id)
      )
    )
    ElMessage.success('批量连接测试完成')
    await load()
  } catch (error) {
    ElMessage.error(errorMessage(error, '批量连接测试失败'))
  }
}

async function batchDelete() {
  if (!selectedRows.value.length) return
  try {
    await ElMessageBox.confirm(
      `确认删除选中的 ${selectedRows.value.length} 个数据源？`,
      '批量删除',
      { type: 'warning' }
    )
    unwrapSeaTunnel(
      await seatunnelApi.dataSourceBatchDelete(
        selectedRows.value.map((row: SeaTunnelDataSource) => row.id)
      )
    )
    selectedRows.value = []
    ElMessage.success('数据源已删除')
    await load()
  } catch (error) {
    if (error === 'cancel' || error === 'close') return
    ElMessage.error(errorMessage(error, '批量删除失败'))
  }
}

async function installPlugin() {
  pluginInstalling.value = true
  try {
    unwrapSeaTunnel(await seatunnelApi.installPlugin(editor.dbType))
    ElMessage.success('数据源插件表单配置已初始化')
    await loadPluginConfig()
  } catch (error) {
    ElMessage.error(errorMessage(error, '插件安装失败'))
  } finally {
    pluginInstalling.value = false
  }
}

function openCatalog(row: SeaTunnelDataSource) {
  currentSource.value = row
  catalogVisible.value = true
}

function openKafka(row?: SeaTunnelDataSource) {
  currentSource.value = row
  kafkaVisible.value = true
}

function onSelectionChange(rows: SeaTunnelDataSource[]) {
  selectedRows.value = rows
}

onMounted(load)
</script>

<template>
  <section class="manager">
    <header class="toolbar">
      <el-input
        v-model="query.dbName"
        clearable
        placeholder="数据源名称"
        :prefix-icon="Search"
        class="search"
        @keyup.enter="search"
        @clear="search"
      />
      <el-select v-model="query.dbType" clearable placeholder="数据源类型" class="select" @change="search">
        <el-option v-for="item in dbTypeOptions" :key="item.value" :label="item.label" :value="item.value" />
      </el-select>
      <el-select v-model="query.environment" clearable placeholder="环境" class="select" @change="search">
        <el-option v-for="item in environments" :key="item.value" :label="item.label" :value="item.value" />
      </el-select>
      <el-button :icon="Search" @click="search">查询</el-button>
      <el-button :icon="Refresh" @click="load">刷新</el-button>
      <div class="toolbar-spacer" />
      <el-button v-if="capabilities.datasourceWrite" :icon="Plus" type="primary" @click="openCreate">
        新增数据源
      </el-button>
      <el-button :disabled="!selectedRows.length" @click="batchTest">批量连接测试</el-button>
      <el-button
        v-if="capabilities.datasourceWrite"
        type="danger"
        plain
        :disabled="!selectedRows.length"
        @click="batchDelete"
      >
        批量删除
      </el-button>
    </header>

    <el-table
      v-loading="loading"
      :data="list"
      row-key="id"
      border
      @selection-change="onSelectionChange"
    >
      <el-table-column type="selection" width="46" />
      <el-table-column prop="dbName" label="数据源" min-width="180" show-overflow-tooltip>
        <template #default="{ row }">
          <div class="source-name">{{ row.dbName }}</div>
          <span class="muted">{{ row.dbType }}</span>
        </template>
      </el-table-column>
      <el-table-column prop="environmentName" label="环境" width="100">
        <template #default="{ row }">{{ row.environmentName || row.environment || '-' }}</template>
      </el-table-column>
      <el-table-column prop="jdbcUrl" label="连接地址" min-width="280" show-overflow-tooltip />
      <el-table-column prop="connStatus" label="连接状态" width="120">
        <template #default="{ row }">
          <el-tag :type="statusType(row.connStatus)" effect="plain">
            {{ formatStatus(row.connStatus) }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column prop="remark" label="备注" min-width="160" show-overflow-tooltip />
      <el-table-column prop="updateTime" label="更新时间" width="180" show-overflow-tooltip />
      <el-table-column label="操作" width="270" fixed="right">
        <template #default="{ row }">
          <el-button
            v-if="row.dbType !== 'KAFKA'"
            link
            type="primary"
            :icon="View"
            @click="openCatalog(row)"
          >
            表结构
          </el-button>
          <el-button
            v-if="row.dbType === 'KAFKA'"
            link
            type="primary"
            :icon="View"
            @click="openKafka(row)"
          >
            读取
          </el-button>
          <el-button
            v-if="capabilities.datasourceWrite"
            link
            type="primary"
            :icon="Edit"
            @click="openEdit(row)"
          >
            编辑
          </el-button>
          <el-button
            v-if="capabilities.datasourceWrite"
            link
            type="primary"
            @click="testRow(row)"
          >
            测试
          </el-button>
          <el-button
            v-if="capabilities.datasourceWrite"
            link
            type="danger"
            @click="removeRow(row)"
          >
            删除
          </el-button>
        </template>
      </el-table-column>
      <template #empty>
        <el-empty description="暂无数据源" :image-size="76" />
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

    <el-dialog
      v-model="dialogVisible"
      :title="editingId ? '编辑数据源' : '新增数据源'"
      width="min(860px, 94vw)"
      class="manager-dialog"
      destroy-on-close
    >
      <el-form ref="formRef" :model="editor" label-width="170px">
        <el-form-item label="名称" prop="dbName" :rules="[{ required: true, message: '请输入数据源名称' }]">
          <el-input v-model="editor.dbName" maxlength="100" show-word-limit />
        </el-form-item>
        <el-form-item label="类型" prop="dbType" :rules="[{ required: true, message: '请选择类型' }]">
          <el-select v-model="editor.dbType" class="full" :disabled="Boolean(editingId)" @change="onDbTypeChange">
            <el-option v-for="item in dbTypeOptions" :key="item.value" :label="item.label" :value="item.value" />
          </el-select>
        </el-form-item>
        <el-form-item label="环境" prop="environment" :rules="[{ required: true, message: '请选择环境' }]">
          <el-select v-model="editor.environment" class="full">
            <el-option v-for="item in environments" :key="item.value" :label="item.label" :value="item.value" />
          </el-select>
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="editor.remark" type="textarea" :rows="2" maxlength="2000" />
        </el-form-item>

        <div v-loading="pluginLoading" class="plugin-section">
          <el-alert
            title="Engine Connector 可从顶部「连接器」窗口受控同步；此处仅初始化数据源表单配置。"
            type="info"
            :closable="false"
            class="plugin-alert"
          />
          <el-alert
            :title="`${activeMeta.connectorName} 参数模板`"
            :description="activeMeta.description"
            type="info"
            :closable="false"
            class="plugin-alert"
          />
          <el-alert
            v-if="editor.dbType === 'KAFKA'"
            title="Kafka 数据源参数"
            description="保存 Broker、默认 Topic、消费组、起始位点、消息格式和 Checkpoint 位点策略；任务页可直接复用这些默认值。"
            type="info"
            :closable="false"
            class="plugin-alert"
          />
          <el-alert
            v-if="editor.dbType === 'MONGO'"
            title="MongoDB 数据源参数"
            description="使用标准 MongoDB Connection String 和数据库名称；连接测试只执行 ping，不创建集合。"
            type="info"
            :closable="false"
            class="plugin-alert"
          />
          <el-alert
            v-if="editor.dbType === 'REDIS'"
            title="Redis 数据源参数"
            description="支持 SINGLE/CLUSTER、ACL、密码和数据库编号；切换 CLUSTER 后请填写节点列表。"
            type="info"
            :closable="false"
            class="plugin-alert"
          />
          <el-alert
            v-if="pluginError"
            :title="pluginError"
            type="warning"
            :closable="false"
            class="plugin-alert"
          />
          <el-button
            v-if="pluginError && capabilities.datasourceWrite"
            :loading="pluginInstalling"
            @click="installPlugin"
          >
            安装 {{ editor.dbType }} 插件配置
          </el-button>

          <template v-for="field in pluginConfig?.formFields || []" :key="field.key">
            <el-form-item
              v-if="!field.hidden && fieldVisible(field)"
              :label="field.label"
              :prop="`config.${field.key}`"
              :rules="formRules(field)"
            >
              <el-select
                v-if="field.type === 'SELECT'"
                v-model="editor.config[field.key]"
                class="full"
                :placeholder="fieldPlaceholder(field)"
                :disabled="fieldDisabled(field)"
              >
                <el-option
                  v-for="option in field.options || []"
                  :key="String(option.value)"
                  :label="option.label"
                  :value="option.value"
                />
              </el-select>
              <el-input-number
                v-else-if="field.type === 'NUMBER'"
                v-model="editor.config[field.key]"
                class="full"
                :placeholder="fieldPlaceholder(field)"
                :disabled="fieldDisabled(field)"
              />
              <el-switch
                v-else-if="field.type === 'SWITCH'"
                v-model="editor.config[field.key]"
              />
              <el-input
                v-else-if="field.type === 'PASSWORD'"
                v-model="editor.config[field.key]"
                type="password"
                show-password
                :placeholder="fieldPlaceholder(field)"
                :disabled="fieldDisabled(field)"
              />
              <el-input
                v-else-if="field.type === 'TEXTAREA'"
                v-model="editor.config[field.key]"
                type="textarea"
                :rows="4"
                :placeholder="fieldPlaceholder(field)"
                :disabled="fieldDisabled(field)"
              />
              <el-input
                v-else-if="field.type === 'CUSTOM_SELECT'"
                :model-value="customFieldText(field.key)"
                type="textarea"
                :rows="4"
                :placeholder="fieldPlaceholder(field)"
                @update:model-value="updateCustomField(field.key, $event)"
              />
              <el-input
                v-else
                v-model="editor.config[field.key]"
                :placeholder="fieldPlaceholder(field)"
                :disabled="fieldDisabled(field)"
              />
              <div v-if="fieldHint(field)" class="field-hint">{{ fieldHint(field) }}</div>
            </el-form-item>
          </template>
        </div>
      </el-form>

      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button :loading="testing" @click="testCurrent">连接测试</el-button>
        <el-button type="primary" :loading="saving" @click="save">保存</el-button>
      </template>
    </el-dialog>

    <CatalogDrawer v-model="catalogVisible" :data-source="currentSource" />
    <KafkaReaderDialog v-model="kafkaVisible" :source="currentSource?.dbType === 'KAFKA' ? currentSource : undefined" />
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
.toolbar-spacer {
  flex: 1;
}
.search {
  width: 220px;
}
.select {
  width: 150px;
}
.source-name {
  font-weight: 600;
}
.muted {
  color: var(--el-text-color-secondary);
  font-size: 12px;
}
.pagination {
  justify-content: flex-end;
}
.full {
  width: 100%;
}
.plugin-section {
  min-height: 80px;
  padding-top: 6px;
}
.plugin-alert {
  margin-bottom: 14px;
}
.field-hint {
  width: 100%;
  margin-top: 5px;
  color: var(--el-text-color-secondary);
  font-size: 12px;
  line-height: 1.5;
}
:global(.manager-dialog .el-dialog__body) {
  max-height: calc(100vh - 180px);
  overflow-y: auto;
}
</style>
