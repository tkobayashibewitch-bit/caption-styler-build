// Caption Deco panel (CEP). Talks to jsx/host.jsx through evalScript.
(function () {
  var cep = window.__adobe_cep__;
  var $ = function (id) { return document.getElementById(id); };
  var STORE = "captionDeco.rules.v1";
  var tracks = [], rules = loadRules();

  function call(fn, arg) {
    return new Promise(function (resolve) {
      var src = arg === undefined ? fn + "()" : fn + "(" + JSON.stringify(arg) + ")";
      if (!cep) return resolve({ ok: false, error: "Premiere の中で開いてください" });
      cep.evalScript(src, function (res) {
        try { resolve(JSON.parse(res)); } catch (e) { resolve({ ok: false, error: res }); }
      });
    });
  }
  function log(msg) { $("log").textContent = msg; }
  function loadRules() { try { return JSON.parse(localStorage.getItem(STORE)) || {}; } catch (e) { return {}; } }
  function saveRules() { try { localStorage.setItem(STORE, JSON.stringify(rules)); } catch (e) {} }
  function key(mode, id) { return mode + ":" + id; }
  function rule(mode, id) {
    var k = key(mode, id);
    if (!rules[k]) rules[k] = {};
    var d = { path: "", x: 12, y: 85, scale: 25, plate: "", px: 50, py: 85, pscale: 100, pdx: 0, pdy: 0,
      crop: false, zoom: 100, fx: 0, fy: 0, bg: "#3c82e6", border: "#ffffff", bw: 6, iconOut: "" };
    for (var f in d) if (rules[k][f] === undefined) rules[k][f] = d[f];
    return rules[k];
  }

  function fillTracks() {
    return call("csd_listTracks").then(function (r) {
      if (!r.ok) return log(r.error);
      tracks = r.tracks;
      ["srcTrack", "dstTrack", "plateTrack"].forEach(function (id) {
        var sel = $(id), prev = sel.value;
        sel.innerHTML = "";
        if (id === "plateTrack") { var n = document.createElement("option"); n.value = -1; n.textContent = "使わない"; sel.appendChild(n); }
        tracks.forEach(function (t) {
          var o = document.createElement("option");
          o.value = t.index; o.textContent = "V" + (t.index + 1) + "  (" + t.clips + "クリップ)";
          sel.appendChild(o);
        });
        if (prev) sel.value = prev;
      });
      if (!$("dstTrack").dataset.touched && tracks.length) $("dstTrack").value = tracks.length - 1;
      if ($("mode").value === "track") renderTrackRules();
    });
  }

  function renderRules(items, mode) {
    var box = $("rules"); box.innerHTML = "";
    if (!items.length) { box.innerHTML = '<div class="dim">対象が見つかりませんでした。</div>'; return; }
    items.forEach(function (it) {
      var r = rule(mode, it.id);
      var div = document.createElement("div"); div.className = "rule";
      div.innerHTML =
        '<div class="row"><span class="name"></span><span class="dim cnt"></span></div>' +
        '<div class="row">アイコン <img alt="" class="i-img"><button class="pick" data-f="path" data-img="i-img" data-file="i-file">画像を選ぶ</button><span class="dim i-file"></span></div>' +
        '<div class="row">X <input type="number" data-f="x" step="0.5"> Y <input type="number" data-f="y" step="0.5"> 大きさ <input type="number" data-f="scale" step="1"> %</div>' +
        '<div class="sub"><label><input type="checkbox" data-f="crop"> 丸く切り抜いて枠を付ける</label>' +
        '<div class="row crop-opts"><canvas class="prev" width="112" height="112"></canvas><div>' +
        '<div>顔の大きさ <input type="range" min="50" max="300" data-f="zoom"></div>' +
        '<div>左右 <input type="range" min="-50" max="50" data-f="fx"></div>' +
        '<div>上下 <input type="range" min="-50" max="50" data-f="fy"></div>' +
        '<div>背景 <input type="color" data-f="bg"> 枠 <input type="color" data-f="border"> 太さ <input type="number" data-f="bw" min="0" max="40" style="width:44px"></div>' +
        '</div></div></div>' +
        '<div class="row">座布団 <img alt="" class="p-img"><button class="pick" data-f="plate" data-img="p-img" data-file="p-file">画像を選ぶ</button><span class="dim p-file"></span></div>' +
        '<div class="row p-abs">X <input type="number" data-f="px" step="0.5"> Y <input type="number" data-f="py" step="0.5"> 大きさ <input type="number" data-f="pscale" step="1"> %</div>' +
        '<div class="row p-rel">ずらす X <input type="number" data-f="pdx" step="0.5"> Y <input type="number" data-f="pdy" step="0.5"> 大きさ <input type="number" data-f="pscale" step="1"> %</div>' +
        '<div class="row nudge">配置後の微調整 <select class="ntarget"><option value="icon">アイコン</option><option value="plate">座布団</option></select>' +
        '<button data-d="-1,0,0">←</button><button data-d="1,0,0">→</button><button data-d="0,-1,0">↑</button><button data-d="0,1,0">↓</button>' +
        '<button data-d="0,0,-5">小</button><button data-d="0,0,5">大</button></div>';
      div.querySelector(".name").textContent = it.label;
      div.querySelector(".cnt").textContent = it.count != null ? it.count + "件" : "";
      Array.prototype.forEach.call(div.querySelectorAll(".pick"), function (btn) {
        var f = btn.dataset.f, img = div.querySelector("." + btn.dataset.img), file = div.querySelector("." + btn.dataset.file);
        function show() {
          file.textContent = r[f] ? r[f].split(/[\\/]/).pop() : "未設定";
          img.removeAttribute("src");
          if (r[f]) loadImage(r[f]).then(function (im) { img.src = im.src; }, function () {});
        }
        show();
        btn.onclick = function () {
          var res = window.cep.fs.showOpenDialogEx(false, false, "画像を選ぶ", "", ["png", "jpg", "jpeg", "psd"]);
          if (res.data && res.data.length) { r[f] = res.data[0]; saveRules(); show(); }
        };
      });
      var canvas = div.querySelector("canvas.prev");
      function refresh() {
        div.querySelector(".crop-opts").classList.toggle("hidden", !r.crop);
        var follow = $("plateFollow").checked;
        div.querySelector(".p-abs").classList.toggle("hidden", follow);
        div.querySelector(".p-rel").classList.toggle("hidden", !follow);
        if (r.crop) drawIcon(r, canvas);
      }
      div._refresh = refresh;
      Array.prototype.forEach.call(div.querySelectorAll("input[data-f]"), function (inp) {
        var f = inp.dataset.f;
        if (inp.type === "checkbox") inp.checked = !!r[f]; else inp.value = r[f];
        var upd = function () {
          r[f] = inp.type === "checkbox" ? inp.checked : (inp.type === "color" ? inp.value : (parseFloat(inp.value) || 0));
          saveRules(); refresh();
        };
        inp.onchange = upd; if (inp.type === "range") inp.oninput = upd;
      });
      Array.prototype.forEach.call(div.querySelectorAll(".pick"), function (btn) {
        var old = btn.onclick; btn.onclick = function () { old(); refresh(); };
      });
      Array.prototype.forEach.call(div.querySelectorAll(".nudge button"), function (btn) {
        btn.onclick = function () {
          var d = btn.dataset.d.split(",").map(Number), which = div.querySelector(".ntarget").value;
          var path = which === "icon" ? (r.crop ? r.iconOut : r.path) : r.plate;
          var track = parseInt($(which === "icon" ? "dstTrack" : "plateTrack").value, 10);
          if (!path || track < 0) return log("先に配置してください");
          var step = 0.5;
          call("csd_nudge", JSON.stringify({ track: track, path: path, dx: d[0] * step, dy: d[1] * step, dscale: d[2] }))
            .then(function (res) {
              if (!res.ok) return log(res.error);
              if (which === "icon") { r.x += d[0] * step; r.y += d[1] * step; r.scale += d[2]; }
              else if ($("plateFollow").checked) { r.pdx += d[0] * step; r.pdy += d[1] * step; r.pscale += d[2]; }
              else { r.px += d[0] * step; r.py += d[1] * step; r.pscale += d[2]; }
              saveRules();
              Array.prototype.forEach.call(div.querySelectorAll("input[data-f]"), function (inp) { if (inp.type === "number") inp.value = r[inp.dataset.f]; });
              log(res.moved + "件を調整しました");
            });
        };
      });
      refresh();
      box.appendChild(div);
    });
  }

  // ---- round icon: load via base64 so the canvas can be exported ----
  var imgCache = {};
  function loadImage(path) {
    if (imgCache[path]) return imgCache[path];
    imgCache[path] = new Promise(function (resolve, reject) {
      var rd = window.cep.fs.readFile(path, window.cep.encoding.Base64);
      if (rd.err) return reject("画像を読めません: " + path);
      var ext = path.split(".").pop().toLowerCase(), mime = ext === "png" ? "image/png" : "image/jpeg";
      var im = new Image(); im.onload = function () { resolve(im); }; im.onerror = function () { reject("画像を読めません: " + path); };
      im.src = "data:" + mime + ";base64," + rd.data;
    });
    return imgCache[path];
  }
  function paintIcon(r, im, cv) {
    var S = cv.width, ctx = cv.getContext("2d"), bw = Math.max(0, r.bw) * S / 256;
    ctx.clearRect(0, 0, S, S);
    ctx.save(); ctx.beginPath(); ctx.arc(S / 2, S / 2, S / 2 - bw / 2, 0, Math.PI * 2); ctx.clip();
    ctx.fillStyle = r.bg; ctx.fillRect(0, 0, S, S);
    var z = r.zoom / 100, base = S / Math.max(im.width, im.height), w = im.width * base * z, h = im.height * base * z;
    ctx.drawImage(im, (S - w) / 2 + r.fx / 100 * S, (S - h) / 2 + r.fy / 100 * S, w, h);
    ctx.restore();
    if (bw > 0) { ctx.lineWidth = bw; ctx.strokeStyle = r.border; ctx.beginPath(); ctx.arc(S / 2, S / 2, S / 2 - bw / 2, 0, Math.PI * 2); ctx.stroke(); }
  }
  function drawIcon(r, cv) {
    if (!r.path) { cv.getContext("2d").clearRect(0, 0, cv.width, cv.height); return; }
    loadImage(r.path).then(function (im) { paintIcon(r, im, cv); }, log);
  }
  function hash(s) { var h = 5381; for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0; return h.toString(36); }
  // writes the cropped icon as a 512px PNG and returns its path
  function exportIcon(r, dir) {
    return loadImage(r.path).then(function (im) {
      var cv = document.createElement("canvas"); cv.width = cv.height = 512; paintIcon(r, im, cv);
      var sig = [r.path, r.zoom, r.fx, r.fy, r.bg, r.border, r.bw].join("|");
      var out = dir + "/icon_" + hash(sig) + ".png";
      var wr = window.cep.fs.writeFile(out, cv.toDataURL("image/png").split(",")[1], window.cep.encoding.Base64);
      if (wr.err) throw "アイコンを保存できません: " + out;
      r.iconOut = out; saveRules();
      return out;
    });
  }

  function renderTrackRules() {
    var dst = parseInt($("dstTrack").value, 10);
    renderRules(tracks.filter(function (t) { return t.index !== dst && t.graphics > 0; })
      .map(function (t) { return { id: "V" + (t.index + 1), label: "V" + (t.index + 1) + " のテロップ", count: t.graphics, track: t.index }; }), "track");
  }

  $("mode").onchange = function () {
    var m = $("mode").value;
    $("prefixOpts").classList.toggle("hidden", m !== "prefix");
    $("btnScan").classList.toggle("hidden", m !== "prefix");
    $("rules").innerHTML = "";
    if (m === "track") renderTrackRules();
  };
  $("dstTrack").onchange = function () { $("dstTrack").dataset.touched = "1"; if ($("mode").value === "track") renderTrackRules(); };
  $("btnRefresh").onclick = fillTracks;
  $("plateFollow").onchange = function () {
    Array.prototype.forEach.call(document.querySelectorAll(".rule"), function (d) { if (d._refresh) d._refresh(); });
  };

  var lastSpeakers = [];
  $("btnScan").onclick = function () {
    call("csd_scan", parseInt($("srcTrack").value, 10)).then(function (r) {
      if (!r.ok) return log(r.error);
      lastSpeakers = r.speakers;
      renderRules(r.speakers.map(function (s) { return { id: s.speaker, label: s.speaker, count: s.count }; }), "prefix");
      log(r.speakers.length + "人の話者を見つけました" + (r.noName ? "（名前なしのテロップ " + r.noName + "件は対象外）" : ""));
    });
  };

  function pack(r, o) {
    ["path", "x", "y", "scale", "plate", "px", "py", "pscale", "pdx", "pdy", "crop"].forEach(function (f) { o[f] = r[f]; });
    o._rule = r;
    return o;
  }

  $("btnPlace").onclick = function () {
    var mode = $("mode").value, dst = parseInt($("dstTrack").value, 10), list = [];
    if (mode === "prefix") {
      lastSpeakers.forEach(function (s) { var r = rule("prefix", s.speaker); list.push(pack(r, { speaker: s.speaker })); });
      if (!list.length) return log("先に「話者を読み取る」を押してください");
    } else {
      tracks.forEach(function (t) {
        if (t.index === dst || !t.graphics) return;
        var r = rule("track", "V" + (t.index + 1));
        if (r.path || r.plate) list.push(pack(r, { track: t.index }));
      });
    }
    var src = parseInt($("srcTrack").value, 10);
    var plate = parseInt($("plateTrack").value, 10);
    if (mode === "prefix" && (src === dst || src === plate)) return log("テロップと同じトラックには置けません");
    if (plate >= 0 && plate === dst) return log("アイコンと座布団は別のトラックを選んでください");
    log("配置しています…");
    var needCrop = list.filter(function (o) { return o.crop && o.path; });
    var prep = needCrop.length ? call("csd_iconDir").then(function (d) {
      if (!d.ok) throw d.error;
      return Promise.all(needCrop.map(function (o) { return exportIcon(o._rule, d.path).then(function (p) { o.path = p; }); }));
    }) : Promise.resolve();
    prep.then(function () { list.forEach(function (o) { delete o._rule; }); return call("csd_placeIcons", JSON.stringify({ mode: mode, srcTrack: src, dstTrack: dst, plateTrack: plate, plateFollow: $("plateFollow").checked, stripPrefix: $("strip").checked, rules: list })); })
      .then(function (r) {
        if (!r.ok) return log(r.error);
        var msg = "アイコン " + r.placed + "件、座布団 " + r.plates + "件を配置しました";
        if (r.blocked) msg += "\n配置先に映像などがあったため " + r.blocked + "件は上書きせずスキップしました";
        if (r.skipped) msg += "（画像未設定などで " + r.skipped + "件スキップ）";
        if (r.stripFail) msg += "\n名前の削除に失敗: " + r.stripFail + "件（手で消してください）";
        if (r.noCenter) msg += "\nテロップの位置を読めず、座布団を固定位置に置いたもの: " + r.noCenter + "件";
        log(msg);
      }).catch(function (e) { log(String(e)); });
  };

  $("btnStyler").onclick = function () {
    log("適用しています…");
    call("csd_copyStyler").then(function (r) { log(r.ok ? r.done + "件のテロップに適用しました" : r.error); });
  };

  fillTracks();
})();
