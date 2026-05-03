FROM python:3.12-slim

WORKDIR /app
RUN for i in 1 2 3; do apt-get update && apt-get install -y curl && exit 0; echo "apt-get failed (attempt $i), retrying..."; sleep 2; done; exit 1 && rm -rf /var/lib/apt/lists/*

# Make pip downloads more resilient to transient network failures
ENV PIP_DEFAULT_TIMEOUT=300 \
	PIP_RETRIES=5

COPY requirements.txt ./
RUN --mount=type=cache,target=/root/.cache/pip \
	/bin/sh -c 'for i in 1 2 3; do pip install -r requirements.txt && exit 0; echo "pip install failed (attempt $i), retrying..."; sleep 5; done; exit 1'

COPY app ./app

EXPOSE 8100

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8100"]
