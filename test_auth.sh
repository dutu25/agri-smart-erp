#!/bin/bash
# Test command to check auth header
curl -v -H "Authorization: Bearer test_token" http://localhost:8083/api/finance/dashboard/summary
