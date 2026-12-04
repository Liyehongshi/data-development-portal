import os

SECRET_KEY = os.environ["DEV_SUPERSET_SECRET"]
SQLALCHEMY_DATABASE_URI = "sqlite:////app/superset_home/superset.db?check_same_thread=false"
ENABLE_PROXY_FIX = True
