"""Export only reproducibility metadata, excluding credentials and local endpoints."""
import argparse
import importlib.metadata
import json
import platform
import subprocess
from pathlib import Path
import torch

p = argparse.ArgumentParser()
p.add_argument('--smoke-metadata', required=True, type=Path)
p.add_argument('--output', required=True, type=Path)
a = p.parse_args()
packages = {d.metadata['Name']: d.version for d in importlib.metadata.distributions()}
gpu = subprocess.check_output(['nvidia-smi', '--query-gpu=name,driver_version,memory.total',
                               '--format=csv,noheader,nounits'], text=True).strip()
cpu = next((line.split(':', 1)[1].strip() for line in Path('/proc/cpuinfo').read_text().splitlines()
            if line.startswith('model name')), 'unavailable')
metadata = {
    'python': platform.python_version(), 'os': platform.system(), 'kernel': platform.release(),
    'cpu': cpu, 'gpuNameDriverMemoryMiB': gpu, 'cudaRuntime': torch.version.cuda,
    'torchThreads': torch.get_num_threads(), 'torchInteropThreads': torch.get_num_interop_threads(),
    'cudaAvailable': torch.cuda.is_available(), 'bfloat16Supported': torch.cuda.is_bf16_supported(),
    'tf32MatmulAllowed': torch.backends.cuda.matmul.allow_tf32,
    'tf32CudnnAllowed': torch.backends.cudnn.allow_tf32,
    'deterministicAlgorithms': torch.are_deterministic_algorithms_enabled(),
    'packages': dict(sorted(packages.items())),
    'upstreamCommit': '710d4b1b8f267bbc68b0d52986e155dbc1f5236e',
    'checkpoint': 'omlab/VLX-Seek-1.5-10B',
    'checkpointRevision': '6d1925f932ee6f0a8790b15420f403ee8f8e8f6a',
    'weightSha256': 'abbbc2d103d76bf00b032bb09a9b833ff089890a763c4874a7f28f98c62af351',
    'precision': 'Language Linear NF4 double quantization; BF16 compute and retained visual modules/lm_head',
    'attention': 'SDPA; no flash-attn, flash-linear-attention or causal-conv1d package',
    'batchSize': 1, 'temperature': 0, 'maxNewTokens': 128,
    'deploymentScope': 'Resource-adapted desktop inference; not author latency reproduction',
    'smoke': json.loads(a.smoke_metadata.read_text()),
}
with a.output.open('x') as f:
    json.dump(metadata, f, indent=2)
    f.write('\n')
print('Wrote sanitized environment metadata')
