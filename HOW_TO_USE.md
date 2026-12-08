# Chesslitics site pack: how to use

1. Unzip this pack into the **root of your Chesslitics-Mods project** (the folder with `package.json`).
   It only adds files; it doesn't overwrite any code:
   - `public/assets/...` : all game art, renamed and compressed (brand, avatars, verity, nnn, area51, zombie, inflation)
   - `content/legal/` : Privacy Policy, Terms of Service, Refund Policy (fill in the [brackets])
   - `specs/SITE_SHELL_BUILD_PROMPT.md` : the prompt for Claude Code
   - `source/logo-icon-master.png` : full-size logo, keep it as your master (not used by the site)
2. Open Claude Code in the project folder and send:
   `Read specs/SITE_SHELL_BUILD_PROMPT.md and build it. Ask me if anything is unclear.`
3. When it finishes, run `npm run dev` and check the site at http://localhost:5173.

Art you can add later, by filename (no code changes): `brand/logo-full`, `site/featured`,
`site/covers/<gameId>`, `site/thumbs/<videoId>`, `site/og`, `avatars/goontin`.
