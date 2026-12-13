# 0043. Browser tests draw the 3D pages on the GPU

Status: Accepted · Date: 2026-12-13

## Context

Every path is the orrery, so nearly every Playwright spec draws WebGL. Playwright's default headless
shell draws it in software (SwiftShader), on the CPU. On 2026-12-13 the 1-minute load average reached
54 on 18 cores during test runs, and the owner noticed. Fewer workers did not help: the same 26 tests
used 496 CPU seconds with 9 software workers and 648 with 4. On the GPU they used 59 to 73.

Software drawing also hid faults in specs. Pages were slow to become ready, so a spec that read too
early, or that only held for a moment, still passed.

## Decision

On a Mac the whole suite runs on the GPU: `channel: 'chromium'` (the full browser, headless) with
`--use-angle=metal --enable-gpu`, set once in `playwright.config.ts` for every project. The owner
asked for it. `tests/e2e/gpu.spec.ts` fails if WebGL falls back to software, because most specs would
pass on it unnoticed. The worker count stays at Playwright's default, half the cores.

A spec that tests what a visitor with software drawing gets would go in a project of its own, with
the reason in the config. None needs it today.

## Consequences

- A full e2e run stays at a load of about 4 to 8 on 18 cores, so the machine is usable while it goes.
- The page is ready about a second sooner than in software, so a spec must wait for the event it
  means (`waitForPanel` for a landed flight, `settledSheet` for the raised Today sheet), not for a
  time that slow drawing used to pad.
- Off a Mac the suite still uses Playwright's default, in software, and `gpu.spec.ts` is skipped.
- The test lock (ADR 0027) and its waits are unchanged. Its load wait now seldom has anything to wait
  for after an e2e run; it still guards the unit suite.
- Revisit if the gate moves to a machine without Metal, or if a browser update makes the GPU runs
  unreliable.

## Evidence

- Full e2e runs, 2026-12-13, 18 cores, one run each. GPU with 6 workers: 7.7 minutes, 974 CPU seconds,
  peak load 8.1. GPU with 9: 8.1 minutes by the clock, of which the Mac was asleep for 176 seconds
  (#401), so about 5.2 minutes of running, and 1,029 CPU seconds. Software with 9, inside
  `pnpm verify`: 7.4 minutes, against 5.2 on the GPU with 9; its CPU time was not measured.
- The first full GPU run failed 9 of 564. Eight read too early: five in `orrery-sat-models.spec.ts`
  and one each in `earth-arrival-size`, `preview-today-354` and `today-hub`. The ninth, the
  chosen-satellite ring in `orrery-sats.spec.ts`, asserted what ADR 0030 had changed, and had passed
  only in the moment before the ISS model loaded.
- A tenth showed up later, in `preview-flight-reaim-336.spec.ts`: its check for a stopped camera took
  the turn at the start of a re-aimed flight for the end of it.
- `playwright.config.ts` (`ON_THE_GPU`), `tests/e2e/gpu.spec.ts`, issue #398.
