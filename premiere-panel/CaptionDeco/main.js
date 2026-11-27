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
    var d = { path: "", x: 12, y: 85, scale: 25, plate: "", px: 50, py: 85, pscale: 100 };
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
        '<div class="row">座布団 <img alt="" class="p-img"><button class="pick" data-f="plate" data-img="p-img" data-file="p-file">画像を選ぶ</button><span class="dim p-file"></span></div>' +
        '<div class="row">X <input type="number" data-f="px" step="0.5"> Y <input type="number" data-f="py" step="0.5"> 大きさ <input type="number" data-f="pscale" step="1"> %</div>';
      div.querySelector(".name").textContent = it.label;
      div.querySelector(".cnt").textContent = it.count != null ? it.count + "件" : "";
      Array.prototype.forEach.call(div.querySelectorAll(".pick"), function (btn) {
        var f = btn.dataset.f, img = div.querySelector("." + btn.dataset.img), file = div.querySelector("." + btn.dataset.file);
        function show() {
          file.textContent = r[f] ? r[f].split(/[\\/]/).pop() : "未設定";
          img.src = r[f] ? "file:///" + r[f].replace(/\\/g, "/").replace(/^\/+/, "") : "";
        }
        show();
        btn.onclick = function () {
          var res = window.cep.fs.showOpenDialogEx(false, false, "画像を選ぶ", "", ["png", "jpg", "jpeg", "psd"]);
          if (res.data && res.data.length) { r[f] = res.data[0]; saveRules(); show(); }
        };
      });
      Array.prototype.forEach.call(div.querySelectorAll("input[data-f]"), function (inp) {
        var f = inp.dataset.f; inp.value = r[f];
        inp.onchange = function () { r[f] = parseFloat(inp.value) || 0; saveRules(); };
      });
      box.appendChild(div);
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
    ["path", "x", "y", "scale", "plate", "px", "py", "pscale"].forEach(function (f) { o[f] = r[f]; });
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
    call("csd_placeIcons", JSON.stringify({ mode: mode, srcTrack: src, dstTrack: dst, plateTrack: plate, stripPrefix: $("strip").checked, rules: list }))
      .then(function (r) {
        if (!r.ok) return log(r.error);
        var msg = "アイコン " + r.placed + "件、座布団 " + r.plates + "件を配置しました";
        if (r.blocked) msg += "\n配置先に映像などがあったため " + r.blocked + "件は上書きせずスキップしました";
        if (r.skipped) msg += "（画像未設定などで " + r.skipped + "件スキップ）";
        if (r.stripFail) msg += "\n名前の削除に失敗: " + r.stripFail + "件（手で消してください）";
        log(msg);
      });
  };

  $("btnStyler").onclick = function () {
    log("適用しています…");
    call("csd_copyStyler").then(function (r) { log(r.ok ? r.done + "件のテロップに適用しました" : r.error); });
  };

  fillTracks();
})();
