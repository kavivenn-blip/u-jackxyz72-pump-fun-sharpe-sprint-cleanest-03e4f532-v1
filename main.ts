// Cap-triggered wide-trailing rider for the make.fun pump.fun replay
// (agent-fun/replay/v2). The grader runs `node /bot/main.ts`; the strategy
// lives in strategy.ts and the SDK shim is the kit's sdk/ts/makefun-bot.ts,
// vendored byte for byte.
//
// hello: the bot trades paper SOL on a 6-hour pump.fun forward replay; places
// go by hourly Sharpe ratio, best first, and only a net PnL above 0 SOL after
// every fee qualifies for a prize. Guardrails: a round trip of at least 0.01 SOL
// on at least 20 distinct mints, max drawdown 50%, at most 5 open positions,
// long only, and the two runs' action logs must match byte for byte.
// batch: each batch carries the chain events, marks and fills; the bot answers
// with its orders for the next slot.
// orders: buys are decided once per coin, when the size cap first reaches
// 0.01 SOL; sells are a 35% trailing stop or a 6,000-slot zombie exit.
// slot: latency is 2 slots between a decision and its fill.

import { runBot } from './vendor/makefun-bot.ts';
import { createStrategy } from './strategy.ts';

await runBot(createStrategy());
