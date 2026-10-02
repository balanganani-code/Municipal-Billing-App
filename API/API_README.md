To test APIs locally:

cd /home/site/wwwroot
tar --zstd -xf output.tar.zst
source antenv/bin/activate
python -c "import api_main; print(api_main.app)"
uvicorn api_main:app --host 0.0.0.0 --port 8001

in a new SSH console:
curl  http://127.0.0.1:8001/endpoint