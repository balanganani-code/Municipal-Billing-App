To load the sql with test data:

1. Deploy the load_sql.zip to the web app
2. Connect to SSH
3. Run below commands in shell

cd /home/site/wwwroot
tar --zstd -xf output.tar.zst
source antenv/bin/activate
python --version
python -c "import psycopg; print(psycopg.__version__)"
python setup_database.py