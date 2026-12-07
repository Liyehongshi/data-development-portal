import { Button, Col, Divider, Row, Select } from 'antd';
import React, { useState } from 'react';

import DatabaseIcons from './icon/DatabaseIcons';
import './index.less';
import { useIntl } from '@umijs/max';

interface Group {
  groupName: string;
  datasourceList: { dbType: string }[];
}

interface SearchFilterProps {
  data: Group[];
  selectSource: (dsSource: string, flag: boolean) => void;
}

const SearchFilter: React.FC<SearchFilterProps> = ({ data, selectSource }) => {
  const intl = useIntl();

  const [selectedGroup, setSelectedGroup] = useState<string | null>(null);

  const [usedDataSource] = useState([
    { label: 'MYSQL', value: 'MYSQL' },
    { label: 'ORACLE', value: 'ORACLE' },
    { label: 'PGSQL', value: 'PGSQL' },
  ]);

  const filteredData = data.filter(
    (group) => selectedGroup === null || group.groupName === selectedGroup,
  );
  const typeLabel = intl.formatMessage({
    id: 'pages.datasource.search.type',
    defaultMessage: 'DataSource Type',
  });

  const handleGroupClick = (groupName: string | null) => {
    setSelectedGroup(groupName === selectedGroup ? null : groupName);
  };

  // 计算所有数据源的总数
  const totalDatasourceCount =
    data.reduce((total, group) => total + group.datasourceList.length, 0) || 0;

  return (
    <div>
      <Row>
        <Col span={3}>
          <div style={{ display: 'flex', alignItems: 'center', fontSize: '13px', height: '30px' }}>
            {intl.formatMessage({
              id: 'pages.datasource.filter.commonDb',
              defaultMessage: 'Common DB:',
            })}
          </div>
        </Col>

        {usedDataSource.map((ds, index) => (
          <Col span={7} key={index} style={{ padding: '0px 3px' }}>
            <div className="lf-ds-card" onClick={() => selectSource(ds?.value, true)}>
              <div className="lf-ds-logo">
                <DatabaseIcons dbType={ds.label} width={''} height={''} />
              </div>
              <div>{ds?.label}</div>
            </div>
          </Col>
        ))}
      </Row>

      <div style={{ marginBottom: 8 }}>
        <Button
          type={selectedGroup === null ? 'primary' : 'default'}
          style={{
            marginRight: 8,
            fontSize: 12,
            marginBottom: 8,
            borderRadius: 4,
            padding: '4px 8px',
          }}
          onClick={() => handleGroupClick(null)}
          size="small"
        >
          {intl.formatMessage({
            id: 'pages.datasource.filter.all',
            defaultMessage: 'All',
          })}
          ( {totalDatasourceCount} )
        </Button>

        {data.map((group) => (
          <Button
            key={group.groupName}
            type={selectedGroup === group.groupName ? 'primary' : 'default'}
            style={{
              marginRight: 8,
              marginBottom: 8,
              borderRadius: 4,
              fontSize: 12,
              padding: '4px 8px',
            }}
            size="small"
            onClick={() => handleGroupClick(group.groupName)}
          >
            {group.groupName}( {group.datasourceList.length} )
          </Button>
        ))}
      </div>

      <Select
        aria-label={typeLabel}
        placeholder={typeLabel}
        showSearch
        style={{ width: '100%' }}
        options={data.flatMap(({ datasourceList }) =>
          datasourceList.map(({ dbType }) => ({ value: dbType, label: dbType })),
        )}
        onChange={(dbType) => selectSource(dbType, true)}
      />

      <Divider style={{ margin: '16px 0' }} />

      <Row>
        {filteredData &&
          filteredData.map((group, index) =>
            group.datasourceList.map((ds) => (
              <Col span={8} key={`${index}-${ds.dbType}`} style={{ padding: '0px 4px' }}>
                <div className="lf-ds-card" onClick={() => selectSource(ds?.dbType, true)}>
                  <div className="lf-ds-logo">
                    <DatabaseIcons dbType={ds.dbType} width={''} height={''} />
                  </div>
                  <div>{ds?.dbType}</div>
                </div>
              </Col>
            )),
          )}
      </Row>
    </div>
  );
};

export default SearchFilter;
