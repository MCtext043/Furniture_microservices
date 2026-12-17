PBR texture folders live here.

Expected structure:

- `wood/dark-oak/`
- `wood/light-oak/`
- `board/black-board/`
- `board/white-board/`
- `fabric/gray-weave/`
- `metal/graphite-brush/`
- `mdf/matte-soft/`
- `laminate/gray-laminate/`
- `stone/countertop-sand/`
- `room/oak-floor/`
- `room/plaster-wall/`

External maps are loaded only when their exact names are declared in
`frontend/textures3d.js`. This avoids probing missing files and filling the
browser console with 404 responses. A bundle can contain:

- `basecolor.jpg|png|webp`
- `normal.jpg|png|webp`
- `roughness.jpg|png|webp`
- `ao.jpg|png|webp`
- `metalness.jpg|png|webp`

The room initially uses procedural maps while external files load. When a
base color tile is available, the planner derives missing normal and roughness
maps from that tile and reuses them across finishes. Shared finishes can tint
the grain using the selected preset color. Catalog thumbnails wait for the
material load to finish so they show the same surface as the room.
