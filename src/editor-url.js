// srcdoc panes inherit the parent's base URL, but have their own workspace.
export const editorURL=new URL(typeof location==='undefined'?'http://localhost/':(window.frameElement?.dataset.fluxUrl||location.href))
