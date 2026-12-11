#!/bin/sh
set -eu

case "${SCHEDULER_DB_PASSWORD:-}" in
    ''|*[!0-9a-f]*) echo "Invalid DolphinScheduler development database password" >&2; exit 1 ;;
esac

mysql_root() {
    mysql -h mysql -u root --default-character-set=utf8mb4 --batch --skip-column-names "$@"
}

schema=/dolphinscheduler_mysql.sql
expected_tables=$(grep -c '^CREATE TABLE ' "$schema")
test "$expected_tables" -gt 0

mysql_root -e "CREATE DATABASE IF NOT EXISTS dolphinscheduler CHARACTER SET utf8mb4 COLLATE utf8mb4_bin"
table_count() {
    mysql_root -e "SELECT COUNT(*) FROM information_schema.tables
      WHERE table_schema='dolphinscheduler' AND table_type='BASE TABLE'"
}

if [ "$(table_count)" -eq 0 ]; then
    # The upstream schema is destructive when replayed. Initialize an empty database using only additive DDL.
    sed -e '/^DROP TABLE IF EXISTS /d' -e 's/^CREATE TABLE /CREATE TABLE IF NOT EXISTS /' "$schema" |
        mysql_root dolphinscheduler
fi

if [ "$(table_count)" -lt "$expected_tables" ] ||
    [ "$(mysql_root dolphinscheduler -e 'SELECT version FROM t_ds_version WHERE id=1')" != '3.4.3' ]; then
    echo "DolphinScheduler metadata schema is incomplete or has a different version; existing data was kept." >&2
    exit 1
fi

# Disable the bundled default password, including when retrying after a failed initialization.
# Keep the account ID for the portal's OIDC mapping and preserve custom passwords.
mysql_root dolphinscheduler -e "UPDATE t_ds_user SET user_password=MD5(CONCAT(UUID(), UUID()))
  WHERE id=1 AND user_name='admin' AND user_password='7ad2410b2f4c074479a8937a28a22b8f'"

mysql_root <<SQL
CREATE USER IF NOT EXISTS 'dolphinscheduler'@'%' IDENTIFIED BY '$SCHEDULER_DB_PASSWORD';
GRANT SELECT, INSERT, UPDATE, DELETE ON dolphinscheduler.* TO 'dolphinscheduler'@'%';
SQL
