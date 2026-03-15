# Apartment Map (Tiled)

**File:** `apartment.tmx`  
**Map size:** 60×60 tiles @ 32×32 px (1920×1920 px)  
**Orientation:** Orthogonal · **Render order:** Right-down · **Encoding:** CSV

## Layers (bottom → top)

| Layer            | Purpose                                              |
|------------------|------------------------------------------------------|
| ground           | Grass/outdoor base (balcony only)                    |
| floor            | Wood, carpet, tile flooring by room                 |
| walls            | Interior and exterior walls; doors are gaps         |
| objects          | Furniture and interactive items (beds, sofas, etc.) |
| above_objects    | Tall furniture drawn above player (wardrobes)        |
| collision        | Blocking tiles for walls and furniture               |

## Tileset

The map references **`tileset.png`** (256×256 px, 8×8 tiles of 32×32 px = 64 tiles). Place a tileset image with that size in the same folder as `apartment.tmx`, or in Tiled use **Map → New Tileset** and point to your own image (32×32 tile size, 8 columns). Tiled will show missing tiles as pink until the image is set.

**GID usage:** 0 = empty; 1 = grass; 2 = wood; 3 = carpet; 4 = tile; 5 = wall; 6 = door; 10–36 = furniture; 40–42 = tall objects (above_objects).

## Rooms

- **Kitchen** (left): fridge, sink, stove, counters, dining table, chairs  
- **Living room** (center-right): sofa, coffee table, TV stand, rug, plants, bookshelf, clock  
- **Balcony** (top-right): table, chairs, plants  
- **Bathroom** (left): shower, toilet, sink, mirror, towel  
- **Boyfriend bedroom** (right): bed, gaming desk/chair, wardrobe, bookshelf, lamp, rug, poster  
- **Girlfriend bedroom** (left): bed, study desk, wardrobe, plants, vanity, rug, frames  
- **Hallway**: connects all rooms; decorative plants  

Doors are one-tile gaps in the walls. The **collision** layer matches walls and furniture so the player can’t walk through them.

## Regenerating the map

From project root:

```bash
node scripts/generate-apartment-tmx.js > apartment.tmx
```

To change the layout or furniture, edit `scripts/generate-apartment-tmx.js` and run again.
