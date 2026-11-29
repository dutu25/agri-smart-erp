FROM python:3.10-slim
RUN apt-get update && apt-get install -y libgl1 libglib2.0-0 g++ make && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY services/auth-ekyc-service/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY services/auth-ekyc-service/ .
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"]
