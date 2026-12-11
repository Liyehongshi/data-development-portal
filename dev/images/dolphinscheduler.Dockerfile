ARG DOLPHINSCHEDULER_IMAGE=apache/dolphinscheduler-standalone-server:3.4.3
FROM ${DOLPHINSCHEDULER_IMAGE}

# The Worker uses pstree to stop or pause running subprocesses.
RUN apt-get update \
    && apt-get install -y --no-install-recommends psmisc \
    && rm -rf /var/lib/apt/lists/*
