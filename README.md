# Dandee Password Reset Page

A standalone HTML page for handling password reset via email for the Dandee app. It is published with GitHub Pages from the `main` branch.

## Must go live with the email template

Reset links only work for everyone when the Supabase **Reset password** email template points straight at this page:

```
https://dandeeapp.github.io/dandee-reset-password/?token_hash={{ .TokenHash }}&type=recovery
```

Change that template at the same moment this page is published. If the email still uses the default confirmation link, people get a `?code=` link. This page cannot finish those links, because the code verifier lives in the app, not on this site. The page will show a message asking them to request a new reset email.

## Features

- Password reset through Supabase Auth
- Mobile-first layout, using the Dandee purple gradient
- Live password checklist (at least 8 characters, and the two fields match)
- Show or hide each password
- The new password cannot be placed in the address bar, even if JavaScript fails
- No build step

## How it works

1. Someone requests a password reset from the Dandee app.
2. Supabase sends an email. The template link should use `token_hash` and `type=recovery` (see above).
3. They open the link on this page.
4. The page reads the link, removes it from the address bar, and checks it.
5. They choose a new password. The page saves it, then forgets the recovery sign-in in this browser only.
6. They open the Dandee app and sign in with the new password. This page does not redirect into the app.

The page also accepts an older `#access_token` recovery link. A `?code=` link only works if this browser already has the matching verifier, which it normally does not.

## Files

- `index.html` - the whole page (HTML, CSS, and script)
- `vendor/supabase-js-2.120.0.umd.js` - pinned Supabase client (version 2.120.0)
- `vendor/supabase-js-2.120.0.LICENSE` - MIT license for that library

## Configuration

The page is pre-configured with Dandee's public Supabase URL and the public anon key:

- Supabase URL: `https://ztvrjnborprzzbeilicr.supabase.co`
- Supabase JS is the vendored 2.120.0 file above. Do not switch it back to the unpinned `@2` CDN address.

The minimum password length on the page is 8, the same as the app. If the Supabase Auth setting is higher, raise `MIN_LEN` in `index.html` to match.

## Password requirements

- At least 8 characters
- Both fields must match
- Hints update as you type

## Browser support

- Current Chrome, Safari, Firefox, and Edge
- Mobile browsers (iOS Safari, Chrome)
- JavaScript is required. Without it, the page explains that and the button stays disabled.
- localStorage is used for the recovery sign-in until the password is saved

## Security

- The form uses `method="post"` and the password fields have no `name`, so a submit cannot put the password in the URL.
- The page sends `no-referrer`.
- The email link is removed from the address bar as soon as the script starts.
- The library is pinned. Nothing is loaded from a third-party CDN.
- Only the public anon key is on the page. Do not add a service key or any other secret.

## Styling

The page uses the same design language as Dandee:

- Purple gradient background (#667eea → #764ba2)
- Rounded corners
- Home emoji (🏠) as the logo

## License

Copyright © 2025 Dandee. All rights reserved.

The vendored Supabase client is MIT licensed. See `vendor/supabase-js-2.120.0.LICENSE`.
