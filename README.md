# aeo-check

Can ChatGPT, Claude, Perplexity and Google's AI answers reach your site, read it and quote it correctly? This skill lets the AI agent you already have check that, and gives you a ranked list of what to fix. It changes nothing until you choose.

AEO means answer engine optimization.

## Install

```bash
npx skills add ahmedmetered/aeo-check
```

Or copy `SKILL.md` and `scripts` into an `aeo-check` folder inside your agent's skills folder.

## What it does

1. **Local check.** A small script with nothing to install (Node 18 or later). It works on any address, localhost included, so you can run it before launch. It only sends GET requests.
2. **Reading by your agent.** Are the facts a customer would ask about there as text, correct, and the same everywhere?
3. **[is-agentic.com](https://is-agentic.com) scan** for public sites, by Vercel and Ora. It gives a score out of 100. **Its reports are public**, so for a preview or a site that has not launched the skill asks first.
4. **Report.** What ran, ranked findings, and what was not checked.

The script checks page status, text without JavaScript, a real 404 for missing pages, `robots.txt` for each AI crawler, answers to AI user agents, titles, language, canonical addresses, headings, structured data (valid, and matching the visible text), the sitemap and `llms.txt`.

## Use

- `/aeo-check`
- "Can AI assistants read https://example.com?"

The script also runs on its own:

```bash
node scripts/check.mjs http://localhost:3000 --max 40
```

It is also the AEO step of [full-audit](https://github.com/ahmedmetered/full-audit).

For more depth it can load `ai-seo` and `schema` from [coreyhaines31/marketingskills](https://github.com/coreyhaines31/marketingskills). They are optional.

## Limits

- It finds what stops assistants from reading a site. It cannot promise that they will quote it.
- The AI user agents are only imitated. A firewall may treat the real crawlers differently.
- Only check sites you own or have permission to test.

## License

MIT. Independent project, not affiliated with or endorsed by Vercel, Ora or any AI company. is-agentic.com is their service, under its own terms.
