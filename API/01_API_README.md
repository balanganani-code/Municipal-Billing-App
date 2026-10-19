To test APIs locally:

cd /home/site/wwwroot
tar --zstd -xf output.tar.zst
uvicorn api_main:app --host 0.0.0.0 --port 8001

in a new SSH console:
curl  http://127.0.0.1:8001/endpoint



Deploy for prod:
Startup command:
    -python -m uvicorn api_main:app --host 0.0.0.0 --port 8000