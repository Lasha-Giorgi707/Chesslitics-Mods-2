# Converts the official Maia-2 blitz checkpoint (CSSLab/maia2, MIT) to ONNX, int8-quantizes it, and
# writes test fixtures. Run from a scratch folder that contains the maia2 repo as ./src and
# blitz_model.pt (see README.md next to this file).
import json, os, random, subprocess, sys

SHIPPED = "maia2-blitz-small.onnx"

import chess
import numpy as np
import onnxruntime as ort
import torch
from onnxruntime.quantization import QuantType, quantize_dynamic

sys.path.insert(0, "src")
# pandas / pyzstd are only used for training; stub them so inference-only setups need not install them.
import types
for _m in ("pandas", "pyzstd"):
    sys.modules.setdefault(_m, types.ModuleType(_m))
from maia2.inference import preprocessing
from maia2.main import MAIA2Model
from maia2.train import load_model_state_dict
from maia2.utils import create_elo_dict, get_all_possible_moves, map_to_category, mirror_move, parse_args

cfg = parse_args("src/maia2/configs/maia2-training.yaml")
all_moves = get_all_possible_moves()
moves_dict = {m: i for i, m in enumerate(all_moves)}
elo_dict = create_elo_dict()
model = MAIA2Model(len(all_moves), elo_dict, cfg)
ckpt = torch.load("blitz_model.pt", map_location="cpu", weights_only=True)
load_model_state_dict(model, ckpt["model_state_dict"])
model.eval()


class Policy(torch.nn.Module):
    """Only the move head (and value head); the side-info head is a training aid."""

    def __init__(self, m):
        super().__init__()
        self.m = m

    def forward(self, boards, elo_self, elo_oppo):
        logits_maia, _, logits_value = self.m(boards, elo_self, elo_oppo)
        return logits_maia, logits_value


wrapped = Policy(model).eval()
dummy = (torch.zeros(1, 18, 8, 8), torch.zeros(1, dtype=torch.long), torch.zeros(1, dtype=torch.long))
torch.onnx.export(
    wrapped, dummy, "maia2-blitz.onnx", opset_version=17, dynamo=False,
    input_names=["boards", "elo_self", "elo_oppo"], output_names=["logits_move", "logits_value"],
    dynamic_axes={"boards": {0: "b"}, "elo_self": {0: "b"}, "elo_oppo": {0: "b"}, "logits_move": {0: "b"}, "logits_value": {0: "b"}},
)
# int8 for the transformer/linear layers only: int8 conv layers changed the top move far too often
# (248/300). The conv weights are stored as float16 instead (conv_fp16.py), maths stays float32.
quantize_dynamic("maia2-blitz.onnx", "maia2-blitz-int8.onnx", weight_type=QuantType.QInt8, op_types_to_quantize=["MatMul", "Gemm"])
subprocess.run([sys.executable, os.path.join(os.path.dirname(__file__), "conv_fp16.py"), "maia2-blitz-int8.onnx", SHIPPED], check=True)

f32 = ort.InferenceSession("maia2-blitz.onnx")
q8 = ort.InferenceSession(SHIPPED)
random.seed(7)
N, agree_f, agree_q, tv, fixtures, maxdiff = 300, 0, 0, [], [], 0.0
ELOS = [600, 1100, 1350, 1650, 2400]
for t in range(N):
    b = chess.Board()
    for _ in range(random.randint(0, 70)):
        ms = list(b.legal_moves)
        if not ms or b.is_game_over():
            break
        b.push(random.choice(ms))
    if b.is_game_over():
        b = chess.Board()
    elo = random.choice(ELOS)
    board_input, es, eo, legal = preprocessing(b.fen(), elo, elo, elo_dict, moves_dict)
    x = board_input.unsqueeze(0)
    with torch.no_grad():
        ref = model(x, torch.tensor([es]), torch.tensor([eo]))[0][0].numpy()
    feeds = {"boards": x.numpy(), "elo_self": np.array([es], np.int64), "elo_oppo": np.array([eo], np.int64)}
    a = f32.run(None, feeds)[0][0]
    c = q8.run(None, feeds)[0][0]
    mask = legal.numpy() > 0

    def P(z):
        z = np.where(mask, z, -np.inf)
        p = np.exp(z - z.max())
        return p / p.sum()

    pr, pa, pc = P(ref), P(a), P(c)
    maxdiff = max(maxdiff, float(np.abs(pr - pa).max()))
    agree_f += int(pr.argmax() == pa.argmax())
    agree_q += int(pr.argmax() == pc.argmax())
    tv.append(0.5 * np.abs(pr - pc).sum())
    if t < 30:
        real = lambda i: all_moves[i] if b.turn == chess.WHITE else mirror_move(all_moves[i])
        top = np.argsort(-pc)[:3]
        fixtures.append({"fen": b.fen(), "elo": elo, "top": [[real(int(i)), round(float(pc[i]), 4)] for i in top]})

print(f"fp32 ONNX vs PyTorch: top move {agree_f}/{N}, max prob diff {maxdiff:.2e}")
print(f"shipped model vs PyTorch: top move {agree_q}/{N}, mean total-variation {np.mean(tv):.4f}, max {np.max(tv):.4f}")
json.dump(fixtures, open("fixtures.json", "w"), indent=1)
json.dump(all_moves, open("maia2-moves.json", "w"))
json.dump({"elo_dict": elo_dict}, open("elo.json", "w"))
