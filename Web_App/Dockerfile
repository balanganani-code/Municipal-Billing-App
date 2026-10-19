FROM python:3.12-slim
WORKDIR /app
COPY server/requirements.txt server/requirements.txt
RUN pip install --no-cache-dir -r server/requirements.txt
COPY server server
COPY docs/AZURE-SUPPLIED-OPENAPI.json docs/AZURE-SUPPLIED-OPENAPI.json
COPY src/domain/azure-contract.json src/domain/azure-contract.json
COPY htdocs htdocs
ENV APP_ENV=production
EXPOSE 8000
CMD ["python", "-m", "uvicorn", "main:app", "--app-dir", "server", "--host", "0.0.0.0", "--port", "8000"]
