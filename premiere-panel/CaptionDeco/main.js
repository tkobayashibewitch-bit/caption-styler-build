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
    if (!rules[k]) rules[k] = { path: "", x: 12, y: 85, scale: 100 };
    return rules[k];
  }

  function fillTracks() {
    return call("csd_listTracks").then(function (r) {
      if (!r.ok) return log(r.error);
      tracks = r.tracks;
      ["srcTrack", "dstTrack"].forEach(function (id) {
        var sel = $(id), prev = sel.value;
        sel.innerHTML = "";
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
        '<div class="row"><img alt=""><button class="pick">画像を選ぶ</button><span class="dim file"></span></div>' +
        '<div class="row">X <input type="number" class="x" step="0.5"> Y <input type="number" class="y" step="0.5"> 大きさ <input type="number" class="s" step="1"> %</div>';
      div.querySelector(".name").textContent = it.label;
      div.querySelector(".cnt").textContent = it.count != null ? it.count + "件" : "";
      var img = div.querySelector("img"), file = div.querySelector(".file");
      function showPath() {
        file.textContent = r.path ? r.path.split(/[\\/]/).pop() : "未設定";
        img.src = r.path ? "file:///" + r.path.replace(/\\/g, "/").replace(/^\/+/, "") : "";
      }
      showPath();
      div.querySelector(".pick").onclick = function () {
        var res = window.cep.fs.showOpenDialogEx(false, false, "アイコン画像", "", ["png", "jpg", "jpeg", "psd"]);
        if (res.data && res.data.length) { r.path = res.data[0]; saveRules(); showPath(); }
      };
      [["x", "x"], ["y", "y"], ["s", "scale"]].forEach(function (p) {
        var inp = div.querySelector("." + p[0]); inp.value = r[p[1]];
        inp.onchange = function () { r[p[1]] = parseFloat(inp.value) || 0; saveRules(); };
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

  $("btnPlace").onclick = function () {
    var mode = $("mode").value, dst = parseInt($("dstTrack").value, 10), list = [];
    if (mode === "prefix") {
      lastSpeakers.forEach(function (s) { var r = rule("prefix", s.speaker); list.push({ speaker: s.speaker, path: r.path, x: r.x, y: r.y, scale: r.scale }); });
      if (!list.length) return log("先に「話者を読み取る」を押してください");
    } else {
      tracks.forEach(function (t) {
        if (t.index === dst || !t.graphics) return;
        var r = rule("track", "V" + (t.index + 1));
        if (r.path) list.push({ track: t.index, path: r.path, x: r.x, y: r.y, scale: r.scale });
      });
    }
    var src = parseInt($("srcTrack").value, 10);
    if (mode === "prefix" && src === dst) return log("テロップと同じトラックには置けません");
    log("配置しています…");
    call("csd_placeIcons", JSON.stringify({ mode: mode, srcTrack: src, dstTrack: dst, stripPrefix: $("strip").checked, rules: list }))
      .then(function (r) {
        if (!r.ok) return log(r.error);
        var msg = r.placed + "件のアイコンを配置しました";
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
