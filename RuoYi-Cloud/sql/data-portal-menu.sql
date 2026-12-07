-- 在 RuoYi 的 system 库（ry-cloud）里执行本脚本。
--
-- 这是一个"幂等的参考定义"：每个 menu_id 的内容都以本文件为准，重复执行会把这些行
-- 重置成下面的样子。在菜单管理里做过的改名、改排序、改权限都会被覆盖；如果有需要长期
-- 保留的定制，请先改本文件里的对应行，再执行，不要在页面上改完就不管了。
--
-- 说明：
--   * 360843、360849 是已经删掉的入口留下的空号，不要复用，也不要补回来。
--   * 超级管理员（role_key = admin）不需要 sys_role_menu 记录就能看到全部菜单；
--     其它角色必须按文件末尾的授权语句显式授予，否则入口会 403。
--   * ON DUPLICATE KEY ... VALUES(col) 在 MySQL 8.0.20+ 有弃用告警但依然可用，
--     这里保留该写法以兼容 5.7。
SET NAMES utf8mb4;
START TRANSACTION;

INSERT INTO sys_menu (menu_id, menu_name, parent_id, order_num, path, component, query,
  route_name, is_frame, is_cache, menu_type, visible, status, perms, icon, create_by, create_time)
VALUES
  (360801, '工作流开发', 0, 10, 'workflow', NULL, '', 'DataWorkflow', 1, 1, 'M', '0', '0', '', 'tree', 'admin', NOW()),
  (360802, '项目管理', 360801, 1, 'projects', 'portal/workspace/index', '{"target":"scheduler-projects"}', 'DataWorkflowProjects', 1, 1, 'C', '0', '0', 'portal:entry:scheduler-projects', 'list', 'admin', NOW()),
  (360817, '工作流定义', 360801, 2, 'definitions', 'portal/workspace/index', '{"target":"scheduler-definitions"}', 'DataWorkflowDefinitions', 1, 1, 'C', '0', '0', 'portal:entry:scheduler-definitions', 'tree', 'admin', NOW()),
  (360803, '运行实例', 360801, 3, 'runs', 'portal/workspace/index', '{"target":"scheduler-runs"}', 'DataWorkflowRuns', 1, 1, 'C', '0', '0', 'portal:entry:scheduler-runs', 'time', 'admin', NOW()),
  (360818, '任务实例', 360801, 4, 'tasks', 'portal/workspace/index', '{"target":"scheduler-tasks"}', 'DataWorkflowTasks', 1, 1, 'C', '0', '0', 'portal:entry:scheduler-tasks', 'list', 'admin', NOW()),
  (360827, '项目概览', 360801, 5, 'project-overview', 'portal/workspace/index', '{"target":"scheduler-overview"}', 'DataProjectOverviewScheduler', 1, 1, 'C', '0', '0', 'portal:entry:scheduler-overview', 'monitor', 'admin', NOW()),
  (360828, '工作流关系', 360801, 6, 'relations', 'portal/workspace/index', '{"target":"scheduler-relations"}', 'DataRelationsScheduler', 1, 1, 'C', '0', '0', 'portal:entry:scheduler-relations', 'tree', 'admin', NOW()),
  (360829, '定时管理', 360801, 7, 'timings', 'portal/workspace/index', '{"target":"scheduler-timings"}', 'DataTimingsScheduler', 1, 1, 'C', '0', '0', 'portal:entry:scheduler-timings', 'time', 'admin', NOW()),
  (360830, '项目参数', 360801, 8, 'parameters', 'portal/workspace/index', '{"target":"scheduler-parameters"}', 'DataParametersScheduler', 1, 1, 'C', '0', '0', 'portal:entry:scheduler-parameters', 'setting', 'admin', NOW()),
  (360831, '项目偏好', 360801, 9, 'preferences', 'portal/workspace/index', '{"target":"scheduler-preferences"}', 'DataPreferencesScheduler', 1, 1, 'C', '0', '0', 'portal:entry:scheduler-preferences', 'setting', 'admin', NOW()),
  (360832, '资源文件', 360801, 10, 'resources', 'portal/workspace/index', '{"target":"scheduler-files"}', 'DataResourcesScheduler', 1, 1, 'C', '0', '0', 'portal:entry:scheduler-files', 'documentation', 'admin', NOW()),
  (360833, '任务组配置', 360801, 11, 'task-groups', 'portal/workspace/index', '{"target":"scheduler-group-config"}', 'DataTaskGroupsScheduler', 1, 1, 'C', '0', '0', 'portal:entry:scheduler-group-config', 'setting', 'admin', NOW()),
  (360834, '任务组队列', 360801, 12, 'task-queue', 'portal/workspace/index', '{"target":"scheduler-group-queue"}', 'DataTaskQueueScheduler', 1, 1, 'C', '0', '0', 'portal:entry:scheduler-group-queue', 'list', 'admin', NOW()),
  (360835, '数据源中心', 360801, 13, 'datasources', 'portal/workspace/index', '{"target":"scheduler-datasources"}', 'DataDatasourcesScheduler', 1, 1, 'C', '0', '0', 'portal:entry:scheduler-datasources', 'list', 'admin', NOW()),
  (360836, '服务监控', 360801, 14, 'monitor', 'portal/workspace/index', '{"target":"scheduler-monitor"}', 'DataMonitorScheduler', 1, 1, 'C', '0', '0', 'portal:entry:scheduler-monitor', 'monitor', 'admin', NOW()),
  (360813, '数据集成', 0, 9, 'integration', NULL, '', 'DataIntegration', 1, 1, 'M', '0', '0', '', 'tree', 'admin', NOW()),
  (360814, '数据源管理', 360813, 1, 'seatunnel', 'portal/workspace/index', '{"target":"seatunnel-home"}', 'DataIntegrationSeaTunnel', 1, 1, 'C', '0', '0', 'portal:entry:seatunnel-home', 'setting', 'admin', NOW()),
  (360819, '批量同步', 360813, 2, 'batch', 'portal/workspace/index', '{"target":"seatunnel-batch"}', 'DataIntegrationBatch', 1, 1, 'C', '0', '0', 'portal:entry:seatunnel-batch', 'list', 'admin', NOW()),
  (360820, '流式同步', 360813, 3, 'stream', 'portal/workspace/index', '{"target":"seatunnel-stream"}', 'DataIntegrationStream', 1, 1, 'C', '0', '0', 'portal:entry:seatunnel-stream', 'tree', 'admin', NOW()),
  (360826, '任务监控', 360813, 4, 'job-metrics', 'portal/workspace/index', '{"target":"seatunnel-metrics"}', 'DataJobMetricsSeatunnel', 1, 1, 'C', '0', '0', 'portal:entry:seatunnel-metrics', 'monitor', 'admin', NOW()),
  (360815, '数据查询', 0, 11, 'query', NULL, '', 'DataQuery', 1, 1, 'M', '0', '0', '', 'search', 'admin', NOW()),
  (360816, 'SQL 查询', 360815, 1, 'doris', 'portal/workspace/index', '{"target":"doris-console"}', 'DataQueryDoris', 1, 1, 'C', '0', '0', 'portal:entry:doris-console', 'monitor', 'admin', NOW()),
  (360821, '集群信息', 360815, 2, 'cluster', 'portal/workspace/index', '{"target":"doris-system"}', 'DataQueryCluster', 1, 1, 'C', '0', '0', 'portal:entry:doris-system', 'monitor', 'admin', NOW()),
  (360822, '查询分析', 360815, 3, 'profiles', 'portal/workspace/index', '{"target":"doris-profiles"}', 'DataQueryProfiles', 1, 1, 'C', '0', '0', 'portal:entry:doris-profiles', 'chart', 'admin', NOW()),
  (360804, '数据资产', 0, 12, 'assets', NULL, '', 'DataAssets', 1, 1, 'M', '0', '0', '', 'documentation', 'admin', NOW()),
  (360837, '资产主页', 360804, 1, 'overview', 'portal/workspace/index', '{"target":"metadata-overview"}', 'DataOverviewMetadata', 1, 1, 'C', '0', '0', 'portal:entry:metadata-overview', 'documentation', 'admin', NOW()),
  (360805, '资产搜索', 360804, 2, 'search', 'portal/workspace/index', '{"target":"metadata-search"}', 'DataAssetsSearch', 1, 1, 'C', '0', '0', 'portal:entry:metadata-search', 'search', 'admin', NOW()),
  (360857, '连接与采集', 360804, 3, 'services', 'portal/workspace/index', '{"target":"metadata-services"}', 'DataServicesMetadata', 1, 1, 'C', '0', '0', 'portal:entry:metadata-services', 'setting', 'admin', NOW()),
  (360839, '数据质量', 360804, 4, 'quality', 'portal/workspace/index', '{"target":"metadata-quality"}', 'DataQualityMetadata', 1, 1, 'C', '0', '0', 'portal:entry:metadata-quality', 'monitor', 'admin', NOW()),
  (360840, '事件管理', 360804, 5, 'incidents', 'portal/workspace/index', '{"target":"metadata-incidents"}', 'DataIncidentsMetadata', 1, 1, 'C', '0', '0', 'portal:entry:metadata-incidents', 'list', 'admin', NOW()),
  (360841, '观测告警', 360804, 6, 'alerts', 'portal/workspace/index', '{"target":"metadata-alerts"}', 'DataAlertsMetadata', 1, 1, 'C', '0', '0', 'portal:entry:metadata-alerts', 'monitor', 'admin', NOW()),
  (360842, '测试规则库', 360804, 7, 'test-library', 'portal/workspace/index', '{"target":"metadata-tests"}', 'DataTestLibraryMetadata', 1, 1, 'C', '0', '0', 'portal:entry:metadata-tests', 'documentation', 'admin', NOW()),
  (360807, '术语表', 360804, 8, 'governance', 'portal/workspace/index', '{"target":"metadata-home"}', 'DataAssetsGovernance', 1, 1, 'C', '0', '0', 'portal:entry:metadata-home', 'documentation', 'admin', NOW()),
  (360847, '本体模型', 360804, 9, 'ontology', 'portal/workspace/index', '{"target":"metadata-ontology"}', 'DataOntologyMetadata', 1, 1, 'C', '0', '0', 'portal:entry:metadata-ontology', 'tree', 'admin', NOW()),
  (360823, '标签分类', 360804, 10, 'tags', 'portal/workspace/index', '{"target":"metadata-tags"}', 'DataAssetsTags', 1, 1, 'C', '0', '0', 'portal:entry:metadata-tags', 'list', 'admin', NOW()),
  (360848, '数据指标', 360804, 11, 'metrics', 'portal/workspace/index', '{"target":"metadata-metrics"}', 'DataMetricsMetadata', 1, 1, 'C', '0', '0', 'portal:entry:metadata-metrics', 'chart', 'admin', NOW()),
  (360850, '治理工作流', 360804, 12, 'governance-workflows', 'portal/workspace/index', '{"target":"metadata-governance-workflows"}', 'DataGovernanceWorkflowsMetadata', 1, 1, 'C', '0', '0', 'portal:entry:metadata-governance-workflows', 'tree', 'admin', NOW()),
  (360844, '数据市场', 360804, 13, 'marketplace', 'portal/workspace/index', '{"target":"metadata-marketplace"}', 'DataMarketplaceMetadata', 1, 1, 'C', '0', '0', 'portal:entry:metadata-marketplace', 'list', 'admin', NOW()),
  (360845, '数据域', 360804, 14, 'domains', 'portal/workspace/index', '{"target":"metadata-domains"}', 'DataDomainsMetadata', 1, 1, 'C', '0', '0', 'portal:entry:metadata-domains', 'tree', 'admin', NOW()),
  (360846, '数据产品', 360804, 15, 'products', 'portal/workspace/index', '{"target":"metadata-products"}', 'DataProductsMetadata', 1, 1, 'C', '0', '0', 'portal:entry:metadata-products', 'list', 'admin', NOW()),
  (360851, '上下文中心', 360804, 16, 'context', 'portal/workspace/index', '{"target":"metadata-context"}', 'DataContextMetadata', 1, 1, 'C', '0', '0', 'portal:entry:metadata-context', 'documentation', 'admin', NOW()),
  (360852, 'AI 上下文', 360804, 17, 'ai-context', 'portal/workspace/index', '{"target":"metadata-ai-context"}', 'DataAiContextMetadata', 1, 1, 'C', '0', '0', 'portal:entry:metadata-ai-context', 'documentation', 'admin', NOW()),
  (360853, '上下文文章', 360804, 18, 'articles', 'portal/workspace/index', '{"target":"metadata-articles"}', 'DataArticlesMetadata', 1, 1, 'C', '0', '0', 'portal:entry:metadata-articles', 'documentation', 'admin', NOW()),
  (360854, '上下文文档', 360804, 19, 'documents', 'portal/workspace/index', '{"target":"metadata-documents"}', 'DataDocumentsMetadata', 1, 1, 'C', '0', '0', 'portal:entry:metadata-documents', 'documentation', 'admin', NOW()),
  (360855, '上下文记忆', 360804, 20, 'memories', 'portal/workspace/index', '{"target":"metadata-memories"}', 'DataMemoriesMetadata', 1, 1, 'C', '0', '0', 'portal:entry:metadata-memories', 'documentation', 'admin', NOW()),
  (360856, '上下文归档', 360804, 21, 'archive', 'portal/workspace/index', '{"target":"metadata-archive"}', 'DataArchiveMetadata', 1, 1, 'C', '0', '0', 'portal:entry:metadata-archive', 'documentation', 'admin', NOW()),
  (360838, '全局血缘', 360804, 22, 'global-lineage', 'portal/workspace/index', '{"target":"metadata-global-lineage"}', 'DataGlobalLineageMetadata', 1, 1, 'C', '0', '0', 'portal:entry:metadata-global-lineage', 'tree', 'admin', NOW()),
  (360808, '分析报表', 0, 13, 'reports', NULL, '', 'DataReports', 1, 1, 'M', '0', '0', '', 'chart', 'admin', NOW()),
  (360812, '看板管理', 360808, 2, 'workspace', 'portal/workspace/index', '{"target":"report-workspace"}', 'DataReportsWorkspace', 1, 1, 'C', '0', '0', 'portal:entry:report-workspace', 'chart', 'admin', NOW()),
  (360824, '图表管理', 360808, 3, 'charts', 'portal/workspace/index', '{"target":"report-charts"}', 'DataReportsCharts', 1, 1, 'C', '0', '0', 'portal:entry:report-charts', 'chart', 'admin', NOW()),
  (360825, '数据集管理', 360808, 4, 'datasets', 'portal/workspace/index', '{"target":"report-datasets"}', 'DataReportsDatasets', 1, 1, 'C', '0', '0', 'portal:entry:report-datasets', 'list', 'admin', NOW())
ON DUPLICATE KEY UPDATE
  menu_name = VALUES(menu_name),
  parent_id = VALUES(parent_id),
  order_num = VALUES(order_num),
  path = VALUES(path),
  component = VALUES(component),
  query = VALUES(query),
  route_name = VALUES(route_name),
  is_frame = VALUES(is_frame),
  is_cache = VALUES(is_cache),
  menu_type = VALUES(menu_type),
  visible = VALUES(visible),
  status = VALUES(status),
  perms = VALUES(perms),
  icon = VALUES(icon),
  update_by = 'admin',
  update_time = NOW();

COMMIT;

-- 给非超级管理员角色授权门户入口。把 @role_id 换成实际角色后执行；重复执行只会补差集。
-- SET @role_id = 100;
-- INSERT INTO sys_role_menu (role_id, menu_id)
-- SELECT @role_id, m.menu_id
--   FROM sys_menu m
--  WHERE m.menu_id BETWEEN 360801 AND 360857
--    AND NOT EXISTS (SELECT 1 FROM sys_role_menu rm
--                     WHERE rm.role_id = @role_id AND rm.menu_id = m.menu_id);
