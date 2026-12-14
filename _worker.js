import { connect } from "cloudflare:sockets";

// Variables
let serviceName = "";
let APP_DOMAIN = "";

let prxIP = "";
let cachedPrxList = [];

// Constant
const horse = "dHJvamFu";
const flash = "dmxlc3M=";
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
 * Desain (revamp 12 Des 2026): token tiga lapis (primitive -> semantic),
 * tema "arus" teal/aqua, terang default + mode gelap, mobile-first.
 * Daftar akun berupa kartu: bendera + nama negara, organisasi, badge
 * protokol/TLS, pill latensi, gauge kecepatan, tombol Salin/Cek ping
 * besar ramah sentuh; filter protokol/port berupa pill toggle.
 * Tanpa aset luar (font sistem), jadi halaman tetap jalan penuh dari
 * dalam worker. Cek ping diukur langsung oleh worker (lihat
 * checkPrxHealth), tidak lagi bergantung API luar.
 */
const ARUS_PAGE_HTML = `<!DOCTYPE html>
<html lang="id" class="dark">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Arus — Panel Akun Proxy</title>
<style>
:root{
  /* Primitive */
  --teal-950:#06231f; --teal-900:#0a3530; --teal-700:#0e5a50; --teal-500:#0e9488;
  --aqua-400:#2dd4bf; --aqua-100:#ccfbf1; --sand-50:#f4f8f6; --sand-100:#e8f1ec;
  --ink-900:#0c2420; --ink-500:#52706a; --line-200:#d3e2db;
  --green-600:#16a34a; --green-100:#dcfce7; --amber-600:#d97706; --amber-100:#fef3c7;
  --red-600:#dc2626; --red-100:#fee2e2; --idle-400:#9db8b1;
  --violet-700:#6d28d9; --violet-100:#ede9fe; --sky-700:#0369a1; --sky-100:#e0f2fe;
  /* Semantic */
  --bg:var(--sand-50); --surface:#ffffff; --surface-2:var(--sand-100);
  --text:var(--ink-900); --muted:var(--ink-500); --border:var(--line-200);
  --accent:var(--teal-500); --accent-strong:var(--teal-700); --on-accent:#ffffff;
  --header-bg:linear-gradient(135deg,var(--teal-950),var(--teal-700) 70%,var(--teal-500));
  --ok:var(--green-600); --ok-bg:var(--green-100);
  --slow:var(--amber-600); --slow-bg:var(--amber-100);
  --bad:var(--red-600); --bad-bg:var(--red-100); --idle:var(--idle-400);
  --shadow:0 1px 2px rgba(6,35,31,.06),0 4px 14px rgba(6,35,31,.05);
  --radius:16px; --radius-sm:11px;
  --mono:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;
  --sans:system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif;
}
html.dark{
  --bg:#071714; --surface:#0d2621; --surface-2:#0a1f1b;
  --text:#e2f2ec; --muted:#8fb3a9; --border:#1d4038;
  --accent:var(--aqua-400); --accent-strong:var(--aqua-400); --on-accent:#04211c;
  --ok:#4ade80; --ok-bg:#14532d; --slow:#fbbf24; --slow-bg:#451a03;
  --bad:#f87171; --bad-bg:#450a0a; --idle:#5b7a72;
  --shadow:0 1px 2px rgba(0,0,0,.35),0 4px 14px rgba(0,0,0,.3);
}
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%}
body{margin:0;font-family:var(--sans);background:var(--bg);color:var(--text);line-height:1.55}
a{color:var(--accent-strong)}
button,input,select{font:inherit;color:inherit}
:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.wrap{max-width:980px;margin:0 auto;padding:0 14px 44px}

/* Header */
.topbar{background:var(--header-bg);color:#eafffa}
.topbar .wrap{display:flex;align-items:center;justify-content:space-between;gap:14px;padding-top:22px;padding-bottom:26px;flex-wrap:wrap}
.brand{display:flex;align-items:center;gap:13px}
.brand-mark{width:44px;height:44px;border-radius:13px;background:rgba(255,255,255,.13);display:flex;align-items:center;justify-content:center;flex:none}
.brand h1{margin:0;font-size:27px;line-height:1.1;letter-spacing:-.02em}
.brand p{margin:3px 0 0;color:#b7e6da;font-size:13.5px}
.top-actions{display:flex;align-items:center;gap:9px;flex-wrap:wrap}
.pill{display:inline-block;padding:5px 12px;border:1px solid rgba(255,255,255,.35);border-radius:999px;font-size:12px;color:#d9f6ee;white-space:nowrap}

/* Tab menu */
.tabs{display:flex;gap:9px;margin-top:16px;flex-wrap:wrap}
.tab{flex:1;min-width:150px;min-height:48px;padding:11px 16px;border:1.5px solid var(--border);border-radius:999px;background:var(--surface);color:var(--muted);font-weight:800;cursor:pointer}
.tab.on{background:var(--accent);border-color:var(--accent);color:var(--on-accent)}
[hidden]{display:none !important}

/* Panel */
.panel{background:var(--surface);border:1px solid var(--border);border-radius:var(--radius);box-shadow:var(--shadow);padding:18px;margin-top:16px}
.panel h2{margin:0 0 14px;font-size:16px;letter-spacing:-.01em}
.panel-head{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
.panel-head h2{margin:0}
.count{font-size:13px;color:var(--muted)}
.status-line{font-size:13px;color:var(--muted);margin-top:8px}
.toolbar{display:flex;align-items:center;gap:8px;flex-wrap:wrap}

/* Filter */
.filters-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:15px;align-items:start}
.field label.lab{display:block;font-size:12.5px;font-weight:700;color:var(--muted);margin-bottom:7px}
.field input[type="text"],.field select{width:100%;padding:11px 12px;border:1px solid var(--border);border-radius:var(--radius-sm);background:var(--surface);min-height:44px}
.field input[type="text"]::placeholder{color:var(--muted)}
.toggles{display:flex;gap:8px;flex-wrap:wrap}
.toggle{position:relative}
.toggle input{position:absolute;opacity:0;inset:0;cursor:pointer}
.toggle span{display:inline-flex;align-items:center;min-height:44px;padding:9px 15px;border:1.5px solid var(--border);border-radius:999px;font-size:14px;font-weight:600;color:var(--muted);background:var(--surface);transition:background .15s,color .15s,border-color .15s}
.toggle input:checked + span{background:var(--accent);border-color:var(--accent);color:var(--on-accent)}
.toggle input:focus-visible + span{outline:2px solid var(--accent);outline-offset:2px}
.chips{display:flex;gap:7px;flex-wrap:wrap;margin-top:9px}
.chip{min-height:36px;padding:6px 14px;border:1.5px solid var(--border);border-radius:999px;background:var(--surface);font-size:13px;font-weight:600;cursor:pointer}
.chip:hover{border-color:var(--accent)}
.chip.on{background:var(--aqua-100);border-color:var(--accent);color:var(--teal-900)}
html.dark .chip.on{background:var(--teal-900);color:var(--aqua-400)}
.filter-actions{display:flex;align-items:center;gap:12px;margin-top:17px;flex-wrap:wrap}
.hint{font-size:13px;color:var(--muted)}

/* Tombol */
.btn{display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:10px 20px;border-radius:var(--radius-sm);border:1px solid transparent;background:var(--accent);color:var(--on-accent);font-weight:700;cursor:pointer;text-decoration:none}
.btn:hover{background:var(--accent-strong)}
.btn-ghost{background:var(--surface);color:var(--text);border-color:var(--border);font-weight:600}
.btn-ghost:hover{border-color:var(--accent);color:var(--accent-strong)}
.btn-sm{min-height:38px;padding:7px 13px;font-size:13px}
.btn[disabled]{opacity:.55;cursor:wait}

/* Subscription */
.sub-row{display:flex;gap:9px;flex-wrap:wrap;margin-top:12px}
.sub-row input{flex:1;min-width:210px;padding:11px 12px;border:1px solid var(--border);border-radius:var(--radius-sm);background:var(--surface-2);font-family:var(--mono);font-size:12.5px;color:var(--text);min-height:44px}
.format-hint{font-size:13px;color:var(--muted);margin-top:10px}
.format-hint b{color:var(--text)}

/* Daftar akun — kartu */
.state{padding:30px 8px;text-align:center;color:var(--muted);font-size:14px}
.cards{display:grid;grid-template-columns:1fr;gap:12px;margin-top:14px}
@media (min-width:720px){.cards{grid-template-columns:1fr 1fr}}
.card{background:var(--surface-2);border:1px solid var(--border);border-radius:var(--radius);padding:15px 16px 13px;display:flex;flex-direction:column;gap:9px}
.card-top{display:flex;align-items:flex-start;gap:12px}
.flag{font-size:31px;line-height:1.15;flex:none}
.card-head{min-width:0;flex:1}
.country{font-weight:800;font-size:16.5px;letter-spacing:-.01em;line-height:1.25}
.org{font-size:13px;color:var(--muted);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.lat-pill{flex:none;display:inline-flex;align-items:center;justify-content:center;gap:6px;min-width:86px;padding:5px 12px;border-radius:999px;font-family:var(--mono);font-size:12.5px;font-weight:700;background:var(--surface);border:1px solid var(--border);color:var(--muted);white-space:nowrap;transition:background .2s,color .2s}
.lat-pill .dot{width:9px;height:9px;border-radius:50%;background:var(--idle);flex:none}
.lat-pill.ok{background:var(--ok-bg);border-color:transparent;color:var(--ok)}
.lat-pill.ok .dot{background:var(--ok)}
.lat-pill.slow{background:var(--slow-bg);border-color:transparent;color:var(--slow)}
.lat-pill.slow .dot{background:var(--slow)}
.lat-pill.bad{background:var(--bad-bg);border-color:transparent;color:var(--bad)}
.lat-pill.bad .dot{background:var(--bad)}
.lat-pill.checking{background:var(--slow-bg);border-color:transparent;color:var(--slow)}
.lat-pill.checking .dot{background:var(--slow);animation:pulse .8s ease-in-out infinite}
@keyframes pulse{0%,100%{opacity:1}50%{opacity:.3}}
.meta{display:flex;align-items:center;gap:7px;flex-wrap:wrap}
.badge{display:inline-block;padding:3px 10px;border-radius:999px;font-size:11.5px;font-weight:800;letter-spacing:.02em;white-space:nowrap}
.badge.vless{background:var(--aqua-100);color:var(--teal-700)}
html.dark .badge.vless{background:var(--teal-900);color:var(--aqua-400)}
html.dark .badge.trojan{background:#2e1065;color:#c4b5fd}
html.dark .badge.ss{background:#082f49;color:#7dd3fc}
.badge.trojan{background:var(--violet-100);color:var(--violet-700)}
.badge.ss{background:var(--sky-100);color:var(--sky-700)}
.badge.vmess{background:#fef3c7;color:#92400e}
html.dark .badge.vmess{background:#451a03;color:#fcd34d}
.badge.tls{border:1px solid var(--border);color:var(--muted);font-weight:600}
.badge.isp{background:#dcfce7;color:#166534}
html.dark .badge.isp{background:#14532d;color:#86efac}
.guide{margin:0;padding-left:20px;line-height:1.65;color:var(--muted);font-size:14.5px}
.guide b{color:var(--text)}
.guide .mono{font-family:var(--mono);font-size:13px;background:var(--surface-2);padding:1px 6px;border-radius:6px}
.ipport{font-family:var(--mono);font-size:12px;color:var(--muted);word-break:break-all}
.gauge{height:6px;border-radius:999px;background:var(--border);overflow:hidden}
.gauge i{display:block;height:100%;width:0;border-radius:999px;background:var(--idle);transition:width .45s ease}
.gauge i.ok{background:var(--ok)}
.gauge i.slow{background:var(--slow)}
.gauge i.bad{background:var(--bad);width:100%}
.gauge i.checking{width:38%;background:var(--slow);animation:slide 1s ease-in-out infinite alternate}
@keyframes slide{from{margin-left:0}to{margin-left:62%}}
.card{transition:border-color .25s}
.card.is-checking{border-color:var(--slow)}
.card.is-ok{border-color:var(--ok)}
.card.is-slow{border-color:var(--slow)}
.card.is-bad{border-color:var(--bad)}
.card-actions{display:grid;grid-template-columns:1fr 1fr;gap:9px;margin-top:auto;padding-top:2px}
.card-actions .btn{min-height:44px}

/* Pagination + footer */
.pager{display:flex;align-items:center;justify-content:center;gap:12px;margin-top:18px;flex-wrap:wrap}
.pager-info{font-size:13.5px;color:var(--muted);font-weight:600}
footer{margin-top:30px;text-align:center;font-size:13px;color:var(--muted)}
footer p{margin:4px 0}

@media (max-width:560px){.toolbar{width:100%}.toolbar .btn{flex:1}}
@media (prefers-reduced-motion:reduce){
  *{transition:none !important;animation:none !important}
}
</style>
</head>
<body>
<header class="topbar">
  <div class="wrap">
    <div class="brand">
      <div class="brand-mark" aria-hidden="true">
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#2dd4bf" stroke-width="2.2" stroke-linecap="round">
          <path d="M2 8c2.5-2.4 5-2.4 7.5 0s5 2.4 7.5 0 3.5-1.8 5-.6"/>
          <path d="M2 14c2.5-2.4 5-2.4 7.5 0s5 2.4 7.5 0 3.5-1.8 5-.6" opacity=".65"/>
          <path d="M2 20c2.5-2.4 5-2.4 7.5 0s5 2.4 7.5 0 3.5-1.8 5-.6" opacity=".35"/>
        </svg>
      </div>
      <div>
        <h1>Arus</h1>
        <p>Panel akun proxy serverless — pilih, cek, salin.</p>
      </div>
    </div>
    <div class="top-actions">
      <span class="pill">Cloudflare Workers &middot; Gratis</span>
    </div>
  </div>
</header>

<main class="wrap">

  <nav class="tabs" aria-label="Menu daftar proxy">
    <button class="tab on" id="tabMain" type="button">Proksi Biasa</button>
    <button class="tab" id="tabSg" type="button">🇸🇬 SG Khusus</button>
  </nav>

  <div id="mainMenu">
  <section class="panel" aria-labelledby="filterTitle">
    <h2 id="filterTitle">Filter akun</h2>
    <div class="filters-grid">
      <div class="field">
        <label class="lab" for="ccInput">Negara (kode, pisah koma)</label>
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
        <label class="lab">Protokol</label>
        <div class="toggles">
          <label class="toggle"><input type="checkbox" class="vpn-check" value="vless" checked><span>VLESS</span></label>
          <label class="toggle"><input type="checkbox" class="vpn-check" value="trojan" checked><span>Trojan</span></label>
          <label class="toggle"><input type="checkbox" class="vpn-check" value="ss" checked><span>Shadowsocks</span></label>
        </div>
      </div>
      <div class="field">
        <label class="lab">Port</label>
        <div class="toggles">
          <label class="toggle"><input type="checkbox" class="port-check" value="443" checked><span>443 (TLS)</span></label>
          <label class="toggle"><input type="checkbox" class="port-check" value="80" checked><span>80</span></label>
        </div>
      </div>
      <div class="field">
        <label class="lab" for="formatSel">Format subscription</label>
        <select id="formatSel">
          <option value="raw">Raw (teks)</option>
          <option value="v2ray">V2Ray (base64)</option>
        </select>
      </div>
      <div class="field">
        <label class="lab" for="limitSel">Jumlah akun diambil</label>
        <select id="limitSel">
          <option value="10">10</option>
          <option value="25">25</option>
          <option value="50" selected>50</option>
          <option value="100">100</option>
        </select>
      </div>
      <div class="field">
        <label class="lab" for="searchInput">Cari (organisasi / IP)</label>
        <input type="text" id="searchInput" placeholder="cth: DigitalOcean atau 45.86." autocomplete="off">
      </div>
      <div class="field">
        <label class="lab" for="sortSel">Urutan</label>
        <select id="sortSel">
          <option value="api">Sesuai API</option>
          <option value="name">Nama A&ndash;Z</option>
          <option value="fast">Tercepat (hasil cek ping)</option>
        </select>
      </div>
      <div class="field">
        <label class="lab">Jenis jaringan</label>
        <div class="toggles">
          <label class="toggle"><input type="checkbox" id="ispOnly"><span>ISP saja</span></label>
        </div>
      </div>
    </div>
    <div class="filter-actions">
      <button class="btn" id="loadBtn" type="button">Muat akun</button>
      <span class="hint">10 akun per halaman. Tekan Cek semua lalu pilih urutan Tercepat. Badge ISP = organisasi ISP/telekomunikasi (heuristik nama organisasi).</span>
    </div>
  </section>

  <section class="panel" aria-labelledby="subTitle">
    <div class="panel-head">
      <h2 id="subTitle">Tautan subscription</h2>
      <span class="count">Mengikuti filter di atas</span>
    </div>
    <div class="sub-row">
      <input type="text" id="subInput" readonly aria-label="Tautan subscription">
      <button class="btn btn-ghost" id="copySubBtn" type="button">Salin tautan</button>
      <a class="btn btn-ghost" id="openSubBtn" href="#" target="_blank" rel="noopener">Buka</a>
    </div>
    <p class="format-hint"><b>Raw</b> = daftar tautan akun apa adanya, satu per baris. <b>V2Ray</b> = daftar yang sama tapi dibungkus base64 — format yang diminta kebanyakan aplikasi klien untuk subscription. Isinya sama, beda bungkus saja.</p>
  </section>

  <section class="panel" aria-labelledby="listTitle">
    <div class="panel-head">
      <h2 id="listTitle">Daftar akun</h2>
      <div class="toolbar">
        <span class="count" id="countLabel"></span>
        <button class="btn btn-ghost btn-sm" id="copyAllBtn" type="button">Salin semua di halaman ini</button>
        <button class="btn btn-ghost btn-sm" id="checkAllBtn" type="button">Cek semua di halaman ini</button>
      </div>
    </div>
    <div class="status-line" id="statusLine"></div>
    <div class="state" id="stateBox">Memuat akun&hellip;</div>
    <div class="cards" id="rowsBox"></div>
    <nav class="pager" id="pager" hidden>
      <button class="btn btn-ghost" id="prevBtn" type="button">&larr; Sebelumnya</button>
      <span class="pager-info" id="pageInfo"></span>
      <button class="btn btn-ghost" id="nextBtn" type="button">Berikutnya &rarr;</button>
    </nav>
  </section>

  </div>

  <div id="sgMenu" hidden>
    <section class="panel" aria-labelledby="sgSubTitle">
      <div class="panel-head">
        <h2 id="sgSubTitle">🇸🇬 SG Khusus — tautan subscription</h2>
        <span class="count">Terpisah dari proksi biasa</span>
      </div>
      <div class="sub-row">
        <input type="text" id="sgSubInput" readonly aria-label="Tautan subscription SG Khusus">
        <button class="btn btn-ghost" id="copySgSubBtn" type="button">Salin tautan</button>
        <a class="btn btn-ghost" id="openSgSubBtn" href="#" target="_blank" rel="noopener">Buka</a>
      </div>
      <p class="format-hint">Akun Singapura dari sumber khusus, diambil server-side dan diperbarui otomatis. <b>Mux wajib MATI</b> di XrayNG/v2rayNG. Format V2Ray (base64) untuk subscription aplikasi; Raw untuk salin manual.</p>
      <div class="field" style="max-width:280px">
        <label class="lab" for="sgFormatSel">Format subscription SG</label>
        <select id="sgFormatSel">
          <option value="v2ray" selected>V2Ray (base64)</option>
          <option value="raw">Raw (teks)</option>
        </select>
      </div>
    </section>

    <section class="panel" aria-labelledby="sgListTitle">
      <div class="panel-head">
        <h2 id="sgListTitle">Daftar akun SG Khusus</h2>
        <div class="toolbar">
          <span class="count" id="sgCountLabel"></span>
          <button class="btn btn-ghost btn-sm" id="copyAllSgBtn" type="button">Salin semua SG</button>
          <button class="btn btn-ghost btn-sm" id="checkAllSgBtn" type="button">Cek semua SG</button>
        </div>
      </div>
      <div class="status-line" id="sgStatusLine"></div>
      <div class="state" id="sgStateBox">Memuat akun SG…</div>
      <div class="cards" id="sgRowsBox"></div>
    </section>
  </div>

  <section class="panel" aria-labelledby="guideTitle">
    <h2 id="guideTitle">Panduan setting klien</h2>
    <ul class="guide">
      <li><b>Mux MATI.</b> Worker ini tidak mendukung mux; di XrayNG/v2rayNG matikan
        &quot;Enable Mux&quot; (atau concurrency 0), kalau tidak koneksi putus dengan status EOF.</li>
      <li><b>Split routing:</b> situs Indonesia &amp; jaringan lokal langsung (direct),
        luar negeri lewat proxy. Bila klien mendukung aturan routing, pakai
        <span class="mono">geoip:private</span> + kategori Indonesia (geosite) ke direct,
        sisanya ke proxy.</li>
      <li><b>DNS:</b> pakai DoH <span class="mono">https://1.1.1.1/dns-query</span> di dalam
        klien dan aktifkan pencegahan bocor DNS/IPv6 bila ada opsinya, supaya query DNS
        tidak lolos di luar tunnel.</li>
      <li><b>TLS fingerprint:</b> bila klien menyediakan uTLS/fingerprint, pilih Chrome.</li>
      <li><b>Fragment/ECH:</b> bila jaringan menyaring SNI (koneksi TLS sering gagal),
        coba aktifkan fragment atau ECH bila klien mendukungnya.</li>
      <li><b>IP diblokir layanan?</b> Ganti akun/negara lain dari panel — proxy publik
        berganti-ganti, akun yang kemarin jalan bisa saja hari ini ditolak layanan tertentu.</li>
    </ul>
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
  var ispOnly = false;
  var latencyByTarget = {};

  function el(id) { return document.getElementById(id); }
  function view() {
    var q = query.trim().toLowerCase();
    var list = all;
    if (q) {
      list = list.filter(function (it) {
        return (it.title + ' ' + it.country + ' ' + it.org + ' ' + it.proto + ' ' + it.ip + ' ' + it.uri).toLowerCase().indexOf(q) !== -1;
      });
    }
    if (ispOnly) {
      list = list.filter(function (it) { return it.isp; });
    }
    if (sortMode === 'name') {
      list = list.slice().sort(function (a, b) {
        return a.title < b.title ? -1 : (a.title > b.title ? 1 : 0);
      });
    } else if (sortMode === 'fast') {
      list = list.slice().sort(function (a, b) {
        var ra = latencyByTarget[a.ip + ':' + a.proxyPort];
        var rb = latencyByTarget[b.ip + ':' + b.proxyPort];
        var ma = (ra && ra.ok && ra.ms !== null) ? ra.ms : Infinity;
        var mb = (rb && rb.ok && rb.ms !== null) ? rb.ms : Infinity;
        return ma - mb;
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
    refreshChips();
  }
  function refreshChips() {
    var cur = el('ccInput').value.replace(/\\s+/g, '').toUpperCase();
    var list = cur ? cur.split(',') : [];
    var chips = document.querySelectorAll('#ccChips .chip');
    for (var i = 0; i < chips.length; i++) {
      var on = list.indexOf(chips[i].getAttribute('data-cc')) !== -1;
      chips[i].className = 'chip' + (on ? ' on' : '');
    }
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
  var regionNames = null;
  try { regionNames = new Intl.DisplayNames(['id'], { type: 'region' }); } catch (e) {}
  function parseTitle(title) {
    // Format judul API: "1 🇮🇩 PT Telekomunikasi Indonesia WS TLS [nautica]"
    var out = { flag: '', country: '', org: title };
    var m = title.match(/^(\\d+)\\s+(\\S+)\\s+(.+)$/);
    var rest = title;
    if (m) { out.flag = m[2]; rest = m[3]; }
    rest = rest.replace(/\\s*\\[[^\\]]*\\]\\s*$/, '');
    rest = rest.replace(/\\s+(WS|GRPC|TCP)\\s+(TLS|NTLS)\\s*$/i, '');
    out.org = rest.trim() || title;
    // Kode negara dari bendera (regional indicator symbols)
    var cps = Array.from(out.flag).map(function (ch) { return ch.codePointAt(0); });
    if (cps.length === 2 && cps[0] >= 0x1F1E6 && cps[0] <= 0x1F1FF) {
      var code = String.fromCharCode(cps[0] - 0x1F1E6 + 65) + String.fromCharCode(cps[1] - 0x1F1E6 + 65);
      out.country = code;
      if (regionNames) {
        try { out.country = regionNames.of(code) || code; } catch (e) {}
      }
    }
    return out;
  }
  // Heuristik ISP/residential dari nama organisasi — BUKAN verifikasi jenis IP.
  // Organisasi datacenter/hosting/cloud selalu bukan ISP; sisanya dicocokkan
  // dengan kata kunci telekomunikasi/ISP yang dikenal.
  var DC_WORDS = ['hosting','datacenter','data center','cloud','vps','server',
    'digitalocean','linode','vultr','hetzner','ovh','oracle','amazon','google',
    'microsoft','azure','alibaba','tencent','contabo','racknerd','aeza','timeweb',
    'netcup','akamai','cloudflare','fastly','gcore','leaseweb','datacamp',
    'melbikomas','zappie','greencloud','rumahweb','hostinger','namecheap'];
  var ISP_WORDS = ['telekomunikasi','telecom','telkom','broadband','fiber','cable',
    'dsl','isp','indihome','biznet','myrepublic','first media','mnc play','singtel',
    'starhub','viewqwest','maxis','celcom','unifi','telkomsel','indosat','xl axiata',
    'smartfren','hutchison','vodafone','telefonica','t-mobile','verizon','comcast',
    'spectrum','virgin media','deutsche telekom','swisscom','telia','telenor',
    'rostelecom','megafon','beeline','kddi','softbank','ntt','sk broadband',
    'korea telecom','china telecom','china unicom','china mobile','chunghwa',
    'pldt','globe telecom','viettel','vnpt','true corporation','jio','airtel',
    'hathway','excitel','act fibernet','bouygues','kpn','proximus','telenet',
    'ziggo','rogers','telus','iinet','aussie broadband','claro','movistar','fibertel'];
  function isIspOrg(org) {
    var o = (' ' + String(org || '').toLowerCase() + ' ');
    for (var i = 0; i < DC_WORDS.length; i++) {
      if (o.indexOf(DC_WORDS[i]) !== -1) return false;
    }
    for (var j = 0; j < ISP_WORDS.length; j++) {
      if (o.indexOf(ISP_WORDS[j]) !== -1) return true;
    }
    return false;
  }
  function parseLine(line) {
    var item = { uri: line, proto: '', port: '', proxyPort: '', tls: false, ip: '', title: line, flag: '', country: '', org: line, isp: false };
    try {
      var u = new URL(line);
      item.proto = u.protocol.replace(':', '');
      item.port = u.port || '';
      var sec = u.searchParams.get('security');
      item.tls = sec === 'tls';
      var path = u.searchParams.get('path') || '';
      var m = path.replace(/^\\//, '').split('-');
      if (m.length >= 2) { item.ip = m[0]; item.proxyPort = m[1]; }
      if (!item.proxyPort) item.proxyPort = item.port;
      if (u.hash) item.title = decodeHash(u.hash.slice(1));
      var t = parseTitle(item.title);
      item.flag = t.flag; item.country = t.country; item.org = t.org; item.isp = isIspOrg(t.org);
    } catch (e) {}
    return item;
  }
  function latencyInfo(j) {
    if (!j || typeof j !== 'object') return { ms: null, ok: false };
    var keys = ['latency', 'ping', 'ms', 'time', 'rtt', 'delay'];
    var ms = null;
    for (var i = 0; i < keys.length; i++) {
      var v = j[keys[i]];
      if (typeof v === 'number') { ms = Math.round(v); break; }
    }
    if (typeof j.online === 'boolean') return { ms: ms, ok: j.online };
    if (typeof j.alive === 'boolean') return { ms: ms, ok: j.alive };
    if (typeof j.success === 'boolean') return { ms: ms, ok: j.success };
    if (typeof j.status === 'string') {
      var s = j.status.toLowerCase();
      return { ms: ms, ok: s === 'ok' || s === 'success' || s === 'online' || s === 'alive' };
    }
    return { ms: ms, ok: ms !== null };
  }
  function setLat(card, pill, pillText, gauge, state, text, ms) {
    pill.className = 'lat-pill' + (state ? ' ' + state : '');
    pillText.textContent = text;
    if (card) card.className = 'card' + (state ? ' is-' + state : '');
    if (state === 'bad') {
      gauge.className = 'bad';
      gauge.style.width = '100%';
    } else if (state === 'checking') {
      gauge.className = 'checking';
      gauge.style.width = '';
    } else if (ms !== null && ms !== undefined) {
      gauge.className = state;
      gauge.style.width = Math.max(6, Math.min(100, Math.round(ms / 6))) + '%';
    } else {
      gauge.className = '';
      gauge.style.width = '0';
    }
  }
  function fetchCheck(ip, port, source) {
    var ctl = new AbortController();
    var timer = setTimeout(function () { ctl.abort(); }, 10000);
    return fetch('/check?target=' + encodeURIComponent(ip + ':' + port) + (source ? '&source=' + source : ''), { signal: ctl.signal })
      .then(function (res) { return res.json().catch(function () { return null; }).then(function (j) { return { okHttp: res.ok, body: j }; }); })
      .then(function (r) {
        clearTimeout(timer);
        var info = latencyInfo(r.body);
        return { ok: !!(r.okHttp && info.ok), ms: info.ms };
      })
      .catch(function () {
        clearTimeout(timer);
        return { ok: false, ms: null };
      });
  }
  function markChecking(refs) {
    refs.btn.disabled = true;
    refs.btn.textContent = 'Mengecek…';
    setLat(refs.card, refs.pill, refs.pillText, refs.gauge, 'checking', 'Mengecek…', null);
  }
  function applyResult(refs, r) {
    latencyByTarget[refs.item.ip + ':' + refs.item.proxyPort] = r;
    if (r.ok && r.ms !== null) {
      setLat(refs.card, refs.pill, refs.pillText, refs.gauge, r.ms <= 300 ? 'ok' : 'slow', r.ms + ' ms', r.ms);
    } else if (r.ok) {
      setLat(refs.card, refs.pill, refs.pillText, refs.gauge, 'ok', 'OK', null);
    } else {
      setLat(refs.card, refs.pill, refs.pillText, refs.gauge, 'bad', 'Gagal', null);
    }
    refs.btn.disabled = false;
    refs.btn.textContent = 'Cek ping';
  }
  function checkOne(refs) {
    if (!refs.item.ip || !refs.item.proxyPort || refs.btn.disabled) return Promise.resolve();
    markChecking(refs);
    return fetchCheck(refs.item.ip, refs.item.proxyPort, refs.item.sg ? 'sg' : '').then(function (r) { applyResult(refs, r); });
  }
  function cardEl(item) {
    var card = document.createElement('article');
    card.className = 'card';

    var top = document.createElement('div');
    top.className = 'card-top';
    var flag = document.createElement('div');
    flag.className = 'flag';
    flag.textContent = item.flag || '🌐';
    var head = document.createElement('div');
    head.className = 'card-head';
    var country = document.createElement('div');
    country.className = 'country';
    country.textContent = item.country || item.title;
    var org = document.createElement('div');
    org.className = 'org';
    org.textContent = item.org;
    org.title = item.title;
    head.appendChild(country);
    head.appendChild(org);
    var pill = document.createElement('span');
    pill.className = 'lat-pill';
    pill.title = 'Latensi — tekan Cek ping';
    var dot = document.createElement('span');
    dot.className = 'dot';
    var pillText = document.createElement('span');
    pillText.textContent = '— ms';
    pill.appendChild(dot);
    pill.appendChild(pillText);
    top.appendChild(flag);
    top.appendChild(head);
    top.appendChild(pill);

    var meta = document.createElement('div');
    meta.className = 'meta';
    var badge = document.createElement('span');
    badge.className = 'badge ' + item.proto;
    badge.textContent = item.proto.toUpperCase();
    var tls = document.createElement('span');
    tls.className = 'badge tls';
    tls.textContent = item.tls ? 'TLS' : 'NTLS';
    var ipport = document.createElement('span');
    ipport.className = 'ipport';
    ipport.textContent = item.sg ? (item.ip + ':' + item.proxyPort) : (item.ip + ':' + item.proxyPort + ' · ' + location.host + ':' + item.port);
    meta.appendChild(badge);
    meta.appendChild(tls);
    if (item.isp) {
      var ispBadge = document.createElement('span');
      ispBadge.className = 'badge isp';
      ispBadge.textContent = 'ISP';
      ispBadge.title = 'Organisasi ISP/telekomunikasi (heuristik dari nama organisasi, bukan verifikasi jenis IP)';
      meta.appendChild(ispBadge);
    }
    meta.appendChild(ipport);

    var gaugeWrap = document.createElement('div');
    gaugeWrap.className = 'gauge';
    var gauge = document.createElement('i');
    gaugeWrap.appendChild(gauge);

    var actions = document.createElement('div');
    actions.className = 'card-actions';
    var copyBtn = document.createElement('button');
    copyBtn.className = 'btn';
    copyBtn.type = 'button';
    copyBtn.textContent = 'Salin akun';
    copyBtn.addEventListener('click', function () { copyText(item.uri, copyBtn); });
    var checkBtn = document.createElement('button');
    checkBtn.className = 'btn btn-ghost';
    checkBtn.type = 'button';
    checkBtn.textContent = 'Cek ping';
    var refs = { item: item, card: card, pill: pill, pillText: pillText, gauge: gauge, btn: checkBtn };
    checkBtn.addEventListener('click', function () { checkOne(refs); });
    actions.appendChild(copyBtn);
    actions.appendChild(checkBtn);

    card.appendChild(top);
    card.appendChild(meta);
    card.appendChild(gaugeWrap);
    card.appendChild(actions);
    card._refs = refs;
    card._target = item.ip + ':' + item.proxyPort;
    var known = latencyByTarget[card._target];
    if (known) applyResult(refs, known);
    return card;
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
    for (var i = 0; i < slice.length; i++) box.appendChild(cardEl(slice[i]));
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
  var checkingAll = false;
  function checkVisible(boxId, btnId) {
    if (checkingAll) return;
    var cards = Array.prototype.slice.call(el(typeof boxId === 'string' ? boxId : 'rowsBox').children);
    if (!cards.length) return;
    checkingAll = true;
    var allBtn = el(typeof btnId === 'string' ? btnId : 'checkAllBtn');
    var total = cards.length;
    var done = 0;
    // Kelompokkan kartu per target ip:port — satu proxy tampil di
    // beberapa kartu (VLESS/Trojan/SS), cukup dicek sekali.
    var groups = {};
    var queue = [];
    cards.forEach(function (c) {
      markChecking(c._refs);
      if (!groups[c._target]) { groups[c._target] = []; queue.push(c._target); }
      groups[c._target].push(c);
    });
    function progress() { allBtn.textContent = 'Mengecek ' + done + '/' + total + '…'; }
    allBtn.disabled = true;
    progress();
    var idx = 0;
    function worker() {
      if (idx >= queue.length) return Promise.resolve();
      var target = queue[idx++];
      var group = groups[target];
      var item = group[0]._refs.item;
      return fetchCheck(item.ip, item.proxyPort, item.sg ? 'sg' : '').then(function (r) {
        group.forEach(function (c) { applyResult(c._refs, r); });
        done += group.length;
        progress();
        return worker();
      });
    }
    var workers = [];
    for (var i = 0; i < Math.min(5, queue.length); i++) workers.push(worker());
    Promise.all(workers).then(function () {
      checkingAll = false;
      allBtn.disabled = false;
      allBtn.textContent = (btnId === 'checkAllSgBtn') ? 'Cek semua SG' : 'Cek semua di halaman ini';
      if (sortMode === 'fast') render();
    });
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

  // ---- Menu SG Khusus (terpisah dari proksi biasa) ----
  var sgAll = [];
  var sgLoaded = false;
  function sgSubUrl() {
    return location.origin + '/api/v1/sg?format=' + encodeURIComponent(el('sgFormatSel').value);
  }
  function refreshSgSubBox() {
    var u = sgSubUrl();
    el('sgSubInput').value = u;
    el('openSgSubBtn').href = u;
  }
  function parseSgLine(line) {
    var item = { uri: line, proto: '', port: '', proxyPort: '', tls: false, ip: '', title: line, flag: '🇸🇬', country: 'Singapura', org: 'SG Khusus', isp: false, sg: true };
    try {
      if (line.indexOf('vmess://') === 0) {
        var b64 = line.slice(8).replace(/-/g, '+').replace(/_/g, '/');
        while (b64.length % 4) b64 += '=';
        var j = JSON.parse(decodeURIComponent(escape(atob(b64))));
        item.proto = 'vmess';
        item.ip = j.add || '';
        item.port = String(j.port || '');
        item.proxyPort = item.port;
        item.tls = j.tls === 'tls';
        item.title = j.ps || 'VMess SG';
        item.org = item.title.replace(/^\\S+\\s*/, '');
        return item;
      }
      var u = new URL(line);
      item.proto = u.protocol.replace(':', '');
      item.ip = u.hostname;
      item.port = u.port || (u.protocol === 'trojan:' ? '443' : '');
      item.proxyPort = item.port;
      var sec = u.searchParams.get('security');
      item.tls = sec === 'tls' || sec === 'reality' || u.protocol === 'trojan:';
      if (u.hash) item.title = decodeHash(u.hash.slice(1));
      item.org = item.title.replace(/^\\S+\\s*/, '') || item.title;
    } catch (e) {}
    return item;
  }
  function loadSg() {
    if (sgLoaded) return;
    sgLoaded = true;
    refreshSgSubBox();
    fetch('/api/v1/sg?format=raw')
      .then(function (res) { if (!res.ok) throw new Error('HTTP ' + res.status); return res.text(); })
      .then(function (text) {
        var lines = text.split('\\n').map(function (s) { return s.trim(); }).filter(Boolean);
        sgAll = lines.map(parseSgLine);
        var box = el('sgRowsBox');
        box.innerHTML = '';
        sgAll.forEach(function (it) { box.appendChild(cardEl(it)); });
        el('sgCountLabel').textContent = sgAll.length + ' akun SG';
        el('sgStatusLine').textContent = 'Sumber khusus Singapura · ' + sgAll.length + ' akun · mux MATI di XrayNG';
        el('sgStateBox').textContent = sgAll.length ? '' : 'Belum ada akun SG.';
        el('sgStateBox').style.display = sgAll.length ? 'none' : '';
      })
      .catch(function () {
        sgLoaded = false;
        el('sgStateBox').textContent = 'Gagal memuat akun SG Khusus. Coba buka tab ini lagi.';
        el('sgStateBox').style.display = '';
      });
  }
  function showMenu(sg) {
    el('mainMenu').hidden = sg;
    el('sgMenu').hidden = !sg;
    el('tabMain').className = 'tab' + (sg ? '' : ' on');
    el('tabSg').className = 'tab' + (sg ? ' on' : '');
    if (sg) loadSg();
  }
  el('tabMain').addEventListener('click', function () { showMenu(false); });
  el('tabSg').addEventListener('click', function () { showMenu(true); });
  el('sgFormatSel').addEventListener('change', refreshSgSubBox);
  el('copySgSubBtn').addEventListener('click', function () { copyText(el('sgSubInput').value, el('copySgSubBtn')); });
  el('copyAllSgBtn').addEventListener('click', function () {
    if (!sgAll.length) return;
    copyText(sgAll.map(function (it) { return it.uri; }).join('\\n'), el('copyAllSgBtn'));
  });
  el('checkAllSgBtn').addEventListener('click', function () { checkVisible('sgRowsBox', 'checkAllSgBtn'); });
  refreshSgSubBox();

  el('loadBtn').addEventListener('click', load);
  el('copySubBtn').addEventListener('click', function () { copyText(el('subInput').value, el('copySubBtn')); });
  el('checkAllBtn').addEventListener('click', function () { checkVisible(); });
  el('copyAllBtn').addEventListener('click', function () {
    var list = view();
    var slice = list.slice(page * perPage, page * perPage + perPage);
    if (!slice.length) return;
    copyText(slice.map(function (it) { return it.uri; }).join('\\n'), el('copyAllBtn'));
  });
  el('searchInput').addEventListener('input', function () { query = el('searchInput').value; page = 0; render(); });
  el('sortSel').addEventListener('change', function () { sortMode = el('sortSel').value; page = 0; render(); });
  el('ispOnly').addEventListener('change', function () { ispOnly = el('ispOnly').checked; page = 0; render(); });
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

  try { localStorage.removeItem('arus-theme'); } catch (e) {}
  initFromUrl();
  refreshSubBox();
  load();
})();
</script>
</body>
</html>
`;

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
          const kvPrx = await getKVPrxList(env.KV_PRX_URL);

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
        const target = (url.searchParams.get("target") || "").split(":");
        const result = url.searchParams.get("source") === "sg"
          ? await checkSgHealth(target[0], target[1] || "443", env)
          : await checkPrxHealth(target[0], target[1] || "443", env.PRX_BANK_URL);

        return new Response(JSON.stringify(result), {
          status: 200,
          headers: {
            ...CORS_HEADER_OPTIONS,
            "Content-Type": "application/json",
          },
        });
      } else if (url.pathname.startsWith("/api/v1")) {
        const apiPath = url.pathname.replace("/api/v1", "");

        if (apiPath.startsWith("/sg")) {
          // Menu SG Khusus: sumber subscription pribadi diambil server-side
          // dari secret V2NODES_SG_URL; URL/key tidak pernah dikirim ke panel.
          const accounts = await getSgAccounts(env);
          if (!accounts) {
            return new Response("SG Khusus belum dikonfigurasi", {
              status: 503,
              headers: { ...CORS_HEADER_OPTIONS, "Content-Type": "text/plain; charset=utf-8" },
            });
          }
          const format = url.searchParams.get("format") || "v2ray";
          const body = format === "raw" ? accounts.join("\n") : base64Utf8(accounts.join("\n"));
          return new Response(body, {
            status: 200,
            headers: { ...CORS_HEADER_OPTIONS, "Content-Type": "text/plain; charset=utf-8" },
          });
        } else if (apiPath.startsWith("/sub")) {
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

/*
 * SG Khusus: ambil subscription pribadi dari secret V2NODES_SG_URL
 * (wrangler secret), parse base64 URI list, validasi protokol/host.
 * URL sumber + key tidak pernah masuk kode, panel, atau respons API.
 */
async function getSgAccounts(env) {
  const src = env && env.V2NODES_SG_URL;
  if (!src) return null;
  try {
    const res = await fetch(src, {
      headers: { "User-Agent": "v2rayNG/1.8" },
      cf: { cacheTtl: 300, cacheEverything: true },
    });
    if (!res.ok) return null;
    let text = (await res.text()).trim();
    if (!text.includes("://")) {
      const b64 = text.replace(/\s+/g, "").replace(/-/g, "+").replace(/_/g, "/");
      const bin = atob(b64 + "=".repeat((4 - (b64.length % 4)) % 4));
      text = new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
    }
    const okProto = ["vless://", "vmess://", "trojan://", "ss://"];
    const accounts = text.split("\n").map((s) => s.trim()).filter((line) => {
      if (!okProto.some((p) => line.startsWith(p))) return false;
      try {
        if (line.startsWith("vmess://")) {
          const b64 = line.slice(8).replace(/-/g, "+").replace(/_/g, "/");
          const j = JSON.parse(atob(b64 + "=".repeat((4 - (b64.length % 4)) % 4)));
          return !!(j.add && j.port && j.id);
        }
        const u = new URL(line);
        return !!u.hostname;
      } catch (e) { return false; }
    });
    return accounts.length ? accounts : null;
  } catch (e) {
    return null;
  }
}

function base64Utf8(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = "";
  bytes.forEach((b) => { bin += String.fromCharCode(b); });
  return btoa(bin);
}

function sgTargetOf(line) {
  try {
    if (line.startsWith("vmess://")) {
      const b64 = line.slice(8).replace(/-/g, "+").replace(/_/g, "/");
      const j = JSON.parse(atob(b64 + "=".repeat((4 - (b64.length % 4)) % 4)));
      return j.add + ":" + j.port;
    }
    const u = new URL(line);
    return u.hostname + ":" + (u.port || "443");
  } catch (e) { return ""; }
}

async function checkSgHealth(host, prxPort, env) {
  const target = `${host}:${prxPort}`;
  const port = parseInt(prxPort, 10);
  if (!host || !(port >= 1 && port <= 65535)) {
    return { status: "gagal", latency: null, target, error: "target tidak valid" };
  }
  const accounts = await getSgAccounts(env).catch(() => null);
  const known = !!accounts && accounts.some((line) => sgTargetOf(line) === target);
  if (!known) {
    return { status: "gagal", latency: null, target, error: "target tidak ada di daftar SG" };
  }
  const started = Date.now();
  let socket;
  try {
    socket = connect({ hostname: host, port });
    await Promise.race([
      socket.opened,
      new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), 4000)),
    ]);
    return { status: "ok", latency: Date.now() - started, target };
  } catch (error) {
    return { status: "gagal", latency: null, target, error: String(error && error.message || error) };
  } finally {
    try { if (socket) socket.close(); } catch (e) {}
  }
}

/*
 * Cek ping proxy: ukur latensi koneksi TCP langsung dari worker ke
 * ip:port proxy (dulu meneruskan ke api foolvpn.me yang sudah mati,
 * makanya semua cek gagal). Target divalidasi dan dibatasi ke IP yang
 * ada di daftar proxy supaya /check tidak jadi port-scanner publik.
 */
async function checkPrxHealth(prxIP, prxPort, prxBankUrl) {
  const target = `${prxIP}:${prxPort}`;
  const port = parseInt(prxPort, 10);
  const ipOk = /^\d{1,3}(\.\d{1,3}){3}$/.test(prxIP || "") &&
    prxIP.split(".").every((o) => Number(o) <= 255);
  if (!ipOk || !(port >= 1 && port <= 65535)) {
    return { status: "gagal", latency: null, target, error: "target tidak valid" };
  }

  let known = cachedPrxList.some((p) => p.prxIP === prxIP);
  if (!known) {
    const list = await getPrxList(prxBankUrl).catch(() => []);
    known = list.some((p) => p.prxIP === prxIP);
  }
  if (!known) {
    return { status: "gagal", latency: null, target, error: "IP tidak ada di daftar proxy" };
  }

  const started = Date.now();
  let socket;
  try {
    socket = connect({ hostname: prxIP, port });
    await Promise.race([
      socket.opened,
      new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), 4000)),
    ]);
    const latency = Date.now() - started;
    return { status: "ok", latency, target };
  } catch (error) {
    return { status: "gagal", latency: null, target, error: String(error && error.message || error) };
  } finally {
    try { if (socket) socket.close(); } catch (e) {}
  }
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
