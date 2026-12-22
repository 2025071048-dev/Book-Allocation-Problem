/*
  HALDIGHATI_OPENING_SETUP.jsx    After Effects 2022+ (ExtendScript, ES3)
  -----------------------------------------------------------------------------
  Builds the 13 s documentary opening scaffold, one pass, inside an undo group:

    Folders   HALDIGHATI_OPENING / 00_SOURCE, 01_COMPS, 02_CARDS
    Comps     PRESENTER_KEY   keyed presenter + spill choke + turmeric rim light
              MAP_WORLD       3D parallax plates, camera rig, ring + arrows + tokens
              DATE_CARD       "18 JUNE 1576" card (reusable)
              LOWER_THIRD     name / role card (reusable)
              CALLOUTS_ALL    every on-screen callout, timed to the edit sheet
              MAIN_13s        final assembly + grade + grain + vignette
    Markers   20 cue markers on MAIN_13s (+ haldighati_cues.csv for Premiere)

  Run: File > Scripts > Run Script File.  Needs Preferences > Scripting & Expressions >
  "Allow Scripts to Write Files and Access Network" ON only for the CSV (optional).
  Run it on a COPY of your project first. Re-running creates a second set of comps.

  Everything on-screen is keyframes (no expressions) except the optional paper "boil"
  (CFG.BOIL).  All art is PLACEHOLDER solids named "... (REPLACE)": swap in your scans.
  Change times in ONE place: the T block below.
*/
(function HALDIGHATI_OPENING_SETUP() {

  // ===================================================================== CONFIG
  var CFG = {
    W: 1920, H: 1080, FPS: 29.97,
    DUR: 13.0543,                       // matches your clip (13.0543 s)
    PRESENTER_PATH: "",                 // "" = file dialog; or "/Users/you/clip.mp4"
    PRES_FACE: [960, 470],              // face point inside the fit-to-comp precomp
    PRES_POS: [1240, 470],              // where that face point lands in MAIN (right third)
    SCREEN_RGB: [0.208, 0.996, 0.0, 1], // measured screen green: RGB 53,254,0
    PAPER: [0.937, 0.902, 0.824],       // #EFE6D2
    INK: [0.118, 0.118, 0.118],         // #1E1E1E
    RED: [0.784, 0.220, 0.180],         // #C8382E  ink marks only
    TURMERIC: [0.878, 0.647, 0.149],    // #E0A526  the ONE accent (Haldi = turmeric)
    MARGIN: 110,
    BOIL: true                          // posterizeTime(6) wiggle on paper plates
  };

  // ===================================================================== TIMES (seconds)
  // Provisional: snap each to the first frame of the spoken word on your waveform.
  var T = {
    flashOut: 0.13,                     // 4-frame UNRESOLVED? flash (open loop)
    dateIn: 0.17, dateOut: 2.35,
    ringIn: 0.50, ringOut: 1.30,
    mewarIn: 2.35, mughalIn: 3.10,
    ltIn: 3.10, ltOut: 5.55,
    pushIn: 4.52, pushOut: 5.40,        // Mewar arrow pushes the Mughal token back
    pivot: 6.00,                        // the word "Magar"
    magarOut: 6.95,
    askIn: 8.60, askOut: 10.00,
    umbrellaIn: 9.00,
    unresIn: 10.15, unresOut: 12.00,
    finalIn: 11.95
  };
  var END = CFG.DUR;

  // ===================================================================== STATE / HELPERS
  var LOG = [];
  var STEP = "start";
  function note(s) { LOG.push(s); }
  function step(s) { STEP = s; }
  function c4(c) { return [c[0], c[1], c[2], 1]; }
  function pad2(n) { return (n < 10 ? "0" : "") + n; }
  function tcode(sec) {
    var fr = Math.round(sec * CFG.FPS), ff = fr % 30, ss = Math.floor(fr / 30) % 60, mm = Math.floor(fr / 1800);
    return "00:" + pad2(mm) + ":" + pad2(ss) + ":" + pad2(ff);
  }
  // Position can be "separated" (X/Y/Z) on some layers/AE setups, which hides the combined property and makes
  // setValue fail with "property or a parent property is hidden". Always re-combine before using it.
  function unsep(p) {
    try { if (p && p.canSetDimensionsSeparated && p.dimensionsSeparated) { p.dimensionsSeparated = false; } } catch (e) {}
  }
  function tr(L, m) {
    var p = L.property("ADBE Transform Group").property(m);
    if (m === "ADBE Position") { unsep(p); }
    return p;
  }

  function pickFont(list) {
    var i, f;
    try {
      if (app.fonts && app.fonts.getFontsByPostScriptName) {
        for (i = 0; i < list.length; i++) {
          f = app.fonts.getFontsByPostScriptName(list[i]);
          if (f && f.length > 0) return list[i];
        }
        note("fonts: none of " + list.join(" / ") + " found; AE will substitute.");
        return list[list.length - 1];
      }
    } catch (e) {}
    return list[0];
  }
  var F = {
    serifB:  pickFont(["Georgia-Bold", "TimesNewRomanPS-BoldMT", "Times-Bold"]),
    serifBI: pickFont(["Georgia-BoldItalic", "TimesNewRomanPS-BoldItalicMT", "Times-BoldItalic"]),
    sans:    pickFont(["HelveticaNeue-CondensedBold", "ArialNarrow-Bold", "Arial-BoldMT", "Helvetica-Bold"]),
    mono:    pickFont(["CourierNewPS-BoldMT", "Courier-Bold", "Courier"])
  };

  function findProp(grp, needles) {
    var i, j, p;
    for (i = 1; i <= grp.numProperties; i++) {
      p = grp.property(i);
      for (j = 0; j < needles.length; j++) { if (p.name.indexOf(needles[j]) >= 0) return p; }
    }
    return null;
  }
  function setNamed(grp, needles, val, label) {
    var p = findProp(grp, needles);
    if (!p) { note("not found: " + label); return false; }
    try { p.setValue(val); return true; } catch (e) { note("could not set " + label + ": " + e.message); return false; }
  }
  // safe set on a transform property: logs and carries on instead of stopping the whole build
  function svt(L, m, val, label) {
    try { tr(L, m).setValue(val); return true; }
    catch (e) { note("could not set " + label + ": " + e.message); return false; }
  }
  function addFx(layer, match, name) {
    var fx = null;
    try { fx = layer.property("ADBE Effect Parade").addProperty(match); } catch (e) { fx = null; }
    if (!fx) { note("effect unavailable: " + match); return null; }
    if (name) { fx.name = name; }
    return fx;
  }

  // ---- keyframes
  function keys(prop, arr) { var i; for (i = 0; i < arr.length; i++) { prop.setValueAtTime(arr[i][0], arr[i][1]); } }
  function dimsOf(prop) {
    var v;
    try {
      if (prop.isSpatial) { return 1; }
      v = prop.value;
      return (typeof v === "object" && v.length) ? v.length : 1;
    } catch (e) { return 1; }
  }
  function easeKey(prop, k, inInf, outInf) {
    var d = dimsOf(prop), a = [], b = [], j;
    for (j = 0; j < d; j++) { a.push(new KeyframeEase(0, inInf)); b.push(new KeyframeEase(0, outInf)); }
    try { prop.setTemporalEaseAtKey(k, a, b); } catch (e) { note("ease skipped on " + prop.name); }
  }
  function ease(prop, inInf, outInf) { var k; for (k = 1; k <= prop.numKeys; k++) { easeKey(prop, k, inInf, outInf); } }

  // ---- structure
  var proj = app.project;
  function mkFolder(name, parent) { var f = proj.items.addFolder(name); if (parent) { f.parentFolder = parent; } return f; }
  function mkComp(name, w, h, dur, folder) {
    var c = proj.items.addComp(name, w, h, 1, dur, CFG.FPS);
    c.parentFolder = folder; c.bgColor = CFG.PAPER; return c;
  }

  // ---- text
  function addText(comp, str, o) {
    var L = comp.layers.addText(str), prop, td, r, cx;
    L.name = o.name;
    prop = L.property("ADBE Text Properties").property("ADBE Text Document");
    td = prop.value;
    td.resetCharStyle();
    td.fontSize = o.size; td.fillColor = o.color; td.applyFill = true; td.applyStroke = false;
    td.font = o.font; td.justification = ParagraphJustification.LEFT_JUSTIFY;
    try { td.tracking = o.tracking || 0; } catch (e1) {}
    try { if (o.leading) { td.autoLeading = false; td.leading = o.leading; } } catch (e2) {}
    try { td.digitSet = DigitSet.DEFAULT_DIGITS; } catch (e3) {}
    prop.setValue(td);
    r = L.sourceRectAtTime(0, false);
    tr(L, "ADBE Anchor Point").setValue([r.left + r.width / 2, r.top + r.height / 2]);
    cx = (o.left !== undefined) ? (o.left + r.width / 2) : o.cx;
    tr(L, "ADBE Position").setValue([cx, o.cy]);
    return L;
  }
  function typeOn(L, full, t0, step) {
    var prop = L.property("ADBE Text Properties").property("ADBE Text Document"), td = prop.value, n = full.length, i;
    for (i = 2; i < n; i += 2) { td.text = full.substr(0, i); prop.setValueAtTime(t0 + (i / 2) * step, td); }
    td.text = full; prop.setValueAtTime(t0 + Math.ceil(n / 2) * step, td);
  }
  function slab(comp, L, color, padX, padY, name, opacity) {
    var r = L.sourceRectAtTime(0, false), p = tr(L, "ADBE Position").value, s;
    s = comp.layers.addSolid(color, name, Math.round(r.width + padX * 2), Math.round(r.height + padY * 2), 1, END);
    tr(s, "ADBE Position").setValue([p[0], p[1]]);
    tr(s, "ADBE Opacity").setValue(opacity);
    s.moveAfter(L);
    return s;
  }

  // ---- shapes: stroked polylines with Trim Paths
  function strokePolylines(comp, name, polys, color, width, closed, pos) {
    var sl = comp.layers.addShape(), g, gc, i, k = 0, p, shp, st, tm;
    sl.name = name;
    g = sl.property("ADBE Root Vectors Group").addProperty("ADBE Vector Group");
    gc = g.property("ADBE Vectors Group");
    for (i = 0; i < polys.length; i++) { gc.addProperty("ADBE Vector Shape - Group"); }
    gc.addProperty("ADBE Vector Graphic - Stroke");
    gc.addProperty("ADBE Vector Filter - Trim");
    gc = sl.property("ADBE Root Vectors Group").property(1).property("ADBE Vectors Group");   // re-fetch
    for (i = 1; i <= gc.numProperties; i++) {
      p = gc.property(i);
      if (p.matchName === "ADBE Vector Shape - Group") {
        shp = new Shape(); shp.vertices = polys[k]; shp.closed = !!closed;
        p.property("ADBE Vector Shape").setValue(shp); k++;
      }
    }
    st = gc.property("ADBE Vector Graphic - Stroke");
    st.property("ADBE Vector Stroke Color").setValue(c4(color));
    st.property("ADBE Vector Stroke Width").setValue(width);
    try { st.property("ADBE Vector Stroke Line Cap").setValue(2); } catch (e) {}
    tm = gc.property("ADBE Vector Filter - Trim");
    tr(sl, "ADBE Anchor Point").setValue([0, 0]);
    tr(sl, "ADBE Position").setValue(pos || [0, 0]);
    return { layer: sl, trimEnd: tm.property("ADBE Vector Trim End") };
  }
  function strokeEllipse(comp, name, size, color, width) {
    var sl = comp.layers.addShape(), g, gc, el, st, tm;
    sl.name = name;
    g = sl.property("ADBE Root Vectors Group").addProperty("ADBE Vector Group");
    gc = g.property("ADBE Vectors Group");
    gc.addProperty("ADBE Vector Shape - Ellipse");
    gc.addProperty("ADBE Vector Graphic - Stroke");
    gc.addProperty("ADBE Vector Filter - Trim");
    gc = sl.property("ADBE Root Vectors Group").property(1).property("ADBE Vectors Group");
    gc.property("ADBE Vector Shape - Ellipse").property("ADBE Vector Ellipse Size").setValue(size);
    st = gc.property("ADBE Vector Graphic - Stroke");
    st.property("ADBE Vector Stroke Color").setValue(c4(color));
    st.property("ADBE Vector Stroke Width").setValue(width);
    tm = gc.property("ADBE Vector Filter - Trim");
    tr(sl, "ADBE Anchor Point").setValue([0, 0]);
    return { layer: sl, trimEnd: tm.property("ADBE Vector Trim End") };
  }

  // ---- callout animation: modes pop | slam | slide | cut
  function anim(arr, t0, t1, mode, maxOp) {
    var i, L, op, sc, ps, p, hi = (maxOp === undefined) ? 100 : maxOp;
    for (i = 0; i < arr.length; i++) {
      L = arr[i];
      op = tr(L, "ADBE Opacity"); sc = tr(L, "ADBE Scale"); ps = tr(L, "ADBE Position"); p = ps.value;
      if (mode === "slam") {
        keys(sc, [[t0, [150, 150]], [t0 + 0.17, [100, 100]]]); ease(sc, 85, 25);
        keys(op, [[t0, 0], [t0 + 0.07, hi]]);
      } else if (mode === "slide") {
        keys(ps, [[t0, [p[0] - 36, p[1]]], [t0 + 0.30, [p[0], p[1]]]]); ease(ps, 60, 70);
        keys(op, [[t0, 0], [t0 + 0.18, hi]]);
      } else if (mode === "cut") {
        keys(op, [[t0, 0], [t0 + 0.034, hi]]);
      } else {
        keys(sc, [[t0, [88, 88]], [t0 + 0.14, [104, 104]], [t0 + 0.26, [100, 100]]]); ease(sc, 55, 75);
        keys(op, [[t0, 0], [t0 + 0.12, hi]]);
      }
      keys(op, [[t1 - 0.15, hi], [t1, 0]]);
      L.inPoint = t0; L.outPoint = t1;
    }
  }

  // ===================================================================== IMPORT
  function isVideoName(n) { return /\.(mp4|mov|m4v|mxf|avi|mkv|webm|mpg|mpeg)$/i.test(n); }
  function importPresenter(folder) {
    var f = null, item = null, tries = 0;
    while (tries < 3 && !item) {
      try {
        if (tries === 0 && CFG.PRESENTER_PATH) { f = new File(CFG.PRESENTER_PATH); }
        else {
          try {   // macOS: the filter function greys out everything except folders and video files
            f = File.openDialog("Select the green-screen VIDEO clip (.mp4 / .mov). Cancel = placeholder",
              function (ff) { return (ff instanceof Folder) || isVideoName(ff.name); });
          } catch (e00) { f = File.openDialog("Select the green-screen VIDEO clip (.mp4 / .mov). Cancel = placeholder"); }
        }
      } catch (e0) { f = null; }
      if (!f) { break; }                                   // cancelled
      if (!f.exists || !isVideoName(f.name)) {
        alert("That is not a video file:\n" + f.name + "\n\nPick the green-screen clip (.mp4 / .mov).");
        tries++; continue;
      }
      try { item = proj.importFile(new ImportOptions(f)); } catch (e1) { item = null; note("import failed: " + e1.message); }
      if (item && (!item.hasVideo || item.width < 320)) {
        note("Imported item is not a usable video (" + item.width + "x" + item.height + "); removed it.");
        try { item.remove(); } catch (e2) {}
        item = null; tries++;
      }
    }
    if (item) { item.parentFolder = folder; }
    else { note("No footage imported: a green PLACEHOLDER solid was used. Replace it, keep the effects."); }
    return item;
  }

  // ===================================================================== PRESENTER_KEY
  function buildPresenter(folder, footage) {
    var pk = mkComp("PRESENTER_KEY", CFG.W, CFG.H, END, folder), base, fit = 100, fxp, kl, ch, rimMatte, rim, bl, fl, ok, src;
    if (footage) {
      note("footage: " + footage.width + "x" + footage.height + ", video=" + footage.hasVideo + ", audio=" + footage.hasAudio);
      if (!footage.hasVideo || !footage.width) { note("Imported file has no video track: using the green placeholder instead."); footage = null; }
    }
    if (footage) {
      // wrap the raw footage in its own comp; all scaling happens on the wrapper layer
      src = mkComp("PRES_SRC (footage wrapper)", footage.width, footage.height, END, folder);
      src.layers.add(footage);
      base = pk.layers.add(src);
      fit = CFG.W / footage.width * 100;
      svt(base, "ADBE Scale", [fit, fit], "presenter scale");
      svt(base, "ADBE Position", [CFG.W / 2, CFG.H / 2], "presenter position");
    } else {
      base = pk.layers.addSolid([CFG.SCREEN_RGB[0], CFG.SCREEN_RGB[1], CFG.SCREEN_RGB[2]], "PRESENTER_PLACEHOLDER", CFG.W, CFG.H, 1, END);
    }
    base.name = "PRES_keyed";
    kl = addFx(base, "Keylight 906", "Keylight (sample screen, then View = Final Result)");
    if (kl) { setNamed(kl, ["Screen Colour", "Screen Color"], CFG.SCREEN_RGB, "Keylight screen colour"); }
    ch = addFx(base, "ADBE Simple Choker", "Matte choke (1 px)");
    if (ch) { setNamed(ch, ["Choke"], 1, "choker amount"); }

    // rim light = original silhouette minus an offset copy, filled turmeric, added on top
    rimMatte = base.duplicate(); rimMatte.name = "RIM_matte (offset copy, hidden)";
    tr(rimMatte, "ADBE Position").setValue([CFG.W / 2 + 7, CFG.H / 2 + 5]);
    bl = addFx(rimMatte, "ADBE Gaussian Blur 2", "Soften rim");
    if (bl) { setNamed(bl, ["Blurriness"], 3, "rim blur"); }
    rim = base.duplicate(); rim.name = "RIM_light (turmeric, Add)";
    fl = addFx(rim, "ADBE Fill", "Rim colour");
    if (fl) { setNamed(fl, ["Color", "Colour"], c4(CFG.TURMERIC), "rim fill colour"); }
    rim.blendingMode = BlendingMode.ADD;
    tr(rim, "ADBE Opacity").setValue(60);
    ok = false;
    try { rim.setTrackMatte(rimMatte, TrackMatteType.ALPHA_INVERTED); ok = true; } catch (e1) {}
    if (!ok) {
      try { rimMatte.moveBefore(rim); rim.trackMatteType = TrackMatteType.ALPHA_INVERTED; ok = true; } catch (e2) {}
    }
    if (ok) { rimMatte.enabled = false; } else { note("RIM_light track matte not set: set it to Alpha Inverted Matte 'RIM_matte'."); }
    return { comp: pk, fit: fit };
  }

  // ===================================================================== MAP_WORLD
  function buildMap(folder) {
    var mw = mkComp("MAP_WORLD", CFG.W, CFG.H, END, folder), cam, zoom = 1777.78, nPan, nZoom, adj, bw, ring, ring2, arrow, fog, tk;
    var cx = CFG.W / 2, cy = CFG.H / 2;
    cam = mw.layers.addCamera("CAM_main", [cx, cy]);
    try { zoom = cam.property("ADBE Camera Options Group").property("ADBE Camera Zoom").value; } catch (e) {}
    tr(cam, "ADBE Position").setValue([cx, cy, -zoom]);
    nPan = mw.layers.addNull(); nPan.name = "CAM_PAN"; nPan.threeDLayer = true;
    nZoom = mw.layers.addNull(); nZoom.name = "CAM_ZOOM"; nZoom.threeDLayer = true;
    tr(nPan, "ADBE Anchor Point").setValue([0, 0, 0]); tr(nPan, "ADBE Position").setValue([0, 0, 0]);
    tr(nZoom, "ADBE Anchor Point").setValue([0, 0, 0]); tr(nZoom, "ADBE Position").setValue([0, 0, 0]);
    nZoom.parent = nPan; cam.parent = nZoom;

    function f(z) { return (zoom + z) / zoom; }
    function world(sx, sy, z) { var k = f(z); return [cx + (sx - cx) * k, cy + (sy - cy) * k, z]; }
    function place(L, sx, sy, z, mult) {
      var k = f(z) * 100 * (mult || 1);
      L.threeDLayer = true;
      tr(L, "ADBE Position").setValue(world(sx, sy, z));
      tr(L, "ADBE Scale").setValue([k, k, k]);
    }
    function plate(name, z, color, op, blur, boil, w, h, sx, sy) {
      var L = mw.layers.addSolid(color, name, Math.round(w), Math.round(h), 1, END), b, pz;
      place(L, sx, sy, z, 1);
      tr(L, "ADBE Opacity").setValue(op);
      if (blur > 0) { b = addFx(L, "ADBE Gaussian Blur 2", "Depth blur"); if (b) { setNamed(b, ["Blurriness"], blur, "plate blur"); } }
      if (boil && CFG.BOIL) { try { tr(L, "ADBE Position").expression = "posterizeTime(6); wiggle(2, 3);"; } catch (e) {} }
      return L;
    }
    function snap12(L) { var p = addFx(L, "ADBE Posterize Time", "Vox 12 fps"); if (p) { try { p.property(1).setValue(12); } catch (e) {} } }

    // plates, far to near (REPLACE each solid with your scan / cutout)
    plate("PLATE_00_sky_dusk (REPLACE)", 9000, [0.89, 0.80, 0.62], 100, 6, true, CFG.W * 1.25, CFG.H * 1.25, cx, cy);
    plate("PLATE_01_aravalli_ridge_far (REPLACE)", 6200, [0.60, 0.47, 0.35], 100, 4, true, CFG.W * 1.2, CFG.H * 0.7, cx, cy + 200);
    plate("PLATE_02_antique_map_mewar (REPLACE)", 3600, [0.94, 0.90, 0.82], 100, 0, true, 1500, 880, 700, 520);

    ring = strokeEllipse(mw, "MARK_haldighati_ring", [230, 230], CFG.RED, 10);
    place(ring.layer, 560, 470, 3000, 1);
    keys(ring.trimEnd, [[T.ringIn, 0], [T.ringOut, 100]]); ease(ring.trimEnd, 60, 70);
    snap12(ring.layer);

    arrow = strokePolylines(mw, "MARK_mewar_push_arrow (EDIT PATH)",
      [[[0, 0], [250, 0]], [[250, 0], [215, -26]], [[250, 0], [215, 26]]], CFG.RED, 12, false, [0, 0]);
    place(arrow.layer, 360, 800, 1300, 1);
    keys(arrow.trimEnd, [[T.pushIn, 0], [T.pushOut, 100]]); ease(arrow.trimEnd, 60, 40);

    tk = plate("TOKEN_mewar_army (REPLACE)", 1300, [0.80, 0.50, 0.14], 100, 0, false, 420, 230, 330, 700);
    keys(tr(tk, "ADBE Opacity"), [[0, 0], [T.mewarIn, 0], [T.mewarIn + 0.05, 100]]);
    keys(tr(tk, "ADBE Position"), [[T.mewarIn, world(-260, 700, 1300)], [T.mewarIn + 0.50, world(330, 700, 1300)],
      [T.pushIn, world(330, 700, 1300)], [T.pushOut, world(520, 700, 1300)],
      [T.askIn, world(520, 700, 1300)], [T.askIn + 0.50, world(520, -260, 1300)]]);
    ease(tr(tk, "ADBE Position"), 60, 40); snap12(tk);

    tk = plate("TOKEN_mughal_army (REPLACE)", 1300, [0.16, 0.16, 0.19], 100, 0, false, 420, 230, 760, 640);
    keys(tr(tk, "ADBE Opacity"), [[0, 0], [T.mughalIn, 0], [T.mughalIn + 0.05, 100]]);
    keys(tr(tk, "ADBE Position"), [[T.mughalIn, world(760, -260, 1300)], [T.mughalIn + 0.40, world(760, 640, 1300)],
      [T.pushIn, world(760, 640, 1300)], [T.pushOut, world(960, 640, 1300)]]);
    ease(tr(tk, "ADBE Position"), 60, 40); snap12(tk);

    tk = plate("TOKEN_umbrella_chieftain (REPLACE)", 1300, [0.95, 0.90, 0.78], 100, 0, false, 150, 150, 440, 700);
    keys(tr(tk, "ADBE Opacity"), [[0, 0], [T.umbrellaIn, 0], [T.umbrellaIn + 0.40, 100]]); snap12(tk);
    ring2 = strokeEllipse(mw, "MARK_umbrella_ring", [210, 210], CFG.RED, 9);
    place(ring2.layer, 440, 700, 1300, 1);
    keys(ring2.trimEnd, [[T.umbrellaIn + 0.20, 0], [T.umbrellaIn + 0.80, 100]]); ease(ring2.trimEnd, 60, 70);

    fog = plate("FOG_dust (REPLACE, Screen)", 700, [0.92, 0.82, 0.70], 30, 8, false, CFG.W * 1.4, CFG.H * 0.6, cx, cy + 260);
    fog.blendingMode = BlendingMode.SCREEN;
    keys(tr(fog, "ADBE Position"), [[0, world(cx - 60, cy + 260, 700)], [END, world(cx + 60, cy + 260, 700)]]);

    // pivot: world goes black & white in 3 frames and stays
    adj = mw.layers.addSolid([1, 1, 1], "ADJ_pivot_B&W", CFG.W, CFG.H, 1, END);
    adj.adjustmentLayer = true;
    bw = addFx(adj, "ADBE Black&White", "B&W");
    keys(tr(adj, "ADBE Opacity"), [[0, 0], [T.pivot, 0], [T.pivot + 0.10, 100]]);

    // camera: slow push, pivot dolly spike, settle, drift to the end (z = forward)
    keys(tr(nZoom, "ADBE Position"), [[0, [0, 0, 0]], [T.pivot, [0, 0, 380]], [T.pivot + 0.20, [0, 0, 560]],
      [T.pivot + 1.20, [0, 0, 520]], [END, [0, 0, 700]]]);
    easeKey(tr(nZoom, "ADBE Position"), 1, 40, 60); easeKey(tr(nZoom, "ADBE Position"), 2, 60, 15);
    easeKey(tr(nZoom, "ADBE Position"), 3, 90, 40);  easeKey(tr(nZoom, "ADBE Position"), 4, 60, 60);
    easeKey(tr(nZoom, "ADBE Position"), 5, 70, 40);
    keys(tr(nPan, "ADBE Position"), [[0, [0, 0, 0]], [T.pivot, [-70, 0, 0]], [END, [-120, 10, 0]]]);
    ease(tr(nPan, "ADBE Position"), 50, 50);
    return mw;
  }

  // ===================================================================== DATE_CARD (reusable)
  function buildDateCard(folder, t0, t1) {
    var d = t1 - t0, c = mkComp("DATE_CARD", 960, 260, d, folder), paper, rule, dt, sub;
    paper = c.layers.addSolid(CFG.PAPER, "card_paper", 920, 232, 1, d);
    tr(paper, "ADBE Position").setValue([480, 130]);
    keys(tr(paper, "ADBE Opacity"), [[0, 0], [0.12, 92], [d - 0.22, 92], [d, 0]]);
    rule = strokePolylines(c, "ink_rule", [[[40, 40], [920, 40]]], CFG.RED, 7, false, [0, 0]);
    keys(rule.trimEnd, [[0, 0], [0.30, 100]]); ease(rule.trimEnd, 60, 70);
    keys(tr(rule.layer, "ADBE Opacity"), [[d - 0.22, 100], [d, 0]]);
    dt = addText(c, "18 JUNE 1576", { name: "date", font: F.serifB, size: 104, color: CFG.INK, left: 40, cy: 118, tracking: 20 });
    sub = addText(c, "HALDIGHATI \u00B7 MEWAR \u00B7 ARAVALLI", { name: "place", font: F.mono, size: 26, color: CFG.INK, left: 44, cy: 214, tracking: 140 });
    anim([dt], 0.08, d, "slide"); anim([sub], 0.25, d, "cut");
    return c;
  }

  // ===================================================================== LOWER_THIRD (reusable)
  function buildLowerThird(folder, t0, t1) {
    var d = t1 - t0, c = mkComp("LOWER_THIRD", 1000, 170, d, folder), bar, bg, n1, n2;
    bg = c.layers.addSolid(CFG.INK, "ink_slab", 980, 150, 1, d);
    tr(bg, "ADBE Position").setValue([500, 85]);
    bar = c.layers.addSolid(CFG.TURMERIC, "turmeric_bar", 12, 150, 1, d);
    tr(bar, "ADBE Position").setValue([16, 85]);
    n1 = addText(c, "MAN SINGH I \u00B7 AMBER", { name: "name", font: F.serifB, size: 50, color: CFG.PAPER, left: 50, cy: 62, tracking: 20 });
    n2 = addText(c, "COMMANDED THE MUGHAL ARMY", { name: "role", font: F.sans, size: 28, color: CFG.TURMERIC, left: 52, cy: 118, tracking: 110 });
    anim([bg], 0, d, "slide", 92); anim([bar], 0, d, "slide", 100);
    anim([n1], 0.08, d, "slide"); anim([n2], 0.16, d, "slide");
    return c;
  }

  // ===================================================================== CALLOUTS_ALL
  function stamp(comp, name, str, cx, cy, t0, t1) {
    var t = addText(comp, str, { name: name + "_text", font: F.serifBI, size: 92, color: CFG.RED, cx: cx, cy: cy, tracking: 20 });
    var r = t.sourceRectAtTime(0, false), w = r.width + 118, h = r.height + 82, bg, fr;
    bg = slab(comp, t, CFG.PAPER, 35, 25, name + "_paper", 100);
    fr = strokePolylines(comp, name + "_frame", [[[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]]], CFG.RED, 9, true, [cx, cy]);
    tr(t, "ADBE Rotate Z").setValue(-4); tr(bg, "ADBE Rotate Z").setValue(-4); tr(fr.layer, "ADBE Rotate Z").setValue(-4);
    anim([bg, t, fr.layer], t0, t1, "slam");
    return t;
  }
  function buildCallouts(folder, dateCard, lowerThird) {
    var co = mkComp("CALLOUTS_ALL", CFG.W, CFG.H, END, folder), L, a, b, sa, sb, M = CFG.MARGIN, und, q, qs, sub, subs;

    // bottom-up so the stacking order is: flash / final / unresolved / ask / magar / lower third / date
    L = co.layers.add(dateCard); L.name = "DATE_CARD";
    L.startTime = T.dateIn; tr(L, "ADBE Position").setValue([M + 480, 130 + 130]);
    L.outPoint = T.dateOut;

    L = co.layers.add(lowerThird); L.name = "LOWER_THIRD";
    L.startTime = T.ltIn; tr(L, "ADBE Position").setValue([M + 500, CFG.H - 100 - 85]);
    L.outPoint = T.ltOut;

    // MAGAR... pivot card
    a = addText(co, "MAGAR\u2026", { name: "MAGAR_text", font: F.serifBI, size: 170, color: CFG.INK, left: M, cy: 470, tracking: 0 });
    sa = slab(co, a, CFG.PAPER, 34, 20, "MAGAR_paper", 94);
    und = strokePolylines(co, "MAGAR_underline", [[[M, 585], [M + 250, 592], [M + 520, 583], [M + 700, 589]]], CFG.RED, 12, false, [0, 0]);
    keys(und.trimEnd, [[T.pivot + 0.05, 0], [T.pivot + 0.35, 100]]); ease(und.trimEnd, 50, 40);
    keys(tr(und.layer, "ADBE Opacity"), [[T.magarOut - 0.15, 100], [T.magarOut, 0]]);
    und.layer.inPoint = T.pivot; und.layer.outPoint = T.magarOut;
    anim([sa], T.pivot, T.magarOut, "slam", 94); anim([a], T.pivot, T.magarOut, "slam");

    // LEFT... OR / PERSUADED TO LEAVE?
    a = addText(co, "LEFT\u2026 OR", { name: "ASK_a", font: F.serifB, size: 54, color: CFG.PAPER, left: M, cy: 420, tracking: 20 });
    b = addText(co, "PERSUADED TO LEAVE?", { name: "ASK_b", font: F.serifB, size: 54, color: CFG.INK, left: M, cy: 500, tracking: 20 });
    sa = slab(co, a, CFG.INK, 26, 14, "ASK_a_slab", 92);
    sb = slab(co, b, CFG.TURMERIC, 26, 14, "ASK_b_slab", 100);
    anim([sa, a], T.askIn, T.askOut, "slide"); anim([sb, b], T.askIn + 0.12, T.askOut, "slide");
    keys(tr(sa, "ADBE Opacity"), [[T.askIn + 0.18, 92]]);   // keep slab at 92%

    // UNRESOLVED? stamp (same asset as the 4-frame flash at frame 0)
    stamp(co, "UNRESOLVED", "UNRESOLVED?", 560, 560, T.unresIn, T.unresOut);

    // final cliffhanger card, typed on
    q = addText(co, "WHAT REALLY HAPPENED\rIN THOSE FINAL\rMINUTES?", { name: "FINAL_Q", font: F.serifB, size: 60, color: CFG.PAPER, left: M, cy: 440, tracking: 10, leading: 72 });
    qs = slab(co, q, CFG.INK, 30, 24, "FINAL_Q_slab", 92);
    sub = addText(co, "WHY DO HISTORIANS STILL ARGUE?", { name: "FINAL_sub", font: F.mono, size: 26, color: CFG.TURMERIC, left: M, cy: 640, tracking: 120 });
    subs = slab(co, sub, CFG.INK, 20, 12, "FINAL_sub_slab", 92);
    typeOn(q, "WHAT REALLY HAPPENED\rIN THOSE FINAL\rMINUTES?", T.finalIn + 0.10, 0.035);
    anim([qs], T.finalIn, END, "pop", 92); anim([q], T.finalIn, END, "cut");
    anim([subs], T.finalIn + 0.70, END, "cut", 92); anim([sub], T.finalIn + 0.70, END, "cut");

    // frame 0 flash: UNRESOLVED? stamp for 4 frames, then smash cut to the world
    stamp(co, "FLASH", "UNRESOLVED?", 560, 560, 0, T.flashOut);
    return co;
  }

  // ===================================================================== MAIN_13s
  function buildMain(folder, pk, mapComp, calloutsComp) {
    var m = mkComp("MAIN_13s", CFG.W, CFG.H, END, folder), cap = 10000 / pk.fit, sc, pres, bgl, mapL, dim, co, gr, g, tint, bc, gn, noise, vg, mk, sh, k, i;
    function cp(v) { return Math.min(v, cap); }

    bgl = m.layers.addSolid(CFG.PAPER, "BG_PAPER (REPLACE with scanned paper)", CFG.W, CFG.H, 1, END);
    if (CFG.BOIL) { try { tr(bgl, "ADBE Position").expression = "posterizeTime(6); wiggle(2, 4);"; } catch (e) {} }
    mapL = m.layers.add(mapComp); mapL.name = "MAP_WORLD";

    pres = m.layers.add(pk.comp); pres.name = "PRESENTER (keyed + rim)";
    tr(pres, "ADBE Anchor Point").setValue(CFG.PRES_FACE);
    tr(pres, "ADBE Position").setValue(CFG.PRES_POS);
    sc = tr(pres, "ADBE Scale");
    // slow push, "Magar" punch (6 frames), settle, slow push to the cliffhanger; capped at native source res
    keys(sc, [[0, [100, 100]], [T.pivot, [cp(108), cp(108)]], [T.pivot + 0.20, [cp(116), cp(116)]],
      [T.pivot + 1.20, [cp(114), cp(114)]], [END, [cp(122), cp(122)]]]);
    easeKey(sc, 1, 40, 60); easeKey(sc, 2, 60, 15); easeKey(sc, 3, 90, 40); easeKey(sc, 4, 60, 60); easeKey(sc, 5, 70, 40);

    dim = m.layers.addSolid([0.03, 0.03, 0.03], "DIM_final", CFG.W, CFG.H, 1, END);
    keys(tr(dim, "ADBE Opacity"), [[0, 0], [11.70, 0], [12.90, 35]]); ease(tr(dim, "ADBE Opacity"), 50, 50);

    co = m.layers.add(calloutsComp); co.name = "CALLOUTS_ALL (eye off = clean plate pass)";

    gr = m.layers.addSolid([1, 1, 1], "GRADE", CFG.W, CFG.H, 1, END); gr.adjustmentLayer = true;
    tint = addFx(gr, "ADBE Tint", "Warm paper tint");
    if (tint) {
      try { tint.property(1).setValue([0.10, 0.06, 0.04, 1]); tint.property(2).setValue([1, 0.95, 0.85, 1]); tint.property(3).setValue(14); } catch (e1) { note("tint values not set"); }
    }
    bc = addFx(gr, "ADBE Brightness & Contrast 2", "Contrast");
    if (bc) { setNamed(bc, ["Contrast"], 12, "contrast"); }

    gn = m.layers.addSolid([1, 1, 1], "FIN_Grain", CFG.W, CFG.H, 1, END); gn.adjustmentLayer = true;
    noise = addFx(gn, "ADBE Noise", "Grain");
    if (noise) {
      setNamed(noise, ["Amount of Noise"], 3.5, "grain amount");
      if (!findProp(noise, ["Color Noise"])) { try { noise.property(2).setValue(0); } catch (e3) { note("grain is colour noise: untick Use Color Noise in FIN_Grain"); } }
      else { setNamed(noise, ["Color Noise"], 0, "mono grain"); }
    }

    vg = m.layers.addSolid([0, 0, 0], "FIN_Vignette", CFG.W, CFG.H, 1, END);
    try {
      mk = vg.property("ADBE Mask Parade").addProperty("ADBE Mask Atom");
      sh = new Shape();
      sh.vertices = [[960, -80], [2000, 540], [960, 1160], [-80, 540]];
      k = 0.5523;
      sh.outTangents = [[k * 1040, 0], [0, k * 620], [-k * 1040, 0], [0, -k * 620]];
      sh.inTangents = [[-k * 1040, 0], [0, -k * 620], [k * 1040, 0], [0, k * 620]];
      sh.closed = true;
      mk.property("ADBE Mask Shape").setValue(sh);
      mk.property("ADBE Mask Feather").setValue([380, 380]);
      mk.inverted = true;
      tr(vg, "ADBE Opacity").setValue(55);
    } catch (e2) { note("vignette mask not built: " + e2.message); }
    return m;
  }

  // ===================================================================== MARKERS + CSV
  // [time, label colour (1 red SFX, 2 yellow act, 3 aqua VO breath, 9 green callout, 11 orange camera), duration, "track | cue", "detail"]
  var CUES = [
    [0.00, 2, 6.00, "ACT 1 HOOK 0-6s", "Open loop first: UNRESOLVED? stamp flashes 4f, then smash cut to the map world. Presenter slow push begins (100 -> 108)."],
    [0.03, 1, 0.10, "A3 | stamp thump", "Short dry thump on the flash frame, 3 frames of silence, then the paper slap."],
    [T.dateIn, 9, T.dateOut - T.dateIn, "V3 | DATE CARD 18 JUNE 1576", "Pop in 8f. A3: paper slap on the first visible frame. A2: low drone fades in over 1.5 s."],
    [T.ringIn, 11, T.ringOut - T.ringIn, "V2 | red ring draws on Haldighati", "Trim Paths 0-100 over 0.8 s. A3: soft pen scratch."],
    [2.00, 3, 0.20, "VO breath 2.00-2.20 (measured)", "Paper-slide whoosh lands in this gap; Mewar token slides in at 2.35."],
    [T.ltIn, 9, T.ltOut - T.ltIn, "V3 | LOWER THIRD Man Singh I", "Snap to the first syllable of 'Man Singh'. A3: low thud as the Mughal token lands."],
    [T.pushIn, 3, 0.30, "VO breath 4.52-4.82 (measured)", "IMPACT in this gap: Mewar arrow pushes the Mughal token back (4.52-5.40)."],
    [4.82, 1, 1.20, "A3 | riser in", "Noise riser, ends at the pivot. Keep it ~18 dB under VO."],
    [5.70, 1, 0.30, "A2 | duck bed to silence", "Pull the bed to -inf inside the VO gap right before 'Magar' (measured gaps 5.84-5.90 and 6.32-6.44: use the one before the word)."],
    [T.pivot, 2, 4.00, "ACT 2 TURN 6-10s: MAGAR", "Pivot. World goes B&W in 3f, dolly spike, presenter punch 108 -> 116 in 6f. Move T.pivot if the word lands later."],
    [T.pivot + 0.034, 1, 0.20, "A3 | sub hit on 'Magar'", "One sub hit on the first syllable; riser cut dead."],
    [T.pivot + 0.067, 11, 0.20, "CAM | dolly spike", "CAM_ZOOM z 380 -> 560 in 6f (ease out 15 / in 90), settles to 520."],
    [T.askIn, 9, T.askOut - T.askIn, "V3 | LEFT... OR PERSUADED TO LEAVE?", "Slides in on 'yudh chhod diya'. A3: paper-lift whoosh as the Mewar token exits."],
    [T.umbrellaIn, 11, 0.80, "V2 | umbrella token + red ring", "Seed for the next chapter: the chieftain with the royal umbrella. Hold 0.8 s, no VO."],
    [9.86, 3, 0.20, "VO breath 9.86-10.06 (measured)", "Dip to black 4f, bed to silence, reverse swell starts at 10.00."],
    [10.00, 2, 3.05, "ACT 3 CLIFFHANGER 10-13s", "Nothing resolves: stamp, question, hard cut."],
    [T.unresIn, 9, T.unresOut - T.unresIn, "V3 | UNRESOLVED? stamp", "Slam 150 -> 100 in 5f. A3: stamp thud on the slam frame."],
    [T.finalIn, 9, END - T.finalIn, "V3 | FINAL QUESTION", "Typed on. Presenter ends at 122%. Brightness dips to 65%."],
    [12.65, 3, 0.15, "VO breath 12.65-12.80 (measured)", "Riser peaks and CUTS DEAD here: last word lands in near silence."],
    [END - 0.04, 1, 0.0, "A3 | heartbeat + hard cut to black", "One low heartbeat on the final frame, then black. No outro line."]
  ];

  function addMarkers(comp) {
    var used = {}, i, t, key, m;
    for (i = 0; i < CUES.length; i++) {
      t = CUES[i][0]; key = Math.round(t * 1000);
      while (used[key]) { t += 1 / CFG.FPS; key = Math.round(t * 1000); }
      used[key] = true;
      m = new MarkerValue(CUES[i][3] + " - " + CUES[i][4]);
      try { m.duration = CUES[i][2]; } catch (e1) {}
      try { m.label = CUES[i][1]; } catch (e2) {}
      comp.markerProperty.setValueAtTime(t, m);
    }
  }
  function writeCsv() {
    var dir, f, i, q;
    try {
      dir = proj.file ? proj.file.parent : Folder.desktop;
      f = new File(dir.fsName + "/haldighati_cues.csv");
      f.encoding = "UTF-8";
      if (!f.open("w")) { note("CSV not written (enable Allow Scripts to Write Files)."); return; }
      f.writeln("seconds,timecode_29.97,duration_s,cue,detail");
      for (i = 0; i < CUES.length; i++) {
        q = CUES[i];
        f.writeln(q[0].toFixed(3) + "," + tcode(q[0]) + "," + q[2].toFixed(2) + ",\"" + q[3] + "\",\"" + q[4] + "\"");
      }
      f.close(); note("Cue list written: " + f.fsName);
    } catch (e) { note("CSV not written: " + e.message); }
  }

  // ===================================================================== RUN
  app.beginUndoGroup("Haldighati opening setup");
  try {
    if (parseFloat(app.version) < 22) { note("AE " + app.version + ": built for 2022+; some steps may be skipped."); }
    var root = mkFolder("HALDIGHATI_OPENING", null);
    var fSrc = mkFolder("00_SOURCE", root), fComps = mkFolder("01_COMPS", root), fCards = mkFolder("02_CARDS", root);
    step("importing footage"); var footage = importPresenter(fSrc);
    step("PRESENTER_KEY"); var pk = buildPresenter(fComps, footage);
    step("MAP_WORLD"); var mapC = buildMap(fComps);
    step("DATE_CARD"); var dateC = buildDateCard(fCards, T.dateIn, T.dateOut);
    step("LOWER_THIRD"); var ltC = buildLowerThird(fCards, T.ltIn, T.ltOut);
    step("CALLOUTS_ALL"); var coC = buildCallouts(fComps, dateC, ltC);
    step("MAIN_13s"); var mainC = buildMain(fComps, pk, mapC, coC);
    step("markers"); addMarkers(mainC);
    step("cue csv"); writeCsv();
    try { mainC.openInViewer(); } catch (e0) {}
    app.endUndoGroup();
    alert("HALDIGHATI opening built: MAIN_13s\n\n" + (LOG.length ? ("Notes:\n- " + LOG.join("\n- ")) : "No warnings.") +
      "\n\nNext: sample the Keylight screen colour, replace the (REPLACE) plates, check the marker times against your waveform.");
  } catch (err) {
    try { app.endUndoGroup(); } catch (e9) {}
    alert("Setup stopped at step: " + STEP + "\n" + err.message + (err.line ? " (line " + err.line + ")" : "") + "\n\nUndo (Cmd/Ctrl+Z) removes the partial build.\n" + LOG.join("\n"));
  }
})();
