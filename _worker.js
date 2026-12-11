import { connect } from "cloudflare:sockets";

// Variables
let serviceName = "";
let APP_DOMAIN = "";

let prxIP = "";
let cachedPrxList = [];

// Constant
const horse = "dHJvamFu";
const flash = "dm1lc3M=";
const v2 = "djJyYXk=";
const neko = "Y2xhc2g=";

const PORTS = [443, 80];
const PROTOCOLS = [atob(horse), atob(flash), "ss"];
// Halaman /sub disajikan langsung oleh worker (lihat ARUS_PAGE_HTML di bawah).
const KV_PRX_URL = "https://raw.githubusercontent.com/HisyamMahfuDz/Nautica/refs/heads/main/kvProxyList.json";
const PRX_BANK_URL = "https://raw.githubusercontent.com/HisyamMahfuDz/Nautica/refs/heads/main/proxyList.txt";
const DNS_SERVER_ADDRESS = "8.8.8.8";
const DNS_SERVER_PORT = 53;
const RELAY_SERVER_UDP = {
  host: "udp-relay.hobihaus.space", // Kontribusi atau cek relay publik disini: https://hub.docker.com/r/kelvinzer0/udp-relay
  port: 7300,
};
const PRX_HEALTH_CHECK_API = "https://id1.foolvpn.me/api/v1/check";
const CONVERTER_URL = "https://api.foolvpn.me/convert";
const WS_READY_STATE_OPEN = 1;
const WS_READY_STATE_CLOSING = 2;
const CORS_HEADER_OPTIONS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET,HEAD,POST,OPTIONS",
  "Access-Control-Max-Age": "86400",
};

async function getKVPrxList(kvPrxUrl = KV_PRX_URL) {
  if (!kvPrxUrl) {
    throw new Error("No URL Provided!");
  }

  const kvPrx = await fetch(kvPrxUrl);
  if (kvPrx.status == 200) {
    return await kvPrx.json();
  } else {
    return {};
  }
}

async function getPrxList(prxBankUrl = PRX_BANK_URL) {
  /**
   * Format:
   *
   * <IP>,<Port>,<Country ID>,<ORG>
   * Contoh:
   * 1.1.1.1,443,SG,Cloudflare Inc.
   */
  if (!prxBankUrl) {
    throw new Error("No URL Provided!");
  }

  const prxBank = await fetch(prxBankUrl);
  if (prxBank.status == 200) {
    const text = (await prxBank.text()) || "";

    const prxString = text.split("\n").filter(Boolean);
    cachedPrxList = prxString
      .map((entry) => {
        const [prxIP, prxPort, country, org] = entry.split(",");
        return {
          prxIP: prxIP || "Unknown",
          prxPort: prxPort || "Unknown",
          country: country || "Unknown",
          org: org || "Unknown Org",
        };
      })
      .filter(Boolean);
  }

  return cachedPrxList;
}

async function reverseWeb(request, target, targetPath) {
  const targetUrl = new URL(request.url);
  const targetChunk = target.split(":");

  targetUrl.hostname = targetChunk[0];
  targetUrl.port = targetChunk[1]?.toString() || "443";
  targetUrl.pathname = targetPath || targetUrl.pathname;

  const modifiedRequest = new Request(targetUrl, request);

  modifiedRequest.headers.set("X-Forwarded-Host", request.headers.get("Host"));

  const response = await fetch(modifiedRequest);

  const newResponse = new Response(response.body, response);
  for (const [key, value] of Object.entries(CORS_HEADER_OPTIONS)) {
    newResponse.headers.set(key, value);
  }
  newResponse.headers.set("X-Proxied-By", "Cloudflare Worker");

  return newResponse;
}

/*
 * Halaman /sub — panel akun proxy Arus.
 * Disajikan langsung oleh worker (tanpa situs luar), mengambil data dari
 * API /api/v1/sub yang sudah ada di worker ini.
 *
 * Desain: token tiga lapis (primitive -> semantic -> komponen), tema terang
 * default + mode gelap, satu kolom max 960px, baris akun sebagai daftar
 * (bukan kartu-kartu seragam) supaya mudah dipindai: status, nama, protokol,
 * port, latensi, aksi. Tanpa aset luar (font sistem), jadi halaman tetap
 * jalan penuh dari dalam worker.
 */
const ARUS_PAGE_HTML = `<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Arus — Panel Akun Proxy</title>
<style>
:root{
  --paper:#ffffff; --foam:#eef3f8; --ink:#12233a; --muted:#5b6b80; --line:#d7e2ec;
  --sea-900:#0f2140; --sea-700:#1d4e89; --sea-500:#2e7cc7; --sea-100:#dbe9f6;
  --signal:#15803d; --signal-bg:#dcfce7; --amber:#b45309; --amber-bg:#fef3c7;
  --danger:#b91c1c; --danger-bg:#fee2e2; --idle:#94a3b8;
  --radius:14px; --radius-sm:10px;
  --mono:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;
  --sans:system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif;
}
html.dark{
  --paper:#0e1a2e; --foam:#0a1424; --ink:#e6eef7; --muted:#93a5bb; --line:#22344f;
  --sea-100:#16294a; --signal-bg:#14532d; --amber-bg:#451a03; --danger-bg:#450a0a;
}
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%}
body{margin:0;font-family:var(--sans);background:var(--foam);color:var(--ink);line-height:1.55}
a{color:var(--sea-500)}
button,input,select{font:inherit;color:inherit}
:focus-visible{outline:2px solid var(--sea-500);outline-offset:2px}
.wrap{max-width:960px;margin:0 auto;padding:0 16px 48px}

/* Header */
.topbar{background:var(--sea-900);color:#fff}
.topbar .wrap{display:flex;align-items:center;justify-content:space-between;gap:16px;padding-top:20px;padding-bottom:20px;flex-wrap:wrap}
.brand h1{margin:0;font-size:24px;line-height:1.2;letter-spacing:-.02em}
.brand p{margin:4px 0 0;color:#b9cbe0;font-size:14px}
.top-actions{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.pill{display:inline-block;padding:4px 12px;border:1px solid #35507a;border-radius:999px;font-size:12px;color:#cfe0f2;white-space:nowrap}

/* Panel */
.panel{background:var(--paper);border:1px solid var(--line);border-radius:var(--radius);padding:18px;margin-top:16px}
.panel h2{margin:0 0 14px;font-size:15px;letter-spacing:-.01em}
.panel-head{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
.panel-head h2{margin:0}
.count{font-size:13px;color:var(--muted)}
.status-line{font-size:13px;color:var(--muted);margin-top:10px}
.status-line b{color:var(--ink)}

/* Filter */
.filters-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:14px}
.field label{display:block;font-size:12px;font-weight:600;color:var(--muted);margin-bottom:6px}
.field input[type="text"],.field select{width:100%;padding:9px 11px;border:1px solid var(--line);border-radius:var(--radius-sm);background:var(--paper)}
.field input[type="text"]::placeholder{color:var(--muted)}
.checks{display:flex;gap:14px;flex-wrap:wrap;padding-top:25px}
.checks label{display:flex;align-items:center;gap:6px;font-size:14px;cursor:pointer}
.chips{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px}
.chip{padding:3px 10px;border:1px solid var(--line);border-radius:999px;background:var(--paper);font-size:12px;cursor:pointer}
.chip:hover{border-color:var(--sea-500)}
.filter-actions{display:flex;align-items:center;gap:12px;margin-top:16px;flex-wrap:wrap}
.hint{font-size:13px;color:var(--muted)}

/* Tombol */
.btn{display:inline-block;padding:9px 18px;border-radius:var(--radius-sm);border:1px solid transparent;background:var(--sea-500);color:#fff;font-weight:600;cursor:pointer;text-decoration:none}
.btn:hover{background:var(--sea-700)}
.btn-ghost{background:var(--paper);color:var(--ink);border-color:var(--line);font-weight:500}
.btn-ghost:hover{border-color:var(--sea-500);color:var(--sea-500)}
.btn-sm{padding:5px 11px;font-size:13px}
.btn[disabled]{opacity:.55;cursor:wait}

/* Kotak subscription */
.sub-row{display:flex;gap:10px;flex-wrap:wrap}
.sub-row input{flex:1;min-width:220px;padding:9px 11px;border:1px solid var(--line);border-radius:var(--radius-sm);background:var(--foam);font-family:var(--mono);font-size:13px;color:var(--ink)}

/* Daftar akun */
.state{padding:28px 8px;text-align:center;color:var(--muted);font-size:14px}
.rows{margin-top:6px}
.row{display:grid;grid-template-columns:12px minmax(0,1fr) auto;gap:12px;align-items:start;padding:13px 2px;border-top:1px solid var(--line)}
.row:first-child{border-top:0}
.dot{width:12px;height:12px;border-radius:50%;background:var(--idle);margin-top:6px}
.dot.ok{background:var(--signal)}
.dot.slow{background:var(--amber)}
.dot.bad{background:var(--danger)}
.r-title{font-weight:600;font-size:15px;word-break:break-word}
.r-sub{font-family:var(--mono);font-size:12px;color:var(--muted);margin-top:3px;word-break:break-all}
.r-side{display:flex;align-items:center;gap:8px;flex-wrap:wrap;justify-content:flex-end}
.badge{display:inline-block;padding:2px 9px;border-radius:999px;font-size:12px;font-weight:600;white-space:nowrap}
.badge.vless{background:var(--sea-100);color:var(--sea-700)}
.badge.trojan{background:#ede9fe;color:#6d28d9}
.badge.ss{background:#ccfbf1;color:#0f766e}
.badge.tls{border:1px solid var(--line);color:var(--muted);font-weight:500}
.lat{font-family:var(--mono);font-size:12px;color:var(--muted);min-width:64px;text-align:right}
.lat.ok{color:var(--signal)}
.lat.slow{color:var(--amber)}
.lat.bad{color:var(--danger)}

/* Pagination + footer */
.pager{display:flex;align-items:center;justify-content:center;gap:12px;margin-top:16px;flex-wrap:wrap}
.pager-info{font-size:13px;color:var(--muted)}
footer{margin-top:28px;text-align:center;font-size:13px;color:var(--muted)}
footer p{margin:4px 0}

@media (max-width:640px){
  .row{grid-template-columns:12px minmax(0,1fr)}
  .r-side{grid-column:2;justify-content:flex-start;margin-top:8px}
  .lat{text-align:left;min-width:0}
  .brand h1{font-size:21px}
}
@media (prefers-reduced-motion:reduce){
  *{transition:none !important}
}
</style>
</head>
<body>
<header class="topbar">
  <div class="wrap">
    <div class="brand">
      <h1>Arus</h1>
      <p>Panel akun proxy serverless — pilih, cek, salin.</p>
    </div>
    <div class="top-actions">
      <span class="pill">Cloudflare Workers &middot; Gratis</span>
      <button class="btn btn-ghost btn-sm" id="themeBtn" type="button">Mode gelap</button>
    </div>
  </div>
</header>

<main class="wrap">

  <section class="panel" aria-labelledby="filterTitle">
    <h2 id="filterTitle">Filter akun</h2>
    <div class="filters-grid">
      <div class="field">
        <label for="ccInput">Negara (kode, pisah koma)</label>
        <input type="text" id="ccInput" placeholder="cth: ID,SG,JP" autocomplete="off">
        <div class="chips" id="ccChips">
          <button type="button" class="chip" data-cc="ID">ID</button>
          <button type="button" class="chip" data-cc="SG">SG</button>
          <button type="button" class="chip" data-cc="JP">JP</button>
          <button type="button" class="chip" data-cc="KR">KR</button>
          <button type="button" class="chip" data-cc="US">US</button>
        </div>
      </div>
      <div class="field">
        <label>Protokol</label>
        <div class="checks">
          <label><input type="checkbox" class="vpn-check" value="vless" checked> VLESS</label>
          <label><input type="checkbox" class="vpn-check" value="trojan" checked> Trojan</label>
          <label><input type="checkbox" class="vpn-check" value="ss" checked> Shadowsocks</label>
        </div>
      </div>
      <div class="field">
        <label>Port</label>
        <div class="checks">
          <label><input type="checkbox" class="port-check" value="443" checked> 443 (TLS)</label>
          <label><input type="checkbox" class="port-check" value="80" checked> 80</label>
        </div>
      </div>
      <div class="field">
        <label for="formatSel">Format subscription</label>
        <select id="formatSel">
          <option value="raw">Raw (teks)</option>
          <option value="v2ray">V2Ray (base64)</option>
          <option value="clash">Clash</option>
          <option value="sfa">SFA</option>
          <option value="bfr">BFR</option>
        </select>
      </div>
      <div class="field">
        <label for="limitSel">Jumlah akun diambil</label>
        <select id="limitSel">
          <option value="10">10</option>
          <option value="25">25</option>
          <option value="50" selected>50</option>
          <option value="100">100</option>
        </select>
      </div>
      <div class="field">
        <label for="searchInput">Cari (organisasi / IP)</label>
        <input type="text" id="searchInput" placeholder="cth: DigitalOcean atau 45.86." autocomplete="off">
      </div>
      <div class="field">
        <label for="sortSel">Urutan</label>
        <select id="sortSel">
          <option value="api">Sesuai API</option>
          <option value="name">Nama A&ndash;Z</option>
        </select>
      </div>
    </div>
    <div class="filter-actions">
      <button class="btn" id="loadBtn" type="button">Muat akun</button>
      <span class="hint">10 akun per halaman. Latensi dicek per akun lewat tombol Cek.</span>
    </div>
  </section>

  <section class="panel" aria-labelledby="subTitle">
    <div class="panel-head">
      <h2 id="subTitle">Tautan subscription</h2>
      <span class="count">Mengikuti filter di atas</span>
    </div>
    <div class="sub-row" style="margin-top:12px">
      <input type="text" id="subInput" readonly aria-label="Tautan subscription">
      <button class="btn btn-ghost" id="copySubBtn" type="button">Salin tautan</button>
      <a class="btn btn-ghost" id="openSubBtn" href="#" target="_blank" rel="noopener">Buka</a>
    </div>
  </section>

  <section class="panel" aria-labelledby="listTitle">
    <div class="panel-head">
      <h2 id="listTitle">Daftar akun</h2>
      <div>
        <span class="count" id="countLabel"></span>
        <button class="btn btn-ghost btn-sm" id="copyAllBtn" type="button">Salin semua di halaman ini</button>
        <button class="btn btn-ghost btn-sm" id="checkAllBtn" type="button">Cek semua di halaman ini</button>
      </div>
    </div>
    <div class="status-line" id="statusLine"></div>
    <div class="state" id="stateBox">Memuat akun&hellip;</div>
    <div class="rows" id="rowsBox"></div>
    <nav class="pager" id="pager" hidden>
      <button class="btn btn-ghost btn-sm" id="prevBtn" type="button">&larr; Sebelumnya</button>
      <span class="pager-info" id="pageInfo"></span>
      <button class="btn btn-ghost btn-sm" id="nextBtn" type="button">Berikutnya &rarr;</button>
    </nav>
  </section>

</main>

<footer>
  <p>Arus gratis &mdash; kalau ada yang meminta bayaran, itu penipuan.</p>
  <p><a href="https://github.com/HisyamMahfuDz/Nautica" target="_blank" rel="noopener">github.com/HisyamMahfuDz/Nautica</a></p>
</footer>

<script>
(function () {
  var perPage = 10;
  var all = [];
  var page = 0;
  var query = '';
  var sortMode = 'api';

  function view() {
    var q = query.trim().toLowerCase();
    var list = all;
    if (q) {
      list = list.filter(function (it) {
        return (it.title + ' ' + it.ip + ' ' + it.uri).toLowerCase().indexOf(q) !== -1;
      });
    }
    if (sortMode === 'name') {
      list = list.slice().sort(function (a, b) {
        return a.title < b.title ? -1 : (a.title > b.title ? 1 : 0);
      });
    }
    return list;
  }
  function updateStatus() {
    var now = new Date();
    var hh = String(now.getHours()).padStart(2, '0');
    var mm = String(now.getMinutes()).padStart(2, '0');
    el('statusLine').textContent = 'Host: ' + location.host + ' · ' + all.length + ' akun · dimuat ' + hh + ':' + mm;
  }

  function el(id) { return document.getElementById(id); }
  function checkedValues(cls) {
    var out = [];
    var boxes = document.querySelectorAll(cls);
    for (var i = 0; i < boxes.length; i++) { if (boxes[i].checked) out.push(boxes[i].value); }
    return out;
  }
  function readFilters() {
    return {
      cc: el('ccInput').value.replace(/\\s+/g, '').toUpperCase(),
      vpn: checkedValues('.vpn-check'),
      port: checkedValues('.port-check'),
      format: el('formatSel').value,
      limit: el('limitSel').value
    };
  }
  function apiQuery(f, format) {
    var q = [];
    if (f.cc) q.push('cc=' + encodeURIComponent(f.cc));
    if (f.vpn.length) q.push('vpn=' + encodeURIComponent(f.vpn.join(',')));
    if (f.port.length) q.push('port=' + encodeURIComponent(f.port.join(',')));
    q.push('limit=' + encodeURIComponent(f.limit));
    q.push('format=' + encodeURIComponent(format));
    return q.join('&');
  }
  function subUrl() {
    var f = readFilters();
    return location.origin + '/api/v1/sub?' + apiQuery(f, f.format);
  }
  function refreshSubBox() {
    var u = subUrl();
    el('subInput').value = u;
    el('openSubBtn').href = u;
  }
  function flashBtn(btn, text) {
    var old = btn.textContent;
    btn.textContent = text;
    btn.disabled = true;
    setTimeout(function () { btn.textContent = old; btn.disabled = false; }, 1500);
  }
  function copyText(text, btn) {
    function done() { if (btn) flashBtn(btn, 'Disalin'); }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, function () { fallbackCopy(text, done); });
    } else { fallbackCopy(text, done); }
  }
  function fallbackCopy(text, done) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); done(); } catch (e) {}
    document.body.removeChild(ta);
  }
  function decodeHash(h) {
    try { return decodeURIComponent(h); } catch (e) { return h; }
  }
  function parseLine(line) {
    var item = { uri: line, proto: '', port: '', tls: false, ip: '', title: line };
    try {
      var u = new URL(line);
      item.proto = u.protocol.replace(':', '');
      item.port = u.port || '';
      var sec = u.searchParams.get('security');
      item.tls = sec === 'tls';
      var path = u.searchParams.get('path') || '';
      var m = path.replace(/^\\//, '').split('-');
      if (m.length >= 2) { item.ip = m[0]; if (!item.port) item.port = m[1]; }
      if (u.hash) item.title = decodeHash(u.hash.slice(1));
    } catch (e) {}
    return item;
  }
  function latencyInfo(j) {
    if (!j || typeof j !== 'object') return { ms: null, ok: true };
    var keys = ['latency', 'ping', 'ms', 'time', 'rtt', 'delay'];
    for (var i = 0; i < keys.length; i++) {
      var v = j[keys[i]];
      if (typeof v === 'number') return { ms: Math.round(v), ok: true };
    }
    if (typeof j.online === 'boolean') return { ms: null, ok: j.online };
    if (typeof j.alive === 'boolean') return { ms: null, ok: j.alive };
    if (typeof j.success === 'boolean') return { ms: null, ok: j.success };
    if (typeof j.status === 'string') {
      var s = j.status.toLowerCase();
      return { ms: null, ok: s === 'ok' || s === 'success' || s === 'online' || s === 'alive' };
    }
    return { ms: null, ok: true };
  }
  function checkOne(item, dot, latEl, btn) {
    if (!item.ip || !item.port) return Promise.resolve();
    btn.disabled = true;
    btn.textContent = 'Mengecek…';
    dot.className = 'dot slow';
    latEl.textContent = '…';
    latEl.className = 'lat';
    var ctl = new AbortController();
    var timer = setTimeout(function () { ctl.abort(); }, 10000);
    return fetch('/check?target=' + encodeURIComponent(item.ip + ':' + item.port), { signal: ctl.signal })
      .then(function (res) { return res.json().catch(function () { return null; }).then(function (j) { return { okHttp: res.ok, body: j }; }); })
      .then(function (r) {
        clearTimeout(timer);
        var info = latencyInfo(r.body);
        var ok = r.okHttp && info.ok;
        if (ok) {
          dot.className = 'dot ok';
          if (info.ms !== null) {
            latEl.textContent = info.ms + ' ms';
            latEl.className = 'lat ' + (info.ms <= 300 ? 'ok' : 'slow');
            if (info.ms > 300) dot.className = 'dot slow';
          } else {
            latEl.textContent = 'OK';
            latEl.className = 'lat ok';
          }
        } else {
          dot.className = 'dot bad';
          latEl.textContent = 'Gagal';
          latEl.className = 'lat bad';
        }
      })
      .catch(function () {
        clearTimeout(timer);
        dot.className = 'dot bad';
        latEl.textContent = 'Gagal';
        latEl.className = 'lat bad';
      })
      .then(function () {
        btn.disabled = false;
        btn.textContent = 'Cek';
      });
  }
  function rowEl(item) {
    var row = document.createElement('div');
    row.className = 'row';
    var dot = document.createElement('span');
    dot.className = 'dot';
    dot.title = 'Belum dicek';
    var main = document.createElement('div');
    var title = document.createElement('div');
    title.className = 'r-title';
    title.textContent = item.title;
    var sub = document.createElement('div');
    sub.className = 'r-sub';
    sub.textContent = item.proto + '://' + location.host + ':' + item.port + '  ·  ' + item.ip + ':' + item.port;
    main.appendChild(title);
    main.appendChild(sub);
    var side = document.createElement('div');
    side.className = 'r-side';
    var badge = document.createElement('span');
    badge.className = 'badge ' + item.proto;
    badge.textContent = item.proto.toUpperCase();
    var tls = document.createElement('span');
    tls.className = 'badge tls';
    tls.textContent = item.tls ? 'TLS' : 'NTLS';
    var lat = document.createElement('span');
    lat.className = 'lat';
    lat.textContent = '—';
    var copyBtn = document.createElement('button');
    copyBtn.className = 'btn btn-ghost btn-sm';
    copyBtn.type = 'button';
    copyBtn.textContent = 'Salin';
    copyBtn.addEventListener('click', function () { copyText(item.uri, copyBtn); });
    var checkBtn = document.createElement('button');
    checkBtn.className = 'btn btn-ghost btn-sm';
    checkBtn.type = 'button';
    checkBtn.textContent = 'Cek';
    checkBtn.addEventListener('click', function () { checkOne(item, dot, lat, checkBtn); });
    side.appendChild(badge);
    side.appendChild(tls);
    side.appendChild(lat);
    side.appendChild(copyBtn);
    side.appendChild(checkBtn);
    row.appendChild(dot);
    row.appendChild(main);
    row.appendChild(side);
    row._check = function () { return checkOne(item, dot, lat, checkBtn); };
    return row;
  }
  function render() {
    var box = el('rowsBox');
    box.innerHTML = '';
    var list = view();
    var total = list.length;
    var pages = Math.max(1, Math.ceil(total / perPage));
    if (page >= pages) page = pages - 1;
    if (page < 0) page = 0;
    var start = page * perPage;
    var slice = list.slice(start, start + perPage);
    for (var i = 0; i < slice.length; i++) box.appendChild(rowEl(slice[i]));
    if (all.length && total === 0) setState('Tidak ada akun yang cocok dengan pencarian.');
    else if (total > 0) setState('');
    el('countLabel').textContent = total ? total + ' akun' + (total !== all.length ? ' (dari ' + all.length + ')' : '') : '';
    el('pageInfo').textContent = 'Halaman ' + (page + 1) + ' dari ' + pages;
    el('pager').hidden = total <= perPage;
    el('prevBtn').disabled = page === 0;
    el('nextBtn').disabled = page >= pages - 1;
  }
  function setState(msg) {
    el('stateBox').textContent = msg;
    el('stateBox').style.display = msg ? '' : 'none';
  }
  function load() {
    var f = readFilters();
    refreshSubBox();
    setState('Memuat akun…');
    el('rowsBox').innerHTML = '';
    el('pager').hidden = true;
    el('countLabel').textContent = '';
    el('loadBtn').disabled = true;
    fetch('/api/v1/sub?' + apiQuery(f, 'raw'))
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.text();
      })
      .then(function (text) {
        var lines = text.split('\\n').map(function (s) { return s.trim(); }).filter(Boolean);
        all = lines.map(parseLine);
        page = 0;
        if (!all.length) { setState('Tidak ada akun untuk filter ini. Coba longgarkan negara atau protokol.'); }
        else { setState(''); }
        updateStatus();
        render();
      })
      .catch(function () {
        all = [];
        render();
        setState('Gagal memuat akun. Periksa koneksi, lalu tekan Muat akun lagi.');
      })
      .then(function () { el('loadBtn').disabled = false; });
  }
  function checkVisible() {
    var rows = el('rowsBox').children;
    var chain = Promise.resolve();
    for (var i = 0; i < rows.length; i++) {
      (function (r) { chain = chain.then(function () { return r._check(); }); })(rows[i]);
    }
    el('checkAllBtn').disabled = true;
    chain.then(function () { el('checkAllBtn').disabled = false; });
  }
  function initTheme() {
    var saved = null;
    try { saved = localStorage.getItem('arus-theme'); } catch (e) {}
    var dark = saved ? saved === 'dark' : (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
    applyTheme(dark);
  }
  function applyTheme(dark) {
    document.documentElement.classList.toggle('dark', dark);
    el('themeBtn').textContent = dark ? 'Mode terang' : 'Mode gelap';
    try { localStorage.setItem('arus-theme', dark ? 'dark' : 'light'); } catch (e) {}
  }
  function initFromUrl() {
    var q = new URLSearchParams(location.search);
    var cc = q.get('cc');
    if (cc) el('ccInput').value = cc;
    var vpn = q.get('vpn');
    if (vpn) {
      var list = vpn.split(',');
      var boxes = document.querySelectorAll('.vpn-check');
      for (var i = 0; i < boxes.length; i++) boxes[i].checked = list.indexOf(boxes[i].value) !== -1;
    }
    var port = q.get('port');
    if (port) {
      var plist = port.split(',');
      var pboxes = document.querySelectorAll('.port-check');
      for (var j = 0; j < pboxes.length; j++) pboxes[j].checked = plist.indexOf(pboxes[j].value) !== -1;
    }
    var fmt = q.get('format');
    if (fmt) el('formatSel').value = fmt;
    var lim = q.get('limit');
    if (lim) el('limitSel').value = lim;
  }

  el('themeBtn').addEventListener('click', function () {
    applyTheme(!document.documentElement.classList.contains('dark'));
  });
  el('loadBtn').addEventListener('click', load);
  el('copySubBtn').addEventListener('click', function () { copyText(el('subInput').value, el('copySubBtn')); });
  el('checkAllBtn').addEventListener('click', checkVisible);
  el('copyAllBtn').addEventListener('click', function () {
    var list = view();
    var slice = list.slice(page * perPage, page * perPage + perPage);
    if (!slice.length) return;
    copyText(slice.map(function (it) { return it.uri; }).join('\\n'), el('copyAllBtn'));
  });
  el('searchInput').addEventListener('input', function () { query = el('searchInput').value; page = 0; render(); });
  el('sortSel').addEventListener('change', function () { sortMode = el('sortSel').value; page = 0; render(); });
  el('prevBtn').addEventListener('click', function () { page--; render(); });
  el('nextBtn').addEventListener('click', function () { page++; render(); });
  var chips = document.querySelectorAll('#ccChips .chip');
  for (var c = 0; c < chips.length; c++) {
    chips[c].addEventListener('click', function () {
      var cur = el('ccInput').value.replace(/\\s+/g, '').toUpperCase();
      var list = cur ? cur.split(',') : [];
      var code = this.getAttribute('data-cc');
      var idx = list.indexOf(code);
      if (idx === -1) list.push(code); else list.splice(idx, 1);
      el('ccInput').value = list.join(',');
      refreshSubBox();
    });
  }
  var watch = ['ccInput', 'formatSel', 'limitSel'];
  for (var w = 0; w < watch.length; w++) {
    el(watch[w]).addEventListener('input', refreshSubBox);
    el(watch[w]).addEventListener('change', refreshSubBox);
  }
  var vpnBoxes = document.querySelectorAll('.vpn-check, .port-check');
  for (var v = 0; v < vpnBoxes.length; v++) vpnBoxes[v].addEventListener('change', refreshSubBox);

  initTheme();
  initFromUrl();
  refreshSubBox();
  load();
})();
</script>
</body>
</html>`;

export default {
  async fetch(request, env, ctx) {
    try {
      const url = new URL(request.url);
      APP_DOMAIN = url.hostname;
      serviceName = APP_DOMAIN.split(".")[0];

      const upgradeHeader = request.headers.get("Upgrade");

      // Handle prx client
      if (upgradeHeader === "websocket") {
        const prxMatch = url.pathname.match(/^\/(.+[:=-]\d+)$/);

        if (url.pathname.length == 3 || url.pathname.match(",")) {
          // Contoh: /ID, /SG, dll
          const prxKeys = url.pathname.replace("/", "").toUpperCase().split(",");
          const prxKey = prxKeys[Math.floor(Math.random() * prxKeys.length)];
          const kvPrx = await getKVPrxList();

          prxIP = kvPrx[prxKey][Math.floor(Math.random() * kvPrx[prxKey].length)];

          return await websocketHandler(request);
        } else if (prxMatch) {
          prxIP = prxMatch[1];
          return await websocketHandler(request);
        }
      }

      if (url.pathname === "/sub" || url.pathname.startsWith("/sub/")) {
        return new Response(ARUS_PAGE_HTML, {
          status: 200,
          headers: {
            "Content-Type": "text/html; charset=utf-8",
            ...CORS_HEADER_OPTIONS,
          },
        });
      } else if (url.pathname.startsWith("/check")) {
        const target = url.searchParams.get("target").split(":");
        const result = await checkPrxHealth(target[0], target[1] || "443");

        return new Response(JSON.stringify(result), {
          status: 200,
          headers: {
            ...CORS_HEADER_OPTIONS,
            "Content-Type": "application/json",
          },
        });
      } else if (url.pathname.startsWith("/api/v1")) {
        const apiPath = url.pathname.replace("/api/v1", "");

        if (apiPath.startsWith("/sub")) {
          const filterCC = url.searchParams.get("cc")?.split(",") || [];
          const filterPort = url.searchParams.get("port")?.split(",") || PORTS;
          const filterVPN = url.searchParams.get("vpn")?.split(",") || PROTOCOLS;
          const filterLimit = parseInt(url.searchParams.get("limit")) || 10;
          const filterFormat = url.searchParams.get("format") || "raw";
          const fillerDomain = url.searchParams.get("domain") || APP_DOMAIN;

          const prxBankUrl = url.searchParams.get("prx-list") || env.PRX_BANK_URL;
          const prxList = await getPrxList(prxBankUrl)
            .then((prxs) => {
              // Filter CC
              if (filterCC.length) {
                return prxs.filter((prx) => filterCC.includes(prx.country));
              }
              return prxs;
            })
            .then((prxs) => {
              // shuffle result
              shuffleArray(prxs);
              return prxs;
            });

          const uuid = crypto.randomUUID();
          const result = [];
          for (const prx of prxList) {
            const uri = new URL(`${atob(horse)}://${fillerDomain}`);
            uri.searchParams.set("encryption", "none");
            uri.searchParams.set("type", "ws");
            uri.searchParams.set("host", APP_DOMAIN);

            for (const port of filterPort) {
              for (const protocol of filterVPN) {
                if (result.length >= filterLimit) break;

                uri.protocol = protocol;
                uri.port = port.toString();
                if (protocol == "ss") {
                  uri.username = btoa(`none:${uuid}`);
                  uri.searchParams.set(
                    "plugin",
                    `${atob(v2)}-plugin${port == 80 ? "" : ";tls"};mux=0;mode=websocket;path=/${prx.prxIP}-${
                      prx.prxPort
                    };host=${APP_DOMAIN}`
                  );
                } else {
                  uri.username = uuid;
                }

                uri.searchParams.set("security", port == 443 ? "tls" : "none");
                uri.searchParams.set("sni", port == 80 && protocol == atob(flash) ? "" : APP_DOMAIN);
                uri.searchParams.set("path", `/${prx.prxIP}-${prx.prxPort}`);

                uri.hash = `${result.length + 1} ${getFlagEmoji(prx.country)} ${prx.org} WS ${
                  port == 443 ? "TLS" : "NTLS"
                } [${serviceName}]`;
                result.push(uri.toString());
              }
            }
          }

          let finalResult = "";
          switch (filterFormat) {
            case "raw":
              finalResult = result.join("\n");
              break;
            case atob(v2):
              finalResult = btoa(result.join("\n"));
              break;
            case atob(neko):
            case "sfa":
            case "bfr":
              const res = await fetch(CONVERTER_URL, {
                method: "POST",
                body: JSON.stringify({
                  url: result.join(","),
                  format: filterFormat,
                  template: "cf",
                }),
              });
              if (res.status == 200) {
                finalResult = await res.text();
              } else {
                return new Response(res.statusText, {
                  status: res.status,
                  headers: {
                    ...CORS_HEADER_OPTIONS,
                  },
                });
              }
              break;
          }

          return new Response(finalResult, {
            status: 200,
            headers: {
              ...CORS_HEADER_OPTIONS,
            },
          });
        } else if (apiPath.startsWith("/myip")) {
          return new Response(
            JSON.stringify({
              ip:
                request.headers.get("cf-connecting-ipv6") ||
                request.headers.get("cf-connecting-ip") ||
                request.headers.get("x-real-ip"),
              colo: request.headers.get("cf-ray")?.split("-")[1],
              ...request.cf,
            }),
            {
              headers: {
                ...CORS_HEADER_OPTIONS,
              },
            }
          );
        }
      }

      const targetReversePrx = env.REVERSE_PRX_TARGET || "example.com";
      return await reverseWeb(request, targetReversePrx);
    } catch (err) {
      return new Response(`An error occurred: ${err.toString()}`, {
        status: 500,
        headers: {
          ...CORS_HEADER_OPTIONS,
        },
      });
    }
  },
};

async function websocketHandler(request) {
  const webSocketPair = new WebSocketPair();
  const [client, webSocket] = Object.values(webSocketPair);

  webSocket.accept();

  let addressLog = "";
  let portLog = "";
  const log = (info, event) => {
    console.log(`[${addressLog}:${portLog}] ${info}`, event || "");
  };
  const earlyDataHeader = request.headers.get("sec-websocket-protocol") || "";

  const readableWebSocketStream = makeReadableWebSocketStream(webSocket, earlyDataHeader, log);

  let remoteSocketWrapper = {
    value: null,
  };
  let isDNS = false;

  readableWebSocketStream
    .pipeTo(
      new WritableStream({
        async write(chunk, controller) {
          if (isDNS) {
            return handleUDPOutbound(
              DNS_SERVER_ADDRESS,
              DNS_SERVER_PORT,
              chunk,
              webSocket,
              null,
              log,
              RELAY_SERVER_UDP
            );
          }
          if (remoteSocketWrapper.value) {
            const writer = remoteSocketWrapper.value.writable.getWriter();
            await writer.write(chunk);
            writer.releaseLock();
            return;
          }

          const protocol = await protocolSniffer(chunk);
          let protocolHeader;

          if (protocol === atob(horse)) {
            protocolHeader = readHorseHeader(chunk);
          } else if (protocol === atob(flash)) {
            protocolHeader = readFlashHeader(chunk);
          } else if (protocol === "ss") {
            protocolHeader = readSsHeader(chunk);
          } else {
            throw new Error("Unknown Protocol!");
          }

          addressLog = protocolHeader.addressRemote;
          portLog = `${protocolHeader.portRemote} -> ${protocolHeader.isUDP ? "UDP" : "TCP"}`;

          if (protocolHeader.hasError) {
            throw new Error(protocolHeader.message);
          }

          if (protocolHeader.isUDP) {
            if (protocolHeader.portRemote === 53) {
              isDNS = true;
              return handleUDPOutbound(
                DNS_SERVER_ADDRESS,
                DNS_SERVER_PORT,
                chunk,
                webSocket,
                protocolHeader.version,
                log,
                RELAY_SERVER_UDP
              );
            }

            return handleUDPOutbound(
              protocolHeader.addressRemote,
              protocolHeader.portRemote,
              chunk,
              webSocket,
              protocolHeader.version,
              log,
              RELAY_SERVER_UDP
            );
          }

          handleTCPOutBound(
            remoteSocketWrapper,
            protocolHeader.addressRemote,
            protocolHeader.portRemote,
            protocolHeader.rawClientData,
            webSocket,
            protocolHeader.version,
            log
          );
        },
        close() {
          log(`readableWebSocketStream is close`);
        },
        abort(reason) {
          log(`readableWebSocketStream is abort`, JSON.stringify(reason));
        },
      })
    )
    .catch((err) => {
      log("readableWebSocketStream pipeTo error", err);
    });

  return new Response(null, {
    status: 101,
    webSocket: client,
  });
}

async function protocolSniffer(buffer) {
  if (buffer.byteLength >= 62) {
    const horseDelimiter = new Uint8Array(buffer.slice(56, 60));
    if (horseDelimiter[0] === 0x0d && horseDelimiter[1] === 0x0a) {
      if (horseDelimiter[2] === 0x01 || horseDelimiter[2] === 0x03 || horseDelimiter[2] === 0x7f) {
        if (horseDelimiter[3] === 0x01 || horseDelimiter[3] === 0x03 || horseDelimiter[3] === 0x04) {
          return atob(horse);
        }
      }
    }
  }

  const flashDelimiter = new Uint8Array(buffer.slice(1, 17));
  // Hanya mendukung UUID v4
  if (arrayBufferToHex(flashDelimiter).match(/^[0-9a-f]{8}[0-9a-f]{4}4[0-9a-f]{3}[89ab][0-9a-f]{3}[0-9a-f]{12}$/i)) {
    return atob(flash);
  }

  return "ss"; // default
}

async function handleTCPOutBound(
  remoteSocket,
  addressRemote,
  portRemote,
  rawClientData,
  webSocket,
  responseHeader,
  log
) {
  async function connectAndWrite(address, port) {
    const tcpSocket = connect({
      hostname: address,
      port: port,
    });
    remoteSocket.value = tcpSocket;
    log(`connected to ${address}:${port}`);
    const writer = tcpSocket.writable.getWriter();
    await writer.write(rawClientData);
    writer.releaseLock();

    return tcpSocket;
  }

  async function retry() {
    const tcpSocket = await connectAndWrite(
      prxIP.split(/[:=-]/)[0] || addressRemote,
      prxIP.split(/[:=-]/)[1] || portRemote
    );
    tcpSocket.closed
      .catch((error) => {
        console.log("retry tcpSocket closed error", error);
      })
      .finally(() => {
        safeCloseWebSocket(webSocket);
      });
    remoteSocketToWS(tcpSocket, webSocket, responseHeader, null, log);
  }

  const tcpSocket = await connectAndWrite(addressRemote, portRemote);

  remoteSocketToWS(tcpSocket, webSocket, responseHeader, retry, log);
}

async function handleUDPOutbound(targetAddress, targetPort, dataChunk, webSocket, responseHeader, log, relay) {
  try {
    let protocolHeader = responseHeader;

    const tcpSocket = connect({
      hostname: relay.host,
      port: relay.port,
    });

    const header = `udp:${targetAddress}:${targetPort}`;
    const headerBuffer = new TextEncoder().encode(header);
    const separator = new Uint8Array([0x7c]);
    const relayMessage = new Uint8Array(headerBuffer.length + separator.length + dataChunk.byteLength);
    relayMessage.set(headerBuffer, 0);
    relayMessage.set(separator, headerBuffer.length);
    relayMessage.set(new Uint8Array(dataChunk), headerBuffer.length + separator.length);

    const writer = tcpSocket.writable.getWriter();
    await writer.write(relayMessage);
    writer.releaseLock();

    await tcpSocket.readable.pipeTo(
      new WritableStream({
        async write(chunk) {
          if (webSocket.readyState === WS_READY_STATE_OPEN) {
            if (protocolHeader) {
              webSocket.send(await new Blob([protocolHeader, chunk]).arrayBuffer());
              protocolHeader = null;
            } else {
              webSocket.send(chunk);
            }
          }
        },
        close() {
          log(`UDP connection to ${targetAddress} closed`);
        },
        abort(reason) {
          console.error(`UDP connection aborted due to ${reason}`);
        },
      })
    );
  } catch (e) {
    console.error(`Error while handling UDP outbound: ${e.message}`);
  }
}

function makeReadableWebSocketStream(webSocketServer, earlyDataHeader, log) {
  let readableStreamCancel = false;
  const stream = new ReadableStream({
    start(controller) {
      webSocketServer.addEventListener("message", (event) => {
        if (readableStreamCancel) {
          return;
        }
        const message = event.data;
        controller.enqueue(message);
      });
      webSocketServer.addEventListener("close", () => {
        safeCloseWebSocket(webSocketServer);
        if (readableStreamCancel) {
          return;
        }
        controller.close();
      });
      webSocketServer.addEventListener("error", (err) => {
        log("webSocketServer has error");
        controller.error(err);
      });
      const { earlyData, error } = base64ToArrayBuffer(earlyDataHeader);
      if (error) {
        controller.error(error);
      } else if (earlyData) {
        controller.enqueue(earlyData);
      }
    },

    pull(controller) {},
    cancel(reason) {
      if (readableStreamCancel) {
        return;
      }
      log(`ReadableStream was canceled, due to ${reason}`);
      readableStreamCancel = true;
      safeCloseWebSocket(webSocketServer);
    },
  });

  return stream;
}

function readSsHeader(ssBuffer) {
  const view = new DataView(ssBuffer);

  const addressType = view.getUint8(0);
  let addressLength = 0;
  let addressValueIndex = 1;
  let addressValue = "";

  switch (addressType) {
    case 1:
      addressLength = 4;
      addressValue = new Uint8Array(ssBuffer.slice(addressValueIndex, addressValueIndex + addressLength)).join(".");
      break;
    case 3:
      addressLength = new Uint8Array(ssBuffer.slice(addressValueIndex, addressValueIndex + 1))[0];
      addressValueIndex += 1;
      addressValue = new TextDecoder().decode(ssBuffer.slice(addressValueIndex, addressValueIndex + addressLength));
      break;
    case 4:
      addressLength = 16;
      const dataView = new DataView(ssBuffer.slice(addressValueIndex, addressValueIndex + addressLength));
      const ipv6 = [];
      for (let i = 0; i < 8; i++) {
        ipv6.push(dataView.getUint16(i * 2).toString(16));
      }
      addressValue = ipv6.join(":");
      break;
    default:
      return {
        hasError: true,
        message: `Invalid addressType for SS: ${addressType}`,
      };
  }

  if (!addressValue) {
    return {
      hasError: true,
      message: `Destination address empty, address type is: ${addressType}`,
    };
  }

  const portIndex = addressValueIndex + addressLength;
  const portBuffer = ssBuffer.slice(portIndex, portIndex + 2);
  const portRemote = new DataView(portBuffer).getUint16(0);
  return {
    hasError: false,
    addressRemote: addressValue,
    addressType: addressType,
    portRemote: portRemote,
    rawDataIndex: portIndex + 2,
    rawClientData: ssBuffer.slice(portIndex + 2),
    version: null,
    isUDP: portRemote == 53,
  };
}

function readFlashHeader(buffer) {
  const version = new Uint8Array(buffer.slice(0, 1));
  let isUDP = false;

  const optLength = new Uint8Array(buffer.slice(17, 18))[0];

  const cmd = new Uint8Array(buffer.slice(18 + optLength, 18 + optLength + 1))[0];
  if (cmd === 1) {
  } else if (cmd === 2) {
    isUDP = true;
  } else {
    return {
      hasError: true,
      message: `command ${cmd} is not supported`,
    };
  }
  const portIndex = 18 + optLength + 1;
  const portBuffer = buffer.slice(portIndex, portIndex + 2);
  const portRemote = new DataView(portBuffer).getUint16(0);

  let addressIndex = portIndex + 2;
  const addressBuffer = new Uint8Array(buffer.slice(addressIndex, addressIndex + 1));

  const addressType = addressBuffer[0];
  let addressLength = 0;
  let addressValueIndex = addressIndex + 1;
  let addressValue = "";
  switch (addressType) {
    case 1: // For IPv4
      addressLength = 4;
      addressValue = new Uint8Array(buffer.slice(addressValueIndex, addressValueIndex + addressLength)).join(".");
      break;
    case 2: // For Domain
      addressLength = new Uint8Array(buffer.slice(addressValueIndex, addressValueIndex + 1))[0];
      addressValueIndex += 1;
      addressValue = new TextDecoder().decode(buffer.slice(addressValueIndex, addressValueIndex + addressLength));
      break;
    case 3: // For IPv6
      addressLength = 16;
      const dataView = new DataView(buffer.slice(addressValueIndex, addressValueIndex + addressLength));
      const ipv6 = [];
      for (let i = 0; i < 8; i++) {
        ipv6.push(dataView.getUint16(i * 2).toString(16));
      }
      addressValue = ipv6.join(":");
      break;
    default:
      return {
        hasError: true,
        message: `invild  addressType is ${addressType}`,
      };
  }
  if (!addressValue) {
    return {
      hasError: true,
      message: `addressValue is empty, addressType is ${addressType}`,
    };
  }

  return {
    hasError: false,
    addressRemote: addressValue,
    addressType: addressType,
    portRemote: portRemote,
    rawDataIndex: addressValueIndex + addressLength,
    rawClientData: buffer.slice(addressValueIndex + addressLength),
    version: new Uint8Array([version[0], 0]),
    isUDP: isUDP,
  };
}

function readHorseHeader(buffer) {
  const dataBuffer = buffer.slice(58);
  if (dataBuffer.byteLength < 6) {
    return {
      hasError: true,
      message: "invalid request data",
    };
  }

  let isUDP = false;
  const view = new DataView(dataBuffer);
  const cmd = view.getUint8(0);
  if (cmd == 3) {
    isUDP = true;
  } else if (cmd != 1) {
    throw new Error("Unsupported command type!");
  }

  let addressType = view.getUint8(1);
  let addressLength = 0;
  let addressValueIndex = 2;
  let addressValue = "";
  switch (addressType) {
    case 1: // For IPv4
      addressLength = 4;
      addressValue = new Uint8Array(dataBuffer.slice(addressValueIndex, addressValueIndex + addressLength)).join(".");
      break;
    case 3: // For Domain
      addressLength = new Uint8Array(dataBuffer.slice(addressValueIndex, addressValueIndex + 1))[0];
      addressValueIndex += 1;
      addressValue = new TextDecoder().decode(dataBuffer.slice(addressValueIndex, addressValueIndex + addressLength));
      break;
    case 4: // For IPv6
      addressLength = 16;
      const dataView = new DataView(dataBuffer.slice(addressValueIndex, addressValueIndex + addressLength));
      const ipv6 = [];
      for (let i = 0; i < 8; i++) {
        ipv6.push(dataView.getUint16(i * 2).toString(16));
      }
      addressValue = ipv6.join(":");
      break;
    default:
      return {
        hasError: true,
        message: `invalid addressType is ${addressType}`,
      };
  }

  if (!addressValue) {
    return {
      hasError: true,
      message: `address is empty, addressType is ${addressType}`,
    };
  }

  const portIndex = addressValueIndex + addressLength;
  const portBuffer = dataBuffer.slice(portIndex, portIndex + 2);
  const portRemote = new DataView(portBuffer).getUint16(0);
  return {
    hasError: false,
    addressRemote: addressValue,
    addressType: addressType,
    portRemote: portRemote,
    rawDataIndex: portIndex + 4,
    rawClientData: dataBuffer.slice(portIndex + 4),
    version: null,
    isUDP: isUDP,
  };
}

async function remoteSocketToWS(remoteSocket, webSocket, responseHeader, retry, log) {
  let header = responseHeader;
  let hasIncomingData = false;
  await remoteSocket.readable
    .pipeTo(
      new WritableStream({
        start() {},
        async write(chunk, controller) {
          hasIncomingData = true;
          if (webSocket.readyState !== WS_READY_STATE_OPEN) {
            controller.error("webSocket.readyState is not open, maybe close");
          }
          if (header) {
            webSocket.send(await new Blob([header, chunk]).arrayBuffer());
            header = null;
          } else {
            webSocket.send(chunk);
          }
        },
        close() {
          log(`remoteConnection!.readable is close with hasIncomingData is ${hasIncomingData}`);
        },
        abort(reason) {
          console.error(`remoteConnection!.readable abort`, reason);
        },
      })
    )
    .catch((error) => {
      console.error(`remoteSocketToWS has exception `, error.stack || error);
      safeCloseWebSocket(webSocket);
    });
  if (hasIncomingData === false && retry) {
    log(`retry`);
    retry();
  }
}

function safeCloseWebSocket(socket) {
  try {
    if (socket.readyState === WS_READY_STATE_OPEN || socket.readyState === WS_READY_STATE_CLOSING) {
      socket.close();
    }
  } catch (error) {
    console.error("safeCloseWebSocket error", error);
  }
}

async function checkPrxHealth(prxIP, prxPort) {
  const req = await fetch(`${PRX_HEALTH_CHECK_API}?ip=${prxIP}:${prxPort}`);
  return await req.json();
}

// Helpers
function base64ToArrayBuffer(base64Str) {
  if (!base64Str) {
    return { error: null };
  }
  try {
    base64Str = base64Str.replace(/-/g, "+").replace(/_/g, "/");
    const decode = atob(base64Str);
    const arryBuffer = Uint8Array.from(decode, (c) => c.charCodeAt(0));
    return { earlyData: arryBuffer.buffer, error: null };
  } catch (error) {
    return { error };
  }
}

function arrayBufferToHex(buffer) {
  return [...new Uint8Array(buffer)].map((x) => x.toString(16).padStart(2, "0")).join("");
}

function shuffleArray(array) {
  let currentIndex = array.length;

  // While there remain elements to shuffle...
  while (currentIndex != 0) {
    // Pick a remaining element...
    let randomIndex = Math.floor(Math.random() * currentIndex);
    currentIndex--;

    // And swap it with the current element.
    [array[currentIndex], array[randomIndex]] = [array[randomIndex], array[currentIndex]];
  }
}

function reverse(s) {
  return s.split("").reverse().join("");
}

function getFlagEmoji(isoCode) {
  const codePoints = isoCode
    .toUpperCase()
    .split("")
    .map((char) => 127397 + char.charCodeAt(0));
  return String.fromCodePoint(...codePoints);
}
