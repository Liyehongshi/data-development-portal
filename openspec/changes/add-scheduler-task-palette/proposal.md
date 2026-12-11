## Why

门户需要能在同一个下拉框找到原生节点类型，并能从画布直接删除连线。

## What Changes

- 提供完整的原生任务类型目录。常用类型使用表单，其余标准批任务使用原生 JSON 参数。
- 需要专用编排规则的类型从目录进入原生设计器。
- 用户可以选中并删除画布上的依赖线。

## Capabilities

### New Capabilities

- `scheduler-task-palette` 提供节点类型选择和依赖编辑。

### Modified Capabilities

## Impact

涉及门户 DAG 编辑器、任务类型适配层、浏览器验收和部署说明。
