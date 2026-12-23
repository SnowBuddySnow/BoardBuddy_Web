# Member app links and notifications

Use the existing web host for each profile. Staging uses stg.boardbuddy.kr and production uses www.boardbuddy.kr. Only the dedicated paths /app/home, /app/book, /app/stays, /app/me and /app/notifications select member screens. Without the app, Vercel redirects to the corresponding web view. The authentication callback remains on the profile-specific custom scheme.

1. Set APP_LINKS_ID to the signed bundle/package ID including any environment suffix in the web build. Set APP_LINKS_TEAM_ID to the Apple team identifier and/or APP_LINKS_SHA256 to the colon-delimited Android **app signing** certificate fingerprint. Use separate values per environment. The build emits no association files when unconfigured.
2. Verify an HTTPS 200 with JSON directly at /.well-known/apple-app-site-association and /.well-known/assetlinks.json for the configured platforms. Check that app identifiers match the signed build. Enable Associated Domains for iOS and set APP_LINKS_ENABLED=true in the matching staging or production EAS build. Rebuild after changing entitlements.
3. Open each HTTPS link from a different app on a signed device. Test signed out and signed in. Check the browser fallback without the app. Confirm a cold and warm notification tap opens only the current member's inbox, and maintenance and required-update screens still take precedence.
4. To disable, turn off APP_LINKS_ENABLED for new builds and remove the web association settings. Installed devices may cache associations.

Run `pnpm --filter @boardbuddy/web exec vitest run scripts/app-links.test.mjs` from the workspace root. The push sender uses only the route value `notifications`. The app never launches a URL from a push payload.
