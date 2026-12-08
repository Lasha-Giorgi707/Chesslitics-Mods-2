# Rebuilding the Maia-2 model file

`public/engine/maia2/maia2-blitz.onnx` is the official **Maia-2 blitz** checkpoint
([CSSLab/maia2](https://github.com/CSSLab/maia2), MIT licence, NeurIPS 2024), converted to ONNX so it
runs in the browser: transformer/linear layers int8, conv weights stored as float16 (27 MB instead of 85 MB).

SHA-256 of the shipped file: `39732ac7ca54cf4e1769685f89b02a7edf0c7c4f4c65e2e7ab12cd9688e31aca`
SHA-256 of the official checkpoint `blitz_model.pt`: `5090d5d0d49dc29787c08d13febbed5b2da81a18c2ddcd8a90070cd3b43c44b2`

## Steps (run from a scratch folder, not inside the project)

```bash
git clone --depth 1 https://github.com/CSSLab/maia2.git src
python3 -m venv venv
./venv/bin/pip install torch einops pyyaml python-chess numpy onnx onnxruntime onnxscript
# the blitz checkpoint URL is in src/maia2/model.py (_MODEL_ASSETS["blitz"]); save it as blitz_model.pt
./venv/bin/python /path/to/project/scripts/maia2/export_onnx.py
```

This writes `maia2-blitz-small.onnx` (copy to `public/engine/maia2/maia2-blitz.onnx`), `fixtures.json`
(copy to `tests/engine/maia-fixtures.json`) and `maia2-moves.json` (the move vocabulary, already at
`src/engine/maia/maia2-moves.json`).

Checks the script prints (300 random positions):
- fp32 ONNX vs PyTorch: same top move 300/300, max probability difference 2.5e-6.
- shipped model vs PyTorch: same top move 284/300, mean probability shift 3.6%.
  (int8 conv layers were tried too: 248/300, too inaccurate, so convs stay float16.)

Notes:
- Maia-2 never saw the first 10 plies of a game in training (`first_n_moves: 10`), so its opening moves
  are sound but not typical for the rating (e.g. 1.Nf3 is its favourite first move at every rating).
- Ratings are categories: under 1100, 1100–1199 … 1900–1999, 2000+ (`maia2/utils.py create_elo_dict`).
