# DharmaVerse 3D Model Slots (`.glb`)

Drop sculpted glTF Binary (`.glb`) models into this folder and DharmaVerse will
automatically detect, auto-scale, ground-snap, and swap out the procedural fallback
mesh — with zero code changes needed.

| Slot | Filename | Target Height | Lore Scope |
| --- | --- | --- | --- |
| Player hero | `player.glb` | `2.2m` | Shared |
| War chariot | `chariot.glb` | `2.9m` | Shared |
| Treta Boss | `boss-treta.glb` | `5.4m` | Treta Yuga (*Ramayana*) only |
| Dvapara Boss | `boss-dvapara.glb` | `5.2m` | Dvapara Yuga (*Mahabharata*) only |
| Lanka Keep | `lanka-keep.glb` | `24.0m` | Treta Yuga (*Ramayana*) only |

## Export Checklist (Blender)
- Format: **glTF Binary (`.glb`)**, `+Y Up` enabled
- Facing: forward axis **`-Z`** or **`+Z`** (adjustable via `rotationY` in `src/game/modelLoader.ts`)
- Apply scale & rotation (`Ctrl+A` in Blender)
- Keep textures **512–1024px** (keeps `LOW` tier smooth on `0.5 GB` iGPUs and fast on mobile)