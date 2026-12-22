# Print-on-demand listings

Turn one design into priced listings with titles, tags and descriptions for every product.

**[Try the live demo](https://print-shop-demo.steven-cc4.workers.dev)** (a two-minute narrated video is at the top of the page)

[![The demo's main screen](screenshots/desktop.png)](https://print-shop-demo.steven-cc4.workers.dev)

## The problem

The design is done. Now it all gets typed up again for every product.

## What it does

- Writes a title, tags and description for each product, inside Etsy's limits
- Sets prices from a profit goal, after making costs and Etsy fees
- Creates every listing with one button, and shows which ones failed so you can retry just those
- Follows a sample order through to tracking

## What is real and what is simulated

The business is made up. Each visitor gets a private copy of the data, erased after about a day.

| Part | State |
|---|---|
| Pricing, fees, listing text, retries | Real |
| Printify and Etsy | Simulated in the demo. A Printify connection is written and tested against a local stand-in, never against Printify itself |
| Orders and tracking | Simulated |
| Product and shipping costs | Sample numbers |

## How it is built

- `public/shared/pricing.js`: prices worked back from the profit goal
- `public/shared/listing.js`: titles and tags within Etsy's limits
- `src/printify.js`: the Printify connection. It never publishes or places an order
- `src/cloud.js`: one Cloudflare Durable Object per visitor

Setting `PRINTIFY_TOKEN` turns on the real Printify connection. Don't set it on a public copy, because any visitor could then create products in that account.

Etsy's limits and US fees were checked in December 2026. Check them again before relying on them.

## Run it

Needs [Node.js](https://nodejs.org) 22 or newer.

```
npm install
npm start
```

Then open http://localhost:4340.

## Test it

The browser tests use Microsoft Edge. Stop the running copy first.

```
npm test
```

## More

[See my other demos](https://stevenjirjisportfolio-d30rdy6d3p.live-website.com/) or [find me on Upwork](https://www.upwork.com/freelancers/~01fefd062f114e8558).
