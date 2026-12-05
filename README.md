# 🎁 Kris Kindle

A small Kris Kindle (Secret Santa) app for the family. No accounts, no server, nothing stored online.

## How to use it

1. Open the site and fill in the event name, budget and exchange date.
2. Add everyone taking part (up to 20). You can add a gift-idea note for anyone.
3. Add any pairs who shouldn't draw each other (couples, same house).
4. Tap **Draw names**. Nobody, not even you, sees the results.
5. **Save a sealed backup** with a passphrase. It's kept on your device and downloaded as `kris-kindle-backup.json`.
6. Send each person their own link with **WhatsApp**, **Share** or **Copy link**.

Each person opens their link, taps the gift, and sees who they're buying for, plus the budget, date and any gift ideas.

**Lost link?** Go to *Resend a lost link*, enter your backup passphrase (on another device, load the backup file first), and send that person's link again. Matches stay hidden.

## How it works

- Each person's match lives in the `#…` part of their link. Browsers never send that part to the web server, so it never reaches GitHub.
- The link is lightly scrambled so the name can't be read at a glance. That's fine for a family game, but it isn't strong security.
- The backup is encrypted in the browser with AES-GCM, using a key made from your passphrase (PBKDF2).
- Files: `index.html`, `style.css`, `app.js`. There's no build step.
