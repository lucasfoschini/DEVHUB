// Default Expo config (monorepo aware) plus, for the browser preview only, a same-origin proxy:
// http://localhost:8082/api/* → the local API, so the preview needs no CORS. The browser sends
// its own Origin; the proxy replaces it with the app's devhub:// like a phone would (ADR 0011).
const http = require('node:http')
const { getDefaultConfig } = require('expo/metro-config')

const API = { host: '127.0.0.1', port: Number(process.env.DEVHUB_API_PORT ?? 3000) }
const config = getDefaultConfig(__dirname)

config.server = {
  ...config.server,
  enhanceMiddleware: (middleware) => (req, res, next) => {
    if (!req.url?.startsWith('/api/')) return middleware(req, res, next)
    const headers = { ...req.headers, host: `${API.host}:${API.port}`, origin: 'devhub://' }
    delete headers.cookie
    const upstream = http.request(
      { ...API, path: req.url, method: req.method, headers },
      (answer) => {
        res.writeHead(answer.statusCode ?? 502, answer.headers)
        answer.pipe(res)
      },
    )
    upstream.on('error', () => {
      res.writeHead(502, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ message: 'API local indisponível (rode pnpm dev)' }))
    })
    req.pipe(upstream)
  },
}

module.exports = config
