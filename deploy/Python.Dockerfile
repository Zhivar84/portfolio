ARG BASE_IMAGE=python:3.12-slim
FROM ${BASE_IMAGE}
WORKDIR /app
COPY requirements.txt .
RUN --mount=type=secret,id=trust,target=/etc/ssl/certs/ca-certificates.crt pip install --no-cache-dir -r requirements.txt
COPY *.py login.html ./
COPY src/ src/
RUN --mount=type=secret,id=trust,target=/etc/ssl/certs/ca-certificates.crt python build.py && pip install --no-cache-dir httpx==0.29.0 && python -m unittest -q && chmod -R a+rX /app
ENV PYTHONDONTWRITEBYTECODE=1 DATA_DIR=/data
USER 10001:10001
CMD ["python","-m","uvicorn","server:app","--host","0.0.0.0","--port","8000","--workers","1","--no-proxy-headers"]
