/** M018 original pixel art, painted at 1:1 with the game's own helpers. */
import type Phaser from "phaser";
import { islandMap } from "@/game/rooms";
import { hash2, MAP_H, MAP_W, TILE } from "@/game/map";
import { addTexture, canvas, contact, disc, noise, outline, R, rgb, type Ctx } from "@/game/pixels";
import { CARD_H, CARD_W, PALETTE, type Food } from "./state";

const INK = rgb("#2a1f3d");
function tex(scene: Phaser.Scene, key: string, w: number, h: number, paint: (c: Ctx) => void, edge = false) {
  const [cv, c] = canvas(w, h);
  paint(c);
  if (edge) outline(c, 0, w, h, INK);
  addTexture(scene, key, cv);
}

/**
 * One static layer of ground life for the whole island: soft tone patches, tufts, clover, pebbles,
 * mushrooms, shells and lily pads. Painted once, drawn as a single image.
 */
export function paintGround(scene: Phaser.Scene) {
  const map = islandMap();
  tex(scene, "m18-ground", MAP_W * TILE, MAP_H * TILE, (c) => {
    const kind = (tx: number, ty: number) => map.ground[ty]?.[tx];
    const green = (k?: string) => k === "grass" || k === "flowers" || k === "hill";
    // Meadow tone variation in 2px clusters, only on grass.
    for (let y = 0; y < MAP_H * TILE; y += 2)
      for (let x = 0; x < MAP_W * TILE; x += 2) {
        if (!green(kind((x / TILE) | 0, (y / TILE) | 0))) continue;
        const n = noise(x, y, 46, 901) + (hash2(x, y, 902) - 0.5) * 0.16;
        if (n > 0.66) R(c, "rgba(232,246,150,0.13)", x, y, 2, 2);
        else if (n < 0.34) R(c, "rgba(20,74,86,0.14)", x, y, 2, 2);
      }
    for (let ty = 0; ty < MAP_H; ty++)
      for (let tx = 0; tx < MAP_W; tx++) {
        const k = kind(tx, ty);
        if (map.solid[ty][tx] && k !== "water") continue;
        const x = tx * TILE,
          y = ty * TILE,
          h = hash2(tx, ty, 911),
          px = x + 2 + Math.floor(hash2(tx, ty, 912) * 10),
          py = y + 3 + Math.floor(hash2(tx, ty, 913) * 9);
        if (green(k)) {
          if (h < 0.2) {
            // grass tuft
            R(c, "#2f7358", px, py, 1, 3);
            R(c, "#2f7358", px + 2, py - 1, 1, 4);
            R(c, "#2f7358", px + 4, py, 1, 3);
            R(c, "#9fdc9a", px + 2, py - 2, 1, 1);
            R(c, "#8fd090", px, py - 1, 1, 1);
            R(c, "#8fd090", px + 4, py - 1, 1, 1);
          } else if (h < 0.25) {
            // clover
            for (const [dx, dy] of [
              [0, 0],
              [2, 0],
              [1, -2],
            ])
              R(c, "#3f8f68", px + dx, py + dy, 2, 2);
            R(c, "#b6e8a8", px + 1, py - 2, 1, 1);
            R(c, "#b6e8a8", px, py, 1, 1);
          } else if (h < 0.285) {
            // little wild flowers
            const col = ["#fff2f6", "#ffd36b", "#b9a2f0", "#ff9ac0"][Math.floor(hash2(tx, ty, 914) * 4)];
            for (const [dx, dy] of [
              [0, 0],
              [5, 2],
              [2, 5],
            ]) {
              R(c, "#2f7358", px + dx, py + dy + 1, 1, 2);
              R(c, col, px + dx - 1, py + dy, 3, 1);
              R(c, col, px + dx, py + dy - 1, 1, 3);
              R(c, "#ffc94d", px + dx, py + dy, 1, 1);
            }
          } else if (h < 0.3) {
            // pebbles
            contact(c, px + 3, py + 3, 5, 2);
            R(c, "#8d93a8", px, py, 4, 3);
            R(c, "#c3c8d8", px + 1, py, 2, 1);
            R(c, "#7a8096", px + 5, py + 1, 2, 2);
          } else if (h < 0.31 && ty < 30) {
            // mushroom
            contact(c, px + 2, py + 3, 4, 2);
            R(c, "#f2e3c8", px + 1, py, 2, 3);
            R(c, "#d8506a", px - 1, py - 2, 6, 2);
            R(c, "#d8506a", px, py - 3, 4, 1);
            R(c, "#fff1f0", px + 1, py - 2, 1, 1);
          } else if (h > 0.985) {
            // fallen petals
            for (let i = 0; i < 5; i++)
              R(
                c,
                i % 2 ? "#ffc2d6" : "#f08fb4",
                x + Math.floor(hash2(tx, ty, 920 + i) * 14),
                y + Math.floor(hash2(tx, ty, 930 + i) * 14),
                2,
                1,
              );
          }
        } else if (k === "sand") {
          if (h < 0.1) {
            R(c, "#fff3e0", px, py, 3, 2);
            R(c, "#e59a8a", px + 1, py, 1, 2);
          } else if (h < 0.13) {
            R(c, "#e8805f", px, py, 3, 1);
            R(c, "#e8805f", px + 1, py - 1, 1, 3);
          } else if (h < 0.3) R(c, "rgba(150,100,60,0.3)", px, py, 2, 1);
        } else if (k === "path") {
          // Moss and fallen leaves creeping in from the grass.
          const left = green(kind(tx - 1, ty)),
            right = green(kind(tx + 1, ty));
          if ((left || right) && h < 0.55) {
            const ex = left ? x : x + TILE - 3;
            for (let i = 0; i < 4; i++)
              R(c, i % 2 ? "#6fae74" : "#4f8f68", ex + (i % 3), y + Math.floor(hash2(tx, ty, 940 + i) * 14), 2, 1);
          } else if (h > 0.975) {
            R(c, "#d9964a", px, py, 3, 2);
            R(c, "#b86f36", px + 1, py + 1, 2, 1);
          }
        } else if (k === "water" && tx >= 6 && tx <= 9 && ty >= 4 && ty <= 7 && h < 0.32) {
          disc(c, "#2f7d5a", px + 3, py + 2, 4, 2.6);
          disc(c, "#4fa872", px + 3, py + 1, 3, 1.8);
          R(c, "#2a6e8e", px + 3, py + 1, 1, 2);
          if (h < 0.11) {
            R(c, "#ffc7da", px + 3, py - 1, 3, 2);
            R(c, "#fff4f8", px + 4, py - 2, 1, 2);
          }
        }
      }
  });
}

export const FOOD_COLORS: Record<Food, [string, string]> = {
  "mint-tea": ["#8fe0b0", "#e8fff0"],
  strawberries: ["#e8556a", "#ff9aa8"],
  bambalouni: ["#d99a4a", "#ffe2a8"],
  lemonade: ["#ffd84d", "#fff5b0"],
  dates: ["#8a4a30", "#c07850"],
  cake: ["#ff9ac0", "#fff1e0"],
};

export function paintThings(scene: Phaser.Scene) {
  // swaying grass: upright, leaning, pressed down
  for (const [i, lean] of [0, 1, 3].entries())
    tex(scene, `m18-tuft${i}`, 13, 10, (c) => {
      const blade = (x: number, h: number, col: string, tip: string) => {
        const top = i === 2 ? Math.ceil(h / 2) : h;
        for (let k = 0; k < top; k++) R(c, k === top - 1 ? tip : col, x + Math.round(((lean * k * k) / (h * h)) * 2), 9 - k, 1, 1);
      };
      blade(2, 5, "#35795c", "#93d494");
      blade(4, 8, "#2f7358", "#b0e6a0");
      blade(6, 6, "#3f8a66", "#93d494");
      blade(8, 7, "#2f7358", "#b0e6a0");
      blade(10, 4, "#35795c", "#93d494");
    });
  // sparrow: standing, pecking, wings up, wings down
  for (let f = 0; f < 4; f++)
    tex(
      scene,
      `m18-bird${f}`,
      11,
      9,
      (c) => {
        const d = f === 1 ? 2 : 0;
        R(c, "#9a6a48", 2, 4, 6, 3);
        R(c, "#e8d2b0", 4, 6, 4, 1);
        R(c, "#7a4e36", 1, 3, 2, 2);
        R(c, "#b98258", 6, 2 + d, 3, 3);
        R(c, "#221a30", 8, 3 + d, 1, 1);
        R(c, "#f0a840", 9, 4 + d, 1, 1);
        if (f < 2) {
          R(c, "#c88a4a", 4, 7, 1, 2);
          R(c, "#c88a4a", 6, 7, 1, 2);
          R(c, "#6d4430", 3, 4, 4, 2);
        } else if (f === 2) {
          R(c, "#6d4430", 3, 1, 3, 3);
          R(c, "#6d4430", 4, 0, 2, 1);
        } else R(c, "#6d4430", 3, 6, 4, 2);
      },
      true,
    );
  for (let f = 0; f < 2; f++)
    tex(
      scene,
      `m18-duck${f}`,
      17,
      13,
      (c) => {
        disc(c, "#f4efe4", 7, 8, 6, 3.4);
        R(c, "#d9d0c0", 4, 9, 7, 2);
        R(c, "#f4efe4", 1, 5 + f, 3, 3);
        disc(c, "#f4efe4", 12, 4 + f, 2.6, 2.6);
        R(c, "#221a30", 13, 3 + f, 1, 1);
        R(c, "#f29a38", 14, 4 + f, 3, 2);
      },
      true,
    );
  // island cat: four gait frames, sitting, asleep, blink, groom, stretch and ear flick
  for (let f = 0; f < 10; f++)
    tex(
      scene,
      `m18-cat${f}`,
      19,
      15,
      (c) => {
        const fur = "#e9a35a",
          dark = "#b86f36",
          belly = "#ffe4bc";
        if (f === 3) {
          disc(c, fur, 9, 10, 7, 4);
          R(c, dark, 6, 7, 1, 3);
          R(c, dark, 9, 6, 1, 3);
          R(c, fur, 11, 6, 6, 5);
          R(c, fur, 11, 5, 2, 1);
          R(c, fur, 15, 5, 2, 1);
          R(c, "#4a2a30", 12, 8, 2, 1);
          R(c, "#4a2a30", 15, 8, 1, 1);
          R(c, dark, 2, 12, 9, 2);
          return;
        }
        if (f === 8) {
          R(c, fur, 2, 5, 6, 5);
          R(c, fur, 5, 8, 6, 4);
          R(c, fur, 10, 9, 7, 4);
          R(c, belly, 10, 13, 8, 1);
          R(c, dark, 1, 2, 2, 6);
          R(c, dark, 3, 10, 2, 4);
          R(c, fur, 11, 7, 2, 3);
          R(c, fur, 15, 7, 2, 3);
          R(c, "#472638", 12, 11, 2, 1);
          R(c, "#472638", 15, 11, 2, 1);
          return;
        }
        if (f >= 2 && f !== 6 && f !== 7) {
          R(c, fur, 6, 7, 6, 7);
          R(c, belly, 8, 9, 3, 5);
          R(c, dark, 2, 12, 5, 2);
          R(c, dark, 2, 10, 2, 2);
        } else {
          R(c, fur, 3, 7, 10, 4);
          R(c, belly, 5, 10, 7, 1);
          R(c, dark, 6, 7, 1, 2);
          R(c, dark, 9, 7, 1, 2);
          R(c, dark, 1, 4 + (f % 3), 2, 5);
          R(c, fur, 0, 3 + (f % 3), 2, 2);
          for (const x of f === 6 ? [2, 6, 10, 13] : f === 7 ? [4, 7, 8, 11] : f ? [3, 6, 9, 12] : [4, 5, 10, 11])
            R(c, x % 2 ? dark : fur, x, 11, 1, 3);
        }
        R(c, fur, 10, 3, 7, 5);
        R(c, fur, 10, 1, 2, 2);
        R(c, fur, 15, 1, 2, 2);
        R(c, "#f08a90", 11, 2, 1, 1);
        R(c, "#f08a90", 15, 2, 1, 1);
        if (f === 9) {
          c.clearRect(10, 1, 2, 2);
          R(c, fur, 9, 2, 3, 1);
          R(c, dark, 2, 9, 2, 2);
        }
        if (f === 5) {
          R(c, belly, 11, 7, 3, 6);
          R(c, "#ff909d", 13, 7, 2, 2);
        }
        if (f === 4) {
          R(c, dark, 11, 5, 3, 1);
          R(c, dark, 15, 5, 2, 1);
          return;
        }
        R(c, "#2a2140", 12, 5, 1, 1);
        R(c, "#2a2140", 15, 5, 1, 1);
        R(c, "#b04a5a", 13, 6, 2, 1);
      },
      true,
    );
  for (let f = 0; f < 2; f++)
    tex(
      scene,
      `m18-rabbit${f}`,
      13,
      13,
      (c) => {
        disc(c, "#d9cfc8", 5, 9 - f, 4, 3);
        disc(c, "#e8e0da", 9, 6 - f, 2.6, 2.6);
        R(c, "#e8e0da", 8, 1 - f + 1, 1, 4);
        R(c, "#e8e0da", 10, 1 - f + 1, 1, 4);
        R(c, "#2a2140", 10, 5 - f, 1, 1);
        R(c, "#fffaf6", 1, 7 - f, 2, 2);
        R(c, "#bfb2aa", 3, 11 - f, 3, 1);
        R(c, "#bfb2aa", 8, 10 - f, 2, 2);
      },
      true,
    );
  tex(scene, "m18-fish", 9, 6, (c) => {
    R(c, "#f29a58", 2, 1, 5, 4);
    R(c, "#ffd0a0", 3, 3, 3, 1);
    R(c, "#d9703a", 0, 0, 2, 6);
    R(c, "#2a2140", 6, 2, 1, 1);
  });
  tex(scene, "m18-ripple", 14, 7, (c) => {
    c.strokeStyle = "#cdefff";
    c.lineWidth = 1;
    c.beginPath();
    c.ellipse(7, 3.5, 6, 2.6, 0, 0, Math.PI * 2);
    c.stroke();
  });
  tex(scene, "m18-splash", 5, 3, (c) => {
    R(c, "#d8ecff", 0, 1, 1, 1);
    R(c, "#d8ecff", 4, 1, 1, 1);
    R(c, "#d8ecff", 2, 0, 1, 1);
    R(c, "#9cc4f0", 1, 2, 3, 1);
  });
  tex(scene, "m18-drop", 3, 7, (c) => {
    for (let i = 0; i < 7; i++) R(c, i < 3 ? "rgba(190,215,255,0.45)" : "#d5e8ff", 2 - Math.floor(i / 3), i, 1, 1);
  });
  tex(scene, "m18-leaf", 4, 3, (c) => {
    R(c, "#8fd07a", 1, 0, 2, 3);
    R(c, "#5ea860", 0, 1, 4, 1);
  });
  tex(scene, "m18-mote", 1, 1, (c) => R(c, "#fff3d0", 0, 0, 1, 1));
  tex(scene, "m18-print", 3, 2, (c) => R(c, "rgba(120,80,50,0.55)", 0, 0, 3, 2));
  tex(scene, "m18-z", 4, 5, (c) => {
    R(c, "#dfe6ff", 0, 0, 4, 1);
    R(c, "#dfe6ff", 2, 1, 1, 1);
    R(c, "#dfe6ff", 1, 2, 1, 1);
    R(c, "#dfe6ff", 0, 3, 4, 1);
  });
  // dithered soft blobs: cloud shadow and mist
  const soft = (key: string, w: number, h: number, color: string) =>
    tex(scene, key, w, h, (c) => {
      for (let y = 0; y < h; y += 2)
        for (let x = 0; x < w; x += 2) {
          const d = Math.hypot((x - w / 2) / (w / 2), (y - h / 2) / (h / 2)) + (noise(x, y, 18, 77) - 0.5) * 0.7;
          if (d < 0.62 || (d < 0.95 && ((x + y) / 2) % 2 === 0)) R(c, color, x, y, 2, 2);
        }
    });
  soft("m18-cloud", 190, 100, "#1c2a5c");
  tex(scene, "m18-mist", 140, 46, (c) => {
    for (let i = 0; i < 9; i++) disc(c, "rgba(232,238,255,0.16)", 70, 23, 68 - i * 6, 21 - i * 2);
  });
  // Five stitched panels, a scalloped hem and brass ferrule. No shaft in this layer.
  for (const [key, w, deep, light] of [
    ["m18-brolly", 28, "#ce4166", "#ff91ae"],
    ["m18-brolly2", 52, "#664595", "#ac8ade"],
  ] as const) {
    tex(
      scene,
      key,
      w,
      14,
      (c) => {
        const mid = w / 2;
        R(c, "#ffda87", mid - 1, 1, 2, 3);
        for (let x = 1; x < w - 1; x++) {
          const u = (x + 0.5 - mid) / (mid - 1),
            arc = Math.sqrt(1 - u * u);
          const top = Math.round(11 - 8 * arc),
            hem = 10 + Math.round(2 * Math.abs(Math.cos(u * Math.PI * 2.5)));
          for (let y = top; y <= hem; y++) {
            const panel = Math.floor(2.5 + u * 2.5 * (1 + (10 - y) * 0.042));
            R(c, y === hem ? "#ffda87" : y === top && x < mid ? "#ffe1dc" : panel % 2 ? deep : light, x, y, 1, 1);
          }
        }
        R(c, "#fff6df", mid - 1, 6, 3, 1);
        R(c, "#fff6df", mid, 5, 1, 3);
      },
      true,
    );
  }
  // picnic
  tex(scene, "m18-blanket", 56, 30, (c) => {
    contact(c, 28, 17, 29, 13, 0.18);
    for (let y = 0; y < 24; y += 4)
      for (let x = 0; x < 48; x += 4) R(c, (x + y) % 8 ? "#fff0e0" : x % 8 ? "#e8849a" : "#d85a78", 4 + x, 3 + y, 4, 4);
    R(c, "#b84462", 4, 2, 48, 1);
    R(c, "#b84462", 4, 27, 48, 1);
    for (let y = 3; y < 27; y += 2) {
      R(c, "#fff0e0", 2, y, 2, 1);
      R(c, "#fff0e0", 52, y, 2, 1);
    }
  });
  tex(
    scene,
    "m18-basket",
    16,
    14,
    (c) => {
      R(c, "#b98248", 1, 6, 14, 7);
      for (let x = 2; x < 15; x += 3) R(c, "#8a5a30", x, 7, 1, 6);
      R(c, "#dca868", 1, 6, 14, 2);
      R(c, "#8a5a30", 3, 2, 1, 4);
      R(c, "#8a5a30", 12, 2, 1, 4);
      R(c, "#8a5a30", 4, 1, 8, 1);
      R(c, "#e8556a", 5, 4, 3, 2);
      R(c, "#ffd84d", 9, 4, 3, 2);
    },
    true,
  );
  for (const [food, [a, b]] of Object.entries(FOOD_COLORS))
    tex(
      scene,
      `m18-food-${food}`,
      11,
      11,
      (c) => {
        disc(c, "#f4efe4", 5.5, 8, 5, 2.4);
        if (food === "mint-tea" || food === "lemonade") {
          R(c, "#dff4ff", 3, 2, 5, 7);
          R(c, a, 4, 4, 3, 4);
          R(c, b, 4, 3, 3, 1);
          R(c, "#62b86a", 6, 0, 1, 3);
        } else if (food === "bambalouni") {
          disc(c, a, 5.5, 6, 4, 2.8);
          R(c, "#f4efe4", 5, 5, 2, 2);
          R(c, b, 3, 4, 2, 1);
        } else if (food === "cake") {
          R(c, b, 2, 4, 7, 4);
          R(c, a, 2, 3, 7, 2);
          R(c, "#e8556a", 5, 1, 2, 2);
        } else
          for (const [x, y] of [
            [2, 5],
            [5, 3],
            [6, 6],
          ]) {
            R(c, a, x, y, 3, 3);
            R(c, b, x, y, 1, 1);
          }
      },
      true,
    );
}

/** A finished postcard as a tiny framed picture for the wall. */
export function paintCard(scene: Phaser.Scene, key: string, cells: string) {
  tex(scene, key, CARD_W + 4, CARD_H + 4, (c) => {
    R(c, "#3a2440", 0, 0, CARD_W + 4, CARD_H + 4);
    R(c, "#d9a14a", 1, 1, CARD_W + 2, CARD_H + 2);
    R(c, "#fff6e8", 2, 2, CARD_W, CARD_H);
    for (let i = 0; i < cells.length; i++)
      if (cells[i] !== ".") R(c, PALETTE[Number(cells[i])] ?? "#2a2140", 2 + (i % CARD_W), 2 + Math.floor(i / CARD_W), 1, 1);
  });
}
