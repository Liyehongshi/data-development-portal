ARG BASE_IMAGE=apache/superset:6.1.0
FROM ${BASE_IMAGE}
USER root
RUN apt-get update \
    && apt-get install -y --no-install-recommends build-essential default-libmysqlclient-dev pkg-config \
    && uv pip install --python /app/.venv/bin/python 'Authlib==1.9.11' 'pydoris==1.1.0' \
    && rm -rf /var/lib/apt/lists/*
USER superset
