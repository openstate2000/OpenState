# Importer CLI. Not a long-running service: run it with
#   docker compose -f docker-compose.prod.yml run --rm importer <command>
FROM python:3.12-slim
WORKDIR /repo/importer
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 OPENSTATE_REPO_ROOT=/repo
COPY pyproject.toml ./
COPY openstate_importer ./openstate_importer
RUN pip install --no-cache-dir .
# data/ (manifest, control totals, glossary, raw files) is mounted at /repo/data.
WORKDIR /repo
ENTRYPOINT ["openstate-importer"]
