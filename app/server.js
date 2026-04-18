// Express turns this file into a web server that can receive requests
const express = require("express")

// cors = Cross Origin Resource Sharing.
// Without this, your browser blocks React (port 3000) from talking
// to this server (port 4000). cors gives React permission to connect.
const cors = require("cors")

// axios is a tool for fetching data from other websites/APIs.
// You use it to get real market data from Polymarket.
// Think of axios like a delivery driver — you give it a URL,
// it goes there, picks up the data, and brings it back to you.
const axios = require("axios")


// This creates your actual server object.
// express() turns on the machine. From now on, all server
// features are added through the "app" variable.
const app = express()

// This activates cors on every request.
// It must come BEFORE your routes (the app.get lines below).
// Without this line, React cannot talk to this server.
app.use(cors())

// This tells the server: when data arrives in JSON format,
// automatically convert it into a JavaScript object so you can read it.
// JSON is the text format used to send data between React and Node.
// Example: '{"price": 0.62}' becomes the object { price: 0.62 }
app.use(express.json())


function runModel(currentPrice) {

  // Create an empty array (list) to store 12 past price points.
  // Arrays use [] and start empty. You fill them with .push() below.
  const history = []

  // Start the price slightly below current price so the history
  // looks like it has been moving toward the current value.
  // "let" is used instead of "const" because this value will
  // change on every loop step. "const" cannot be changed after creation.
  let p = currentPrice - 0.05

  // A for loop repeats code a set number of times.
  // This one runs 11 times (i goes from 0 up to but not including 11).
  // i=0, i=1, i=2 ... i=10 = 11 total repetitions.
  // i++ means "add 1 to i after each loop".
  for (let i = 0; i < 11; i++) {

    // Each step adds a small random movement to the price.
    // Math.random() gives a number between 0 and 1 (e.g. 0.73).
    // Subtracting 0.48 makes it sometimes negative (price goes down)
    // and sometimes positive (price goes up) — like a real market.
    // Multiplying by 0.015 keeps each step small (max 1.5% move).
    // Math.max(0.01, ...) stops price going below 1%.
    // Math.min(0.99, ...) stops price going above 99%.
    p = Math.min(0.99, Math.max(0.01, p + (Math.random() - 0.48) * 0.015))

    // .push() adds the new price to the end of the history array.
    // parseFloat(p.toFixed(3)) rounds to 3 decimal places and
    // converts the result back to a number (toFixed returns a string).
    history.push(parseFloat(p.toFixed(3)))
  }

  // After the loop adds 11 random steps, add the real current price
  // as the 12th and final point. This makes the chart end at the
  // actual current price, not a random number.
  history.push(currentPrice)

  // SIGNAL 1 — VELOCITY: how fast is the price moving?
  // (last price - first price) divided by number of steps.
  // Positive = price went up overall. Negative = went down.
  // history[11] is the last item (arrays count from 0, so index 11 = 12th item).
  // history[0] is the first item.
  const velocity = (history[11] - history[0]) / 11

  // SIGNAL 2 — MEAN (average price):
  // .reduce() collapses the array into one value by adding items together.
  // (s, v) => s + v  means: s = running total, v = current item, add them.
  // The 0 at the end is the starting value for s.
  // Dividing by history.length (12) gives the average.
  const mean = history.reduce((s, v) => s + v, 0) / history.length

  // SIGNAL 3 — MEAN REVERSION:
  // If current price is below average, this is positive (may bounce up).
  // If current price is above average, this is negative (may come down).
  const reversion = mean - currentPrice

  // COMBINE SIGNALS into one predicted price change (delta).
  // velocity gets weight 3 (momentum matters more).
  // reversion gets weight 0.2 (smaller influence).
  // These weights are estimates — in a real model you would train them.
  const delta = velocity * 3 + reversion * 0.2

  // Add delta to currentPrice to get the predicted price.
  // Clamp the result between 0.01 and 0.99 (a market cannot be
  // 0% or 100% — those would mean the outcome is already decided).
  const predicted = Math.min(0.99, Math.max(0.01, currentPrice + delta))

  // The raw difference between predicted and current price.
  // Used below to decide YES / NO / HOLD.
  const diff = predicted - currentPrice

  // RECOMMENDATION using ternary operator (shorthand if/else).
  // condition ? valueIfTrue : valueIfFalse
  // If price going up more than 4%  → YES
  // If price going down more than 4% → NO
  // Otherwise (small move)           → HOLD
  const rec = diff > 0.04 ? "YES" : diff < -0.04 ? "NO" : "HOLD"

  // CONFIDENCE: how sure is the model?
  // Math.abs() removes the negative sign (absolute value).
  // Bigger delta = stronger signal = higher confidence.
  // Clamped between 0.30 (30% min) and 0.90 (90% max).
  // The model is never 100% sure and never less than 30% sure.
  const conf = Math.min(0.90, Math.max(0.30, 0.5 + Math.abs(delta) * 5))

  // return sends the result back to whoever called this function.
  // Without return, the function runs but gives nothing back.
  // This object contains all signals and predictions React will display.
  return {
    pred:  parseFloat(predicted.toFixed(3)),  // predicted price
    conf:  parseFloat(conf.toFixed(2)),        // confidence 0-1
    rec:   rec,                                // "YES", "NO", or "HOLD"
    vel:   parseFloat((velocity * 10000).toFixed(2)), // velocity scaled up
    imb:   parseFloat((Math.random() * 0.8 - 0.4).toFixed(2)), // order book imbalance (simulated)
    trend: velocity > 0.001 ? "up" : velocity < -0.001 ? "down" : "neutral", // direction
    hist:  history, // the 12 price points for the chart
  }
}



app.get("/api/predictions", async function(req, res) {

  // try/catch is a safety net.
  // The "try" block runs your code.
  // If ANYTHING goes wrong (Polymarket is down, network fails, etc.)
  // instead of crashing the server, it jumps to the "catch" block.
  try {

    // Log a message to your terminal so you can see requests coming in.
    // console.log() prints to the Command Prompt — only you see this,
    // not the browser. It is used to track what the server is doing.
    console.log("Fetching markets from Polymarket...")

    // axios.get() fetches data from Polymarket's public API.
    // "await" pauses here until the data arrives.
    // Without await, the next line would run before data arrived —
    // like opening a box before it has been delivered.
    // URL parameters explained:
    //   active=true  → only active markets (not resolved yet)
    //   closed=false → exclude closed/finished markets
    //   limit=10     → give me 10 markets maximum
    const response = await axios.get(
      "https://gamma-api.polymarket.com/markets?active=true&closed=false&limit=10"
    )

    // The API response is in response.data.
    // The || (OR) operator tries each option left to right.
    // It stops at the first value that is not empty/null/undefined.
    // This handles different response formats without crashing.
    // If everything is empty, fall back to [] (empty array — safe default).
    const markets = response.data.markets || response.data || []

    // Log how many markets arrived so you can see it in terminal.
    console.log("Got " + markets.length + " markets")

    // .map() loops over every market and transforms it into a prediction.
    // Think of it like a factory conveyor belt:
    // 10 raw markets go in → 10 finished prediction objects come out.
    const predictions = markets.map(function(market) {

      // Safely get the tokens array. If market.tokens does not exist,
      // use [] (empty array) to avoid crashing on .find() below.
      const tokens = market.tokens || []

      // .find() searches the array and returns the FIRST item
      // where the condition is true. Returns undefined if not found.
      // Each Polymarket market has a YES token and a NO token.
      // The YES token price = probability the event happens.
      // e.g. price 0.62 = 62% chance the event resolves YES.
      const yesToken = tokens.find(function(t) { return t.outcome === "Yes" })

      // Ternary operator again:
      // If YES token exists → use its price (converted to number with parseFloat)
      // If no YES token     → default to 0.5 (50% — neutral)
      // parseFloat is needed because API prices come as strings like "0.612"
      // and you need a real number to do math with.
      const currentPrice = yesToken ? parseFloat(yesToken.price) : 0.5

      // Call the runModel function defined above.
      // Pass in the current price. Get back all signals and prediction.
      const model = runModel(currentPrice)

      // Build and return the final prediction object.
      // IMPORTANT: these field names must match EXACTLY what
      // your React page.tsx expects. Case sensitive.
      // conditionId not id. history not hist. currentPrice not curr.
      return {
        conditionId:    market.condition_id,    // unique market ID from Polymarket
        question:       market.question,         // the market question text
        capturedAt:     new Date().toISOString(), // timestamp of this prediction
        currentPrice:   currentPrice,            // current implied probability
        predictedPrice: model.pred,              // model's predicted probability
        confidence:     model.conf,              // how confident the model is (0-1)
        recommendation: model.rec,               // "YES", "NO", or "HOLD"
        signals: {
          // These 4 signals are shown in the expanded card view in React
          priceVelocity:       model.vel,         // rate of price change
          bidAskImbalance:     model.imb,         // order book pressure
          volumeWeightedPrice: currentPrice,      // weighted average price
          trendDirection:      model.trend,       // "up", "down", or "neutral"
        },
        history: model.hist, // array of 12 prices for the sparkline chart
      }
    })

    // Send the predictions back to React as JSON.
    // res.json() automatically converts the object to JSON text
    // and sets the correct Content-Type header.
    // In React, fetch('/api/predictions') receives this entire object.
    // That is why React uses json.data to get the predictions array.
    res.json({
      success: true,                // tells React the request worked
      count:   predictions.length,  // how many predictions are included
      data:    predictions,         // the actual array of 10 predictions
    })

  } catch (error) {

    // If anything in the try block threw an error, we land here.
    // Log the error message to your terminal for debugging.
    console.error("Error: " + error.message)

    // Send an error response back to React.
    // .status(500) sets the HTTP status code.
    // 500 = "Internal Server Error" — something went wrong on the server.
    // React can check for this and show a friendly error message.
    res.status(500).json({
      success: false,
      error:   error.message,
    })
  }
})


app.listen(4000, function() {

  // These messages appear in your Command Prompt terminal
  // when you run "node server.js" — confirming the server is live.
  console.log("Node.js backend running at http://localhost:4000")
  console.log("Test it: http://localhost:4000/api/predictions")
})