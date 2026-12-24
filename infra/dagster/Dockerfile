FROM python:3.11-slim
WORKDIR /opt/dagster/app

COPY pyproject.toml ./
COPY qbitx_dagster ./qbitx_dagster
RUN pip install --no-cache-dir -e .

EXPOSE 3001
CMD ["dagster-webserver", "-h", "0.0.0.0", "-p", "3001", "-m", "qbitx_dagster.definitions"]
