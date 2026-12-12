# Gotham Audio Player — Architecture & Design Spec
- **Stack:** Wails v3 (Go 1.26+), React 19, TypeScript, Tailwind CSS v4, Web Audio API.
- **Target OS:** Windows 10/11 (`Frameless: true`, Windows Acrylic/Mica backdrop + CSS `backdrop-filter: blur(24px)`).
- **Visual Style (Stellio-inspired Dark Glass):** Deep obsidian glass (`rgba(12, 14, 20, 0.72)`), dynamic accent glow extracted from active album cover art, thin 1px `rgba(255,255,255,0.08)` borders, smooth micro-animations.
- **Windows Frameless Gotchas (CRITICAL):**
  - Never use `HiddenOnTaskbar: true` on frameless windows (breaks keyboard focus via `WS_EX_NOACTIVATE`).
  - When toggling Mini-Player mode, refresh layered window hit-testing or use separate pre-sized Main + Mini `WebviewWindow` instances so mouse clicks never become dead zones.
- **Token Rule:** Output ONLY newly created or modified files. Use concise diffs/edits for existing files. Do not explain basic code.