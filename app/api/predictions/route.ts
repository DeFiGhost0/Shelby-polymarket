/**
 * ROUTE.TS — YOUR BACKEND API ENDPOINT
 * ═══════════════════════════════════════════════════════════════════
 *
 * FILE LOCATION: src/app/api/predictions/route.ts
 * This file becomes an API endpoint at: http://localhost:3000/api/predictions
 *
 * WHAT IS AN API ENDPOINT?
 * An API endpoint is like a window at a restaurant.
 * Your frontend (the dining room) sends a request to the window.
 * The backend (the kitchen) processes it and sends data back.
 *
 * HOW NEXT.JS API ROUTES WORK:
 * Any file called "route.ts" inside src/app/api/ becomes an endpoint.
 * The folder structure = the URL path:
 *   src/app/api/predictions/route.ts  →  /api/predictions
 *   src/app/api/markets/route.ts      →  /api/markets
 *
 * HTTP METHODS:
 * GET    = "give me data" (reading)
 * POST   = "save this data" (creating)
 * PUT    = "update this data" (editing)
 * DELETE = "remove this data" (deleting)
 *
 * You export a function named after the method you want to handle:
 *   export async function GET(...)  → handles GET requests
 *   export async function POST(...) → handles POST requests
 */

// NextResponse — Next.js helper to send responses from API routes
// NextRequest  — Next.js type for incoming requests
import { NextRequest, NextResponse } from "next/server";

// ─── TYPES ────────────────────────────────────────────────────────────────────
/**
 * Same Prediction type as the frontend.
 * In a real project you'd put this in a shared types file (src/types/index.ts)
 * and import it in both places. We're keeping it here for clarity.
 */
interface Prediction {
  conditionId: string;
  question: string;
  capturedAt: string;
  currentPrice: number;
  predictedPrice: number;
  confidence: number;
  recommendation: "YES" | "NO" | "HOLD";
  signals: {
    priceVelocity: number;
    bidAskImbalance: number;
    volumeWeightedPrice: number;
    trendDirection: "up" | "down" | "neutral";
  };
  history: number[];
}

// ─── POLYMARKET API FETCHER ───────────────────────────────────────────────────
/**
 * WHAT DOES THIS FUNCTION DO?
 * Talks to Polymarket's public CLOB API to get real market data.
 * No authentication needed — it's fully public.
 *
 * async/await EXPLAINED:
 * JavaScript is "asynchronous" — it doesn't wait for slow operations.
 * Fetching data from the internet is slow.
 *
 * async = this function will contain slow operations
 * await = "pause here and wait for this slow thing to finish"
 *
 * Without async/await, your code would try to use the data
 * before it arrived — like opening a box before it's delivered.
 */
async function fetchPolymarketData(): Promise<Prediction[]> {
  try {
    /**
     * fetch() — built-in function to make HTTP requests
     * It returns a Promise — a "promise" that data will arrive
     * await makes us wait for that promise to resolve
     *
     * { next: { revalidate: 30 } }
     * → Next.js caching: cache this response for 30 seconds
     * → After 30 seconds, the next request fetches fresh data
     * → This prevents hammering the Polymarket API on every page load
     */
    const res = await fetch(
      "https://gamma-api.polymarket.com/markets?active=true&closed=false&limit=10",
      { next: { revalidate: 30 } }
    );

    /**
     * if (!res.ok) — check if request failed
     * res.ok = true when status code is 200-299 (success)
     * res.ok = false when status code is 400-599 (error)
     *
     * If it failed, throw an Error — this jumps to the catch block below
     */
    if (!res.ok) throw new Error(`Polymarket API error: ${res.status}`);

    /**
     * res.json() — parses the response body as JSON
     * JSON = JavaScript Object Notation — a text format for data
     * Example: { "question": "Will X happen?", "price": 0.62 }
     *
     * We type it as any[] because we don't know the exact shape yet
     * (we'll transform it into our Prediction shape below)
     */
    const markets: any[] = await res.json();

    /**
     * TRANSFORM THE DATA
     * The Polymarket API returns data in its own format.
     * We transform it into OUR Prediction format.
     * This is called "data mapping" or "transformation".
     *
     * .map() loops over every market and returns a transformed version
     *
     * market.tokens — array of outcome tokens
     * .find(t => t.outcome === "Yes") — finds the "Yes" token
     * ?. — "optional chaining" — if tokens is undefined, don't crash
     * ?? 0.5 — if result is null/undefined, use 0.5 as default
     */
    return markets.slice(0, 10).map((market): Prediction => {
      const yesToken = market.tokens?.find((t: any) => t.outcome === "Yes");
      const currentPrice = yesToken?.price ?? 0.5;

      // Generate mock history based on current price
      // In production: fetch from CLOB API /prices-history endpoint
      const history = generatePriceHistory(currentPrice);

      // Run the prediction model
      const prediction = runPredictionModel(currentPrice, history);

      return {
        conditionId:    market.condition_id,
        question:       market.question,
        capturedAt:     new Date().toISOString(),
        currentPrice,
        predictedPrice: prediction.price,
        confidence:     prediction.confidence,
        recommendation: prediction.recommendation,
        signals:        prediction.signals,
        history,
      };
    });

  } catch (error) {
    /**
     * The catch block runs if ANYTHING in the try block throws an error
     * error instanceof Error — checks if error is an Error object
     * error.message — the error description
     *
     * We log the error and return empty array so the app doesn't crash
     */
    console.error("Failed to fetch Polymarket data:", error instanceof Error ? error.message : error);
    return [];
  }
}

// ─── PREDICTION MODEL ─────────────────────────────────────────────────────────
/**
 * SIMPLIFIED VERSION of the predictor.ts logic, running server-side.
 * Running it here (on the server/backend) instead of the browser means:
 * 1. The model logic is hidden from users (can't be inspected or copied)
 * 2. Less JavaScript sent to the browser (faster page load)
 * 3. Can use secrets (API keys, private data) safely
 */
function runPredictionModel(currentPrice: number, history: number[]) {
  // Calculate price velocity (rate of change)
  const velocity = history.length >= 2
    ? (history[history.length - 1] - history[0]) / history.length
    : 0;

  // Calculate mean (average) of history
  const mean = history.reduce((sum, p) => sum + p, 0) / history.length;

  // Mean reversion signal
  const meanReversion = mean - currentPrice;

  // Combined delta
  const delta = velocity * 3 + meanReversion * 0.2;
  const predictedPrice = Math.min(0.99, Math.max(0.01, currentPrice + delta));

  // Confidence based on signal agreement
  const confidence = Math.min(0.90, Math.max(0.30,
    0.5 + Math.abs(delta) * 5 + Math.random() * 0.1
  ));

  const diff = predictedPrice - currentPrice;
  const recommendation: "YES" | "NO" | "HOLD" =
    diff > 0.04 ? "YES" : diff < -0.04 ? "NO" : "HOLD";

  const trendDirection: "up" | "down" | "neutral" =
    velocity > 0.001 ? "up" : velocity < -0.001 ? "down" : "neutral";

  return {
    price: predictedPrice,
    confidence,
    recommendation,
    signals: {
      priceVelocity:       parseFloat(velocity.toExponential(3)),
      bidAskImbalance:     parseFloat((Math.random() * 0.8 - 0.4).toFixed(3)),
      volumeWeightedPrice: parseFloat(((currentPrice + predictedPrice) / 2).toFixed(4)),
      trendDirection,
    },
  };
}

/**
 * Generates a realistic-looking price history array
 * Uses random walk — each step is a small random change
 * This mimics how real prices move (they don't jump suddenly)
 */
function generatePriceHistory(currentPrice: number, points = 12): number[] {
  const history: number[] = [];
  let price = currentPrice - (Math.random() * 0.08 - 0.04); // start slightly off

  for (let i = 0; i < points - 1; i++) {
    // Random walk: add a small random change each step
    // Math.random() gives 0-1, subtract 0.5 for -0.5 to +0.5, multiply for size
    price = Math.min(0.99, Math.max(0.01, price + (Math.random() - 0.5) * 0.015));
    history.push(parseFloat(price.toFixed(3)));
  }

  history.push(currentPrice); // ensure last point is current price
  return history;
}

// ─── GET HANDLER — THE ACTUAL API ENDPOINT ────────────────────────────────────
/**
 * This is what runs when someone calls GET /api/predictions
 *
 * _request — the incoming request object
 * The underscore prefix means "I'm not using this parameter"
 * (TypeScript requires you declare it but we don't need it here)
 *
 * NextResponse.json(data) — sends data back as JSON
 * NextResponse.json(error, { status: 500 }) — sends an error response
 *
 * HTTP STATUS CODES:
 * 200 = OK (success)
 * 400 = Bad Request (client made a mistake)
 * 500 = Internal Server Error (server made a mistake)
 */
export async function GET(_request: NextRequest) {
  try {
    const predictions = await fetchPolymarketData();

    return NextResponse.json(
      {
        success: true,
        count: predictions.length,
        updatedAt: new Date().toISOString(),
        data: predictions,
      },
      {
        status: 200,
        /**
         * Cache-Control headers tell browsers/CDNs how to cache the response
         * s-maxage=30 = cache on CDN for 30 seconds
         * stale-while-revalidate=60 = serve stale data for 60s while refreshing
         * This makes the API fast without overloading Polymarket's servers
         */
        headers: {
          "Cache-Control": "s-maxage=30, stale-while-revalidate=60",
        },
      }
    );
  } catch (error) {
    return NextResponse.json(
      {
        success: false,
        error: "Failed to fetch predictions",
        message: error instanceof Error ? error.message : "Unknown error",
      },
      { status: 500 }
    );
  }
}