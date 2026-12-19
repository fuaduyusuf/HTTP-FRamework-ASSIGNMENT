const http = require('node:http');
const { jsonMiddleware, HttpError } = require('./json');

function compilePath(pattern) {
  if (typeof pattern !== 'string' || !pattern.startsWith('/')) {
    throw new TypeError('Route paths must be strings that start with "/".');
  }

  const segments = pattern.split('/').filter(Boolean);
  return (pathname) => {
    const pathSegments = pathname.split('/').filter(Boolean);
    if (segments.length !== pathSegments.length) return null;

    const params = {};
    for (let index = 0; index < segments.length; index += 1) {
      const expected = segments[index];
      let actual;
      try {
        actual = decodeURIComponent(pathSegments[index]);
      } catch {
        return null;
      }

      if (expected.startsWith(':')) {
        params[expected.slice(1)] = actual;
      } else if (expected !== actual) {
        return null;
      }
    }

    return params;
  };
}

function createFramework() {
  const layers = [];

  const app = {
    use(handler) {
      if (typeof handler !== 'function') {
        throw new TypeError('Middleware must be a function.');
      }
      layers.push({ type: 'middleware', handler });
      return app;
    },

    get(path, ...handlers) {
      return addRoute('GET', path, handlers);
    },

    post(path, ...handlers) {
      return addRoute('POST', path, handlers);
    },

    put(path, ...handlers) {
      return addRoute('PUT', path, handlers);
    },

    patch(path, ...handlers) {
      return addRoute('PATCH', path, handlers);
    },

    delete(path, ...handlers) {
      return addRoute('DELETE', path, handlers);
    },

    listen(...args) {
      return http.createServer((req, res) => {
        void handleRequest(req, res);
      }).listen(...args);
    }
  };

  function addRoute(method, path, handlers) {
    if (handlers.length === 0 || handlers.some((handler) => typeof handler !== 'function')) {
      throw new TypeError('Routes must have at least one handler function.');
    }

    layers.push({ type: 'route', method, matchPath: compilePath(path), handlers });
    return app;
  }

  function decorateResponse(req, res) {
    res.status = function status(code) {
      this.statusCode = code;
      return this;
    };

    res.set = function set(name, value) {
      this.setHeader(name, value);
      return this;
    };

    res.json = function json(value) {
      if (this.writableEnded) return this;

      const body = JSON.stringify(value);
      if (!this.hasHeader('Content-Type')) {
        this.setHeader('Content-Type', 'application/json; charset=utf-8');
      }
      this.setHeader('Content-Length', Buffer.byteLength(body));
      this.end(req.method === 'HEAD' || this.statusCode === 204 || this.statusCode === 304 ? undefined : body);
      return this;
    };

    res.send = function send(value) {
      if (typeof value === 'string' || Buffer.isBuffer(value)) {
        const body = Buffer.isBuffer(value) ? value : Buffer.from(value);
        if (!this.hasHeader('Content-Type')) {
          this.setHeader('Content-Type', 'text/html; charset=utf-8');
        }
        this.setHeader('Content-Length', body.length);
        this.end(req.method === 'HEAD' || this.statusCode === 204 || this.statusCode === 304 ? undefined : body);
        return this;
      }
      return this.json(value);
    };
  }

  async function handleRequest(req, res) {
    decorateResponse(req, res);

    try {
      const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
      req.path = url.pathname;
      req.query = url.searchParams;
      req.params = {};

      const dispatch = async (layerIndex) => {
        if (res.writableEnded) return;
        if (layerIndex >= layers.length) {
          res.status(404).json({
            success: false,
            error: { code: 'NOT_FOUND', message: 'Route not found.' }
          });
          return;
        }

        const layer = layers[layerIndex];
        if (layer.type === 'middleware') {
          await runHandler(layer.handler, req, res, () => dispatch(layerIndex + 1));
          return;
        }

        const methodMatches = layer.method === req.method ||
          (req.method === 'HEAD' && layer.method === 'GET');
        const params = methodMatches ? layer.matchPath(req.path) : null;
        if (!params) {
          await dispatch(layerIndex + 1);
          return;
        }

        req.params = params;
        const dispatchRouteHandler = async (handlerIndex) => {
          if (res.writableEnded) return;
          if (handlerIndex >= layer.handlers.length) {
            await dispatch(layerIndex + 1);
            return;
          }
          await runHandler(layer.handlers[handlerIndex], req, res, () => dispatchRouteHandler(handlerIndex + 1));
        };
        await dispatchRouteHandler(0);
      };

      await dispatch(0);
    } catch (error) {
      if (res.writableEnded) return;
      if (res.headersSent) {
        res.destroy(error);
        return;
      }

      if (error instanceof HttpError) {
        res.status(error.statusCode).json({
          success: false,
          error: { code: error.code, message: error.message }
        });
        return;
      }

      console.error('Unhandled request error:', error);
      res.status(500).json({
        success: false,
        error: { code: 'INTERNAL_SERVER_ERROR', message: 'An unexpected error occurred.' }
      });
    }
  }

  async function runHandler(handler, req, res, dispatchNext) {
    let nextCalled = false;
    let nextPromise;

    const next = (error) => {
      if (nextCalled) {
        throw new Error('next() called more than once.');
      }
      nextCalled = true;
      if (error) throw error;
      nextPromise = dispatchNext();
      return nextPromise;
    };

    await handler(req, res, next);
    if (nextPromise) await nextPromise;
  }

  return app;
}

createFramework.json = jsonMiddleware;

module.exports = createFramework;
