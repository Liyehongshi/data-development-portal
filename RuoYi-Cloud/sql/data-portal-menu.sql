-- Run against the RuoYi system database. Preserve edits made in menu management.
SET NAMES utf8mb4;
START TRANSACTION;

INSERT INTO sys_menu (menu_id, menu_name, parent_id, order_num, path, component, query,
  route_name, is_frame, is_cache, menu_type, visible, status, perms, icon, create_by, create_time)
VALUES
  (360801, '工作流开发', 0, 10, 'workflow', NULL, '', 'DataWorkflow', 1, 1, 'M', '0', '0', '', 'tree', 'admin', NOW()),
  (360802, '项目管理', 360801, 1, 'projects', 'portal/workspace/index', '{"target":"scheduler-projects"}', 'DataWorkflowProjects', 1, 1, 'C', '0', '0', 'portal:entry:scheduler-projects', 'list', 'admin', NOW()),
  (360803, '运行实例', 360801, 2, 'runs', 'portal/workspace/index', '{"target":"scheduler-runs"}', 'DataWorkflowRuns', 1, 1, 'C', '0', '0', 'portal:entry:scheduler-runs', 'time', 'admin', NOW()),
  (360804, '数据资产', 0, 12, 'assets', NULL, '', 'DataAssets', 1, 1, 'M', '0', '0', '', 'documentation', 'admin', NOW()),
  (360805, '资产搜索', 360804, 1, 'search', 'portal/workspace/index', '{"target":"metadata-search"}', 'DataAssetsSearch', 1, 1, 'C', '0', '0', 'portal:entry:metadata-search', 'search', 'admin', NOW()),
  (360807, '治理工作台', 360804, 3, 'governance', 'portal/workspace/index', '{"target":"metadata-home"}', 'DataAssetsGovernance', 1, 1, 'C', '0', '0', 'portal:entry:metadata-home', 'setting', 'admin', NOW()),
  (360808, '分析报表', 0, 13, 'reports', NULL, '', 'DataReports', 1, 1, 'M', '0', '0', '', 'chart', 'admin', NOW()),
  (360812, 'Superset 工作台', 360808, 2, 'workspace', 'portal/workspace/index', '{"target":"report-workspace"}', 'DataReportsWorkspace', 1, 1, 'C', '0', '0', 'portal:entry:report-workspace', 'chart', 'admin', NOW()),
  (360813, '数据集成', 0, 9, 'integration', NULL, '', 'DataIntegration', 1, 1, 'M', '0', '0', '', 'tree', 'admin', NOW()),
  (360814, 'SeaTunnel Web', 360813, 1, 'seatunnel', 'portal/workspace/index', '{"target":"seatunnel-home"}', 'DataIntegrationSeaTunnel', 1, 1, 'C', '0', '0', 'portal:entry:seatunnel-home', 'setting', 'admin', NOW()),
  (360815, '数据查询', 0, 11, 'query', NULL, '', 'DataQuery', 1, 1, 'M', '0', '0', '', 'search', 'admin', NOW()),
  (360816, 'Doris 控制台', 360815, 1, 'doris', 'portal/workspace/index', '{"target":"doris-console"}', 'DataQueryDoris', 1, 1, 'C', '0', '0', 'portal:entry:doris-console', 'monitor', 'admin', NOW())
ON DUPLICATE KEY UPDATE menu_id = sys_menu.menu_id;

UPDATE sys_menu SET order_num = 11 WHERE menu_id = 360815 AND parent_id = 0 AND order_num = 13;
UPDATE sys_menu SET order_num = 12 WHERE menu_id = 360804 AND parent_id = 0 AND order_num = 11;
UPDATE sys_menu SET order_num = 13 WHERE menu_id = 360808 AND parent_id = 0 AND order_num = 12;

COMMIT;
