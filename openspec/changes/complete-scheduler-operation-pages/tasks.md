## 1. 实现

- [x] 1.1 定义页增加查看实例、复制与定时状态操作
- [x] 1.2 实现实例字段、版本编辑与状态操作
- [x] 1.3 实现工作流定时管理表

## 2. 验证

- [x] 2.1 本地浏览器与原生接口验收
- [x] 2.2 更新 README 和部署说明

2026-12-11 使用 `node dev/local.mjs verify-data --target=scheduler-projects --scheduler-session --scheduler-ui --scheduler-lifecycle` 通过真实环境浏览器验收。实例编辑后通过原生接口确认发布定义保留原脚本。原生 Worker 收到暂停后，运行中的 Shell 实例经过 `READY_PAUSE` 后自然完成。安装 `psmisc` 后，停止指令终止子进程且实例进入 `STOP`，随后从 `STOP` 成功恢复运行。Doris 示例表回读 3 行，金额合计 44.75。
