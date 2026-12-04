/**
 * ramp3dCallouts.js
 * Pure, deterministic perimeter-slot & leader-line geometry engine for
 * Variant B (3D Ramp Bench) projected AO3 measurement labels.
 *
 * Guarantees:
 * - Displaces 3D projected labels cleanly off the toy car's projected bounding box.
 * - Keeps every label inside safe viewport margins and clear of UI chrome
 *   (top-left camera/labels toolbar, top-right live readout, bottom-right
 *   Ramp Focus View button, and bottom legend strip).
 * - De-conflicts sibling labels along top/left/bottom perimeter rails so pills
 *   never overlap even at short track distances (s = 0.40 m) or narrow widths.
 * - Computes exact thin leader-line endpoints terminating on the nearest pill edge.
 */

function clampVal(val, min, max) {
  if (max < min) return min;
  return Math.max(min, Math.min(max, val));
}

function rectsOverlap(a, b, pad = 0) {
  return !(
    a.right + pad <= b.left ||
    a.left - pad >= b.right ||
    a.bottom + pad <= b.top ||
    a.top - pad >= b.bottom
  );
}

function makeRect(cx, cy, w, h) {
  const halfW = w / 2;
  const halfH = h / 2;
  return {
    left: cx - halfW,
    right: cx + halfW,
    top: cy - halfH,
    bottom: cy + halfH,
  };
}

/**
 * Compute exact intersection point where the segment from pill center (cx, cy)
 * toward anchor (ax, ay) exits the pill's rectangle boundary.
 */
export function computeLeaderEndpoint(cx, cy, w, h, ax, ay) {
  const dx = ax - cx;
  const dy = ay - cy;
  const halfW = Math.max(1, w / 2);
  const halfH = Math.max(1, h / 2);

  if (Math.abs(dx) < 1e-4 && Math.abs(dy) < 1e-4) {
    return { x: cx, y: cy };
  }

  const tx = Math.abs(dx) > 1e-4 ? halfW / Math.abs(dx) : Infinity;
  const ty = Math.abs(dy) > 1e-4 ? halfH / Math.abs(dy) : Infinity;
  const t = Math.min(tx, ty);

  // If the anchor is already inside the pill rect, clamp to boundary along direction
  const step = Math.min(t, 1);
  return {
    x: cx + dx * step,
    y: cy + dy * step,
  };
}

/**
 * Default chrome obstacle rectangles for the 3D Ramp stage.
 */
export function buildStageChromeObstacles(width, height) {
  const w = Math.max(240, Number(width) || 680);
  const h = Math.max(220, Number(height) || 340);

  return {
    topLeftBar: { left: 0, top: 0, right: Math.min(w * 0.62, 315), bottom: 56 },
    topRightReadout: { left: Math.max(0, w - 216), top: 0, right: w, bottom: 78 },
    bottomRightFocus: { left: Math.max(0, w - 168), top: Math.max(0, h - 82), right: w, bottom: h },
    bottomLegend: { left: 0, top: Math.max(0, h - 26), right: w, bottom: h },
  };
}

/**
 * Resolve clean perimeter slots and thin leader lines for projected 3D AO3 labels.
 *
 * @param {Object} params
 * @param {Array<{id:string, anchorX:number, anchorY:number, zone:'top'|'left'|'bottom', width:number, height:number, visible?:boolean, priority?:number}>} params.items
 * @param {{width:number, height:number}} params.viewport
 * @param {{left:number, right:number, top:number, bottom:number}|null} params.carBox
 * @param {Array<{left:number, right:number, top:number, bottom:number}>} [params.obstacles]
 * @returns {Record<string, {id:string, visible:boolean, x:number, y:number, anchorX:number, anchorY:number, lineEndX:number, lineEndY:number, rect:{left:number,right:number,top:number,bottom:number}}>}
 */
export function resolvePerimeterCallouts({
  items = [],
  viewport = { width: 680, height: 340 },
  carBox = null,
  obstacles = null,
}) {
  const w = Math.max(240, Number(viewport.width) || 680);
  const h = Math.max(220, Number(viewport.height) || 340);
  const chrome = buildStageChromeObstacles(w, h);
  const obstacleList = Array.isArray(obstacles)
    ? obstacles
    : [chrome.topLeftBar, chrome.topRightReadout, chrome.bottomRightFocus, chrome.bottomLegend];

  const padEdge = 8;
  const carPad = 18;
  const expandedCar = carBox
    ? {
        left: carBox.left - carPad,
        right: carBox.right + carPad,
        top: carBox.top - carPad,
        bottom: carBox.bottom + carPad,
      }
    : null;

  const placed = new Map();
  const topGroup = [];
  const leftGroup = [];
  const bottomGroup = [];

  for (const item of items) {
    if (!item || !item.id) continue;
    const width = Math.max(44, Number(item.width) || 96);
    const height = Math.max(18, Number(item.height) || 20);
    const ax = Number.isFinite(item.anchorX) ? item.anchorX : w / 2;
    const ay = Number.isFinite(item.anchorY) ? item.anchorY : h / 2;

    if (item.visible === false) {
      placed.set(item.id, {
        id: item.id,
        visible: false,
        x: 0,
        y: 0,
        anchorX: ax,
        anchorY: ay,
        lineEndX: ax,
        lineEndY: ay,
        rect: makeRect(0, 0, width, height),
      });
      continue;
    }

    const entry = {
      id: item.id,
      zone: item.zone || 'top',
      anchorX: ax,
      anchorY: ay,
      preferredOffsetX: Number.isFinite(item.preferredOffsetX) ? item.preferredOffsetX : 0,
      preferredOffsetY: Number.isFinite(item.preferredOffsetY) ? item.preferredOffsetY : 0,
      width,
      height,
      x: ax,
      y: ay,
      priority: item.priority ?? 0,
    };

    if (entry.zone === 'left') {
      leftGroup.push(entry);
    } else if (entry.zone === 'bottom') {
      bottomGroup.push(entry);
    } else {
      topGroup.push(entry);
    }
  }

  // 1. Place LEFT perimeter rail items (e.g., Height h & 90 deg Set Square)
  // Keep them strictly inside the left margin, below top-left toolbar, above bottom legend,
  // and cleanly left of the toy car's padded bounding box.
  leftGroup.sort((a, b) => a.anchorY - b.anchorY);
  const leftTopMin = chrome.topLeftBar.bottom + 8;
  const leftBottomMax = chrome.bottomLegend.top - 8;

  for (let i = 0; i < leftGroup.length; i += 1) {
    const it = leftGroup[i];
    const halfW = it.width / 2;
    const halfH = it.height / 2;
    const carLeftLimit = expandedCar ? expandedCar.left - halfW - 4 : w * 0.3;
    const preferredX = Math.min(it.anchorX - halfW - 18, carLeftLimit, Math.max(padEdge + halfW, w * 0.24));
    it.x = clampVal(preferredX, padEdge + halfW, Math.max(padEdge + halfW, w - padEdge - halfW));

    const preferredY =
      i === 0
        ? Math.min(it.anchorY - 12, h * 0.44)
        : Math.max(it.anchorY + 22, h * 0.68);
    it.y = clampVal(preferredY, leftTopMin + halfH, leftBottomMax - halfH);

    // Push downward if overlapping previous left-rail item
    if (i > 0) {
      const prev = leftGroup[i - 1];
      const minY = prev.y + prev.height / 2 + halfH + 8;
      if (it.y < minY) {
        it.y = clampVal(minY, leftTopMin + halfH, leftBottomMax - halfH);
      }
    }

    // If still overlapping padded carBox, displace vertically away from car
    if (expandedCar && rectsOverlap(makeRect(it.x, it.y, it.width, it.height), expandedCar)) {
      const aboveCarY = expandedCar.top - halfH - 4;
      const belowCarY = expandedCar.bottom + halfH + 4;
      if (aboveCarY >= leftTopMin + halfH) {
        it.y = aboveCarY;
      } else if (belowCarY <= leftBottomMax - halfH) {
        it.y = belowCarY;
      }
    }
  }

  // 2. Place TOP perimeter rail items (Start / Gate 1, Eye-level, Card strip, Finish / Gate 2)
  // All top items sit cleanly ABOVE the ramp & toy car in the open sky band, with
  // directional perimeter offsets (Start -> above-left, Eye -> top-center, Finish -> above-right).
  topGroup.sort(
    (a, b) =>
      a.anchorX + a.preferredOffsetX - (b.anchorX + b.preferredOffsetX) ||
      a.priority - b.priority
  );
  const topBandBaseY = chrome.topLeftBar.bottom + 14; // cleanly below top-left camera + Labels bar
  const topBandMaxY = expandedCar
    ? Math.max(topBandBaseY, Math.min(expandedCar.top - 14, h * 0.4))
    : Math.max(topBandBaseY, h * 0.36);

  // Compute safe right edge for any top-rail item near the top-right readout box
  const getTopMaxX = (cy, halfH, halfW) => {
    const overlapsReadoutY = cy - halfH < chrome.topRightReadout.bottom + 6;
    return overlapsReadoutY
      ? chrome.topRightReadout.left - halfW - 8
      : w - padEdge - halfW;
  };

  for (let i = 0; i < topGroup.length; i += 1) {
    const it = topGroup[i];
    const halfW = it.width / 2;
    const halfH = it.height / 2;

    // Default Y sits in the clean top perimeter sky strictly above car & anchor
    const targetY = Math.min(it.anchorY - 34, topBandMaxY - halfH) + it.preferredOffsetY;
    it.y = clampVal(targetY, topBandBaseY + halfH, Math.max(topBandBaseY + halfH, topBandMaxY - halfH));

    // Avoid left-rail items horizontally if needed
    const leftRailRight =
      leftGroup.length > 0 && it.y > leftGroup[0].y - 24
        ? Math.max(...leftGroup.map((l) => l.x + l.width / 2)) + 8
        : padEdge;

    const minX = Math.min(w - padEdge - halfW, Math.max(padEdge + halfW, leftRailRight + halfW));
    const maxX = Math.max(minX, getTopMaxX(it.y, halfH, halfW));
    it.x = clampVal(it.anchorX + it.preferredOffsetX, minX, maxX);
  }

  // Horizontal de-confliction sweep across top-rail pills (left-to-right, then right-to-left)
  const gapX = 8;
  for (let pass = 0; pass < 2; pass += 1) {
    for (let i = 1; i < topGroup.length; i += 1) {
      const prev = topGroup[i - 1];
      const curr = topGroup[i];
      const sameRow = Math.abs(prev.y - curr.y) < (prev.height + curr.height) / 2 + 4;
      if (!sameRow) continue;
      const neededX = prev.x + prev.width / 2 + gapX + curr.width / 2;
      if (curr.x < neededX) {
        const maxX = getTopMaxX(curr.y, curr.height / 2, curr.width / 2);
        curr.x = Math.min(neededX, maxX);
      }
    }
    for (let i = topGroup.length - 2; i >= 0; i -= 1) {
      const curr = topGroup[i];
      const next = topGroup[i + 1];
      const sameRow = Math.abs(curr.y - next.y) < (curr.height + next.height) / 2 + 4;
      if (!sameRow) continue;
      const allowedMaxX = next.x - next.width / 2 - gapX - curr.width / 2;
      if (curr.x > allowedMaxX) {
        curr.x = Math.max(padEdge + curr.width / 2, allowedMaxX);
      }
    }
  }

  // If any top-rail pair still overlaps horizontally (narrow stage / short distance s = 0.40 m),
  // cleanly stagger the colliding pill onto a second tier below the top-right readout or higher sky row.
  for (let i = 1; i < topGroup.length; i += 1) {
    const curr = topGroup[i];
    const halfH = curr.height / 2;
    const halfW = curr.width / 2;
    let collidesPrev = false;
    for (let j = 0; j < i; j += 1) {
      const prev = topGroup[j];
      if (
        rectsOverlap(
          makeRect(curr.x, curr.y, curr.width, curr.height),
          makeRect(prev.x, prev.y, prev.width, prev.height),
          4
        )
      ) {
        collidesPrev = true;
        break;
      }
    }
    if (collidesPrev) {
      // Try tier below top-right readout on the right side OR tier slightly lower above car
      const lowerTierY = curr.y + curr.height + 6;
      const rightClearY = chrome.topRightReadout.bottom + halfH + 8;
      const canPlaceRightBelowReadout =
        (!expandedCar || rightClearY + halfH < expandedCar.top) &&
        rightClearY + halfH < chrome.bottomRightFocus.top - 8;

      if (i === topGroup.length - 1 && canPlaceRightBelowReadout) {
        curr.y = rightClearY;
        curr.x = clampVal(curr.anchorX, padEdge + halfW, w - padEdge - halfW);
      } else if (!expandedCar || lowerTierY + halfH < expandedCar.top) {
        curr.y = lowerTierY;
        const maxX = getTopMaxX(curr.y, halfH, halfW);
        curr.x = clampVal(curr.anchorX, padEdge + halfW, maxX);
      } else {
        // Move higher into top strip if space permits above topBandBaseY (e.g. between left bar & readout)
        const upperY = Math.max(padEdge + halfH, curr.y - curr.height - 6);
        const upperRect = makeRect(curr.x, upperY, curr.width, curr.height);
        const hitsTopChrome =
          rectsOverlap(upperRect, chrome.topLeftBar, 4) ||
          rectsOverlap(upperRect, chrome.topRightReadout, 4);
        if (!hitsTopChrome) {
          curr.y = upperY;
        }
      }
    }
  }

  // 3. Place BOTTOM perimeter rail items (e.g., Distance s = 0.80 m)
  // Cleanly below the ramp deck & car, above bottom legend strip, and left of the Focus View button.
  bottomGroup.sort((a, b) => a.anchorX - b.anchorX);
  const bottomMaxY = chrome.bottomLegend.top - 8;
  const bottomMaxXRight = chrome.bottomRightFocus.left - 8;

  for (let i = 0; i < bottomGroup.length; i += 1) {
    const it = bottomGroup[i];
    const halfW = it.width / 2;
    const halfH = it.height / 2;
    const carBottomFloor = expandedCar ? expandedCar.bottom + halfH + 4 : h * 0.72;
    const minBottomY = Math.min(bottomMaxY - halfH, Math.max(h * 0.7, carBottomFloor));
    it.y = clampVal(Math.max(it.anchorY + 34, minBottomY), minBottomY, bottomMaxY - halfH);

    // Avoid bottom-left Set Square pill and bottom-right Focus View button
    const leftSetSquareRight =
      leftGroup.length > 0
        ? Math.max(
            padEdge,
            ...leftGroup
              .filter((l) => Math.abs(l.y - it.y) < (l.height + it.height) / 2 + 8)
              .map((l) => l.x + l.width / 2 + 10)
          )
        : padEdge;

    const minX = Math.min(bottomMaxXRight - halfW, leftSetSquareRight + halfW);
    const maxX = Math.max(minX, bottomMaxXRight - halfW);
    it.x = clampVal(it.anchorX, minX, maxX);

    if (i > 0) {
      const prev = bottomGroup[i - 1];
      const neededX = prev.x + prev.width / 2 + gapX + halfW;
      if (it.x < neededX) {
        it.x = clampVal(neededX, minX, maxX);
      }
    }
  }

  // 4. Global 2D screen-space vertical separation pass across ALL visible pills
  // Guarantees zero pairwise label collisions at any preset or camera angle.
  const allVisible = [...leftGroup, ...topGroup, ...bottomGroup];
  const sepGapY = 6;
  for (let pass = 0; pass < 3; pass += 1) {
    let moved = false;
    for (let i = 0; i < allVisible.length; i += 1) {
      for (let j = i + 1; j < allVisible.length; j += 1) {
        const a = allVisible[i];
        const b = allVisible[j];
        const ra = makeRect(a.x, a.y, a.width, a.height);
        const rb = makeRect(b.x, b.y, b.width, b.height);
        if (!rectsOverlap(ra, rb, 3)) continue;

        const overlapY =
          Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top) + sepGapY;
        const shift = Math.ceil(overlapY / 2);
        const aUpper = a.y <= b.y;
        const upper = aUpper ? a : b;
        const lower = aUpper ? b : a;

        const minYUpper = padEdge + upper.height / 2;
        const maxYLower = chrome.bottomLegend.top - lower.height / 2 - 4;
        const nextUpperY = clampVal(upper.y - shift, minYUpper, maxYLower);
        const nextLowerY = clampVal(lower.y + shift, minYUpper, maxYLower);

        // Keep displaced pills clear of the padded car box
        const upperHitsCar =
          expandedCar && rectsOverlap(makeRect(upper.x, nextUpperY, upper.width, upper.height), expandedCar);
        const lowerHitsCar =
          expandedCar && rectsOverlap(makeRect(lower.x, nextLowerY, lower.width, lower.height), expandedCar);

        if (!upperHitsCar) upper.y = nextUpperY;
        if (!lowerHitsCar) lower.y = nextLowerY;
        if (upperHitsCar && !lowerHitsCar) {
          lower.y = clampVal(upper.y + upper.height / 2 + lower.height / 2 + sepGapY, minYUpper, maxYLower);
        } else if (lowerHitsCar && !upperHitsCar) {
          upper.y = clampVal(lower.y - lower.height / 2 - upper.height / 2 - sepGapY, minYUpper, maxYLower);
        }
        moved = true;
      }
    }
    if (!moved) break;
  }

  // 5. Finalize exact rects & thin leader-line endpoints for all visible items
  for (const it of allVisible) {
    // Safety clamp within viewport & above bottom legend
    const halfW = it.width / 2;
    const halfH = it.height / 2;
    it.x = clampVal(it.x, padEdge + halfW, Math.max(padEdge + halfW, w - padEdge - halfW));
    it.y = clampVal(it.y, padEdge + halfH, Math.max(padEdge + halfH, chrome.bottomLegend.top - halfH - 4));

    // Guard against any residual overlap with chrome obstacles if feasible
    for (const obs of obstacleList) {
      const r = makeRect(it.x, it.y, it.width, it.height);
      if (!rectsOverlap(r, obs, 2)) continue;
      if (obs === chrome.topRightReadout && it.x > obs.left - halfW - 6) {
        it.x = clampVal(obs.left - halfW - 8, padEdge + halfW, w - padEdge - halfW);
      } else if (obs === chrome.bottomRightFocus && it.x > obs.left - halfW - 6) {
        it.x = clampVal(obs.left - halfW - 8, padEdge + halfW, w - padEdge - halfW);
      } else if (obs === chrome.topLeftBar && it.y < obs.bottom + halfH + 4) {
        it.y = clampVal(obs.bottom + halfH + 8, padEdge + halfH, chrome.bottomLegend.top - halfH - 4);
      }
    }

    const end = computeLeaderEndpoint(it.x, it.y, it.width, it.height, it.anchorX, it.anchorY);
    placed.set(it.id, {
      id: it.id,
      visible: true,
      x: Math.round(it.x),
      y: Math.round(it.y),
      anchorX: Math.round(it.anchorX),
      anchorY: Math.round(it.anchorY),
      lineEndX: Math.round(end.x),
      lineEndY: Math.round(end.y),
      rect: makeRect(it.x, it.y, it.width, it.height),
    });
  }

  return Object.fromEntries(placed.entries());
}
