const express = require('express');
const path = require('path');
const fs = require('fs');
const http = require('http');
const https = require('https');
const { URL } = require('url');
const { execSync } = require('child_process');
const app = express();
const PORT = process.env.PORT || 3000;

const API_ORIGIN = 'https://api.reacttf.org';
const MEDIA_CSV = path.join(__dirname, 'static', 'data', 'media.csv');
const PAGES_CSV = path.join(__dirname, 'static', 'data', 'pages.csv');

app.use('/api', function (req, res) {
  const target = new URL(req.url, API_ORIGIN);
  const mod = target.protocol === 'https:' ? https : http;

  const proxyReq = mod.request(target, {
    method: req.method,
    headers: Object.assign({}, req.headers, {
      host: target.host,
      origin: API_ORIGIN
    })
  }, function (proxyRes) {
    var headers = Object.assign({}, proxyRes.headers);
    delete headers['access-control-allow-origin'];
    delete headers['access-control-allow-credentials'];
    res.writeHead(proxyRes.statusCode, headers);
    proxyRes.pipe(res);
  });

  proxyReq.on('error', function (err) {
    res.status(502).json({ error: err.message });
  });

  req.pipe(proxyReq);
});

app.post('/local/media-csv', express.text({ type: '*/*', limit: '2mb' }), function (req, res) {
  try {
    fs.writeFileSync(MEDIA_CSV, req.body);
    execSync('node scripts/media-csv2json.js', { cwd: __dirname });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/local/pages-csv', express.text({ type: '*/*', limit: '2mb' }), function (req, res) {
  try {
    fs.writeFileSync(PAGES_CSV, req.body);
    execSync('node scripts/csv2json.js', { cwd: __dirname });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.use(express.static(path.join(__dirname)));

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
