FROM python:3.11-slim
ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    WHISPER_MODEL_DIR=/app/.cache/whisper
WORKDIR /app
# ctranslate2 (faster-whisper) needs libgomp; without it local voice reports
# unavailable in the container while typed mode still works.
RUN apt-get update \
  && apt-get install -y --no-install-recommends libgomp1 \
  && rm -rf /var/lib/apt/lists/*
COPY services/api/requirements.txt requirements.txt
RUN pip install --no-cache-dir -r requirements.txt
COPY services/api /app/services/api
COPY packages /app/packages
COPY apps /app/apps
RUN mkdir -p /app/.cache/whisper
EXPOSE 8000
# The image must serve the real main screen with no .env and no provider keys.
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=5 \
  CMD python -c "import urllib.request,sys; sys.exit(0 if urllib.request.urlopen('http://127.0.0.1:8000/healthz', timeout=3).status == 200 else 1)"
CMD ["uvicorn", "services.api.main:app", "--host", "0.0.0.0", "--port", "8000"]
