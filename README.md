# HARRI — Personal Digital Archive

An interactive 3D optical disc archive built with Next.js 15, TypeScript, Tailwind CSS v4, and Three.js WebGL2.

## Highlights

- **Fracture Sequence Opening**: Extruded metallic-mirror `HARRI` typography falls under gravity, collides with an invisible reflective plane, shatters into tumbling fragments, and transitions into the interactive broken-mirror cursor field.
- **Instanced Broken-Mirror Field**: GPU-driven irregular polygonal shards reacting to pointer position, directional motion wake, ripples, and a dim radial local glow.
- **Liquid-Glass Jewel Cases**: Rounded beveled optical cases with visible hinged lids, sliding internal trays, central hubs, rotatable iridescent optical discs, shader-integrated sweeping glimmer, and anime-inspired inverted-hull outlines.
- **Dual Interchangeable Themes**: Switch seamlessly between **MAGI Orange** and **Rei Blue** (persisted in `localStorage`).
- **NERV Headquarters Backdrop**: Brutalist subterranean cavern backdrop with mouse parallax and theme color grading.
- **Arrow-Key Disc Showcase**: Press left/right arrow keys to rotate and bring each disc cover up front with a crystalline chime; press Enter to open.
- **Looping Soundtrack & Mute Control**: Plays the embedded background loop with a dedicated mute toggle in the bottom-left corner.
- **Edge-Triggered Glitch Overlay**: Moving the cursor near any viewport edge reveals a violet glitched Japanese `暴走` (BERSERK) overlay.
- **Authentic Confirmed Catalogue**: Nine discs (`00` The Human through `08` The Future) featuring **HARRDNS** as Disc `03`, interactive **3D Exploded Hardware View** on Disc `01` The Machine, lightbox plates, filterable experiments, and strictly confirmed hardware specifications only.

## Local Development

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

## Static Build & GitHub Pages

To export a static bundle for GitHub Pages (configured in `.github/workflows/deploy.yml`):

1. Set `output: 'export'` and `basePath: process.env.NEXT_PUBLIC_BASE_PATH || ''` in `next.config.ts` when deploying solely to GitHub Pages.
2. Push to `main` (or trigger **workflow_dispatch** in GitHub Actions) to build and publish automatically.

For custom domains, leave `NEXT_PUBLIC_BASE_PATH` empty.
