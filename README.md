# Minimalist Node.js HTTP Framework and Inventory API

A small Express-style HTTP framework and inventory API implemented using Node.js core modules only. It requires Node.js 18 or newer and has no external dependencies.

## Run

```sh
npm start
```

The API listens on port `3000` by default. Set `PORT` to use another port. Inventory records are saved in `data/items.json`; the directory and file are created automatically.

## API

Every response uses the same envelope: successful responses are `{ "success": true, "data": ... }`; errors are `{ "success": false, "error": { "code": "...", "message": "..." } }`. Validation errors also include an `error.details` array.

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/` | API health message |
| `GET` | `/items` | List inventory items |
| `GET` | `/items/:id` | Get one item |
| `POST` | `/items` | Create an item |
| `PUT` | `/items/:id` | Replace an item's attributes |
| `DELETE` | `/items/:id` | Delete an item |

Item JSON has `name` (non-empty string), `price` (non-negative number), and `size` (`"s"`, `"m"`, or `"l"`). The API generates each item's `id`.

Example:

```sh
curl -X POST http://localhost:3000/items \
  -H 'content-type: application/json' \
  -d '{"name":"Desk lamp","price":24.5,"size":"m"}'
```

## Framework API

`require('./lib/framework')` returns a function that creates an app. Apps support `use`, `get`, `post`, `put`, `patch`, `delete`, and `listen`. Request handlers receive `req` and `res`; requests expose `path`, `query` (`URLSearchParams`), `params`, and parsed `body`. Responses provide chainable `status` and `set` methods, plus `json` and `send`.

```js
const framework = require('./lib/framework');
const app = framework();

app.use(framework.json());
app.get('/hello/:name', (req, res) => {
  res.json({ message: `Hello, ${req.params.name}!` });
});

app.listen(3000);
```

JSON parsing accepts an optional `{ limit }` byte limit (1 MiB by default). Async handlers are supported; unhandled errors receive a generic 500 response, and unknown routes receive a 404 response.

## Test

```sh
npm test
```
