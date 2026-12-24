# SlateRule PR Compliance & Live Badge Gate

[![SlateRule Live Trust Rating](https://slaterule.com/badge/slaterule.com.svg?size=pill&theme=auto)](https://slaterule.com/badges)

A zero-dependency GitHub Action that checks any domain against all 6 live [SlateRule](https://slaterule.com) compliance & security instruments on every Pull Request, posts (and updates) a single sticky PR comment with a **live SVG trust badge**, and optionally gates merges when the composite score drops below your threshold.

## What It Checks (Live, $0, Zero API Key Required)
1. **DMARCPulse** — DMARC, SPF, DKIM, BIMI & MTA-STS email authentication ([getdmarcpulse.com](https://getdmarcpulse.com))
2. **EAAPulse** — EU Accessibility Act (EAA) & WCAG 2.2 AA telemetry ([eaapulse.com](https://eaapulse.com))
3. **ScriptVouch** — PCI DSS 4.0.1 (6.4.3 & 11.6.1) payment script & SRI/CSP guard ([scriptvouch.com](https://scriptvouch.com))
4. **SignetRoom** — B2B Trust Center & NDA readiness ([signetroom.com](https://signetroom.com))
5. **BreachRate** — Cyber-insurance risk posture score out of 950 ([breachrate.com](https://breachrate.com))
6. **VeriSBOM** — EU CRA SBOM & CISA KEV readiness ([verisbom.com](https://verisbom.com))

## Quickstart (GitHub Actions)

```yaml
name: Compliance Gate
on:
  pull_request:
    types: [opened, synchronize, reopened]

permissions:
  contents: read
  pull-requests: write

jobs:
  slaterule:
    runs-on: ubuntu-latest
    steps:
      - uses: karimdjermoun-svg/slaterule-pr-compliance-gate@v1.0.0
        with:
          domain: yourdomain.com
          fail-below: 700
```

## Local CLI Usage (Node 20+, Zero Dependencies)

```bash
node src/index.mjs example.com
```

## Inputs

| Input | Required | Default | Description |
| :--- | :---: | :---: | :--- |
| `domain` | Yes | — | Domain to audit (e.g. `yourdomain.com`) |
| `fail-below` | No | `0` | Fail the workflow if composite score (0–950) is below this value (`0` disables gating) |
| `comment-pr` | No | `true` | Post or update a single sticky PR comment with the live badge and table |
| `github-token` | No | `${{ github.token }}` | Token with `pull-requests: write` permission |

## Outputs
- `composite` — Composite score (0–950)
- `grade` — Letter grade (e.g. `GRADE A`)
- `cert-id` — Verification certificate ID

## Embed Your Live Trust Badge
Customize pill/card themes and copy HTML or Markdown snippets at **[slaterule.com/badges](https://slaterule.com/badges)**.

## License
MIT
