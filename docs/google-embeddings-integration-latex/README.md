# Google Embedding Models Integration Report (LaTeX)

Technical discovery and feasibility study analyzing how Google's recently published embedding models (AlphaEarth Foundations Satellite Embedding V1, Gemini Embedding 2, and PDFM/PDI) map onto AquiFair (NERACA).

## Build

```bash
python generate_figures.py
pdflatex main.tex
pdflatex main.tex
```

The generated figures in `figures/` are computed directly from the checked-in seed files under `apps/backend/data/`.
