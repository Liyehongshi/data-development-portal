<script setup lang="ts">
import { ElMessageBox } from 'element-plus'
import { getSchedulerDag, getSchedulerDagDatasources, getSchedulerInstanceDag, getSchedulerTaskTypes,
  saveSchedulerDag, saveSchedulerInstanceDag, type SchedulerDagEdge,
  type SchedulerDagInput, type SchedulerDagNode, type SchedulerTaskType, type SchedulerWorkflow } from '@/api/portal/scheduler'
import { BusinessError } from '@/utils/request'

const props = defineProps<{ projectCode: string; workflowCode?: string; instanceId?: number; initialTaskCode?: string; canEdit: boolean }>()
const emit = defineEmits<{ close: []; saved: [workflow: SchedulerWorkflow] }>()
const nodeWidth = 156
const nodeHeight = 58
const nodeTypes = ref<SchedulerTaskType[]>([])
const nodeType = ref('SHELL')
const catalogError = ref('')
const catalogByType = computed(() => new Map(nodeTypes.value.map(item => [item.type, item])))
const paletteItem = computed(() => catalogByType.value.get(nodeType.value))
const modeLabels = { form: '表单', json: 'JSON 参数', native: '原生设计器' }
const databaseTypes = ['MYSQL', 'POSTGRESQL', 'DORIS', 'CLICKHOUSE']
const httpMethods = ['GET', 'POST', 'PUT', 'DELETE']
const graph = ref<HTMLElement>()
const draft = reactive<SchedulerDagInput>({ name: '', description: '', nodes: [], edges: [] })
const snapshot = ref('')
const selectedId = ref('')
const selectedEdge = ref<SchedulerDagEdge>()
const connectingId = ref('')
const loading = ref(false)
const saving = ref(false)
const editable = ref(!props.workflowCode && !props.instanceId)
const online = ref(false)
const error = ref('')
const readError = ref('')
const readOnly = computed(() => !props.canEdit || !editable.value)
const byId = computed(() => new Map(draft.nodes.map(node => [node.id, node])))
const selected = computed(() => byId.value.get(selectedId.value))
const sqlDatasourceType = computed(() => selected.value?.type === 'SQL' ? selected.value.datasourceType : undefined)
const datasourceOptions = reactive<Record<string, { id: number; name: string }[]>>({})
const loadingDatasources = ref(false)
const datasourceError = ref('')
const dirty = computed(() => Boolean(snapshot.value) && snapshot.value !== JSON.stringify(draft))
const offset = reactive({ x: 0, y: 0 })
const width = computed(() => Math.max(600, ...draft.nodes.map(node => node.x + offset.x + nodeWidth + 40)))
const height = computed(() => Math.max(410, ...draft.nodes.map(node => node.y + offset.y + nodeHeight + 40)))
const incoming = computed(() => draft.edges.filter(edge => edge.target === selectedId.value))
const sameEdge = (edge: SchedulerDagEdge) =>
  selectedEdge.value?.source === edge.source && selectedEdge.value?.target === edge.target
const edgePaths = computed(() => draft.edges.flatMap(({ source, target }) => {
  const from = byId.value.get(source)
  const to = byId.value.get(target)
  if (!from || !to) return []
  const x1 = from.x + offset.x + nodeWidth
  const y1 = from.y + offset.y + nodeHeight / 2
  const x2 = to.x + offset.x - 5
  const y2 = to.y + offset.y + nodeHeight / 2
  const bend = Math.max(24, Math.abs(x2 - x1) / 2)
  return [{ source, target, label: `连线 ${from.name} → ${to.name}`,
    centerX: (x1 + x2) / 2, centerY: (y1 + y2) / 2,
    path: `M ${x1} ${y1} C ${x1 + bend} ${y1}, ${x2 - bend} ${y2}, ${x2} ${y2}` }]
}))

async function loadTaskTypes() {
  catalogError.value = ''
  try {
    nodeTypes.value = await getSchedulerTaskTypes()
  } catch (cause) {
    catalogError.value = cause instanceof BusinessError ? cause.message : '无法读取节点类型'
  }
}

function addNode(type: string, x = 28 + draft.nodes.length % 3 * 192, y = 28 + Math.floor(draft.nodes.length / 3) * 110) {
  if (readOnly.value || saving.value || draft.nodes.length >= 32) return
  const item = catalogByType.value.get(type)
  if (item?.mode === 'native') return
  const label = item?.label || (type === 'SHELL' ? 'Shell' : '')
  if (!label) return
  let suffix = draft.nodes.length + 1
  while (draft.nodes.some(node => node.name === `${label} ${suffix}`)) suffix++
  const id = `new-${crypto.randomUUID()}`
  const node: SchedulerDagNode = { id, name: `${label} ${suffix}`, type, script: '', x, y }
  if (type === 'HTTP') node.httpMethod = 'GET'
  if (type === 'SQL') node.sqlType = 0
  if (type === 'SEATUNNEL') node.deployMode = 'client'
  draft.nodes.push(node)
  selectedId.value = id
  selectedEdge.value = undefined
  connectingId.value = ''
}

function startPaletteDrag(event: DragEvent, type: string) {
  event.dataTransfer?.setData('application/x-portal-task', type)
}

function dropNode(event: DragEvent) {
  const type = event.dataTransfer?.getData('application/x-portal-task')
  if (!type || !graph.value) return
  const bounds = graph.value.getBoundingClientRect()
  addNode(type, Math.max(0, Math.round(event.clientX - bounds.left - offset.x)),
    Math.max(0, Math.round(event.clientY - bounds.top - offset.y)))
}

let datasourceRequest = 0
async function loadDatasources(type?: string) {
  const id = ++datasourceRequest
  datasourceError.value = ''
  loadingDatasources.value = false
  if (!type || !databaseTypes.includes(type) || readOnly.value || datasourceOptions[type]) return
  loadingDatasources.value = true
  try {
    datasourceOptions[type] = await getSchedulerDagDatasources(type)
  } catch (cause) {
    if (id === datasourceRequest) {
      datasourceError.value = cause instanceof BusinessError ? cause.message : '无法读取数据源'
    }
  } finally {
    if (id === datasourceRequest) loadingDatasources.value = false
  }
}

watch([sqlDatasourceType, readOnly], ([type]) => { void loadDatasources(type) })

function selectNode(id: string) {
  selectedId.value = id
  selectedEdge.value = undefined
  const source = connectingId.value
  if (!source || readOnly.value || saving.value) return
  connectingId.value = ''
  if (source === id || draft.edges.some(edge => edge.source === source && edge.target === id)) return
  const pending = [id]
  const seen = new Set<string>()
  while (pending.length) {
    const next = pending.pop()!
    if (next === source) {
      error.value = '这条依赖会形成环路'
      return
    }
    if (seen.has(next)) continue
    seen.add(next)
    pending.push(...draft.edges.filter(edge => edge.source === next).map(edge => edge.target))
  }
  if (draft.edges.length >= 256) {
    error.value = '最多支持 256 条依赖'
    return
  }
  error.value = ''
  draft.edges.push({ source, target: id })
}

function removeEdge(source: string, target: string) {
  if (readOnly.value || saving.value) return
  draft.edges = draft.edges.filter(edge => edge.source !== source || edge.target !== target)
  if (sameEdge({ source, target })) selectedEdge.value = undefined
}

function selectEdge(edge: SchedulerDagEdge) {
  if (readOnly.value || saving.value) return
  connectingId.value = ''
  selectedId.value = ''
  selectedEdge.value = edge
}

function removeSelectedEdge() {
  const edge = selectedEdge.value
  if (edge) removeEdge(edge.source, edge.target)
}

async function removeNode() {
  const id = selectedId.value
  if (!id) return
  const confirmed = await ElMessageBox.confirm('删除此任务节点和它的连线？', '删除节点', { type: 'warning' })
    .then(() => true, () => false)
  if (!confirmed) return
  draft.nodes = draft.nodes.filter(node => node.id !== id)
  draft.edges = draft.edges.filter(edge => edge.source !== id && edge.target !== id)
  selectedId.value = draft.nodes[0]?.id || ''
  connectingId.value = ''
}

function moveNode(event: PointerEvent, node: SchedulerDagNode) {
  if (event.button !== 0 || readOnly.value || saving.value || connectingId.value) return
  const handle = event.currentTarget as HTMLElement
  const start = { x: event.clientX, y: event.clientY, nodeX: node.x, nodeY: node.y }
  selectedId.value = node.id
  handle.setPointerCapture(event.pointerId)
  function move(pointer: PointerEvent) {
    node.x = Math.min(100000, Math.max(-offset.x, Math.round(start.nodeX + pointer.clientX - start.x)))
    node.y = Math.min(100000, Math.max(-offset.y, Math.round(start.nodeY + pointer.clientY - start.y)))
  }
  handle.addEventListener('pointermove', move)
  handle.addEventListener('lostpointercapture', () => handle.removeEventListener('pointermove', move), { once: true })
}

async function close() {
  if (saving.value) return
  if (dirty.value) {
    const confirmed = await ElMessageBox.confirm('离开后将丢弃本次画布修改。', '离开编辑器', { type: 'warning' })
      .then(() => true, () => false)
    if (!confirmed) return
  }
  emit('close')
}

async function load() {
  if (!props.workflowCode && !props.instanceId) {
    addNode('SHELL')
    snapshot.value = JSON.stringify(draft)
    return
  }
  loading.value = true
  try {
    const result = props.instanceId ? await getSchedulerInstanceDag(props.projectCode, props.instanceId)
      : await getSchedulerDag(props.projectCode, props.workflowCode!)
    Object.assign(draft, {
      name: result.name, description: result.description || '', nodes: result.nodes, edges: result.edges, version: result.version
    })
    offset.x = -Math.min(0, ...draft.nodes.map(node => node.x))
    offset.y = -Math.min(0, ...draft.nodes.map(node => node.y))
    editable.value = result.editable
    online.value = !props.instanceId && result.releaseState === 'ONLINE'
    selectedId.value = draft.nodes.find(node => node.id === props.initialTaskCode)?.id || draft.nodes[0]?.id || ''
    snapshot.value = JSON.stringify(draft)
  } catch (cause) {
    readError.value = cause instanceof BusinessError ? cause.message : '无法读取工作流 DAG'
  } finally {
    loading.value = false
  }
}

async function save() {
  if (saving.value || readOnly.value) return
  if (!draft.name.trim() || !draft.nodes.length || draft.nodes.some(node => !node.name.trim())) {
    error.value = '请填写工作流名称，并为每个任务填写名称'
    return
  }
  const incomplete = draft.nodes.find(node => {
    if (catalogByType.value.get(node.type)?.mode === 'json') {
      return node.id.startsWith('new-') && !node.taskParamsJson?.trim()
    }
    if (node.type === 'HTTP') return !node.url?.trim() || !node.httpMethod
    return !node.script?.trim() || (node.type === 'SQL' && (!node.datasourceType || !node.datasourceId))
  })
  if (incomplete) {
    selectedId.value = incomplete.id
    error.value = `请填写「${incomplete.name}」的任务配置`
    return
  }
  if (new Set(draft.nodes.map(node => node.name.trim())).size !== draft.nodes.length) {
    error.value = '同一工作流内的任务名称必须唯一'
    return
  }
  saving.value = true
  error.value = ''
  try {
    const result = props.instanceId ? await saveSchedulerInstanceDag(props.projectCode, props.instanceId, draft)
      : await saveSchedulerDag(props.projectCode, draft, props.workflowCode)
    emit('saved', result)
  } catch (cause) {
    error.value = cause instanceof BusinessError ? cause.message : '无法确认保存结果，请返回列表检查'
  } finally {
    saving.value = false
  }
}

onMounted(() => {
  void load()
  void loadTaskTypes()
})
</script>

<template>
  <el-dialog :model-value="true" :title="instanceId ? '工作流实例 DAG' : workflowCode ? '工作流 DAG' : '新建工作流'"
    width="min(1180px, 96vw)"
    top="4vh" :before-close="close" :close-on-click-modal="false" :show-close="!saving">
    <div v-loading="loading" class="dag-editor">
      <el-alert v-if="readError" :title="readError" type="error" :closable="false" />
      <template v-else-if="!loading">
        <el-alert v-if="readOnly" :title="online ? '工作流已上线，请在列表下线后再编辑。' :
          props.canEdit ? '当前任务类型或参数只支持查看。' : '当前账号只有查看权限。'" type="info" :closable="false" />
        <el-form class="workflow-fields" label-position="top" :disabled="readOnly || saving || Boolean(instanceId)" @submit.prevent>
          <el-form-item label="工作流名称" required>
            <el-input v-model="draft.name" maxlength="100" />
          </el-form-item>
          <el-form-item label="描述">
            <el-input v-model="draft.description" maxlength="255" />
          </el-form-item>
        </el-form>
        <div v-if="!readOnly" class="dag-tools">
          <el-select v-model="nodeType" class="dag-type-picker" aria-label="节点类型" filterable :disabled="saving"
            placeholder="选择节点类型">
            <el-option v-for="item in nodeTypes" :key="item.type" :value="item.type"
              :label="item.label === item.type ? item.type : `${item.label} · ${item.type}`">
              <span>{{ item.label === item.type ? item.type : `${item.label} · ${item.type}` }}</span>
              <small class="dag-type-mode">{{ modeLabels[item.mode] }}</small>
            </el-option>
          </el-select>
          <span v-if="paletteItem?.mode === 'native'">此类型请在原生项目工作台配置</span>
          <el-button v-else :disabled="saving || !paletteItem || draft.nodes.length >= 32"
            :draggable="Boolean(paletteItem) && !saving" @dragstart="startPaletteDrag($event, nodeType)" @click="addNode(nodeType)">
            添加节点
          </el-button>
          <el-button :disabled="saving || !selected" :type="connectingId ? 'primary' : 'default'"
            @click="connectingId = connectingId ? '' : selectedId">
            {{ connectingId ? '取消连线' : '从选中节点连线' }}
          </el-button>
          <el-button v-if="selectedEdge" type="danger" plain :disabled="saving" @click="removeSelectedEdge">删除连线</el-button>
          <span v-if="connectingId" role="status">选择下游节点</span>
          <el-button v-if="catalogError" link type="danger" @click="loadTaskTypes">{{ catalogError }}，重试</el-button>
        </div>
        <div class="dag-layout">
          <div class="dag-viewport" aria-label="DAG 画布">
            <div ref="graph" class="dag-canvas" :style="{ width: width + 'px', height: height + 'px' }"
              @dragover.prevent @drop.prevent="dropNode">
              <svg class="dag-edges" width="100%" height="100%" aria-hidden="true">
                <defs>
                  <marker id="portal-dag-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7"
                    orient="auto-start-reverse">
                    <path d="M 0 0 L 10 5 L 0 10 z" fill="currentColor" />
                  </marker>
                </defs>
                <g v-for="edge in edgePaths" :key="`${edge.source}-${edge.target}`">
                  <path :d="edge.path" fill="none" :stroke="sameEdge(edge) ? 'var(--el-color-danger)' : 'currentColor'"
                    :stroke-width="sameEdge(edge) ? 3 : 2" marker-end="url(#portal-dag-arrow)" aria-hidden="true" />
                  <path v-if="!readOnly" class="dag-edge-hit" :d="edge.path" fill="none" stroke="transparent"
                    stroke-width="16" @click.stop="selectEdge(edge)" />
                </g>
              </svg>
              <template v-if="!readOnly">
                <button v-for="edge in edgePaths" :key="`${edge.source}-${edge.target}`" type="button"
                  class="dag-edge-select" :style="{ left: edge.centerX + 'px', top: edge.centerY + 'px' }"
                  :title="edge.label" :aria-label="edge.label" :aria-pressed="sameEdge(edge)" @click="selectEdge(edge)"
                  @keydown.delete.prevent="removeEdge(edge.source, edge.target)" />
              </template>
              <button v-for="node in draft.nodes" :key="node.id" type="button" class="dag-node"
                :class="{ 'is-selected': node.id === selectedId, 'is-source': node.id === connectingId }"
                :style="{ left: node.x + offset.x + 'px', top: node.y + offset.y + 'px' }"
                :aria-pressed="node.id === selectedId" @pointerdown="moveNode($event, node)" @click="selectNode(node.id)">
                <small>{{ node.type }}</small>
                <strong>{{ node.name || '未命名任务' }}</strong>
              </button>
            </div>
          </div>
          <aside class="dag-inspector" aria-label="节点配置">
            <el-form v-if="selected" label-position="top" :disabled="readOnly || saving" @submit.prevent>
              <el-form-item :label="selected.type === 'SHELL' ? 'Shell 任务名称' : '任务名称'" required>
                <el-input v-model="selected.name" maxlength="100" />
              </el-form-item>
              <template v-if="selected.type === 'HTTP'">
                <el-form-item label="HTTP 方法" required>
                  <el-select v-model="selected.httpMethod">
                    <el-option v-for="method in httpMethods" :key="method" :label="method" :value="method" />
                  </el-select>
                </el-form-item>
                <el-form-item label="请求 URL" required>
                  <el-input v-model="selected.url" maxlength="2048" placeholder="https://" />
                </el-form-item>
                <el-form-item label="请求正文">
                  <el-input v-model="selected.httpBody" type="textarea" maxlength="16000" :rows="4" />
                </el-form-item>
              </template>
              <template v-if="selected.type === 'SQL'">
                <el-form-item label="数据库类型" required>
                  <el-select v-model="selected.datasourceType" @change="selected.datasourceId = undefined">
                    <el-option v-for="type in databaseTypes" :key="type" :label="type" :value="type" />
                  </el-select>
                </el-form-item>
                <el-form-item label="数据源" required>
                  <el-select v-model="selected.datasourceId" :disabled="!sqlDatasourceType" :loading="loadingDatasources"
                    :no-data-text="datasourceError || '没有可用数据源'">
                    <el-option v-for="source in datasourceOptions[sqlDatasourceType || ''] || []"
                      :key="source.id" :label="source.name" :value="source.id" />
                  </el-select>
                  <el-button v-if="datasourceError && !readOnly" link @click="loadDatasources(sqlDatasourceType)">重试</el-button>
                </el-form-item>
                <el-form-item label="SQL 执行方式" required>
                  <el-select v-model="selected.sqlType">
                    <el-option label="查询" :value="0" />
                    <el-option label="非查询" :value="1" />
                  </el-select>
                </el-form-item>
              </template>
              <el-form-item v-if="selected.type === 'SEATUNNEL'" label="SeaTunnel 部署模式" required>
                <el-select v-model="selected.deployMode">
                  <el-option label="Client" value="client" />
                  <el-option label="Cluster" value="cluster" />
                </el-select>
              </el-form-item>
              <el-form-item v-if="['SHELL', 'PYTHON', 'SQL', 'SEATUNNEL'].includes(selected.type)"
                :label="selected.type === 'SQL' ? 'SQL 语句' : selected.type === 'SEATUNNEL' ? 'SeaTunnel 内联配置' :
                  selected.type === 'PYTHON' ? 'Python 脚本' : 'Shell 脚本'" required>
                <el-input v-model="selected.script" type="textarea" :rows="6" maxlength="16000" />
              </el-form-item>
              <el-form-item v-if="catalogByType.get(selected.type)?.mode === 'json'" label="原生任务参数（JSON）"
                :required="selected.id.startsWith('new-')">
                <el-input v-model="selected.taskParamsJson" type="textarea" :rows="7" maxlength="32768"
                  :placeholder="selected.id.startsWith('new-') ? '填写该类型的 taskParams 对象' : '留空保留已保存的参数'" />
              </el-form-item>
              <h3 v-if="incoming.length">上游依赖</h3>
              <ul v-if="incoming.length">
                <li v-for="edge in incoming" :key="edge.source">
                  {{ byId.get(edge.source)?.name || edge.source }}
                  <el-button v-if="!readOnly" :disabled="saving" link type="danger"
                    @click="removeEdge(edge.source, edge.target)">移除连线</el-button>
                </li>
              </ul>
              <el-button v-if="!readOnly" type="danger" plain @click="removeNode">删除节点</el-button>
            </el-form>
            <el-empty v-else :description="selectedEdge ? '已选中连线' : '选择一个任务节点'" :image-size="60" />
          </aside>
        </div>
        <el-alert v-if="error" :title="error" type="error" :closable="false" show-icon />
      </template>
    </div>
    <template #footer>
      <el-button :disabled="saving" @click="close">关闭</el-button>
      <el-button v-if="!readOnly && !readError && !loading" type="primary" :loading="saving"
        @click="save">{{ instanceId ? '保存实例' : '保存工作流' }}</el-button>
    </template>
  </el-dialog>
</template>

<style scoped>
.dag-editor { display: grid; gap: 12px; min-height: 140px; }
.workflow-fields { display: grid; grid-template-columns: 1fr 1.4fr; gap: 12px; }
.workflow-fields :deep(.el-form-item) { margin-bottom: 0; }
.dag-tools { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
.dag-tools :deep(.el-button + .el-button) { margin-left: 0; }
.dag-type-picker { width: 250px; }
.dag-type-mode { float: right; padding-left: 12px; color: var(--el-text-color-secondary); }
.dag-layout { display: grid; grid-template-columns: minmax(0, 1fr) minmax(220px, 280px); gap: 12px; }
.dag-viewport {
  height: min(45vh, 450px);
  min-height: 220px;
  overflow: auto;
  border: 1px solid var(--el-border-color);
  border-radius: 6px;
  background: var(--el-fill-color-lighter);
}
.dag-canvas {
  position: relative;
  min-width: 100%;
  background-image: radial-gradient(var(--el-border-color) 1px, transparent 1px);
  background-size: 16px 16px;
}
.dag-edges { position: absolute; inset: 0; color: var(--el-color-primary); }
.dag-edge-hit { pointer-events: stroke; cursor: pointer; }
.dag-edge-select {
  position: absolute;
  width: 24px;
  height: 24px;
  padding: 0;
  transform: translate(-50%, -50%);
  border: 0;
  background: transparent;
  cursor: pointer;
}
.dag-edge-select::after {
  display: block;
  width: 8px;
  height: 8px;
  margin: auto;
  border: 1px solid var(--el-color-primary);
  border-radius: 50%;
  background: var(--el-bg-color);
  content: '';
}
.dag-edge-select[aria-pressed='true']::after { border-color: var(--el-color-danger); background: var(--el-color-danger); }
.dag-node {
  position: absolute;
  display: grid;
  width: 156px;
  height: 58px;
  align-content: center;
  padding: 6px 10px;
  text-align: left;
  border: 1px solid var(--el-border-color);
  border-radius: 6px;
  background: var(--el-bg-color);
  color: var(--el-text-color-primary);
  cursor: grab;
  touch-action: none;
  user-select: none;
}
.dag-node strong { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dag-node small { color: var(--el-text-color-secondary); }
.dag-node.is-selected { border-color: var(--el-color-primary); box-shadow: 0 0 0 1px var(--el-color-primary); }
.dag-node.is-source { background: var(--el-color-primary-light-9); }
.dag-inspector { padding: 0 4px; }
.dag-inspector h3 { margin: 10px 0 4px; font-size: 14px; }
.dag-inspector ul { padding-left: 16px; margin: 0 0 10px; overflow-wrap: anywhere; }
@media (max-width: 720px) {
  .workflow-fields, .dag-layout { grid-template-columns: minmax(0, 1fr); }
}
</style>
