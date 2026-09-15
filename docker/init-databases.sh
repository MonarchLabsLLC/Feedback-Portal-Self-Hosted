#!/bin/sh
set -eu
# New disposable/installer-owned cluster only. Passwords are operator environment
# values, quoted as SQL literals; never log them or run against an existing DB.
psql -v ON_ERROR_STOP=1 --username postgres --dbname postgres \
  --set=portal_password="$PORTAL_DATABASE_PASSWORD" \
  --set=agent_password="$AGENT_DATABASE_PASSWORD" <<'SQL'
CREATE ROLE portal_user LOGIN PASSWORD :'portal_password';
CREATE ROLE agent_user LOGIN PASSWORD :'agent_password';
CREATE DATABASE feedback_portal OWNER portal_user;
CREATE DATABASE feedback_agent_native OWNER agent_user;
REVOKE CONNECT ON DATABASE feedback_portal FROM PUBLIC;
GRANT CONNECT ON DATABASE feedback_portal TO portal_user;
REVOKE CONNECT ON DATABASE feedback_agent_native FROM PUBLIC;
GRANT CONNECT ON DATABASE feedback_agent_native TO agent_user;
SQL
# pgvector installation requires a privileged DB operator. Application migrations
# may then run using the owner role without granting runtime superuser access.
psql -v ON_ERROR_STOP=1 --username postgres --dbname feedback_portal -c 'CREATE EXTENSION IF NOT EXISTS vector'
