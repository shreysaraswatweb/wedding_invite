const http = require('http');
const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');

const videoPath = path.resolve('src/assests/wedding_invite_assests/1.mp4');

const times = [0.1, 0.5, 1.0, 2.0, 5.0];

const htmlContent = `<!DOCTYPE html>
<html>
<body>
<video id="v" src="/video.mp4" muted playsinline preload="auto"></video>
<script>
  const v = document.getElementById('v');
  const times = [0.1, 0.5, 1.0, 2.0, 5.0];
  let idx = 0;
  function capture() {
    try {
      const c = document.createElement('canvas');
      c.width = v.videoWidth || 720;
      c.height = v.videoHeight || 1280;
      const ctx = c.getContext('2d');
      ctx.drawImage(v, 0, 0, c.width, c.height);
      fetch('/save?t=' + times[idx], {
        method: 'POST',
        body: c.toDataURL('image/jpeg', 0.85)
      }).then(() => {
        idx++;
        if (idx < times.length) {
          v.currentTime = times[idx];
        } else {
          fetch('/done');
        }
      });
    } catch (e) {
      fetch('/error?msg=' + encodeURIComponent(e.message));
    }
  }
  v.addEventListener('loadeddata', () => {
    v.currentTime = times[0];
  });
  v.addEventListener('seeked', () => {
    setTimeout(capture, 150);
  });
</script>
</body>
</html>`;

const server = http.createServer((req, res) => {
  if (req.url === '/') {
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end(htmlContent);
  } else if (req.url === '/video.mp4') {
    const stat = fs.statSync(videoPath);
    res.writeHead(200, {
      'Content-Type': 'video/mp4',
      'Content-Length': stat.size
    });
    fs.createReadStream(videoPath).pipe(res);
  } else if (req.url.startsWith('/save') && req.method === 'POST') {
    const u = new URL(req.url, 'http://localhost');
    const t = u.searchParams.get('t');
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      const base64Data = body.replace(/^data:image\/jpeg;base64,/, '');
      const out = path.resolve(`scratch/frame_${t}s.jpg`);
      fs.writeFileSync(out, Buffer.from(base64Data, 'base64'));
      console.log('Saved frame to', out);
      res.writeHead(200);
      res.end('ok');
    });
  } else if (req.url === '/done') {
    console.log('All frames captured');
    res.writeHead(200);
    res.end('ok');
    setTimeout(() => {
      server.close();
      process.exit(0);
    }, 200);
  } else if (req.url.startsWith('/error')) {
    console.error('Client error:', req.url);
    res.writeHead(200);
    res.end();
  }
});

server.listen(59239, () => {
  const edgePath = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
  exec(`"${edgePath}" --headless --disable-gpu --autoplay-policy=no-user-gesture-required http://localhost:59239/`);
});
