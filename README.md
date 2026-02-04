# PaperBanana – AutoFigure

Production-grade MVP web app that productizes the **PaperBanana** methodology: *Paper-to-Visual Generation via Multi-Agent Planning, Styling, and Critique*.

Turn a pasted Method section into a logically faithful, publication-ready system diagram using:

1. **Structured intermediate planning** (no direct text-to-image)
2. **Role-separated agents**: Planner, Stylist, Critic, Renderer
3. **Critic-driven one-pass refinement** (max 1 revision)
4. **Logical faithfulness** with traceability quotes
5. **Multi-style variants** (NeurIPS / ICML / Clean) from the same planner output

## Tech stack

- **Next.js 14+** App Router (TypeScript)
- **Tailwind CSS**
- **OpenAI** GPT-4.1 for Planner, Stylist, Critic, and SVG Renderer
- **SVG-first**: diagrams are generated as SVG via text LLM; PNG is derived from SVG (server-side with Sharp)

## Setup

1. Clone and install:

   ```bash
   npm install
   ```

2. Copy env and set your API key:

   ```bash
   cp .env.example .env
   # Edit .env and set OPENAI_API_KEY=sk-...
   ```

3. Run dev server:

   ```bash
   npm run dev
   ```

4. Open [http://localhost:3000](http://localhost:3000).

## Environment variables

| Variable         | Required | Description                    |
|------------------|----------|--------------------------------|
| `OPENAI_API_KEY`| Yes      | OpenAI API key for GPT-4.1     |

See `.env.example`.

## User flow

1. Paste Method section text.
2. Optionally set caption/intent (default: "Overview of the proposed method.").
3. Select styles (default: all three – NeurIPS, ICML, Clean).
4. Click **Generate**.
5. Get one variant per style, each with SVG, PNG export, and critic feedback.
6. Export SVG or PNG per variant.

## API

**POST** `/api/generate`

- **Body**: `{ "methodText": string, "caption"?: string, "styles"?: ("NeurIPS"|"ICML"|"Clean")[] }`
- **Response**: `{ planner, variants: [{ style, visualSpec, svg, pngDataUrl, critique }], meta: { refinementUsed, timingsMs } }`

## Limitations

- **Inference-only**: no dataset retrieval, no training, no fine-tuning, no VLM training.
- **Method text**: limited to 20,000 characters; longer input is trimmed with a warning.
- **Refinement**: at most one critic-driven revision per variant (no infinite loops).
- **SVG quality**: depends on LLM; may need manual tweaks for complex layouts.
- **Sharp**: SVG→PNG conversion is server-side; some SVGs may not render perfectly with Sharp (e.g. external fonts).

## Tests

```bash
npm run test
```

- `lib/prompts/prompts.test.ts`: asserts planner/critic prompt content (e.g. "EXACT quote", "Only ONE refinement pass allowed").
- `lib/pipeline/pipeline.test.ts`: asserts orchestrator max 1 refinement and planner schema rejection.

## License

Private / as per project.
