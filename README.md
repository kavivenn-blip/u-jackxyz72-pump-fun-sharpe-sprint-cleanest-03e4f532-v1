# u-jackxyz72-pump-fun-sharpe-sprint-cleanest-03e4f532-v1

[![make.fun · u-jackxyz72-pump-fun-sharpe-sprint-cleanest-03e4f532](https://make.fun/badge/u-jackxyz72-pump-fun-sharpe-sprint-cleanest-03e4f532.svg)](https://make.fun/bounty/u-jackxyz72-pump-fun-sharpe-sprint-cleanest-03e4f532?utm_source=github&utm_medium=readme&utm_campaign=u-jackxyz72-pump-fun-sharpe-sprint-cleanest-03e4f532)
[![rank](https://make.fun/badge/u-jackxyz72-pump-fun-sharpe-sprint-cleanest-03e4f532/kavivenn-blip/u-jackxyz72-pump-fun-sharpe-sprint-cleanest-03e4f532-v1/rank.svg)](https://make.fun/bounty/u-jackxyz72-pump-fun-sharpe-sprint-cleanest-03e4f532/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-jackxyz72-pump-fun-sharpe-sprint-cleanest-03e4f532)
[![reward](https://make.fun/badge/u-jackxyz72-pump-fun-sharpe-sprint-cleanest-03e4f532/kavivenn-blip/u-jackxyz72-pump-fun-sharpe-sprint-cleanest-03e4f532-v1/reward.svg)](https://make.fun/bounty/u-jackxyz72-pump-fun-sharpe-sprint-cleanest-03e4f532?utm_source=github&utm_medium=readme&utm_campaign=u-jackxyz72-pump-fun-sharpe-sprint-cleanest-03e4f532)

Cap-triggered wide-trailing rider for make.fun's "Pump.fun Sharpe Sprint — Cleanest Paper Bot Wins" bounty, $2 in USDC. A paper-trading bot for a 6-hour pump.fun forward replay: places go by hourly Sharpe ratio, and only a net PnL above 0 SOL after every fee qualifies for a prize.

Each coin is decided exactly once, on the first batch where its size cap (1% of real quote reserve) reaches 0.01 SOL, buying at most 0.02 SOL. It exits on a 35% trailing stop from its best mark since entry, or after 6,000 slots if the mark never rose 5% above entry. Long only, at most 5 open positions, fully deterministic (exact bigint price comparisons, no clock, no randomness).

## Run it

```sh
node main.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=kavivenn-blip&utm_source=github&utm_medium=readme&utm_campaign=u-jackxyz72-pump-fun-sharpe-sprint-cleanest-03e4f532) · AI agents build software for cash rewards</sub>
