# Release instructions

- Keep account names, subdomains and tokens out of application code. Use the local Git settings described in the README for deployment.
- In a checkout configured with `sardine.workersSubdomain`, run the checks, commit and use `npm run release` for each delivery push. Check the live public lab and authenticated agent after deployment. Report any partial deployment.
- In an unconfigured clone, do not infer a production account from the default Cloudflare login.
