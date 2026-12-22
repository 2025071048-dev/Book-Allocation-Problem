(function () {
    app.beginUndoGroup("Haldighati Hook Comp Setup");

    var comp = app.project.items.addComp(
        "Haldighati_Hook_13s",
        1920,
        1080,
        1,
        13.06,
        30
    );

    var markers = [
        { t: 0.0,  label: "HOOK: 18 June 1576 - Man Singh pushed back" },
        { t: 3.5,  label: "MAP/COLLAGE PUSH: Mewar & Haldighati" },
        { t: 6.0,  label: "TURN: 'Magar...' micro-pause + riser" },
        { t: 10.0, label: "OPEN LOOP: Unresolved outcome / cliffhanger" },
        { t: 12.2, label: "TRANSITION: Whip/Grid into Act 1" }
    ];

    for (var i = 0; i < markers.length; i++) {
        var m = new MarkerValue(markers[i].label);
        comp.markerProperty.setValueAtTime(markers[i].t, m);
    }

    var adj = comp.layers.addSolid([1, 1, 1], "ADJ_Grade_Grain", 1920, 1080, 1, 13.06);
    adj.adjustmentLayer = true;

    var camNull = comp.layers.addNull(13.06);
    camNull.name = "CTRL_Parallax_Push";

    comp.openInViewer();
    app.endUndoGroup();
})();
