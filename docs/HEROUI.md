# HeroUI in YComm

`@ycomm/web` uses Next.js, React 19, Tailwind CSS v4, and HeroUI v3.
`apps/web/src/app/globals.css` imports Tailwind first, then `@heroui/styles`.
Components import from `@heroui/react` directly. HeroUI v3 does not need a root
provider; keep the existing toast provider in `AppProviders`.

Check the installed component docs before making UI changes (for example,
`node_modules/@heroui/react/docs/components/button.md`). Use HeroUI's compound
components, `onPress` for button actions, and semantic tokens such as `accent`,
`surface`, `muted`, and `danger`. Keep light/dark mode and the seven site accents
on the existing `data-theme` and `data-accent` attributes. Check focus and
keyboard interactions as well as desktop and mobile layouts.

The project-scoped `.codex/config.toml` registers the public HeroUI React docs
MCP server. In a trusted workspace, reopen the project or restart Codex, then
use `/mcp` to check the connection. The public skill is in
`.agents/skills/heroui-react/`; its helpers can use the version-matched docs when
run from `apps/web`. No Pro token is needed or configured.
