import { readFileSync } from 'node:fs'
import { createHmac } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import assert from 'node:assert/strict'

const runtime = readFileSync(new URL('.state/runtime.env', import.meta.url), 'utf8')
const key = runtime.match(/^DEV_MYSQL_PASSWORD=([a-f0-9]+)$/m)?.[1]
assert(key, '请先启动本地开发环境')
const container = 'data-development-portal-dev-doris-fe-1'
const accounts = ['portal_query_alpha', 'portal_query_beta']
const password = name => createHmac('sha256', key).update(name).digest('hex')

function mysql(user, sql, expectedStatus = 0) {
  const secret = user === 'root' ? process.env.DEV_DORIS_ROOT_PASSWORD : password(user)
  const auth = secret ? ['-e', 'MYSQL_PWD=' + secret] : []
  const result = spawnSync('docker', ['exec', '-i', ...auth, container, 'mysql',
    '--host=127.0.0.1', '--port=9030', '--batch', '--skip-column-names', '--user=' + user],
  { input: sql, encoding: 'utf8' })
  if (result.error) throw result.error
  assert.equal(result.status, expectedStatus, `Doris fixture command failed for ${user}, exit ${result.status}`)
  return expectedStatus ? result.stderr : result.stdout.trim()
}

const fixture = `
CREATE DATABASE IF NOT EXISTS portal_workbench_fixture;
CREATE DATABASE IF NOT EXISTS portal_workbench_restricted_fixture;
CREATE TABLE IF NOT EXISTS portal_workbench_restricted_fixture.private_orders (id INT NOT NULL)
  DUPLICATE KEY(id) DISTRIBUTED BY HASH(id) BUCKETS 1 PROPERTIES ("replication_num"="1");
USE portal_workbench_fixture;
DROP TABLE IF EXISTS orders;
DROP TABLE IF EXISTS alpha_only;
DROP TABLE IF EXISTS \`empty-table\`;
CREATE TABLE orders (id INT NOT NULL, amount DECIMAL(20,2), note VARCHAR(50))
  DUPLICATE KEY(id) DISTRIBUTED BY HASH(id) BUCKETS 1 PROPERTIES ("replication_num"="1");
CREATE TABLE alpha_only (id INT NOT NULL)
  DUPLICATE KEY(id) DISTRIBUTED BY HASH(id) BUCKETS 1 PROPERTIES ("replication_num"="1");
CREATE TABLE \`empty-table\` (id INT NOT NULL)
  DUPLICATE KEY(id) DISTRIBUTED BY HASH(id) BUCKETS 1 PROPERTIES ("replication_num"="1");
INSERT INTO orders VALUES (1, 9007199254740993.25, NULL), (2, 2.75, ''), (3, 4.00, '=demo');
INSERT INTO alpha_only VALUES (1);
` + accounts.map(name => `
CREATE USER IF NOT EXISTS '${name}'@'%' IDENTIFIED BY '${password(name)}';
GRANT SELECT_PRIV ON internal.portal_workbench_fixture.orders TO '${name}'@'%';
GRANT SELECT_PRIV ON internal.portal_workbench_fixture.\`empty-table\` TO '${name}'@'%';
`).join('') + `
GRANT SELECT_PRIV ON internal.portal_workbench_fixture.alpha_only TO 'portal_query_alpha'@'%';
`

for (let repeat = 0; repeat < 2; repeat++) {
  mysql('root', fixture)
  for (const name of accounts) {
    assert.match(mysql(name, 'SHOW CATALOGS;'), /\binternal\b/)
    assert.match(mysql(name, 'SHOW DATABASES;'), /portal_workbench_fixture/)
    const tables = mysql(name, 'USE portal_workbench_fixture; SHOW FULL TABLES;')
    assert.match(tables, /\borders\b/)
    assert.equal(tables.includes('alpha_only'), name === accounts[0])
    assert.match(mysql(name, 'USE portal_workbench_fixture; DESC orders;'), /amount\s+DECIMAL/i)
    assert.equal(mysql(name, 'USE portal_workbench_fixture; SELECT COUNT(*), SUM(amount) FROM orders;'), '3\t9007199254741000.00')
    assert.match(mysql(name, 'USE portal_workbench_fixture; EXPLAIN SELECT id FROM orders;'), /PLAN FRAGMENT/)
  }
  assert.match(mysql(accounts[1], 'SELECT id FROM portal_workbench_fixture.alpha_only;', 1), /denied|privilege/i)
}
console.log('Doris fixture verified twice with two read-only accounts')
