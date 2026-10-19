# Superseded integration status

The previous supplied-API-only integration was blocked by missing authentication settings and CORS. This revision adds a separate runnable backend with username/password sessions and missing project endpoints.

See README.md and BACKEND-DEPLOYMENT.md for current operation. The remote Azure API has not been modified. Its original contract is preserved in AZURE-SUPPLIED-OPENAPI.json. New sessions and records belong to this backend; they are not silently sent to the old service.
