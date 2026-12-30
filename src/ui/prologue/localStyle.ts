export const LOCAL_CSS = `
#ui-root:has(> .gf-local) > [inert] { visibility: hidden; }
.gf-local { position: fixed; inset: 0; pointer-events: auto; z-index: 110; color: var(--nrl-text);
  background: linear-gradient(#10192a73, #10192a00 27% 66%, #10192a87);
  padding: max(8px, env(safe-area-inset-top)) max(12px, env(safe-area-inset-right)) max(8px, env(safe-area-inset-bottom)) max(12px, env(safe-area-inset-left)); }
.gf-local-area { display: flex; align-items: center; justify-content: center; height: 100%; }
.gf-local-panel { background: var(--nrl-sheet); border: 1px solid var(--nrl-line-2); border-radius: 14px;
  box-shadow: 0 5px 24px #07162352; padding: 9px 14px;
  width: min(100%, 730px); max-height: 100%; overflow: auto; box-sizing: border-box; overscroll-behavior: contain; }
.gf-local-offer .nrl-paywall { gap: 7px; }
.gf-local-offer .nrl-paywall-foot { justify-content: space-evenly; gap: 2px; }
.gf-local-offer .nrl-paywall-foot .nrl-btn { padding-inline: 6px; }
.gf-local-offer .nrl-paywall-tier-line { flex: 1; }
.gf-local-offer .nrl-paywall-tier { display: grid; grid-template-columns: 1fr auto; grid-template-rows: auto 1fr auto; gap: 5px; align-items: center; }
.gf-local-offer .nrl-paywall-tier > :is(.nrl-paywall-tier-line, .nrl-btn) { grid-column: 1 / -1; }
.gf-local-offer .nrl-paywall-price { grid-area: 1 / 2; margin: 0; }
.gf-local-offer .nrl-paywall-note { color: var(--nrl-text-2); text-align: center; }
.gf-local-offer .nrl-paywall-club .nrl-btn { margin-left: auto; flex-shrink: 0; }
.gf-local-offer .nrl-paywall-club img { flex-shrink: 0; }
.gf-local-offer .nrl-paywall-tier > :nth-last-child(2) { margin-bottom: 0; }
@media(max-width: 680px), (max-height: 340px) {
  .gf-local-panel { padding: 6px 10px; }
  .gf-local-offer .nrl-paywall-tier { padding: 6px 8px; }
  .gf-local-offer .nrl-paywall { gap: 4px; }
  .gf-local-offer .nrl-paywall-brand { font-size: 1.2rem; }
  .gf-local-offer .nrl-paywall-club { gap: 6px; }
  .gf-local-offer .nrl-paywall-club .nrl-paywall-lead { line-height: 1.2; }
  .gf-local-offer .nrl-paywall-club img { width: 40px; }
}
`;
