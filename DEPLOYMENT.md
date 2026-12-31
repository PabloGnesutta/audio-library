# Deployment

at root:
    npm i && npm run build

/packages/backend:
    cp .env.example .env
    fill in variables
    pm2 start ecosystem.config.js

nginx:
    the rate limits on /api/auth/* count by client IP, so the location that proxies to the app needs:
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    without it all visitors share one limit: 10 failed logins by anyone block login for everybody for 15 minutes
    if there is a CDN in front of nginx (e.g. Cloudflare), also set TRUST_PROXY=2 in .env

automatic deploys:
    every push to main runs the tests and the build on GitHub, and only deploys if they pass (.github/workflows)
    the server deploys the commit that was tested, and drops its own changes to package-lock.json first
    any other uncommitted change on the server to a file in the push still makes the deploy fail
