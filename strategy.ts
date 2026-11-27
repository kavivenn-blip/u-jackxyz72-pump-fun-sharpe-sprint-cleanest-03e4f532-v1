// Cap-triggered wide-trailing rider for the pump.fun replay (agent-fun/replay/v2).
//
// Design (my own; decided from a sweep of ~30 configurations on the kit's frozen
// dev window, see ../u-jackxyz72-pump-fun-sharpe-sprint-cleanest-03e4f532-notes/jalur-produksi.md):
//   - ENTRY, decided once per coin: on the first batch where the size cap (1% of
//     real quote reserve) reaches 0.01 SOL, buy min(0.02 SOL, cap). Buying earlier
//     is impossible at counting size: at trade 1-2 the real reserve is far too small
//     for a 0.01 SOL order, so a trade-count trigger only ever reaches a handful of
//     coins. No buy-share or price filter: the sweep showed neither helped.
//   - EXIT: sell everything (chunked so each batch's SOL-out stays under 70% of the
//     real quote reserve, one sell in flight per coin) on the first of:
//       (a) trailing stop: mark falls 35% below the best mark since entry, or
//       (b) zombie exit: 6,000 slots held while the best mark never rose 5% above entry.
//     No fixed take-profit and no hard stop-loss: both tested worse in the sweep.
//   - RISK LIMITS (explicit): at most 0.02 SOL per coin; at most 5 open positions
//     (checked here and enforced by the harness); long only — a sell is only ever
//     sent for a position this bot holds, never on an empty position, never short.
//   - COSTS: every order pays the harness fees (125 bps + 105,000 lamports); a
//     0.02 SOL round trip costs about 3.5% before price impact, which is why the
//     trailing stop is wide: narrow exits were eaten by fees and by sells landing
//     into a drying real reserve.
//
// Measured on the dev window (kit sim; honest numbers, see kandidat-V1.md):
//   FULL 24 h: +0.0520 SOL (45 trips, 10 wins, max drawdown 0.008).
//   6 h slices (final-window size): S0 +0.0678 (45 trips), S1 -0.0859 (30 trips),
//   S2 -0.1176 (34 trips), S3 -0.2605 (71 trips). Only one slice is positive, so
//   this is a lottery ticket, not a proven edge: the final window is unseen data.
//   Buy-and-hold replica on the same window: -0.0193 SOL (5 trips).
//
// Determinism: every price comparison is exact bigint cross-multiplication; the
// only iteration order is insertion order of Maps fed by the batch stream; no
// clock, no randomness, no floats anywhere in a decision.

import type { Batch, Bot, BotState, OrderInput } from './vendor/makefun-bot.ts';

const SOL = 1_000_000_000n;
const STAKE_LAMPORTS = (SOL * 2n) / 100n; // 0.02 SOL per coin at most.
const MIN_BUY_LAMPORTS = SOL / 100n; // 0.01 SOL: the guardrail's round-trip minimum.
const MAX_SLIPPAGE_BPS = 10_000; // Wide open, like the house equal-weight baseline.
const TRAIL_BPS = 3_500n; // Sell once the mark is 35% below its best since entry.
const ZOMBIE_SLOTS = 6_000; // Slots held before a lifeless position is closed.
const ZOMBIE_RISE_BPS = 500n; // "Lifeless": best mark never rose 5% above entry.
const CHUNK_NUM = 7n; // Each sell batch's SOL-out stays under 70% of real quote reserve.
const CHUNK_DEN = 10n;
const BPS = 10_000n;

/** A price as an exact ratio (virtual quote / virtual token reserves). */
interface Ratio {
  num: bigint;
  den: bigint;
}

/** a/b <= c/d, exactly. */
function leq(a: Ratio, b: Ratio): boolean {
  return a.num * b.den <= b.num * a.den;
}

/** a/b < c/d, exactly. */
function less(a: Ratio, b: Ratio): boolean {
  return a.num * b.den < b.num * a.den;
}

interface Position {
  /** Cost basis: quote paid (incl. fees) per token, as a ratio. */
  entry: Ratio;
  /** Best mark since entry, as a ratio. */
  peak: Ratio;
  /** Slot of the batch the first buy filled in. */
  buySlot: number;
  /** SOL bought into this position so far (for the weighted cost basis). */
  boughtSol: number;
}

export function createStrategy(): Bot {
  const decided = new Set<string>();
  const positions = new Map<string, Position>();
  const pendingSell = new Set<string>();

  const markOf = (state: BotState, mint: string): Ratio | null => {
    const c = state.curves.get(mint);
    if (c === undefined || c.virtual_token_reserves === 0n) return null;
    return { num: c.virtual_quote_reserves, den: c.virtual_token_reserves };
  };

  return {
    onBatch(state: BotState, batch: Batch) {
      const orders: OrderInput[] = [];
      const tx = state.txFeeLamports();
      let free = state.freeCashLamports();
      let slots = state.hello.caps.max_open_positions - state.committedPositionCount();

      // Fold this batch's fills into the position book.
      for (const f of batch.fills) {
        if (f.side === 'sell') {
          pendingSell.delete(f.mint);
          const held = state.positions.get(f.mint);
          if (f.status === 'filled' && (held === undefined || held.token_amount === 0n)) {
            positions.delete(f.mint);
          }
        } else if (f.side === 'buy' && f.status === 'filled') {
          const tok = BigInt(f.token_amount);
          const paid = BigInt(f.quote_lamports);
          if (tok > 0n && paid > 0n) {
            // One buy per coin by construction (decide-once, no top-ups), so a
            // second fill for the same mint cannot happen; keep the first
            // fill's cost basis if it ever did.
            const prev = positions.get(f.mint);
            if (prev === undefined) {
              positions.set(f.mint, {
                entry: { num: paid, den: tok },
                peak: { num: paid, den: tok },
                buySlot: batch.slot,
                boughtSol: Number(paid) / 1e9,
              });
            }
          }
        }
      }

      // Exits first, so a freed slot can be reused by an entry in this batch.
      for (const [mint, pos] of [...positions.entries()]) {
        const m = markOf(state, mint);
        const held = state.positions.get(mint);
        const curve = state.curves.get(mint);
        if (m === null || held === undefined || held.token_amount === 0n) continue;
        if (curve === undefined || curve.complete || pendingSell.has(mint)) continue;
        if (less(pos.peak, m)) pos.peak = m;
        const trailLine: Ratio = {
          num: pos.peak.num * (BPS - TRAIL_BPS),
          den: pos.peak.den * BPS,
        };
        const zombieLine: Ratio = {
          num: pos.entry.num * (BPS + ZOMBIE_RISE_BPS),
          den: pos.entry.den * BPS,
        };
        const trailed = leq(m, trailLine);
        const zombie = batch.slot - pos.buySlot >= ZOMBIE_SLOTS && less(pos.peak, zombieLine);
        if (!trailed && !zombie) continue;
        // Chunk the sell: tokens t whose SOL-out t*vq/(vt+t) stays under
        // 70% of the real quote reserve. t <= 7*rq*vt / (10*vq - 7*rq).
        const vq = curve.virtual_quote_reserves;
        const vt = curve.virtual_token_reserves;
        const rq = curve.real_quote_reserves;
        const den = CHUNK_DEN * vq - CHUNK_NUM * rq;
        if (den <= 0n) continue;
        const chunk = (CHUNK_NUM * rq * vt) / den;
        const tokens = held.token_amount < chunk ? held.token_amount : chunk;
        if (tokens <= 0n) continue;
        orders.push({ side: 'sell', mint, token_amount: tokens.toString(), max_slippage_bps: MAX_SLIPPAGE_BPS });
        pendingSell.add(mint);
      }

      // Entries: decide once, at the first batch where the size cap reaches the
      // guardrail minimum. No re-entry after an exit.
      for (const e of batch.events) {
        if (orders.length >= state.hello.caps.max_orders_per_batch) break;
        if (e.event !== 'TradeEvent') continue;
        const mint = e.mint;
        if (decided.has(mint)) continue;
        const curve = state.curves.get(mint);
        if (curve === undefined || curve.complete) continue;
        if (state.maxBuyLamports(mint) < MIN_BUY_LAMPORTS) continue;
        decided.add(mint);
        if (slots <= 0) continue;
        const cap = state.maxBuyLamports(mint);
        const amount = cap < STAKE_LAMPORTS ? cap : STAKE_LAMPORTS;
        if (free < amount + tx) continue;
        orders.push({ side: 'buy', mint, quote_lamports: amount.toString(), max_slippage_bps: MAX_SLIPPAGE_BPS });
        free -= amount + tx;
        slots -= 1;
      }
      return orders;
    },
  };
}
