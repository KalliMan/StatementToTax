/**
 * Whether the page is shown inside a frame. Other sites could put the tool under their own content and steer the
 * user's clicks. GitHub Pages cannot send the header that forbids this and browsers ignore `frame-ancestors` in a
 * meta tag, so the entry points check it themselves. It does not move the top window: a sandboxed frame can block
 * that. See docs/plans/step-17-deploy-checks-and-framing.md.
 */
export function isFramed(win: Window = window): boolean {
  return win.self !== win.top;
}
