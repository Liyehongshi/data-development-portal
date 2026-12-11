ARG DOLPHINSCHEDULER_IMAGE=apache/dolphinscheduler-standalone-server:3.4.3
FROM ${DOLPHINSCHEDULER_IMAGE}

# Match the DolphinScheduler 3.4.3 BOM. The upstream image omits Connector/J.
ADD --checksum=sha256:e2a3b2fc726a1ac64e998585db86b30fa8bf3f706195b78bb77c5f99bf877bd9 https://repo.maven.apache.org/maven2/com/mysql/mysql-connector-j/8.0.33/mysql-connector-j-8.0.33.jar /opt/dolphinscheduler/standalone-server/libs/mysql-connector-j-8.0.33.jar

# The Worker uses pstree to stop or pause running subprocesses.
RUN apt-get update \
    && apt-get install -y --no-install-recommends psmisc \
    && rm -rf /var/lib/apt/lists/*
