FROM python:3.12-slim
WORKDIR /app
ENV PYTHONUNBUFFERED=1 PIP_DISABLE_PIP_VERSION_CHECK=1
COPY backend/requirements*.txt backend/
ARG WITH_SENTENCE_TRANSFORMERS=0
RUN pip install --no-cache-dir -r backend/requirements-postgres.txt && \
    if [ "$WITH_SENTENCE_TRANSFORMERS" = "1" ]; then pip install --no-cache-dir -r backend/requirements-model.txt; fi
COPY backend backend
COPY research research
EXPOSE 8000
CMD ["python", "-m", "uvicorn", "backend.api:app", "--host", "0.0.0.0", "--port", "8000"]
