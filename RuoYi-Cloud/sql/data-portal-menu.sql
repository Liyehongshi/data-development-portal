-- Run against the RuoYi system database. Preserve edits made in menu management.
START TRANSACTION;

INSERT INTO sys_menu (menu_id, menu_name, parent_id, order_num, path, component, query,
  route_name, is_frame, is_cache, menu_type, visible, status, perms, icon, create_by, create_time)
VALUES
  (360801, '工作流开发', 0, 10, 'workflow', NULL, '', 'DataWorkflow', 1, 1, 'M', '0', '0', '', 'tree', 'admin', NOW()),
  (360802, '项目管理', 360801, 1, 'projects', 'portal/workspace/index', '{"target":"scheduler-projects"}', 'DataWorkflowProjects', 1, 1, 'C', '0', '0', 'portal:entry:scheduler-projects', 'list', 'admin', NOW()),
  (360803, '运行实例', 360801, 2, 'runs', 'portal/workspace/index', '{"target":"scheduler-runs"}', 'DataWorkflowRuns', 1, 1, 'C', '0', '0', 'portal:entry:scheduler-runs', 'time', 'admin', NOW()),
  (360804, '数据资产', 0, 11, 'assets', NULL, '', 'DataAssets', 1, 1, 'M', '0', '0', '', 'documentation', 'admin', NOW()),
  (360805, '资产搜索', 360804, 1, 'search', 'portal/workspace/index', '{"target":"metadata-search"}', 'DataAssetsSearch', 1, 1, 'C', '0', '0', 'portal:entry:metadata-search', 'search', 'admin', NOW()),
  (360806, '成绩表血缘', 360804, 2, 'lineage', 'portal/workspace/index', '{"target":"metadata-lineage"}', 'DataAssetsLineage', 1, 1, 'C', '0', '0', 'portal:entry:metadata-lineage', 'tree', 'admin', NOW()),
  (360807, '治理工作台', 360804, 3, 'governance', 'portal/workspace/index', '{"target":"metadata-home"}', 'DataAssetsGovernance', 1, 1, 'C', '0', '0', 'portal:entry:metadata-home', 'setting', 'admin', NOW()),
  (360808, '分析报表', 0, 12, 'reports', NULL, '', 'DataReports', 1, 1, 'M', '0', '0', '', 'chart', 'admin', NOW()),
  (360809, '成绩看板', 360808, 1, 'scores', 'portal/workspace/index', '{"target":"report-scores"}', 'DataReportsScores', 1, 1, 'C', '0', '0', 'portal:entry:report-scores', 'chart', 'admin', NOW()),
  (360810, '教务工作流', 360801, 2, 'school', 'portal/workspace/index', '{"target":"scheduler-school"}', 'DataWorkflowSchool', 1, 1, 'C', '0', '0', 'portal:entry:scheduler-school', 'tree', 'admin', NOW()),
  (360811, '成绩表详情', 360804, 2, 'scores', 'portal/workspace/index', '{"target":"metadata-scores"}', 'DataAssetsScores', 1, 1, 'C', '0', '0', 'portal:entry:metadata-scores', 'documentation', 'admin', NOW()),
  (360812, 'Superset 工作台', 360808, 2, 'workspace', 'portal/workspace/index', '{"target":"report-workspace"}', 'DataReportsWorkspace', 1, 1, 'C', '0', '0', 'portal:entry:report-workspace', 'chart', 'admin', NOW())
ON DUPLICATE KEY UPDATE menu_id = sys_menu.menu_id;

COMMIT;
