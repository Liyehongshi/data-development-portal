package org.apache.seatunnel.admin.service.impl;

import com.alibaba.fastjson.JSONArray;
import com.alibaba.fastjson.JSONObject;
import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.extension.service.impl.ServiceImpl;
import org.apache.commons.lang3.StringUtils;
import org.apache.seatunnel.admin.dao.DatasourcePluginConfigMapper;
import org.apache.seatunnel.admin.service.DatasourcePluginService;
import org.apache.seatunnel.admin.service.KafkaReader;
import org.apache.seatunnel.communal.BaseConnectionParam;
import org.apache.seatunnel.communal.DbType;
import org.apache.seatunnel.communal.bean.po.DataSourcePluginConfigPO;
import org.apache.seatunnel.communal.form.*;
import org.apache.seatunnel.plugin.datasource.api.jdbc.DataSourceProcessor;
import org.apache.seatunnel.plugin.datasource.api.utils.DataSourceUtils;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

@Service
public class DatasourcePluginServiceImpl
        extends ServiceImpl<DatasourcePluginConfigMapper, DataSourcePluginConfigPO>
        implements DatasourcePluginService {

    @Override
    public PluginConfigResponse getPluginConfig(String pluginType) {
        if (StringUtils.isBlank(pluginType)) {
            throw new IllegalArgumentException("Plugin type must not be empty");
        }
        if (DbType.KAFKA.name().equalsIgnoreCase(pluginType)) {
            FormFieldConfig broker = new FormFieldConfig();
            broker.setKey("bootstrapServers");
            broker.setLabel("Broker 地址");
            broker.setPlaceholder("kafka:9092,broker2:9092");
            broker.setType(FieldType.INPUT);
            Rule required = new Rule();
            required.setRequired(true);
            required.setMessage("请输入 Kafka Broker 地址，例如 kafka:9092");
            broker.setRules(List.of(required));

            FormFieldConfig protocol = new FormFieldConfig();
            protocol.setKey("securityProtocol");
            protocol.setLabel("安全协议");
            protocol.setType(FieldType.SELECT);
            protocol.setPlaceholder("PLAINTEXT");
            protocol.setDefaultValue(KafkaReader.Protocol.PLAINTEXT.name());
            protocol.setOptions(Arrays.stream(KafkaReader.Protocol.values()).map(value -> {
                Option option = new Option();
                option.setLabel(value == KafkaReader.Protocol.PLAINTEXT
                        ? "PLAINTEXT（无认证）"
                        : "SSL（JVM TrustStore）");
                option.setValue(value.name());
                return option;
            }).toList());

            FormFieldConfig topic = field("topic", "默认 Topic", FieldType.INPUT,
                    "例如 orders", false, null);
            topic.setPlaceholder("可选，例如 orders");

            FormFieldConfig consumerGroup = field("consumerGroup", "消费组", FieldType.INPUT,
                    "例如 seatunnel-web-consumer", false, null);
            consumerGroup.setDefaultValue("seatunnel-web-consumer");

            FormFieldConfig startMode = field("startMode", "起始位点", FieldType.SELECT,
                    null, false, null);
            startMode.setDefaultValue("group_offsets");
            startMode.setOptions(List.of(
                    option("消费组位点 group_offsets", "group_offsets"),
                    option("最早位点 earliest", "earliest"),
                    option("最新位点 latest", "latest")));

            FormFieldConfig format = field("format", "消息格式", FieldType.SELECT,
                    null, false, null);
            format.setDefaultValue("json");
            format.setOptions(List.of(
                    option("JSON", "json"),
                    option("Text", "text")));

            FormFieldConfig checkpoint = field("commitOnCheckpoint", "Checkpoint 提交位点",
                    FieldType.SWITCH, null, false, null);
            checkpoint.setDefaultValue(true);

            PluginConfigResponse response = new PluginConfigResponse();
            response.setPluginType(DbType.KAFKA);
            response.setFormFields(List.of(
                    broker, protocol, topic, consumerGroup, startMode, format, checkpoint));
            return response;
        }
        if (DbType.MONGO.name().equalsIgnoreCase(pluginType)) {
            FormFieldConfig uri = field("uri", "MongoDB Connection String", FieldType.INPUT,
                    "mongodb://user:password@mongo:27017/?authSource=admin&replicaSet=rs0",
                    true, "请输入 MongoDB URI");
            FormFieldConfig database = field("database", "认证数据库 / 业务数据库", FieldType.INPUT,
                    "test_db", true, "请输入 MongoDB 数据库名称");
            PluginConfigResponse response = new PluginConfigResponse();
            response.setPluginType(DbType.MONGO);
            response.setFormFields(List.of(uri, database));
            return response;
        }
        if (DbType.REDIS.name().equalsIgnoreCase(pluginType)) {
            FormFieldConfig mode = field("mode", "部署模式", FieldType.SELECT, null, true,
                    "请选择 Redis 部署模式");
            mode.setDefaultValue("SINGLE");
            mode.setOptions(List.of(option("单节点", "SINGLE"), option("Cluster", "CLUSTER")));
            FormFieldConfig host = field("host", "主机地址（SINGLE）", FieldType.INPUT,
                    "redis 或 redis.example.com", false,
                    "请输入 Redis 主机地址");
            host.setDefaultValue("localhost");
            FormFieldConfig port = field("port", "端口（SINGLE）", FieldType.NUMBER, "6379", true,
                    "请输入 Redis 端口");
            port.setDefaultValue(6379);
            FormFieldConfig user = field("user", "ACL 用户名", FieldType.INPUT, "可选", false, null);
            FormFieldConfig auth = field("auth", "密码 / ACL Secret", FieldType.PASSWORD, "可选",
                    false, null);
            FormFieldConfig dbNum = field("dbNum", "数据库编号（SINGLE）", FieldType.NUMBER, "0",
                    false, null);
            dbNum.setDefaultValue(0);
            FormFieldConfig nodes = field("nodes", "Cluster 节点列表", FieldType.TEXTAREA,
                    "redis-1:6379\nredis-2:6379\nredis-3:6379", false, null);
            PluginConfigResponse response = new PluginConfigResponse();
            response.setPluginType(DbType.REDIS);
            response.setFormFields(List.of(mode, host, port, user, auth, dbNum, nodes));
            return response;
        }

        LambdaQueryWrapper<DataSourcePluginConfigPO> wrapper = new LambdaQueryWrapper<>();
        wrapper.eq(DataSourcePluginConfigPO::getPluginType, pluginType);

        DataSourcePluginConfigPO config = this.getOne(wrapper);
        if (config == null) {
            DbType dbType = DbType.valueOf(pluginType.toUpperCase());
            DataSourceProcessor processor = DataSourceUtils.getDatasourceProcessor(dbType);
            PluginConfigResponse response = new PluginConfigResponse();
            response.setPluginType(dbType);
            response.setFormFields(optimizeJdbcForm(dbType, processor.generateFormFields()));
            return response;
        }

        JSONObject schema = JSONObject.parseObject(config.getConfigSchema());
        List<FormFieldConfig> formFields = parseConfigSchema(schema);
        formFields = optimizeJdbcForm(DbType.valueOf(pluginType.toUpperCase()), formFields);

        PluginConfigResponse response = new PluginConfigResponse();
        response.setPluginType(config.getPluginType());
        response.setFormFields(formFields);
        return response;
    }

    private List<FormFieldConfig> optimizeJdbcForm(DbType dbType, List<FormFieldConfig> fields) {
        for (FormFieldConfig field : fields) {
            if (field.getKey() == null) {
                continue;
            }
            switch (field.getKey()) {
                case "host" -> {
                    field.setLabel("主机地址");
                    field.setPlaceholder("localhost 或数据库域名");
                    if (field.getDefaultValue() == null) {
                        field.setDefaultValue("localhost");
                    }
                }
                case "port" -> {
                    field.setLabel("端口号");
                    field.setType(FieldType.NUMBER);
                    if (dbType == DbType.DORIS || dbType == DbType.STARROCKS
                            || field.getDefaultValue() == null) {
                        field.setDefaultValue(defaultPort(dbType));
                    }
                    field.setPlaceholder(String.valueOf(defaultPort(dbType)));
                }
                case "database" -> {
                    field.setLabel(dbType == DbType.ORACLE ? "服务名 / SID" : "数据库名称");
                    field.setPlaceholder(dbType == DbType.ORACLE
                            ? "例如 ORCL 或 ORCLPDB1"
                            : dbType == DbType.SQLSERVER ? "例如 master" : "例如 test_db");
                }
                case "user" -> {
                    field.setLabel("用户名");
                    field.setPlaceholder("数据库用户名");
                }
                case "password" -> {
                    field.setLabel("密码");
                    field.setPlaceholder("数据库密码");
                }
                case "driverLocation" -> {
                    field.setLabel("JDBC 驱动文件");
                    field.setPlaceholder("jdbc-drivers 目录下的驱动文件名");
                    field.setHidden(defaultDriverLocation(dbType) != null);
                    if (field.getDefaultValue() == null && defaultDriverLocation(dbType) != null) {
                        field.setDefaultValue(defaultDriverLocation(dbType));
                    }
                }
                case "other" -> {
                    field.setLabel("JDBC 连接参数");
                    field.setPlaceholder("useSSL=false\nallowPublicKeyRetrieval=true");
                    field.setHidden(true);
                    if (field.getType() == null) {
                        field.setType(FieldType.CUSTOM_SELECT);
                    }
                }
                default -> {
                }
            }
        }
        return fields;
    }

    private int defaultPort(DbType dbType) {
        return switch (dbType) {
            case MYSQL -> 3306;
            case PGSQL -> 5432;
            case ORACLE -> 1521;
            case DORIS, STARROCKS -> 9030;
            case CLICKHOUSE -> 8123;
            case SQLSERVER -> 1433;
            default -> 0;
        };
    }

    private String defaultDriverLocation(DbType dbType) {
        return switch (dbType) {
            case MYSQL, DORIS, STARROCKS -> "mysql-connector-java-8.0.29.jar";
            case CLICKHOUSE -> "clickhouse-jdbc-0.3.2-patch11.jar";
            case SQLSERVER -> "mssql-jdbc-9.2.1.jre8.jar";
            default -> null;
        };
    }

    @Override
    public void installPlugin(String pluginType) {
        DbType dbType;
        try {
            dbType = DbType.valueOf(pluginType.toUpperCase());
        } catch (Exception e) {
            throw new IllegalArgumentException("Unknown pluginType: " + pluginType);
        }
        if (dbType == DbType.KAFKA || dbType == DbType.MONGO || dbType == DbType.REDIS) {
            return;
        }

        LambdaQueryWrapper<DataSourcePluginConfigPO> wrapper = new LambdaQueryWrapper<>();
        wrapper.eq(DataSourcePluginConfigPO::getPluginType, dbType);
        DataSourcePluginConfigPO exist = this.getOne(wrapper);
        if (exist != null) {
            return;
        }

        DataSourceProcessor processor =
                DataSourceUtils.getDatasourceProcessor(dbType);
        List<FormFieldConfig> fields = processor.generateFormFields();

        JSONObject schema = new JSONObject();
        schema.put("fields", fields);

        DataSourcePluginConfigPO po = new DataSourcePluginConfigPO();
        po.setPluginType(dbType);
        po.setConfigSchema(schema.toJSONString());
        po.initInsert();
        this.save(po);
    }

    /**
     * Parse JSON schema to form field configurations.
     */
    private List<FormFieldConfig> parseConfigSchema(JSONObject schema) {
        if (schema == null) {
            throw new IllegalArgumentException("Config schema must not be null");
        }

        JSONArray fields = schema.getJSONArray("fields");
        if (fields == null || fields.isEmpty()) {
            return new ArrayList<>();
        }

        List<FormFieldConfig> formFields = new ArrayList<>(fields.size());
        for (int i = 0; i < fields.size(); i++) {
            JSONObject fieldJson = fields.getJSONObject(i);
            formFields.add(parseField(fieldJson));
        }
        return formFields;
    }

    /**
     * Parse a single field definition.
     */
    private FormFieldConfig parseField(JSONObject fieldJson) {
        FormFieldConfig field = new FormFieldConfig();

        field.setKey(fieldJson.getString("key"));
        field.setLabel(fieldJson.getString("label"));
        field.setType(parseFieldType(fieldJson));
        field.setPlaceholder(fieldJson.getString("placeholder"));
        field.setDefaultValue(fieldJson.get("defaultValue"));
        field.setHidden(fieldJson.getBooleanValue("hidden"));

        if (FieldType.SELECT.equals(field.getType())) {
            field.setOptions(parseOptions(fieldJson.getJSONArray("options")));
        }

        field.setRules(parseRules(fieldJson.getJSONArray("rules")));
        return field;
    }

    /**
     * Parse field type safely.
     */
    private FieldType parseFieldType(JSONObject fieldJson) {
        String type = fieldJson.getString("type");
        if (StringUtils.isBlank(type)) {
            throw new IllegalArgumentException("Field type must not be empty");
        }
        return FieldType.valueOf(type.toUpperCase());
    }

    /**
     * Parse select options.
     */
    private List<Option> parseOptions(JSONArray optionsJson) {
        if (optionsJson == null || optionsJson.isEmpty()) {
            return new ArrayList<>();
        }

        List<Option> options = new ArrayList<>(optionsJson.size());
        for (int i = 0; i < optionsJson.size(); i++) {
            JSONObject opt = optionsJson.getJSONObject(i);
            Option option = new Option();
            option.setLabel(opt.getString("label"));
            option.setValue(opt.get("value"));
            options.add(option);
        }
        return options;
    }

    /**
     * Parse validation rules.
     */
    private List<Rule> parseRules(JSONArray rulesJson) {
        if (rulesJson == null || rulesJson.isEmpty()) {
            return new ArrayList<>();
        }

        List<Rule> rules = new ArrayList<>(rulesJson.size());
        for (int i = 0; i < rulesJson.size(); i++) {
            JSONObject ruleJson = rulesJson.getJSONObject(i);
            Rule rule = new Rule();
            rule.setPattern(ruleJson.getString("pattern"));
            rule.setMessage(ruleJson.getString("message"));
            rule.setMin(ruleJson.getInteger("min"));
            rule.setMax(ruleJson.getInteger("max"));
            rule.setRequired(ruleJson.getBoolean("required"));
            rules.add(rule);
        }
        return rules;
    }

    private FormFieldConfig field(String key, String label, FieldType type, String placeholder,
            boolean required, String message) {
        FormFieldConfig field = new FormFieldConfig();
        field.setKey(key);
        field.setLabel(label);
        field.setType(type);
        field.setPlaceholder(placeholder);
        if (required) {
            Rule rule = new Rule();
            rule.setRequired(true);
            rule.setMessage(message);
            field.setRules(List.of(rule));
        }
        return field;
    }

    private Option option(String label, Object value) {
        Option option = new Option();
        option.setLabel(label);
        option.setValue(value);
        return option;
    }
}
