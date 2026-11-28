// Caption Deco - Premiere Pro host script (ExtendScript)
// Bulk-places speaker icons next to captions and copies Caption Styler to every caption.

var CSD_EFFECT_NAME = "Caption Styler";
var CSD_EFFECT_MATCH = "AE.TKB CaptionStyler";
var CSD_BIN_NAME = "Caption Deco Icons";

function csd_json(o) {           // tiny JSON.stringify (ExtendScript has none)
    if (o === null || o === undefined) return "null";
    var t = typeof o;
    if (t === "number" || t === "boolean") return String(o);
    if (t === "string") return '"' + o.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\n/g, "\\n").replace(/\r/g, "\\r") + '"';
    if (o instanceof Array) { var a = []; for (var i = 0; i < o.length; i++) a.push(csd_json(o[i])); return "[" + a.join(",") + "]"; }
    var p = []; for (var k in o) if (o.hasOwnProperty(k)) p.push(csd_json(k) + ":" + csd_json(o[k]));
    return "{" + p.join(",") + "}";
}
function csd_parse(s) { return eval("(" + s + ")"); }
function csd_ok(o) { o = o || {}; o.ok = true; return csd_json(o); }
function csd_err(m) { return csd_json({ ok: false, error: String(m) }); }

function csd_seq() {
    var s = app.project.activeSequence;
    if (!s) throw "シーケンスを開いてください";
    return s;
}

// "佐藤：こんにちは" / "佐藤: ..." / "【佐藤】..." -> {speaker, body}
function csd_splitSpeaker(text) {
    var m = /^\s*【([^】]{1,16})】\s*([\s\S]*)$/.exec(text);
    if (m) return { speaker: m[1], body: m[2] };
    m = /^\s*([^：:\s「」]{1,16})\s*[：:]\s*([\s\S]*)$/.exec(text);
    if (m) return { speaker: m[1], body: m[2] };
    return { speaker: "", body: text };
}

function csd_isGraphic(item) {
    // Graphic clips have no media path; skip video/audio/stills
    try { var p = item.projectItem; if (p && p.getMediaPath && p.getMediaPath()) return false; } catch (e) {}
    return true;
}

function csd_listTracks() {
    try {
        var seq = csd_seq(), out = [];
        for (var t = 0; t < seq.videoTracks.numTracks; t++) {
            var tr = seq.videoTracks[t], n = 0;
            for (var i = 0; i < tr.clips.numItems; i++) if (csd_isGraphic(tr.clips[i])) n++;
            out.push({ index: t, name: tr.name, graphics: n, clips: tr.clips.numItems });
        }
        var st = seq.getSettings();
        return csd_ok({ tracks: out, frameW: st.videoFrameWidth, frameH: st.videoFrameHeight });
    } catch (e) { return csd_err(e); }
}

// List speakers found on a track (prefix mode)
function csd_scan(trackIndex) {
    try {
        var tr = csd_seq().videoTracks[trackIndex], counts = {}, order = [], noName = 0;
        for (var i = 0; i < tr.clips.numItems; i++) {
            var c = tr.clips[i]; if (!csd_isGraphic(c)) continue;
            var sp = csd_splitSpeaker(c.name).speaker;
            if (!sp) { noName++; continue; }
            if (!counts[sp]) { counts[sp] = 0; order.push(sp); }
            counts[sp]++;
        }
        var list = []; for (var k = 0; k < order.length; k++) list.push({ speaker: order[k], count: counts[order[k]] });
        return csd_ok({ speakers: list, noName: noName });
    } catch (e) { return csd_err(e); }
}

function csd_bin() {
    var root = app.project.rootItem;
    for (var i = 0; i < root.children.numItems; i++) {
        var c = root.children[i];
        if (c.name === CSD_BIN_NAME && c.type === ProjectItemType.BIN) return c;
    }
    return root.createBin(CSD_BIN_NAME);
}

function csd_findByPath(bin, path) {
    var norm = function (p) { return String(p).replace(/\\/g, "/").toLowerCase(); };
    for (var i = 0; i < bin.children.numItems; i++) {
        var c = bin.children[i];
        try { if (c.getMediaPath && norm(c.getMediaPath()) === norm(path)) return c; } catch (e) {}
    }
    return null;
}

function csd_iconItem(path) {
    var bin = csd_bin();
    var it = csd_findByPath(bin, path);
    if (it) return it;
    if (!new File(path).exists) throw "アイコン画像が見つかりません: " + path;
    app.project.importFiles([path], true, bin, false);
    it = csd_findByPath(bin, path);
    if (!it) throw "アイコン画像を読み込めませんでした: " + path;
    return it;
}

function csd_motion(item) {
    for (var i = 0; i < item.components.numItems; i++) {
        var c = item.components[i];
        if (c.matchName === "AE.ADBE Motion") return c;
    }
    return null;
}

// True when [st, en) on the track holds a clip we did not place (video, other graphics...).
// We never overwrite those: the user would lose footage.
function csd_occupied(track, st, en, ownPaths) {
    for (var i = 0; i < track.clips.numItems; i++) {
        var c = track.clips[i];
        if (c.end.seconds <= st + 0.0005 || c.start.seconds >= en - 0.0005) continue;
        var mp = "";
        try { mp = c.projectItem.getMediaPath(); } catch (e) {}
        if (!ownPaths[String(mp).replace(/\\/g, "/").toLowerCase()]) return true;
    }
    return false;
}

function csd_put(track, pi, c, x, y, scale) {
    var st = c.start.seconds;
    track.overwriteClip(pi, st);
    var ni = csd_itemAt(track, st);
    if (!ni) return false;
    ni.end = c.end;
    var m = csd_motion(ni);
    if (m) {
        m.properties[0].setValue([x / 100, y / 100], true);   // Position (normalized)
        m.properties[1].setValue(scale, true);                // Scale
    }
    return true;
}

function csd_itemAt(track, startSec) {
    for (var i = 0; i < track.clips.numItems; i++) {
        var c = track.clips[i];
        if (Math.abs(c.start.seconds - startSec) < 0.0005) return c;
    }
    return null;
}

// Removes "佐藤：" from the caption text. Premiere returns the Source Text as JSON in recent
// versions; we only touch the plain text field and leave styling alone.
function csd_stripPrefix(item, body) {
    for (var i = 0; i < item.components.numItems; i++) {
        var comp = item.components[i];
        for (var j = 0; j < comp.properties.numItems; j++) {
            var p = comp.properties[j];
            if (p.displayName !== "Source Text" && p.displayName !== "ソーステキスト") continue;
            var v = p.getValue();
            if (typeof v !== "string" || v.charAt(0) !== "{") return false;
            var o = csd_parse(v);
            if (o.mTextParam && typeof o.mTextParam.mStyleSheet !== "undefined" && typeof o.mTextParam.mText === "string") {
                o.mTextParam.mText = body;
            } else if (typeof o.textEditValue === "string") {
                o.textEditValue = body;
            } else return false;
            p.setValue(csd_json(o), true);
            return true;
        }
    }
    return false;
}

function csd_prop(comp, names) {
    for (var j = 0; j < comp.properties.numItems; j++) {
        var p = comp.properties[j];
        for (var n = 0; n < names.length; n++) if (p.displayName === names[n]) return p;
    }
    return null;
}

// Center of the caption text on screen, normalized 0..1, or null when it can't be read.
// Graphic text = Motion (whole clip) + the text layer's own Position.
function csd_textCenter(item) {
    var mx = 0.5, my = 0.5, tx = null, ty = null;
    for (var i = 0; i < item.components.numItems; i++) {
        var c = item.components[i];
        if (c.matchName === "AE.ADBE Motion") {
            var mp = csd_prop(c, ["Position", "位置"]);
            if (mp) { var v = mp.getValue(); if (v && v.length === 2) { mx = v[0]; my = v[1]; } }
        } else if (csd_prop(c, ["Source Text", "ソーステキスト"]) && tx === null) {
            var tp = csd_prop(c, ["Position", "位置"]);
            if (tp) { var w = tp.getValue(); if (w && w.length === 2) { tx = w[0]; ty = w[1]; } }
        }
    }
    if (tx === null) return null;
    if (tx > 2 || ty > 2) {          // some versions report pixels instead of 0..1
        var fr = csd_seq().getSettings();
        tx /= fr.videoFrameWidth; ty /= fr.videoFrameHeight;
    }
    return [tx + (mx - 0.5), ty + (my - 0.5)];
}

function csd_moveCaption(item, dx, dy) {
    var m = csd_motion(item); if (!m) return;
    var p = m.properties[0].getValue();
    m.properties[0].setValue([p[0] + dx, p[1] + dy], true);
}

// args: {srcTrack, dstTrack, plateTrack(-1 = none), mode:"prefix"|"track", stripPrefix,
//        rules:[{speaker, track, path, x, y, scale, plate, px, py, pscale}]}
function csd_placeIcons(argStr) {
    try {
        var a = csd_parse(argStr), seq = csd_seq();
        if (a.dstTrack >= seq.videoTracks.numTracks) throw "アイコン用のトラックがありません。トラックを追加してください";
        var dst = seq.videoTracks[a.dstTrack];
        var plateTr = (a.plateTrack >= 0 && a.plateTrack < seq.videoTracks.numTracks) ? seq.videoTracks[a.plateTrack] : null;
        var res = { placed: 0, plates: 0, skipped: 0, blocked: 0, stripped: 0, stripFail: 0, noCenter: 0 };
        var cache = {}, own = {};
        var item = function (path) {
            if (!cache[path]) {
                cache[path] = csd_iconItem(path);
                own[String(cache[path].getMediaPath()).replace(/\\/g, "/").toLowerCase()] = true;
            }
            return cache[path];
        };
        // register every file already in our bin as "ours" so re-runs can overwrite them
        var bin = csd_bin();
        for (var b = 0; b < bin.children.numItems; b++) {
            try { own[String(bin.children[b].getMediaPath()).replace(/\\/g, "/").toLowerCase()] = true; } catch (e) {}
        }

        var srcTracks = [];
        if (a.mode === "track") { for (var r = 0; r < a.rules.length; r++) srcTracks.push(a.rules[r].track); }
        else srcTracks.push(a.srcTrack);

        for (var s = 0; s < srcTracks.length; s++) {
            var tr = seq.videoTracks[srcTracks[s]];
            if (!tr) continue;
            var items = [];
            for (var i = 0; i < tr.clips.numItems; i++) if (csd_isGraphic(tr.clips[i])) items.push(tr.clips[i]);
            for (var k = 0; k < items.length; k++) {
                var c = items[k], rule = null, sp = csd_splitSpeaker(c.name);
                for (var q = 0; q < a.rules.length; q++) {
                    var rr = a.rules[q];
                    if (a.mode === "track" ? rr.track === srcTracks[s] : rr.speaker === sp.speaker) { rule = rr; break; }
                }
                if (!rule || (!rule.path && !rule.plate)) { res.skipped++; continue; }
                var st = c.start.seconds, en = c.end.seconds;
                if (rule.path) {
                    var pi = item(rule.path);
                    if (csd_occupied(dst, st, en, own)) res.blocked++;
                    else if (csd_put(dst, pi, c, rule.x, rule.y, rule.scale)) res.placed++;
                }
                if (rule.plate && plateTr) {
                    var pp = item(rule.plate), ppx = rule.px, ppy = rule.py;
                    var inx = rule.inx || 0, iny = rule.iny || 0;
                    var tc = csd_textCenter(c);
                    if (a.plateMode === "follow") {
                        // plate moves so its inner area's center lands on the caption center
                        if (tc) { ppx = tc[0] * 100 + rule.pdx - inx; ppy = tc[1] * 100 + rule.pdy - iny; }
                        else res.noCenter++;
                    }
                    if (csd_occupied(plateTr, st, en, own)) { res.blocked++; }
                    else if (csd_put(plateTr, pp, c, ppx, ppy, rule.pscale)) {
                        res.plates++;
                        if (a.plateMode !== "follow") {
                            // plate stays put; move the caption into the inner area's center
                            if (tc) csd_moveCaption(c, (ppx + inx) / 100 - tc[0] + rule.pdx / 100, (ppy + iny) / 100 - tc[1] + rule.pdy / 100);
                            else res.noCenter++;
                        }
                    }
                }
                if (a.mode === "prefix" && a.stripPrefix && sp.speaker) {
                    if (csd_stripPrefix(c, sp.body)) res.stripped++; else res.stripFail++;
                }
            }
        }
        return csd_ok(res);
    } catch (e) { return csd_err(e); }
}

// Moves / resizes every clip of one image on a track at once (fine-tuning after placement).
// args: {track, path, dx, dy, dscale}  dx/dy in % of the frame, dscale in % points
function csd_nudge(argStr) {
    try {
        var a = csd_parse(argStr), tr = csd_seq().videoTracks[a.track], n = 0;
        var norm = function (p) { return String(p).replace(/\\/g, "/").toLowerCase(); };
        for (var i = 0; i < tr.clips.numItems; i++) {
            var c = tr.clips[i], mp = "";
            try { mp = c.projectItem.getMediaPath(); } catch (e) {}
            if (norm(mp) !== norm(a.path)) continue;
            var m = csd_motion(c); if (!m) continue;
            var pos = m.properties[0].getValue();
            m.properties[0].setValue([pos[0] + a.dx / 100, pos[1] + a.dy / 100], true);
            if (a.dscale) m.properties[1].setValue(Math.max(1, m.properties[1].getValue() + a.dscale), true);
            n++;
        }
        return csd_ok({ moved: n });
    } catch (e) { return csd_err(e); }
}

// Copies Caption Styler (and its settings) from the selected clip to every graphic on its track.
function csd_copyStyler() {
    try {
        var seq = csd_seq(), sel = seq.getSelection(), src = null, srcTrack = -1;
        for (var i = 0; i < sel.length; i++) {
            var cs = csd_findEffect(sel[i]);
            if (cs) { src = { item: sel[i], fx: cs }; break; }
        }
        if (!src) throw "Caption Styler を設定したテロップを1つ選択してください";
        for (var t = 0; t < seq.videoTracks.numTracks && srcTrack < 0; t++) {
            var tr = seq.videoTracks[t];
            for (var j = 0; j < tr.clips.numItems; j++) if (tr.clips[j].nodeId === src.item.nodeId) { srcTrack = t; break; }
        }
        if (srcTrack < 0) throw "選択したテロップのトラックが見つかりません";

        app.enableQE();
        var qeFx = qe.project.getVideoEffectByName(CSD_EFFECT_NAME);
        if (!qeFx) throw "Caption Styler エフェクトが見つかりません。インストールを確認してください";
        var tr2 = seq.videoTracks[srcTrack], qtr = qe.project.getActiveSequence().getVideoTrackAt(srcTrack);
        var qItems = [];
        for (var q = 0; q < qtr.numItems; q++) { var qi = qtr.getItemAt(q); if (qi && qi.type !== "Empty") qItems.push(qi); }

        var done = 0;
        for (var k = 0; k < tr2.clips.numItems; k++) {
            var c = tr2.clips[k];
            if (c.nodeId === src.item.nodeId || !csd_isGraphic(c)) continue;
            var fx = csd_findEffect(c);
            if (!fx && qItems[k]) { qItems[k].addVideoEffect(qeFx); fx = csd_findEffect(c); }
            if (!fx) continue;
            for (var p = 0; p < src.fx.properties.numItems && p < fx.properties.numItems; p++) {
                var sp = src.fx.properties[p], dp = fx.properties[p];
                try {
                    if (sp.displayName === "Color") {          // our own param name, not localized
                        var cv = sp.getColorValue();               // [a, r, g, b]
                        dp.setColorValue(cv[0], cv[1], cv[2], cv[3], true);
                    } else {
                        dp.setValue(sp.getValue(), true);
                    }
                } catch (e1) {}
            }
            done++;
        }
        return csd_ok({ done: done });
    } catch (e) { return csd_err(e); }
}

function csd_findEffect(item) {
    for (var i = 0; i < item.components.numItems; i++) {
        var c = item.components[i];
        if (c.matchName === CSD_EFFECT_MATCH || c.displayName === CSD_EFFECT_NAME) return c;
    }
    return null;
}

