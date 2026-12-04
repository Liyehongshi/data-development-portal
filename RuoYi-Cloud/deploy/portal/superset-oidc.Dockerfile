ARG BASE_IMAGE=customer-site/superset:6.1.0-v1
FROM ${BASE_IMAGE}

USER root
RUN uv pip install --no-cache --python /app/.venv/bin/python 'Authlib==1.9.11' \
    && /app/.venv/bin/python -c 'import authlib'
USER superset
