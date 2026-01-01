# Dandee Password Reset Page

A standalone HTML page for handling password reset via email for the Dandee Capacitor app.

## Features

- 🔒 Secure password reset through Supabase authentication
- 📱 Mobile-first responsive design
- 🎨 Matches Dandee brand styling (purple gradient theme)
- ✅ Real-time password validation
- 👁️ Password visibility toggle
- 🔄 Automatic redirect to mobile app via deep links
- ⚡ No build process required - pure HTML/CSS/JS

## How It Works

1. User requests password reset from Dandee app
2. Supabase sends email with reset link
3. User clicks link → opens this page
4. Page validates session and allows password update
5. After successful reset → deep link opens Dandee app
6. User can log in with new password

## Deployment

See [DEPLOY_RESET_PASSWORD_PAGE.md](../DEPLOY_RESET_PASSWORD_PAGE.md) for step-by-step deployment instructions.

Quick deploy to GitHub Pages:
1. Upload `index.html` to a public GitHub repository
2. Enable GitHub Pages in repository settings
3. Update Supabase redirect URLs with your GitHub Pages URL

## Files

- `index.html` - Complete standalone reset password page

## Configuration

The page is pre-configured with Dandee's Supabase credentials:
- Supabase URL: `https://ztvrjnborprzzbeilicr.supabase.co`
- Uses Supabase JS SDK v2 (loaded via CDN)
- Deep link scheme: `dandee://auth/password-reset`

## Password Requirements

- Minimum 8 characters
- Must match confirmation field
- Real-time validation feedback

## Browser Support

- Modern browsers (Chrome, Safari, Firefox, Edge)
- Mobile browsers (iOS Safari, Chrome Mobile)
- Requires JavaScript enabled
- Requires localStorage support

## Security

- Session validation before allowing password reset
- PKCE authentication flow
- HTTPS required in production
- Token expiration handling
- No password storage or transmission except through Supabase SDK

## Deep Link Integration

After successful password reset, the page attempts to open the Dandee app using:
```
dandee://auth/password-reset
```

This is handled by the app's deep link handler (`useDeepLink` hook).

## Styling

The page uses the same design language as Dandee:
- Purple gradient background (#667eea → #764ba2)
- Rounded corners and modern UI elements
- Home emoji (🏠) as logo
- Smooth animations and transitions

## License

Copyright © 2025 Dandee. All rights reserved.
