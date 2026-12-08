# Shrinks maia2-blitz-int8.onnx further: the conv weights (int8 hurts them too much) are stored as
# float16 and cast back to float32 inside the graph, so all maths still runs in float32.
import sys

import numpy as np
import onnx
from onnx import helper, numpy_helper

src, dst = sys.argv[1], sys.argv[2]
m = onnx.load(src)
g = m.graph
inits = {i.name: i for i in g.initializer}
new_nodes, done = [], 0
for node in g.node:
    if node.op_type == "Conv":
        for slot in (1, 2):  # weight, bias
            if slot < len(node.input) and node.input[slot] in inits:
                init = inits[node.input[slot]]
                arr = numpy_helper.to_array(init)
                if arr.dtype != np.float32 or arr.size < 1024:
                    continue
                half = numpy_helper.from_array(arr.astype(np.float16), init.name + "_fp16")
                g.initializer.remove(init)
                g.initializer.append(half)
                new_nodes.append(helper.make_node("Cast", [half.name], [init.name], to=onnx.TensorProto.FLOAT, name=init.name + "_cast"))
                done += 1
    new_nodes.append(node)
del g.node[:]
g.node.extend(new_nodes)
onnx.checker.check_model(m)
onnx.save(m, dst)
print(f"cast {done} conv tensors to float16")
