// Caption Deco panel (CEP). Talks to jsx/host.jsx through evalScript.
(function () {
  var cep = window.__adobe_cep__;
  var $ = function (id) { return document.getElementById(id); };
  var STORE = "captionDeco.rules.v1";
  var tracks = [], rules = loadRules(), frame = { w: 1920, h: 1080 };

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
    var d = { path: "", x: 12, y: 85, scale: 25, plate: "", px: 50, py: 85, pscale: 100, pdx: 0, pdy: 0 };
    for (var f in d) if (rules[k][f] === undefined) rules[k][f] = d[f];
    return rules[k];
  }

  function fillTracks() {
    return call("csd_listTracks").then(function (r) {
      if (!r.ok) return log(r.error);
      tracks = r.tracks; if (r.frameW) frame = { w: r.frameW, h: r.frameH };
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
      function refresh() {
        var follow = $("plateFollow").checked;
        div.querySelector(".p-abs").classList.toggle("hidden", follow);
        div.querySelector(".p-rel").classList.toggle("hidden", !follow);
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
          var path = which === "icon" ? r.path : r.plate;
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

  // thumbnails load via base64 (works without file:// access)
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
  // Finds the plate's inner text area (the longest run of one flat, opaque colour through the
  // middle) and returns how far its center is from the image center, in image pixels.
  var innerCache = {};
  function plateInner(path) {
    if (innerCache[path]) return innerCache[path];
    innerCache[path] = loadImage(path).then(function (im) {
      var cv = document.createElement("canvas"); cv.width = im.width; cv.height = im.height;
      var ctx = cv.getContext("2d"); ctx.drawImage(im, 0, 0);
      var d = ctx.getImageData(0, 0, im.width, im.height).data, W = im.width, H = im.height;
      function px(x, y) { var i = (y * W + x) * 4; return [d[i], d[i + 1], d[i + 2], d[i + 3]]; }
      function longest(get, n) {
        var best = [0, 0], start = 0, ref = null;
        for (var i = 0; i <= n; i++) {
          var p = i < n ? get(i) : null;
          var same = p && ref && p[3] > 200 && Math.abs(p[0] - ref[0]) + Math.abs(p[1] - ref[1]) + Math.abs(p[2] - ref[2]) < 60;
          if (!same) {
            if (ref && i - start > best[1] - best[0]) best = [start, i];
            start = i; ref = p && p[3] > 200 ? p : null;
          }
        }
        return best;
      }
      var y = Math.round(H / 2), rx = longest(function (x) { return px(x, y); }, W);
      var cx = Math.round((rx[0] + rx[1]) / 2), ry = longest(function (yy) { return px(cx, yy); }, H);
      return { dx: (rx[0] + rx[1]) / 2 - W / 2, dy: (ry[0] + ry[1]) / 2 - H / 2, w: rx[1] - rx[0], imgW: W };
    });
    return innerCache[path];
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
    ["path", "x", "y", "scale", "plate", "px", "py", "pscale", "pdx", "pdy"].forEach(function (f) { o[f] = r[f]; });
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
    var prep = Promise.all(list.map(function (o) {
      o.adx = 0; o.ady = 0;
      if (!o.plate || !$("plateFollow").checked || !$("innerCenter").checked) return null;
      return plateInner(o.plate).then(function (q) {
        // move the plate the opposite way so its inner area's center lands on the caption center
        o.adx = -q.dx * (o.pscale / 100) / frame.w * 100;
        o.ady = -q.dy * (o.pscale / 100) / frame.h * 100;
      }, function () {});
    }));
    prep.then(function () { return call("csd_placeIcons", JSON.stringify({ mode: mode, srcTrack: src, dstTrack: dst, plateTrack: plate, plateFollow: $("plateFollow").checked, stripPrefix: $("strip").checked, rules: list })); })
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
