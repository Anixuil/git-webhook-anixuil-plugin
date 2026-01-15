const http = require('http');
const crypto = require('crypto');

// 配置信息
const CONFIG = {
    url: 'http://localhost:5140/anixuil-webhook', // 你的 Webhook 地址
    secret: '', // 如果设置了 secret，请在此填写
    event: 'push'
};

const payload = {
    repository: {
        full_name: 'test-owner/test-repo',
        html_url: 'https://github.com/test-owner/test-repo',
        url: 'https://api.github.com/repos/test-owner/test-repo'
    },
    sender: {
        login: 'test-developer'
    },
    commits: [
        {
            message: 'feat: add memory cache to optimizer\n\nThis improves performance by 20%.',
            author: { name: 'test-developer' }
        }
    ],
    ref: 'refs/heads/main',
    compare: 'https://github.com/test-owner/test-repo/compare/old...new',
    before: 'before-sha',
    after: 'after-sha'
};

const body = JSON.stringify(payload);
const headers = {
    'Content-Type': 'application/json',
    'X-GitHub-Event': CONFIG.event,
    'User-Agent': 'GitHub-Hookshot/test'
};

if (CONFIG.secret) {
    const hmac = crypto.createHmac('sha256', CONFIG.secret);
    const digest = 'sha256=' + hmac.update(body).digest('hex');
    headers['X-Hub-Signature-256'] = digest;
}

const req = http.request(CONFIG.url, {
    method: 'POST',
    headers: headers
}, (res) => {
    let data = '';
    res.on('data', (chunk) => data += chunk);
    res.on('end', () => {
        console.log(`Status: ${res.statusCode}`);
        console.log(`Body: ${data}`);
    });
});

req.on('error', (e) => {
    console.error(`Error: ${e.message}`);
});

req.write(body);
req.end();
