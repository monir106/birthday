# Nijju Birthday Surprise

Premium mobile-responsive birthday website with:
- Server-time unlock on 6 August 2026 at 12:00 AM IST
- Hinglish + English birthday wish
- Confetti, animated cake, candles and gifts
- Typed reply form
- Up to 60-second voice reply
- Supabase database, private storage and admin dashboard
- No-index privacy tags

## 1. Create Supabase project
Create a free Supabase project. Open SQL Editor and run `supabase-setup.sql`.

## 2. Create admin account
In Supabase > Authentication > Users, create a user with:
`mohitkumar6396105@gmail.com`
and set a strong password.

## 3. Configure keys
Open `config.js` and replace:
- `PASTE_YOUR_SUPABASE_PROJECT_URL`
- `PASTE_YOUR_SUPABASE_ANON_KEY`

These values are in Supabase > Project Settings > API.

## 4. Add music (optional)
Place a royalty-free MP3 at:
`assets/birthday-instrumental.mp3`
The site still works without music.

## 5. Test
Before the unlock time, the countdown page appears. To test the full website temporarily, change `unlockAt` in `config.js` to an earlier ISO date, then restore it to:
`2026-08-06T00:00:00+05:30`

## 6. Host
Upload all files to Netlify, Vercel, Cloudflare Pages or GitHub Pages. For microphone recording, HTTPS hosting is required.

## Admin dashboard
Open `/admin.html`, sign in using the configured admin account, and view typed and voice replies.

## Important privacy note
No website can guarantee that only one intended person opens a shared link. Keep the link private. Supabase Row Level Security protects stored replies and voice notes from public reading.


## Owner Preview Mode

Normal visitors should open the regular website URL. They will see the countdown until 6 August 2026, 12:00 AM IST.

To preview the full website early, add `?preview=1` to the website URL. Example:

`https://your-site.netlify.app/?preview=1`

Preview password: `Mohit@0608`

This is client-side preview protection suitable for private testing, not high-security authentication.


## Birthday Music
The provided birthday song is included at `assets/happy-birthday.mp3`. It starts when the surprise is opened. The top-right music button pauses or resumes it. Browsers may block music until the visitor taps a button; the Open Surprise button handles this.

## V9 Private Invite Tracking

Use the normal link for general testing. For the intended recipient, use the private invite link:

`https://YOUR-SITE/?invite=nijju-6aug-7xk9m2`

Open `https://YOUR-SITE/admin.html` and sign in with the configured Supabase admin account to see:
- whether the private invite link was opened
- first open and last seen time
- page open count
- whether the surprise was opened
- device category (mobile/desktop)

Important: this identifies use of the private link and a browser ID. It does not verify a person's identity if the link is forwarded.

## V10 visitor journey tracking

V10 keeps all birthday content for **Nijju** unchanged and adds:

- Optional visitor-name prompt with a Skip button
- A separate browser visitor ID, even when the same invite link is forwarded
- Device category, browser, screen size and timezone
- Optional GPS sharing only after the visitor taps **Share location** and grants browser permission
- Section reach/time, scroll milestones, cake, gifts, music, reply typing, voice recording and session activity
- A journey checklist and event timeline inside `admin.html`

No new Supabase table is required because the new information is saved inside the existing `birthday_events.metadata` JSON. The original `supabase-setup.sql` remains sufficient.

Important: a typed name is self-reported, and a private link/device ID does not prove a person's identity. GPS is unavailable unless the visitor explicitly allows it.

## V11 — Premium Entry Gate
- The premium optional-name screen now appears before the birthday countdown or unlocked welcome screen.
- There is no Skip button. Visitors may leave the field blank and press Continue.
- Birthday content and all headings remain dedicated to Nijju.
- A name-change event is stored when the same browser enters a different name later.
